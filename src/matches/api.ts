// As chamadas à função "matches": leitura dos prints e análise. Os prints vão reduzidos e não ficam guardados no servidor.
import { useCallback, useEffect, useState } from 'react';
import { quotaFrom, type Quota } from '../quota';
import { storedReading, tidyReport } from '../../supabase/functions/matches/reading';
import type { Rank } from '../types';
import type { ListRow, Match, MatchData } from './stats';
import type { Shot } from './image';

/** Por que a chamada não deu certo; decide o aviso na tela. */
export type Failure = 'offline' | 'not_configured' | 'limit' | 'auth' | 'unreadable' | 'image' | 'busy' | 'error';
export type Kind = 'read' | 'names' | 'list' | 'analysis';

export class MatchError extends Error {
  constructor(public reason: Failure) {
    super(reason);
  }
}

export const FAILURE_TEXT: Record<Failure, string> = {
  offline: 'Sem conexão. A leitura dos prints precisa de internet.',
  not_configured: 'A leitura por IA ainda não está ligada neste servidor.',
  limit: 'Você chegou ao limite de hoje. Ele se renova 24 horas depois de cada uso.',
  auth: 'Sua sessão expirou. Entre de novo para continuar.',
  unreadable: 'Não deu para reconhecer uma partida nesses prints. Confira se o placar final está entre eles.',
  image: 'Algum print não pôde ser lido. Envie a captura de tela original do jogo.',
  busy: 'O serviço de IA está ocupado agora. Tente de novo em instantes.',
  error: 'A leitura falhou. Tente de novo.',
};

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

const KNOWN: Failure[] = ['not_configured', 'limit', 'auth', 'unreadable', 'image', 'busy'];

async function call<T>(body: unknown, signal?: AbortSignal): Promise<T> {
  if (!navigator.onLine) throw new MatchError('offline');
  const { supabase, functionsUrl, publishableKey } = await import('../auth/supabase').catch(() => {
    throw new MatchError('offline');
  });
  if (!supabase || !functionsUrl || !publishableKey) throw new MatchError('not_configured');
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new MatchError('auth');
  let res: Response;
  try {
    res = await fetch(`${functionsUrl}/matches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: publishableKey },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new MatchError('offline');
  }
  const json = await res.json().catch(() => null);
  // Dando certo ou não, a chamada pode ter contado no limite do dia
  changed();
  if (!res.ok || !json) {
    const code = json?.error as Failure | undefined;
    // 404 da função: o servidor ainda não tem a função publicada
    throw new MatchError(code && KNOWN.includes(code) ? code : res.status === 404 && !code ? 'not_configured' : 'error');
  }
  return json as T;
}

const send = (shots: Shot[]) => shots.map(({ media, data }) => ({ media, data }));

/** Lê os prints de UMA partida. `scoreboard` diz qual dos prints enviados é o placar (para dar nome aos campeões). */
export const readMatch = (shots: Shot[], signal?: AbortSignal) =>
  call<{ match: MatchData; scoreboard: number | null; checks: string[] }>({ action: 'read', images: send(shots) }, signal);
/** Os dez campeões do placar, aliados e depois inimigos; null onde o retrato não foi reconhecido. */
export const readNames = (shot: Shot, signal?: AbortSignal) =>
  call<{ champions: (string | null)[] }>({ action: 'names', image: send([shot])[0] }, signal).then((r) => r.champions);
/** Lê prints da lista de histórico (até quatro por chamada). */
export const readList = (shots: Shot[], signal?: AbortSignal) => call<{ rows: ListRow[] }>({ action: 'list', images: send(shots) }, signal).then((r) => r.rows);
export interface Redo {
  /** O relato do jogador; vazio tira o relato da leitura. Sem o campo, vale o relato já salvo. */
  report?: string;
  /** A resposta escolhida para a pergunta do treinador (a posição dela na lista). */
  answer?: number;
}
/**
 * Pede a leitura de uma partida já salva. A mesma partida não é lida duas vezes: só `redo` escreve uma leitura nova,
 * e só quando o relato, a resposta ou os campeões mudaram (ou a análise salva é do formato antigo).
 */
export const analyze = (id: string, rank: Rank, redo?: Redo, signal?: AbortSignal): Promise<Pick<Match, 'analysis' | 'reading' | 'report'>> =>
  call<{ analysis: string; reading?: unknown; report?: unknown }>({ action: 'analyze', id, rank, ...(redo ? { redo: true, ...redo } : {}) }, signal)
    .then((r) => ({ analysis: r.analysis, reading: storedReading(r.reading), report: tidyReport(r.report) }));

/** Quantos prints de lista cabem numa chamada (o mesmo teto da função). */
export const LIST_BATCH = 4;
/** O mesmo padrão da função (MATCHES_DAILY_LIMIT). Se o segredo mudar no Supabase, defina VITE_MATCHES_DAILY_LIMIT igual. */
export const DAILY_LIMIT = Number(import.meta.env?.VITE_MATCHES_DAILY_LIMIT) || 20;

async function load(): Promise<Record<Kind, Quota> | null> {
  const { supabase } = await import('../auth/supabase');
  if (!supabase) return null;
  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session) return null;
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { data, error } = await supabase.from('match_calls').select('kind, created_at').gte('created_at', since).order('created_at').limit(DAILY_LIMIT * 4 + 20);
  if (error || !data) return null;
  const of = (kind: Kind) => quotaFrom(data.filter((r) => r.kind === kind).map((r) => r.created_at as string), Date.now(), DAILY_LIMIT);
  return { read: of('read'), names: of('names'), list: of('list'), analysis: of('analysis') };
}

/** O saldo do dia de cada tipo de chamada; null enquanto carrega, sem conta ou sem rede (aí nada é mostrado). */
export function useMatchQuota(): Record<Kind, Quota> | null {
  const [quota, setQuota] = useState<Record<Kind, Quota> | null>(null);
  const [turn, setTurn] = useState(0);
  const refresh = useCallback(() => setTurn((t) => t + 1), []);
  useEffect(() => {
    listeners.add(refresh);
    return () => {
      listeners.delete(refresh);
    };
  }, [refresh]);
  useEffect(() => {
    let gone = false;
    load().then((q) => !gone && setQuota(q), () => !gone && setQuota(null));
    return () => {
      gone = true;
    };
  }, [turn]);
  return quota;
}

/** "Restam 18 de 20 leituras hoje." e, quando acabou, a hora em que a próxima volta. */
export function quotaLine(q: Quota, what: [one: string, many: string]): string {
  if (q.left > 0) return q.left === 1 ? `Resta 1 de ${q.limit} ${what[1]} hoje.` : `Restam ${q.left} de ${q.limit} ${what[1]} hoje.`;
  const at = q.nextAt?.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `Você usou as ${q.limit} ${what[1]} das últimas 24 horas.${at ? ` A próxima ${what[0]} libera às ${at}.` : ''}`;
}

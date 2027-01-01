import { draftSpots, linksFor, strongAgainst, synergyGrade, threatGrade } from './engine';
import { quotaChanged } from './quota';
import type { DraftState, Lane, Meta, Rank } from './types';

export interface Section {
  title: string;
  /** Parágrafos; os que começam com "- " viram itens de lista. */
  lines: string[];
}

/** Por que a estratégia por IA não veio; decide o aviso mostrado junto do resumo pelos dados. */
export type Failure = 'offline' | 'not_configured' | 'limit' | 'auth' | 'error';

const picked = (list: (string | null)[]) => list.filter((x): x is string => !!x);
const KEY = 'wr-draft:strategies';
const KEEP = 12;

/** As rotas confirmadas que estão valendo neste draft, para a Estratégia usar as mesmas da tela. */
function confirmedLanes(meta: Meta, rank: Rank, draft: DraftState): Record<string, Lane> | undefined {
  const { allies, enemies } = draftSpots(meta, rank, draft);
  const sure = [...allies, ...enemies].filter(([, s]) => s.locked).map(([id, s]) => [id, s.lane] as const);
  return sure.length ? Object.fromEntries(sure) : undefined;
}

export function draftKey(meta: Meta, rank: Rank, draft: DraftState): string {
  const lanes = Object.entries(confirmedLanes(meta, rank, draft) ?? {}).map(([id, lane]) => `${id}:${lane}`).sort().join(',');
  return [meta.patch ?? '?', rank, draft.lane, draft.pick, picked(draft.allies).sort().join(','), picked(draft.enemies).sort().join(','), ...(lanes ? [lanes] : [])].join('|');
}

export function cached(key: string): string | null {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as [string, string][];
    return all.find(([k]) => k === key)?.[1] ?? null;
  } catch {
    return null;
  }
}
function remember(key: string, text: string) {
  try {
    const all = (JSON.parse(localStorage.getItem(KEY) ?? '[]') as [string, string][]).filter(([k]) => k !== key);
    localStorage.setItem(KEY, JSON.stringify([[key, text], ...all].slice(0, KEEP)));
  } catch {
    /* sem persistência */
  }
}

/** "## Título" abre uma seção; o resto são linhas dela. Funciona com o texto ainda chegando. */
export function parse(text: string): Section[] {
  const out: Section[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\*\*/g, '').trim();
    if (!line) continue;
    const head = /^#{1,3}\s+(.*)$/.exec(line);
    if (head) out.push({ title: head[1], lines: [] });
    else if (out.length) out[out.length - 1].lines.push(line);
  }
  return out;
}

export type Phase = 'early' | 'mid' | 'late';
/** 1 = baixa, 2 = média, 3 = alta. */
export type Level = 1 | 2 | 3;
const PHASE_OF: [RegExp, Phase][] = [[/níveis|começo/i, 'early'], [/meio de jogo/i, 'mid'], [/fim de jogo/i, 'late']];
const LEVEL_LINE = /^Força:\s*(alta|m[eé]dia|baixa)\.?$/i;
/** A linha "Força: …" que abre cada fase é dado para a curva, não texto do plano. */
export const isLevelLine = (line: string) => LEVEL_LINE.test(line);

/**
 * A força do campeão em cada fase, lida das linhas "Força: alta|média|baixa" do plano.
 * Só devolve a curva quando as três fases têm a linha: plano antigo ou ainda chegando não desenha curva pela metade.
 */
export function powerCurve(sections: Section[]): { phase: Phase; level: Level }[] | null {
  const out: { phase: Phase; level: Level }[] = [];
  for (const [re, phase] of PHASE_OF) {
    const word = sections.find((s) => re.test(s.title))?.lines.map((l) => LEVEL_LINE.exec(l)?.[1].toLowerCase()).find(Boolean);
    if (!word) return null;
    out.push({ phase, level: word === 'alta' ? 3 : word === 'baixa' ? 1 : 2 });
  }
  return out;
}

export class StrategyError extends Error {
  constructor(public reason: Failure) {
    super(reason);
  }
}

/**
 * Pede a estratégia ao servidor e entrega o texto conforme chega.
 * O mesmo draft volta do aparelho sem nova chamada; o servidor também guarda o que já gerou.
 */
export async function generate(meta: Meta, rank: Rank, draft: DraftState, onText: (text: string) => void, signal: AbortSignal): Promise<string> {
  const key = draftKey(meta, rank, draft);
  const local = cached(key);
  if (local) {
    onText(local);
    return local;
  }
  if (!navigator.onLine) throw new StrategyError('offline');

  const { supabase, functionsUrl, publishableKey } = await import('./auth/supabase').catch(() => {
    throw new StrategyError('offline');
  });
  if (!supabase || !functionsUrl || !publishableKey) throw new StrategyError('not_configured');
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new StrategyError('auth');

  let res: Response;
  try {
    res = await fetch(`${functionsUrl}/strategy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: publishableKey },
      body: JSON.stringify({ lane: draft.lane, rank, pick: draft.pick, allies: picked(draft.allies), enemies: picked(draft.enemies), lanes: confirmedLanes(meta, rank, draft) }),
      signal,
    });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new StrategyError('offline');
  }
  if (!res.ok || !res.body) {
    const code = await res.json().then((j) => j?.error as string, () => '');
    throw new StrategyError(code === 'not_configured' ? 'not_configured' : res.status === 429 ? 'limit' : res.status === 401 ? 'auth' : 'error');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    onText(text);
  }
  text += decoder.decode();
  // O servidor grava a linha antes de fechar a resposta: o saldo já mudou
  if (res.headers.get('x-strategy-cache') !== 'hit') quotaChanged();
  if (!parse(text).length) throw new StrategyError('error');
  remember(key, text);
  return text;
}

/** O que os dados do app já dizem sobre este draft, sem IA: serve offline e quando a IA não responde. */
export function summary(meta: Meta, rank: Rank, draft: DraftState): Section[] {
  const me = draft.pick ? meta.champions[draft.pick] : null;
  if (!me) return [];
  const allies = picked(draft.allies).map((id) => meta.champions[id]).filter(Boolean);
  const enemies = picked(draft.enemies).map((id) => meta.champions[id]).filter(Boolean);
  const out: Section[] = [];

  // Só o que vale para a rota em que você está jogando
  const weak = [...new Set(linksFor(me, draft.lane, 'counters').links.map((l) => l.id))];
  const strong = strongAgainst(meta, me.id, draft.lane);
  const spots = draftSpots(meta, rank, draft);
  const threats = enemies.filter((e) => threatGrade(me, draft.lane, e, spots.enemies.get(e.id)!.lane));
  const prey = enemies.filter((e) => threatGrade(e, spots.enemies.get(e.id)!.lane, me, draft.lane));
  const matchups = [
    ...threats.map((e) => `- ${e.name} countera ${me.name}: evite a troca longa e peça ajuda da selva.`),
    ...prey.map((e) => `- Você leva vantagem sobre ${e.name}: pressione enquanto a rota for sua.`),
  ];
  if (matchups.length) out.push({ title: 'Confrontos', lines: matchups });
  else if (enemies.length) out.push({ title: 'Confrontos', lines: ['Nenhum counter registrado entre você e os inimigos escolhidos.'] });

  const team: string[] = [];
  const friends = allies.filter((a) => a.id !== me.id && synergyGrade(me, draft.lane, a, spots.allies.get(a.id)!.lane));
  if (friends.length) team.push(`- Sinergia com ${friends.map((a) => a.name).join(' e ')}: procure jogar perto.`);
  const squad = [me, ...allies];
  if (squad.length >= 3) {
    if (!squad.some((c) => c.dmg === 'ap' || c.dmg === 'mix')) team.push('- Time todo de dano físico: o inimigo vai empilhar armadura.');
    if (!squad.some((c) => c.dmg === 'ad' || c.dmg === 'mix')) team.push('- Time todo de dano mágico: o inimigo vai empilhar resistência mágica.');
    if (!squad.some((c) => c.tags.includes('Tank'))) team.push('- Sem linha de frente: evite lutas longas de frente.');
  }
  if (team.length) out.push({ title: 'Seu time', lines: team });

  const build = me.builds.find((b) => b.lane === draft.lane) ?? me.builds[0];
  if (build) {
    const name = (slugs: string[], table: Meta['items']) => slugs.map((s) => table[s]?.name ?? s).join(', ');
    const lines = [`- Itens principais: ${name(build.core, meta.items)}.`];
    if (build.spells.length) lines.push(`- Feitiços: ${name(build.spells, meta.spells)}.`);
    const keystone = build.runes.find((r) => meta.runes[r]?.keystone) ?? build.runes[0];
    if (keystone) lines.push(`- Runa principal: ${meta.runes[keystone]?.name ?? keystone}.`);
    out.push({ title: 'Build', lines });
  }

  const beats = strong.filter((c) => !enemies.includes(c)).slice(0, 4);
  if (!enemies.length && weak.length) {
    out.unshift({ title: 'Fique de olho', lines: [`- ${me.name} sofre contra ${weak.map((id) => meta.champions[id]?.name ?? id).join(', ')}.`, ...(beats.length ? [`- Leva vantagem sobre ${beats.map((c) => c.name).join(', ')}.`] : [])] });
  }
  return out;
}

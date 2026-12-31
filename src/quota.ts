// Saldo de estratégias por IA. O servidor conta as geradas nas últimas 24 horas (função `strategy`);
// aqui a mesma conta é feita com a leitura que a pessoa tem das próprias linhas, para mostrar o saldo antes do limite.
import { useCallback, useEffect, useState } from 'react';

/** O mesmo padrão da função (STRATEGY_DAILY_LIMIT). Se o segredo mudar no Supabase, defina VITE_STRATEGY_DAILY_LIMIT igual. */
export const DAILY_LIMIT = Number(import.meta.env?.VITE_STRATEGY_DAILY_LIMIT) || 30;
const WINDOW = 86_400_000;

export interface Quota {
  used: number;
  limit: number;
  left: number;
  /** Quando a geração mais antiga da janela deixa de contar; null se nada foi gerado. */
  nextAt: Date | null;
}

/** `times`: quando cada estratégia foi gerada (ISO). Só contam as das últimas 24 horas. */
export function quotaFrom(times: string[], now: number, limit = DAILY_LIMIT): Quota {
  const inside = times.map((t) => Date.parse(t)).filter((t) => Number.isFinite(t) && t > now - WINDOW && t <= now).sort((a, b) => a - b);
  return { used: inside.length, limit, left: Math.max(0, limit - inside.length), nextAt: inside.length ? new Date(inside[0] + WINDOW) : null };
}

/** "Restam 27 de 30 estratégias hoje." e, quando acabou, a hora em que a próxima volta. "Hoje" é a janela de 24 horas do servidor. */
export function quotaText(q: Quota): string {
  if (q.left > 0) return q.left === 1 ? `Resta 1 de ${q.limit} estratégias hoje.` : `Restam ${q.left} de ${q.limit} estratégias hoje.`;
  const at = q.nextAt?.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `Você usou as ${q.limit} estratégias das últimas 24 horas.${at ? ` A próxima libera às ${at}.` : ''}`;
}

const listeners = new Set<() => void>();
/** Uma estratégia nova foi gerada: quem mostra o saldo busca de novo. */
export const quotaChanged = () => listeners.forEach((f) => f());

async function load(): Promise<Quota | null> {
  const { supabase } = await import('./auth/supabase');
  if (!supabase) return null;
  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session) return null;
  const since = new Date(Date.now() - WINDOW).toISOString();
  const { data, error } = await supabase.from('strategies').select('created_at').gte('created_at', since).order('created_at').limit(DAILY_LIMIT + 20);
  if (error || !data) return null;
  return quotaFrom(data.map((r) => r.created_at as string), Date.now());
}

/**
 * O saldo da conta logada; null enquanto carrega, sem conta, sem rede ou sem a IA configurada (aí nada é mostrado).
 * Busca de novo sozinho depois de cada geração.
 */
export function useQuota(): Quota | null {
  const [quota, setQuota] = useState<Quota | null>(null);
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

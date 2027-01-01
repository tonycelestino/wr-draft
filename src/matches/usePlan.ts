// De onde vem o plano de uma partida: as Estratégias que o servidor já guarda e, neste aparelho, a ligação que o jogador
// fez ao importar a partida a partir do draft.
import { useEffect, useState } from 'react';
import { planOf, tidyDraft, tidyPlan, type PlayedDraft, type SavedPlan } from './plan';
import type { Match } from './stats';

const key = (uid: string) => `wr-draft:links:${uid}`;
const KEEP = 100;

function links(uid: string): [string, unknown][] {
  try {
    const raw = JSON.parse(localStorage.getItem(key(uid)) ?? '[]');
    return Array.isArray(raw) ? raw.filter((r) => Array.isArray(r) && typeof r[0] === 'string') : [];
  } catch {
    return [];
  }
}
/** A partida saiu deste draft. Fica só neste aparelho; nos outros, o app acha o plano pelos campeões. */
export function linkMatch(uid: string, match: string, draft: PlayedDraft) {
  try {
    localStorage.setItem(key(uid), JSON.stringify([[match, draft], ...links(uid).filter(([id]) => id !== match)].slice(0, KEEP)));
  } catch {
    /* sem persistência */
  }
}

/** undefined enquanto busca; null quando nenhum plano é desta partida; 'offline' quando não deu para buscar. */
export type PlanState = SavedPlan | null | undefined | 'offline';

export function usePlan(uid: string | null, match: Match): PlanState {
  const [state, setState] = useState<PlanState>(undefined);
  const { id, champion, data, result, createdAt } = match;
  useEffect(() => {
    if (!uid || !champion || !data) return setState(null);
    let gone = false;
    setState(undefined);
    (async () => {
      const { supabase } = await import('../auth/supabase');
      if (!supabase) throw new Error('sem servidor');
      const { data: rows, error } = await supabase.from('strategies').select('draft, content, created_at')
        .eq('user_id', uid).eq('draft->>pick', champion).lt('created_at', createdAt).order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      const plans = (rows as unknown[]).map(tidyPlan).filter((p): p is SavedPlan => !!p);
      const link = tidyDraft(links(uid).find(([m]) => m === id)?.[1]);
      if (!gone) setState(planOf(match, plans, link));
    })().catch(() => !gone && setState('offline'));
    return () => {
      gone = true;
    };
    // `match` muda de identidade quando a leitura chega; o plano só depende destes campos
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, id, champion, data, result, createdAt]);
  return state;
}

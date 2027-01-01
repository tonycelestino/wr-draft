// O plano de uma partida sai das Estratégias que o servidor já guarda.
import { useEffect, useState } from 'react';
import { planOf, tidyPlan, type SavedPlan } from './plan';
import type { Match } from './stats';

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
      if (!gone) setState(planOf(match, plans));
    })().catch(() => !gone && setState('offline'));
    return () => {
      gone = true;
    };
    // `match` muda de identidade quando a leitura chega; o plano só depende destes campos
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, id, champion, data, result, createdAt]);
  return state;
}

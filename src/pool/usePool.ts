import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_POOL, type Lane, type Pool } from '../types';

// A biblioteca do Supabase vem num arquivo à parte (a mesma do login).
const client = () => import('../auth/supabase').then((m) => m.supabase);

const LANES: Lane[] = ['top', 'jungle', 'mid', 'adc', 'support'];
const key = (uid: string) => `wr-draft:pool:${uid}`;

interface Stored {
  pool: Pool;
  /** Há mudanças neste aparelho que ainda não chegaram ao servidor. */
  dirty: boolean;
}

/** Só rotas conhecidas, sem repetição, no máximo MAX_POOL por rota; rota vazia some. */
export function tidy(input: unknown): Pool {
  const out: Pool = {};
  if (!input || typeof input !== 'object') return out;
  for (const lane of LANES) {
    const list = (input as Record<string, unknown>)[lane];
    if (!Array.isArray(list)) continue;
    const ids = [...new Set(list.filter((x): x is string => typeof x === 'string' && !!x))].slice(0, MAX_POOL);
    if (ids.length) out[lane] = ids;
  }
  return out;
}

function read(uid: string): Stored | null {
  try {
    const raw = JSON.parse(localStorage.getItem(key(uid)) ?? 'null');
    return raw ? { pool: tidy(raw.pool), dirty: !!raw.dirty } : null;
  } catch {
    return null;
  }
}
function write(uid: string, stored: Stored) {
  try {
    localStorage.setItem(key(uid), JSON.stringify(stored));
  } catch {
    /* sem persistência */
  }
}

async function pull(uid: string): Promise<Pool> {
  const supabase = await client();
  if (!supabase) throw new Error('sem servidor');
  const { data, error } = await supabase.from('lane_pools').select('lane, champions').eq('user_id', uid);
  if (error) throw error;
  return tidy(Object.fromEntries((data ?? []).map((r) => [r.lane, r.champions])));
}

async function push(uid: string, pool: Pool): Promise<void> {
  const supabase = await client();
  if (!supabase) throw new Error('sem servidor');
  const lanes = Object.keys(pool) as Lane[];
  if (lanes.length) {
    const rows = lanes.map((lane) => ({ user_id: uid, lane, champions: pool[lane]!, updated_at: new Date().toISOString() }));
    const { error } = await supabase.from('lane_pools').upsert(rows, { onConflict: 'user_id,lane' });
    if (error) throw error;
  }
  let gone = supabase.from('lane_pools').delete().eq('user_id', uid);
  if (lanes.length) gone = gone.not('lane', 'in', `(${lanes.join(',')})`);
  const { error } = await gone;
  if (error) throw error;
}

export interface PoolStore {
  /** loading: ainda não se sabe; ready: pool conhecido; offline: não deu para buscar e o aparelho não tem cópia. */
  status: 'loading' | 'ready' | 'offline';
  pool: Pool;
  /** O servidor tem a mesma coisa que este aparelho. */
  synced: boolean;
  /** Grava neste aparelho na hora e tenta o servidor; devolve se o servidor recebeu. */
  save: (pool: Pool) => Promise<boolean>;
  retry: () => void;
}

/**
 * Favoritos do usuário. O aparelho guarda uma cópia para abrir na hora e funcionar offline;
 * o servidor é a fonte entre aparelhos. Mudança feita offline sobe na abertura seguinte.
 */
export function usePool(uid: string | null): PoolStore {
  // A cópia do aparelho já vale no primeiro quadro: quem volta ao app não vê tela de espera
  const [state, setState] = useState<{ status: PoolStore['status']; pool: Pool; synced: boolean }>(() => {
    const local = uid ? read(uid) : null;
    return local ? { status: 'ready', pool: local.pool, synced: !local.dirty } : { status: uid ? 'loading' : 'ready', pool: {}, synced: false };
  });
  const [attempt, setAttempt] = useState(0);
  const current = useRef(uid);
  current.current = uid;

  useEffect(() => {
    if (!uid) {
      setState({ status: 'ready', pool: {}, synced: false });
      return;
    }
    const local = read(uid);
    setState(local ? { status: 'ready', pool: local.pool, synced: !local.dirty } : { status: 'loading', pool: {}, synced: false });
    let gone = false;
    const sync = local?.dirty ? push(uid, local.pool).then(() => local.pool) : pull(uid);
    sync.then(
      (pool) => {
        if (gone) return;
        write(uid, { pool, dirty: false });
        setState({ status: 'ready', pool, synced: true });
      },
      () => {
        if (gone) return;
        setState((s) => (local ? s : { status: 'offline', pool: {}, synced: false }));
      },
    );
    return () => {
      gone = true;
    };
  }, [uid, attempt]);

  const save = useCallback(
    async (next: Pool) => {
      if (!uid) return false;
      const pool = tidy(next);
      write(uid, { pool, dirty: true });
      setState({ status: 'ready', pool, synced: false });
      try {
        await push(uid, pool);
      } catch {
        return false;
      }
      write(uid, { pool, dirty: false });
      if (current.current === uid) setState((s) => (s.pool === pool ? { ...s, synced: true } : s));
      return true;
    },
    [uid],
  );

  return { ...state, save, retry: useCallback(() => setAttempt((n) => n + 1), []) };
}

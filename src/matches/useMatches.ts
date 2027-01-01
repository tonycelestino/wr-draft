import { useCallback, useEffect, useRef, useState } from 'react';
import { byRecent, merge, tidyMatch, toRow, type Match, type Merge, type MetaLite } from './stats';

// A biblioteca do Supabase vem num arquivo à parte (a mesma do login).
const client = () => import('../auth/supabase').then((m) => m.supabase);

const key = (uid: string) => `wr-draft:matches:${uid}`;
const BASE = 'id, fingerprint, source, played_at, result, lane, champion, kills, deaths, assists, gold, badge, data, analysis, created_at';
const COLUMNS = `${BASE}, reading, report`;
/** O arquivo guarda as partidas mais recentes; o retrospecto é sobre elas. */
const KEEP = 500;

const tidy = (rows: unknown, meta: MetaLite): Match[] =>
  byRecent((Array.isArray(rows) ? rows : []).map((r) => tidyMatch(r, meta)).filter((m): m is Match => !!m));

function read(uid: string, meta: MetaLite): Match[] | null {
  try {
    const raw = JSON.parse(localStorage.getItem(key(uid)) ?? 'null');
    return raw ? tidy(raw, meta) : null;
  } catch {
    return null;
  }
}
// A cópia do aparelho usa as mesmas colunas do servidor: um leitor só serve para os dois
const stored = (m: Match) => ({ ...toRow(m, ''), user_id: undefined, analysis: m.analysis, reading: m.reading, report: m.report, created_at: m.createdAt });
function write(uid: string, matches: Match[]) {
  try {
    localStorage.setItem(key(uid), JSON.stringify(matches.map(stored)));
  } catch {
    /* sem persistência */
  }
}

async function pull(uid: string, meta: MetaLite): Promise<Match[]> {
  const supabase = await client();
  if (!supabase) throw new Error('sem servidor');
  const rows = (columns: string) => supabase.from('matches').select(columns).eq('user_id', uid).order('created_at', { ascending: false }).limit(KEEP);
  let { data, error } = await rows(COLUMNS);
  // 42703: o servidor ainda não tem as colunas da leitura nova. A Central abre com o que ele tem.
  if (error?.code === '42703') ({ data, error } = await rows(BASE));
  if (error) throw error;
  return tidy(data, meta);
}

export interface MatchStore {
  /** loading: ainda não se sabe; ready: arquivo conhecido; offline: não deu para buscar e o aparelho não tem cópia. */
  status: 'loading' | 'ready' | 'offline';
  matches: Match[];
  /** O que entraria no arquivo se estas partidas fossem salvas agora. */
  preview: (incoming: Match[]) => Merge;
  /** Salva no servidor as partidas novas e completa as que já existiam. Rejeita se o servidor não recebeu. */
  add: (incoming: Match[]) => Promise<Merge>;
  /** Corrige uma partida do arquivo (um campeão trocado, por exemplo). Rejeita se o servidor não recebeu. */
  update: (match: Match) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** A leitura chegou: a função já gravou no servidor, aqui só entra na tela e na cópia do aparelho. */
  setAnalysis: (id: string, read: Pick<Match, 'analysis' | 'reading' | 'report'>) => void;
  retry: () => void;
}

/**
 * O arquivo de partidas do usuário. O servidor é a fonte; o aparelho guarda uma cópia para abrir na hora e ler offline.
 * Importar e apagar precisam de rede: uma partida só aparece no arquivo depois que o servidor a recebeu.
 */
export function useMatches(uid: string | null, meta: MetaLite): MatchStore {
  const [state, setState] = useState<{ status: MatchStore['status']; matches: Match[] }>(() => {
    const local = uid ? read(uid, meta) : null;
    return local ? { status: 'ready', matches: local } : { status: uid ? 'loading' : 'ready', matches: [] };
  });
  const [attempt, setAttempt] = useState(0);
  const metaRef = useRef(meta);
  metaRef.current = meta;
  const list = useRef(state.matches);
  list.current = state.matches;

  const put = useCallback(
    (matches: Match[]) => {
      if (uid) write(uid, matches);
      setState({ status: 'ready', matches });
    },
    [uid],
  );

  useEffect(() => {
    if (!uid) {
      setState({ status: 'ready', matches: [] });
      return;
    }
    const local = read(uid, metaRef.current);
    setState(local ? { status: 'ready', matches: local } : { status: 'loading', matches: [] });
    let gone = false;
    pull(uid, metaRef.current).then(
      (matches) => !gone && put(matches),
      () => !gone && setState((s) => (local ? s : { status: 'offline', matches: [] })),
    );
    return () => {
      gone = true;
    };
  }, [uid, attempt, put]);

  const preview = useCallback((incoming: Match[]) => merge(list.current, incoming), []);

  const add = useCallback(
    async (incoming: Match[]) => {
      const supabase = await client();
      if (!uid || !supabase) throw new Error('sem servidor');
      // Outro aparelho pode ter importado nesse meio tempo: a junção é feita com o que o servidor tem agora
      const current = await pull(uid, metaRef.current).catch(() => list.current);
      const plan = merge(current, incoming);
      if (plan.add.length) {
        const { error } = await supabase.from('matches').upsert(plan.add.map((m) => toRow(m, uid)), { onConflict: 'user_id,fingerprint', ignoreDuplicates: true });
        if (error) throw error;
      }
      for (const m of plan.update) {
        const { id, user_id, ...changes } = toRow(m, uid);
        const { error } = await supabase.from('matches').update(changes).eq('id', id).eq('user_id', user_id);
        if (error) throw error;
      }
      put(await pull(uid, metaRef.current));
      return plan;
    },
    [uid, put],
  );

  const update = useCallback(
    async (match: Match) => {
      const supabase = await client();
      if (!uid || !supabase) throw new Error('sem servidor');
      const { id, user_id, ...changes } = toRow(match, uid);
      const { error } = await supabase.from('matches').update(changes).eq('id', id).eq('user_id', user_id);
      if (error) throw error;
      put(list.current.map((m) => (m.id === id ? match : m)));
    },
    [uid, put],
  );

  const remove = useCallback(
    async (id: string) => {
      const supabase = await client();
      if (!uid || !supabase) throw new Error('sem servidor');
      const { error } = await supabase.from('matches').delete().eq('id', id).eq('user_id', uid);
      if (error) throw error;
      put(list.current.filter((m) => m.id !== id));
    },
    [uid, put],
  );

  const setAnalysis = useCallback(
    (id: string, read: Pick<Match, 'analysis' | 'reading' | 'report'>) => put(list.current.map((m) => (m.id === id ? { ...m, ...read } : m))),
    [put],
  );

  return { ...state, preview, add, update, remove, setAnalysis, retry: useCallback(() => setAttempt((n) => n + 1), []) };
}

// Onde as previsões moram: no aparelho, na hora, e no servidor, para valer em todos. Sem servidor (offline, ou a tabela
// ainda não criada), a cópia do aparelho basta e o envio fica para a próxima vez.
import { useEffect, useState } from 'react';
import { draftScore, type MyRecord } from './engine';
import { keep, recordOf, tidyForecast, toForecast, toRow, type Forecast } from './forecast';
import type { DraftState, Meta, Rank } from './types';

const client = () => import('./auth/supabase').then((m) => m.supabase);
const KEEP = 500;
const PUSH_AFTER = 4000;

interface Stored {
  list: Forecast[];
  /** Ids que o servidor ainda não recebeu. */
  dirty: string[];
}
const key = (uid: string) => `wr-draft:forecasts:${uid}`;
function read(uid: string): Stored {
  try {
    const raw = JSON.parse(localStorage.getItem(key(uid)) ?? 'null') as { list?: unknown[]; dirty?: unknown[] } | null;
    return {
      list: (raw?.list ?? []).map(tidyForecast).filter((f): f is Forecast => !!f),
      dirty: (raw?.dirty ?? []).filter((x): x is string => typeof x === 'string'),
    };
  } catch {
    return { list: [], dirty: [] };
  }
}
function write(uid: string, s: Stored) {
  try {
    localStorage.setItem(key(uid), JSON.stringify({ ...s, list: s.list.slice(0, KEEP) }));
  } catch {
    /* sem persistência */
  }
}

async function push(uid: string): Promise<void> {
  const { list, dirty } = read(uid);
  const rows = list.filter((f) => dirty.includes(f.id));
  if (!rows.length) return;
  const supabase = await client();
  if (!supabase) return;
  const { error } = await supabase.from('draft_forecasts').upsert(rows.map((f) => toRow(f, uid)), { onConflict: 'id' });
  if (error) return;
  // O que mudou enquanto o envio corria continua na fila
  const now = read(uid);
  const sent = new Set(rows.filter((f) => JSON.stringify(now.list.find((x) => x.id === f.id)) === JSON.stringify(f)).map((f) => f.id));
  write(uid, { ...now, dirty: now.dirty.filter((id) => !sent.has(id)) });
}

/** Guarda a previsão do draft conforme ele é preenchido. Espera o histórico chegar, porque ele entra na barra. */
export function useKeepForecast(uid: string | null, meta: Meta | null, rank: Rank, draft: DraftState, record: MyRecord | null) {
  useEffect(() => {
    if (!uid || !meta || !record) return;
    const next = toForecast(meta, rank, draft, draftScore(meta, rank, draft, record), crypto.randomUUID(), new Date().toISOString());
    const stored = next && read(uid);
    const kept = stored && keep(stored.list, next);
    if (!kept) return;
    write(uid, { list: kept.list, dirty: [...new Set([...stored.dirty, kept.saved.id])] });
    const t = setTimeout(() => void push(uid).catch(() => undefined), PUSH_AFTER);
    return () => clearTimeout(t);
  }, [uid, meta, rank, draft, record]);
}

/** As previsões guardadas, da mais nova para a mais velha: a cópia do aparelho na hora, e depois junto com a do servidor. */
export function useForecasts(uid: string | null): Forecast[] {
  const [list, setList] = useState<Forecast[]>(() => (uid ? read(uid).list : []));
  useEffect(() => {
    if (!uid) return setList([]);
    setList(read(uid).list);
    let gone = false;
    (async () => {
      await push(uid);
      const supabase = await client();
      if (!supabase) return;
      const { data, error } = await supabase.from('draft_forecasts').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(KEEP);
      if (error || gone) return;
      const now = read(uid);
      const local = now.list.filter((f) => now.dirty.includes(f.id));
      const remote = (data as unknown[]).map(tidyForecast).filter((f): f is Forecast => !!f && !now.dirty.includes(f.id));
      const all = [...local, ...remote].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      write(uid, { ...now, list: all });
      setList(all);
    })().catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [uid]);
  return list;
}

/** Quantas partidas você tem com cada campeão, para a barra. null enquanto não se sabe. `turn` muda quando vale buscar de novo. */
export function useMyRecord(uid: string | null, turn: unknown): MyRecord | null {
  const [record, setRecord] = useState<MyRecord | null>(null);
  useEffect(() => {
    if (!uid) return setRecord({});
    let gone = false;
    const local = (): MyRecord => {
      try {
        const rows = JSON.parse(localStorage.getItem(`wr-draft:matches:${uid}`) ?? '[]');
        return recordOf(Array.isArray(rows) ? rows : []);
      } catch {
        return {};
      }
    };
    const set = (next: MyRecord) => !gone && setRecord((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    (async () => {
      const supabase = await client();
      if (!supabase) throw new Error('sem servidor');
      const { data, error } = await supabase.from('matches').select('champion, result').eq('user_id', uid).order('created_at', { ascending: false }).limit(KEEP);
      if (error) throw error;
      set(recordOf(data));
    })().catch(() => set(local()));
    return () => {
      gone = true;
    };
  }, [uid, turn]);
  return record;
}

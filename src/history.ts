// O histórico diário (public/data/history). O desktop traz 30 dias ao abrir; o celular traz 14,
// e só quando a ficha de um campeão pede a tendência.
import { useEffect, useState } from 'react';
import { DATA_BASE } from './data';
import { weekBase, type Snapshot } from './shift';
import type { Lane, Rank } from './types';

/** Um dia do histórico: por elo e rota, [vitória, pick, ban, posição oficial?] de cada campeão. */
export type Day = Snapshot;
export interface Point {
  date: string;
  wr: number;
  pr: number;
  br: number;
}

const loading = new Map<number, Promise<Day[]>>();

async function load(keep: number): Promise<Day[]> {
  const index = (await (await fetch(`${DATA_BASE}history/index.json`, { cache: 'no-cache' })).json()) as { dates?: string[] };
  const dates = [...(index.dates ?? [])].sort().slice(-keep);
  const days = await Promise.all(dates.map((d) => fetch(`${DATA_BASE}history/${d}.json`).then((r) => (r.ok ? (r.json() as Promise<Day>) : null), () => null)));
  return days.filter((d): d is Day => !!d?.ranks);
}

/**
 * Os últimos `keep` dias guardados, do mais antigo para o mais novo.
 * null enquanto carrega; lista vazia quando não deu para buscar ou ainda não há histórico.
 */
export function useHistoryDays(keep = 30): Day[] | null {
  const [days, setDays] = useState<Day[] | null>(null);
  useEffect(() => {
    let gone = false;
    let job = loading.get(keep);
    if (!job) loading.set(keep, (job = load(keep)));
    job.then(
      (d) => !gone && setDays(d),
      () => {
        loading.delete(keep);
        if (!gone) setDays([]);
      },
    );
    return () => {
      gone = true;
    };
  }, [keep]);
  return days;
}

const NONE: Day[] = [];
/** Como useHistoryDays, mas sem distinguir "carregando" de "vazio". */
export const useHistory = (keep = 30): Day[] => useHistoryDays(keep) ?? NONE;

/** A sequência de um campeão numa rota e elo; dias sem o campeão ficam de fora. */
export function series(days: Day[], rank: Rank, lane: Lane, id: string): Point[] {
  const out: Point[] = [];
  for (const day of days) {
    const row = day.ranks[rank]?.[lane]?.[id];
    if (row) out.push({ date: day.date, wr: row[0], pr: row[1], br: row[2] });
  }
  return out;
}

/** O dia guardado mais perto de uma semana antes de `today`, se o histórico já chega lá. */
export function weekOf(days: Day[], today: string): Day | null {
  const date = weekBase(days.map((d) => d.date), today);
  return days.find((d) => d.date === date) ?? null;
}

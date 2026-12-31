// O histórico diário (public/data/history), que o celular não baixa: no desktop sobra banda e memória
// para trazer os últimos dias e desenhar a tendência de cada campeão.
import { useEffect, useState } from 'react';
import { DATA_BASE } from '../data';
import { weekBase, type Snapshot } from '../shift';
import type { Lane, Rank } from '../types';

/** Um dia do histórico: por elo e rota, [vitória, pick, ban, posição oficial?] de cada campeão. */
export type Day = Snapshot;
export interface Point {
  date: string;
  wr: number;
  pr: number;
  br: number;
}

const DAYS = 30;
let loading: Promise<Day[]> | null = null;

async function load(): Promise<Day[]> {
  const index = (await (await fetch(`${DATA_BASE}history/index.json`, { cache: 'no-cache' })).json()) as { dates?: string[] };
  const dates = [...(index.dates ?? [])].sort().slice(-DAYS);
  const days = await Promise.all(dates.map((d) => fetch(`${DATA_BASE}history/${d}.json`).then((r) => (r.ok ? (r.json() as Promise<Day>) : null), () => null)));
  return days.filter((d): d is Day => !!d?.ranks);
}

/** Os últimos dias guardados, do mais antigo para o mais novo. Vazio enquanto carrega ou se não deu para buscar. */
export function useHistory(): Day[] {
  const [days, setDays] = useState<Day[]>([]);
  useEffect(() => {
    let gone = false;
    loading ??= load();
    loading.then(
      (d) => !gone && setDays(d),
      () => {
        loading = null;
      },
    );
    return () => {
      gone = true;
    };
  }, []);
  return days;
}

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

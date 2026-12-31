// O que mudou no meta: quem subiu, quem caiu e quem apareceu em uma rota, de um dia para outro.
import type { Champion, Lane, Meta, Rank, Stat } from './types';

/** Um dia guardado pelo sync em data/history: por elo e rota, [vitória, pick, ban, posição?] de cada campeão. */
export interface Snapshot {
  date: string;
  ranks: Partial<Record<string, Partial<Record<Lane, Record<string, number[]>>>>>;
}

export interface Mover {
  champ: Champion;
  lane: Lane;
  stat: Stat;
  /** Variação da taxa de vitória, em pontos percentuais. Zero para quem é novo na rota. */
  dwr: number;
}

export interface Shift {
  /** Data com que a comparação foi feita. */
  from: string;
  up: Mover[];
  down: Mover[];
  /** Tem estatística na rota hoje e não tinha na data de comparação. */
  fresh: Mover[];
}

/** Abaixo disso de pick, a taxa de vitória balança demais para dizer que algo mudou. */
export const MIN_PICK = 1;
const LANES: Lane[] = ['top', 'jungle', 'mid', 'adc', 'support'];
const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Compara o meta de hoje com `base` (um dia do histórico). Sem `base`, usa a variação que o sync já gravou
 * em cada estatística (desde `meta.deltaFrom`). Devolve null quando não há com o que comparar.
 */
export function metaShift(meta: Meta, rank: Rank, base?: Snapshot | null, limit = 5): Shift | null {
  const from = base?.date ?? meta.deltaFrom;
  if (!from) return null;
  const moved: Mover[] = [];
  const fresh: Mover[] = [];
  for (const champ of Object.values(meta.champions)) {
    for (const lane of LANES) {
      const stat = champ.stats[lane]?.[rank];
      if (!stat) continue;
      const before = base ? base.ranks[rank]?.[lane]?.[champ.id]?.[0] : stat.d ? stat.wr - stat.d[0] : undefined;
      if (before === undefined) fresh.push({ champ, lane, stat, dwr: 0 });
      else if (stat.pr >= MIN_PICK) moved.push({ champ, lane, stat, dwr: round(stat.wr - before) });
    }
  }
  const by = (dir: 1 | -1) => moved.filter((m) => m.dwr * dir > 0).sort((a, b) => (b.dwr - a.dwr) * dir || b.stat.pr - a.stat.pr).slice(0, limit);
  return { from, up: by(1), down: by(-1), fresh: fresh.sort((a, b) => b.stat.pr - a.stat.pr).slice(0, limit) };
}

const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/**
 * O dia do histórico mais próximo de uma semana atrás, entre 5 e 9 dias antes de `today`.
 * Fora dessa janela não há "semana" para mostrar: dia ausente não é interpolado.
 */
export function weekBase(dates: string[], today: string): string | null {
  const near = dates
    .map((date) => ({ date, gap: day(today) - day(date) }))
    .filter((d) => d.gap >= 5 && d.gap <= 9)
    .sort((a, b) => Math.abs(a.gap - 7) - Math.abs(b.gap - 7) || b.gap - a.gap);
  return near[0]?.date ?? null;
}

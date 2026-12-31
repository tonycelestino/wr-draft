// Geometria do gráfico de tendência. A posição no eixo X é o dia do calendário, não a ordem dos pontos:
// um dia sem dado deixa um vão, e a linha não atravessa o vão.

export interface TrendPoint {
  /** AAAA-MM-DD */
  date: string;
  value: number;
}
export interface TrendDot extends TrendPoint {
  x: number;
  y: number;
}
export interface TrendLayout {
  dots: TrendDot[];
  /** Os pontos agrupados em sequências de dias seguidos. */
  runs: TrendDot[][];
  /** Um caminho por sequência de dois dias ou mais; um dia isolado não tem linha, só o ponto. */
  lines: string[];
  /** Dias do calendário sem dado entre o primeiro e o último ponto. */
  missing: number;
  min: number;
  max: number;
}

const DAY = 86_400_000;
/** O dia como número inteiro, sem depender do fuso do aparelho. */
export const dayNumber = (date: string) => Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / DAY);

export function trendLayout(points: TrendPoint[], width: number, height: number, pad = 6): TrendLayout {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  if (!sorted.length) return { dots: [], runs: [], lines: [], missing: 0, min: 0, max: 0 };
  const days = sorted.map((p) => dayNumber(p.date));
  const first = days[0];
  const span = days[days.length - 1] - first;
  const values = sorted.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (day: number) => (span ? pad + ((day - first) / span) * (width - pad * 2) : width / 2);
  const y = (v: number) => (max === min ? height / 2 : height - pad - ((v - min) / (max - min)) * (height - pad * 2));
  const dots = sorted.map((p, i) => ({ ...p, x: x(days[i]), y: y(p.value) }));

  const runs: TrendDot[][] = [];
  dots.forEach((d, i) => {
    if (i && days[i] - days[i - 1] === 1) runs[runs.length - 1].push(d);
    else runs.push([d]);
  });
  const lines = runs.filter((r) => r.length > 1).map(pathOf);

  return { dots, runs, lines, missing: span + 1 - new Set(days).size, min, max };
}

export const pathOf = (run: TrendDot[]) => run.map((d, i) => `${i ? 'L' : 'M'}${d.x.toFixed(1)} ${d.y.toFixed(1)}`).join(' ');

/** O ponto mais perto de uma posição X (toque ou mouse). */
export function nearest(dots: TrendDot[], x: number): number {
  let best = 0;
  dots.forEach((d, i) => {
    if (Math.abs(d.x - x) < Math.abs(dots[best].x - x)) best = i;
  });
  return best;
}

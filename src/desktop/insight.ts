// Leituras do meta e do draft que só o desktop mostra. Tudo aqui é conta pura sobre o meta.json:
// nada de rede, nada de tela.
import { standings, type Standing } from '../data';
import type { Champion, DraftState, Lane, Meta, Rank } from '../types';

export const LANE_IDS: Lane[] = ['top', 'jungle', 'mid', 'adc', 'support'];

const picked = (list: (string | null)[]) => list.filter((x): x is string => !!x);

// ---------- Pulso do meta ----------
export interface Mover {
  champ: Champion;
  lane: Lane;
  wr: number;
  /** Variação da taxa de vitória, em pontos percentuais. */
  delta: number;
}

/** Abaixo disto de escolha o campeão oscila demais de um dia para o outro para a variação dizer algo. */
export const MOVER_MIN_PICK = 1;

/** Quem mais subiu e quem mais caiu em taxa de vitória desde o dia anterior, no elo (e na rota, se informada). */
export function movers(meta: Meta, rank: Rank, count = 5, only?: Lane): { up: Mover[]; down: Mover[] } {
  if (!meta.deltaFrom) return { up: [], down: [] };
  const rows: Mover[] = [];
  for (const champ of Object.values(meta.champions)) {
    for (const lane of LANE_IDS) {
      if (only && lane !== only) continue;
      const stat = champ.stats[lane]?.[rank];
      if (!stat?.d || stat.pr < MOVER_MIN_PICK) continue;
      rows.push({ champ, lane, wr: stat.wr, delta: stat.d[0] });
    }
  }
  const up = rows.filter((r) => r.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, count);
  const down = rows.filter((r) => r.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, count);
  return { up, down };
}

export interface Ranked {
  champ: Champion;
  lane: Lane;
  standing: Standing;
}

/** Os mais fortes de uma rota no elo, do melhor para o pior. */
export function topOf(meta: Meta, lane: Lane, rank: Rank, count = 4): Ranked[] {
  return [...standings(meta, lane, rank)]
    .map(([id, standing]) => ({ champ: meta.champions[id], lane, standing }))
    .filter((r) => r.champ)
    .sort((a, b) => b.standing.power - a.standing.power)
    .slice(0, count);
}

/** Os mais banidos do elo. Cada campeão entra uma vez, pela rota em que é mais forte. */
export function mostBanned(meta: Meta, rank: Rank, count = 6): Ranked[] {
  const best = new Map<string, Ranked>();
  for (const lane of LANE_IDS) {
    for (const [id, standing] of standings(meta, lane, rank)) {
      const champ = meta.champions[id];
      const prev = best.get(id);
      if (champ && (!prev || standing.power > prev.standing.power)) best.set(id, { champ, lane, standing });
    }
  }
  return [...best.values()].sort((a, b) => b.standing.stat.br - a.standing.stat.br).slice(0, count);
}

// ---------- Leitura do draft ----------
export type Verdict = 'wins' | 'loses' | 'even';

/** Como `c` se sai contra `enemy`, pelas listas de counters. Se cada um aparece na lista do outro, fica empatado. */
export function versus(c: Champion, enemy: Champion): Verdict {
  const wins = enemy.counters.includes(c.id);
  const loses = c.counters.includes(enemy.id);
  return wins === loses ? 'even' : wins ? 'wins' : 'loses';
}

export const synergy = (a: Champion, b: Champion) => a.synergies.includes(b.id) || b.synergies.includes(a.id);

export interface Edge {
  ally: Champion;
  enemy: Champion;
  /** true: o aliado countera o inimigo. false: o inimigo countera o aliado. */
  won: boolean;
}

export interface Balance {
  edges: Edge[];
  /** Counters a favor do seu time e contra ele. */
  ally: number;
  enemy: number;
  /** De -1 (tudo contra) a 1 (tudo a favor). Poucos counters pesam pouco. */
  lean: number;
}

/**
 * A balança do draft: quantos counters registrados existem entre os dois times, para cada lado.
 * Não é previsão de vitória; é só a contagem das listas de counters entre os picks já feitos.
 */
export function balance(meta: Meta, draft: DraftState): Balance {
  const team = picked([draft.pick, ...draft.allies]).map((id) => meta.champions[id]).filter(Boolean);
  const foes = picked(draft.enemies).map((id) => meta.champions[id]).filter(Boolean);
  const edges: Edge[] = [];
  for (const ally of team) {
    for (const enemy of foes) {
      const v = versus(ally, enemy);
      if (v !== 'even') edges.push({ ally, enemy, won: v === 'wins' });
    }
  }
  const ally = edges.filter((e) => e.won).length;
  const enemy = edges.length - ally;
  return { edges, ally, enemy, lean: Math.max(-1, Math.min(1, (ally - enemy) / Math.max(4, edges.length))) };
}

export interface Bond {
  a: Champion;
  b: Champion;
}

/** As duplas com sinergia registrada dentro de um mesmo time. */
export function bonds(champs: Champion[]): Bond[] {
  const out: Bond[] = [];
  for (let i = 0; i < champs.length; i++) {
    for (let j = i + 1; j < champs.length; j++) {
      if (synergy(champs[i], champs[j])) out.push({ a: champs[i], b: champs[j] });
    }
  }
  return out;
}

export interface Profile {
  count: number;
  /** Parte do dano que é físico, de 0 a 1 (campeão de dano misto conta metade para cada lado). */
  physical: number;
  frontline: number;
}

/** Perfil de um time: quanto do dano é físico e quantos seguram a linha de frente. */
export function profile(champs: Champion[]): Profile {
  const count = champs.length;
  const physical = champs.reduce((s, c) => s + (c.dmg === 'ad' ? 1 : c.dmg === 'mix' ? 0.5 : 0), 0);
  return { count, physical: count ? physical / count : 0.5, frontline: champs.filter((c) => c.tags.includes('Tank')).length };
}

/** O que o perfil de dano do inimigo pede de você em item defensivo. */
export function defenseHint(p: Profile): string | null {
  if (p.count < 3) return null;
  if (p.physical >= 0.75) return 'Quase tudo físico: armadura rende mais';
  if (p.physical <= 0.25) return 'Quase tudo mágico: resistência mágica rende mais';
  return null;
}

// ---------- Mapa do meta ----------
export interface Axis {
  min: number;
  max: number;
  ticks: number[];
}

/** Posição de 0 a 1 dentro do eixo. */
export const along = (axis: Axis, v: number, scale: (n: number) => number = (n) => n) =>
  (scale(v) - scale(axis.min)) / (scale(axis.max) - scale(axis.min) || 1);

/** Eixo de taxa de vitória: inteiros que cobrem os dados com folga, marcados de 2 em 2 (ou de 1 em 1, se couber). */
export function winAxis(values: number[]): Axis {
  if (!values.length) return { min: 46, max: 54, ticks: [46, 48, 50, 52, 54] };
  const min = Math.floor(Math.min(...values) - 0.4);
  const max = Math.ceil(Math.max(...values) + 0.4);
  const step = max - min > 8 ? 2 : 1;
  const ticks: number[] = [];
  for (let t = Math.ceil(min / step) * step; t <= max; t += step) ticks.push(t);
  return { min, max, ticks };
}

/** Eixo de escolha, em raiz quadrada: a maioria dos campeões fica abaixo de 5% e sumiria num eixo linear. */
export function pickAxis(values: number[]): Axis {
  const top = Math.max(2, ...values);
  const max = Math.ceil(top * 1.08);
  return { min: 0, max, ticks: [0.5, 1, 2, 5, 10, 15, 20, 30].filter((t) => t < max) };
}

export const median = (values: number[]) => {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

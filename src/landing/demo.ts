import { recommend, type Suggestion } from '../engine';
import type { Champion, Lane, Meta, Rank } from '../types';

export interface Demo {
  lane: Lane;
  rank: Rank;
  /** Inimigos na ordem em que travam durante a rolagem. */
  enemies: Champion[];
  /** frames[k] = recomendações com os k primeiros inimigos travados. */
  frames: Suggestion[][];
  /** Todo campeão que chega ao pódio em algum momento. */
  pool: Champion[];
  winner: Champion;
}

const ROWS = 3;

/**
 * Monta um draft de demonstração com o motor real e os dados do dia:
 * a cada passo entra um inimigo que é counter do melhor pick atual,
 * para que a recomendação tenha de mudar na frente do visitante.
 */
export function buildDemo(meta: Meta): Demo | null {
  const lane: Lane = 'mid';
  const rank: Rank = 'diamond';
  const ids: string[] = [];
  const frames: Suggestion[][] = [];
  const run = () => recommend(meta, rank, { lane, allies: [null, null, null, null], enemies: [...ids, ...Array(5 - ids.length).fill(null)], bans: [], pick: null });

  for (let k = 0; k <= 5; k++) {
    const list = run();
    if (list.length < ROWS) return null;
    frames.push(list);
    if (k === 5) break;
    const podium = list.slice(0, ROWS).map((s) => s.champ);
    const threat =
      podium.flatMap((c) => c.counters).find((id) => meta.champions[id] && !ids.includes(id)) ??
      list.slice(ROWS).map((s) => s.champ.id).find((id) => !ids.includes(id));
    if (!threat) return null;
    ids.push(threat);
  }

  const pool = new Map<string, Champion>();
  for (const f of frames) for (const s of f.slice(0, ROWS)) pool.set(s.champ.id, s.champ);
  return { lane, rank, enemies: ids.map((id) => meta.champions[id]), frames, pool: [...pool.values()], winner: frames[5][0].champ };
}

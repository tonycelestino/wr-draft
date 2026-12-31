import { standings } from './data';
import type { Champion, DraftState, Lane, Meta, Rank, Tier } from './types';

export interface Reason {
  text: string;
  kind: 'good' | 'bad' | 'meta';
}

export interface Suggestion {
  champ: Champion;
  score: number;
  tier: Tier | null;
  wr: number | null;
  reasons: Reason[];
}

const picked = (list: (string | null)[]) => list.filter((x): x is string => !!x);

export const emptyDraft = (lane: Lane): DraftState => ({ lane, allies: [null, null, null, null], enemies: [null, null, null, null, null], bans: [], pick: null });
const isFrontline = (c: Champion) => c.tags.includes('Tank');

interface Context {
  lane: Lane;
  allies: Champion[];
  enemies: Champion[];
  table: ReturnType<typeof standings>;
  allyAd: number;
  allyAp: number;
  hasFrontline: boolean;
}

function context(meta: Meta, rank: Rank, draft: DraftState): Context {
  const allies = picked(draft.allies).map((id) => meta.champions[id]).filter(Boolean);
  const enemies = picked(draft.enemies).map((id) => meta.champions[id]).filter(Boolean);
  return {
    lane: draft.lane,
    allies,
    enemies,
    table: standings(meta, draft.lane, rank),
    allyAd: allies.filter((c) => c.dmg === 'ad').length,
    allyAp: allies.filter((c) => c.dmg === 'ap').length,
    hasFrontline: allies.some(isFrontline),
  };
}

/** Força no meta (estatística oficial), matchups contra os inimigos, sinergia com aliados e equilíbrio da composição. */
function score(c: Champion, { lane, allies, enemies, table, allyAd, allyAp, hasFrontline }: Context): Suggestion {
  const st = table.get(c.id);
  const reasons: Reason[] = [];
  // Sem estatística na rota = pick fora do meta: parte um pouco abaixo da média
  let score = 50 + (st ? st.power * 9 : -6);
  if (st && st.power > 0.55) reasons.push({ kind: 'meta', text: `Forte no meta · ${st.stat.wr.toFixed(1)}% de vitória` });

  for (const e of enemies) {
    const sameLane = e.lanes[0] === lane;
    if (e.counters.includes(c.id)) {
      score += sameLane ? 12 : 7;
      reasons.push({ kind: 'good', text: `Countera ${e.name}` });
    }
    if (c.counters.includes(e.id)) {
      score -= sameLane ? 13 : 8;
      reasons.push({ kind: 'bad', text: `Sofre contra ${e.name}` });
    }
  }
  for (const a of allies) {
    if (a.synergies.includes(c.id) || c.synergies.includes(a.id)) {
      score += 5;
      reasons.push({ kind: 'good', text: `Sinergia com ${a.name}` });
    }
  }

  if (allies.length >= 2) {
    if (allyAp === 0 && c.dmg === 'ap') {
      score += 4;
      reasons.push({ kind: 'good', text: 'Traz dano mágico que falta' });
    } else if (allyAd === 0 && c.dmg === 'ad') {
      score += 4;
      reasons.push({ kind: 'good', text: 'Traz dano físico que falta' });
    } else if (allies.length >= 3 && allyAp === 0 && c.dmg === 'ad') {
      score -= 3;
      reasons.push({ kind: 'bad', text: 'Time todo de dano físico' });
    } else if (allies.length >= 3 && allyAd === 0 && c.dmg === 'ap') {
      score -= 3;
      reasons.push({ kind: 'bad', text: 'Time todo de dano mágico' });
    }
    if (!hasFrontline && lane !== 'adc' && lane !== 'mid' && isFrontline(c)) {
      score += 4;
      reasons.push({ kind: 'good', text: 'Linha de frente que falta' });
    }
  }

  return { champ: c, score, tier: st?.tier ?? null, wr: st?.stat.wr ?? null, reasons };
}

const takenIn = (draft: DraftState) => new Set([...picked(draft.allies), ...picked(draft.enemies), ...draft.bans]);

/** Todos os campeões jogáveis na rota, do melhor para o pior neste draft. `skip` tira campeões da lista (ex.: os do pool). */
export function recommend(meta: Meta, rank: Rank, draft: DraftState, skip: string[] = []): Suggestion[] {
  const ctx = context(meta, rank, draft);
  const hidden = new Set([...takenIn(draft), ...skip]);
  const out: Suggestion[] = [];
  for (const c of Object.values(meta.champions)) {
    if (hidden.has(c.id)) continue;
    if (!ctx.table.has(c.id) && !c.builds.some((b) => b.lane === ctx.lane)) continue;
    out.push(score(c, ctx));
  }
  return out.sort((a, b) => b.score - a.score);
}

export type PoolState = 'open' | 'banned' | 'enemy' | 'ally';

export interface PoolEntry extends Suggestion {
  state: PoolState;
}

/**
 * Os favoritos da rota neste draft: os disponíveis primeiro, do melhor para o pior;
 * empate fica na ordem de preferência. Banidos e já escolhidos vão para o fim.
 */
export function rankPool(meta: Meta, rank: Rank, draft: DraftState, ids: string[]): PoolEntry[] {
  const ctx = context(meta, rank, draft);
  const stateOf = (id: string): PoolState =>
    draft.bans.includes(id) ? 'banned' : draft.enemies.includes(id) ? 'enemy' : draft.allies.includes(id) ? 'ally' : 'open';
  return ids
    .map((id, order) => ({ id, order, champ: meta.champions[id] }))
    .filter((x) => x.champ)
    .map((x) => ({ ...score(x.champ, ctx), state: stateOf(x.id), order: x.order }))
    .sort((a, b) => Number(a.state !== 'open') - Number(b.state !== 'open') || b.score - a.score || a.order - b.order)
    .map(({ order: _order, ...entry }) => entry);
}

export interface BanSuggestion {
  champ: Champion;
  lane: Lane;
  br: number;
  wr: number;
  reason: string;
}

/** Bans: quem mais pune a sua rota primeiro, depois os mais fortes do meta em qualquer rota. */
export function suggestBans(meta: Meta, rank: Rank, draft: DraftState, count = 5, skip: string[] = []): BanSuggestion[] {
  const taken = new Set([...takenIn(draft), ...skip]);
  const best = new Map<string, BanSuggestion & { score: number }>();
  const lanes: Lane[] = ['top', 'jungle', 'mid', 'adc', 'support'];
  for (const lane of lanes) {
    for (const [id, st] of standings(meta, lane, rank)) {
      if (taken.has(id)) continue;
      const mine = lane === draft.lane;
      const score = st.power + st.stat.br / 12 + (mine ? 0.6 : 0);
      const prev = best.get(id);
      if (!prev || score > prev.score) {
        best.set(id, {
          champ: meta.champions[id],
          lane,
          br: st.stat.br,
          wr: st.stat.wr,
          score,
          reason: mine ? 'Ameaça direta na sua rota' : st.stat.br > 15 ? 'Muito banido no elo' : 'Forte no meta',
        });
      }
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, count).map(({ score: _score, ...b }) => b);
}

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names[0]);

/**
 * Bans para proteger o seu pool: primeiro quem countera mais favoritos seus (o favorito principal pesa mais),
 * desempatando por força no meta; se sobrar vaga, entram as maiores ameaças da rota. Nunca sugere um favorito.
 */
export function suggestPoolBans(meta: Meta, rank: Rank, draft: DraftState, ids: string[], count = 3): BanSuggestion[] {
  const taken = takenIn(draft);
  const pool = ids.filter((id) => meta.champions[id]);
  const open = pool.filter((id) => !taken.has(id));
  const lanes: Lane[] = ['top', 'jungle', 'mid', 'adc', 'support'];

  const threats = new Map<string, { weight: number; hits: string[] }>();
  open.forEach((id) => {
    const weight = 1 - pool.indexOf(id) * 0.15;
    for (const k of meta.champions[id].counters) {
      if (taken.has(k) || pool.includes(k) || !meta.champions[k]) continue;
      const t = threats.get(k) ?? { weight: 0, hits: [] };
      t.weight += weight;
      t.hits.push(meta.champions[id].name);
      threats.set(k, t);
    }
  });

  const out = [...threats].map(([id, t]) => {
    const champ = meta.champions[id];
    // A rota em que a ameaça é mais forte; a sua rota conta mais, porque é onde vocês se encontram
    let best: { lane: Lane; power: number; br: number; wr: number } | null = null;
    for (const lane of lanes) {
      const st = standings(meta, lane, rank).get(id);
      if (st && (!best || st.power > best.power)) best = { lane, power: st.power, br: st.stat.br, wr: st.stat.wr };
    }
    const here = standings(meta, draft.lane, rank).has(id) || champ.lanes.includes(draft.lane);
    const score = t.weight + (here ? 0.5 : 0) + (best ? best.power * 0.2 + best.br / 60 : -0.2);
    return { champ, lane: best?.lane ?? champ.lanes[0] ?? draft.lane, br: best?.br ?? 0, wr: best?.wr ?? 0, reason: `Countera ${list(t.hits)}`, score };
  });
  out.sort((a, b) => b.score - a.score);

  const picks: BanSuggestion[] = out.slice(0, count).map(({ score: _score, ...b }) => b);
  if (picks.length < count) {
    const skip = [...pool, ...picks.map((b) => b.champ.id)];
    picks.push(...suggestBans(meta, rank, draft, count - picks.length, skip));
  }
  return picks;
}

/** Campeões que este campeão countera (inverso da lista "countered by"). */
export function strongAgainst(meta: Meta, id: string): Champion[] {
  return Object.values(meta.champions).filter((c) => c.counters.includes(id));
}

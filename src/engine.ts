import { atLane, standings } from './data';
import {
  draftBar, LANES, laneShare, linksFor, synergyGrade, teamSpots, threatGrade,
  type Bar, type Edge as BarEdge, type Games, type Grade, type Locks, type Seat as BarSeat, type Spot,
} from '../supabase/functions/strategy/draft';
import type { Champion, DraftState, Lane, Meta, Rank, Tier } from './types';

export { assignLanes, BAR_VERSION, EVEN_MARGIN, FACTORS, laneShare, linksFor, synergyGrade, teamSpots, threatGrade, type Factor, type Games, type Grade, type Side, type Spot } from '../supabase/functions/strategy/draft';

export interface Reason {
  text: string;
  kind: 'good' | 'bad' | 'meta';
}

/** De onde vem a nota de uma sugestão, em pontos acima ou abaixo de 50. */
export interface Parts {
  meta: number;
  lane: number;
  counters: number;
  synergy: number;
  comp: number;
}

export interface Suggestion {
  champ: Champion;
  score: number;
  parts: Parts;
  tier: Tier | null;
  wr: number | null;
  reasons: Reason[];
}

/**
 * Pesos do motor, em pontos de nota. Não saem de partidas (o app não tem resultado por confronto):
 * são uma régua escolhida, mantida em um lugar só para poder ser revista.
 * A referência é a taxa de vitória: um desvio padrão de força na rota equivale a cerca de 2 pontos percentuais
 * de vitória e vale 9 pontos de nota, então cada ponto percentual vale perto de 5 pontos de nota.
 * Um confronto direto registrado pesa como ~2,5 pontos percentuais; os graus menores pesam menos.
 */
export const WEIGHTS = {
  /** Por desvio padrão de força na rota (z-score de `standings`). */
  meta: 9,
  /** Sem estatística na rota: ninguém joga o campeão ali neste elo. */
  offMeta: -6,
  /** Desconto máximo para rota secundária (pouca fatia dos picks do campeão). */
  offLane: -5,
  /** Fatia dos picks a partir da qual a rota conta como rota do campeão. */
  laneShare: 0.4,
  /**
   * Sofrer um counter, por grau: 3 = confronto direto (os dois nas rotas do registro), 1 = registrado para outra rota
   * de um dos dois. O grau 2 (counter vindo de outra rota) só aparece em dados antigos, sem rota: a fonte atual
   * registra todos os counters na mesma rota do campeão.
   */
  threat: [0, 4, 8, 13],
  /** Counterar um inimigo, pelos mesmos graus. */
  edge: [0, 4, 7, 12],
  /** Sinergia, por grau (1 = registrada para outra rota, 2 = um dos dois registra, 3 = os dois registram). */
  synergy: [0, 2, 5, 7],
  /** Teto da soma de confrontos, para cinco counters não decidirem sozinhos. */
  countersCap: 30,
  comp: { fills: 4, mono: -3, frontline: 4 },
} as const;

export const THREAT_LABEL: Record<Grade, string> = { 1: 'leve', 2: 'de outra rota', 3: 'direto na rota' };
export const SYNERGY_LABEL: Record<Grade, string> = { 1: 'leve', 2: 'boa', 3: 'ideal' };

const picked = (list: (string | null)[]) => list.filter((x): x is string => !!x);

export const emptyDraft = (lane: Lane): DraftState => ({ lane, allies: [null, null, null, null], enemies: [null, null, null, null, null], bans: [], pick: null });
const isFrontline = (c: Champion) => c.tags.includes('Tank');

// ---------- Rotas ----------

/** As cinco vagas do seu time são a sua rota e as quatro dos aliados. */
const otherLanes = (lane: Lane) => LANES.filter((l) => l !== lane);

/**
 * Onde está cada campeão dos dois times: as rotas que o jogador confirmou e, nas outras, a combinação mais provável.
 * O seu pick não entra: ele joga na rota do draft.
 */
export function draftSpots(meta: Meta, rank: Rank, draft: DraftState): { allies: Map<string, Spot>; enemies: Map<string, Spot> } {
  const champs = (ids: (string | null)[]) => picked(ids).filter((id) => id !== draft.pick).map((id) => meta.champions[id]).filter(Boolean);
  return {
    allies: teamSpots(champs(draft.allies), rank, otherLanes(draft.lane), draft.locks),
    enemies: teamSpots(picked(draft.enemies).map((id) => meta.champions[id]).filter(Boolean), rank, LANES, draft.locks),
  };
}

/** Tira as rotas confirmadas de quem saiu do draft: se o campeão voltar, começa da rota provável. */
export function prune(draft: DraftState): DraftState {
  const here = new Set([...picked(draft.allies), ...picked(draft.enemies)]);
  const kept = Object.entries(draft.locks ?? {}).filter(([id]) => here.has(id));
  const { locks: _locks, ...rest } = draft;
  return kept.length ? { ...rest, locks: Object.fromEntries(kept) } : rest;
}

/** Muda a sua rota, com o pick que houver. Um aliado confirmado nela fica com a que você deixou. */
export function setMyLane(draft: DraftState, lane: Lane): DraftState {
  if (lane === draft.lane) return draft;
  const locks: Locks = { ...draft.locks };
  for (const ally of picked(draft.allies)) if (locks[ally] === lane) locks[ally] = draft.lane;
  return prune({ ...draft, lane, locks });
}

/**
 * Põe um campeão numa rota e a confirma. Se outro do mesmo time já estava confirmado ali, os dois trocam;
 * quem não foi confirmado se reorganiza sozinho. Tocar na rota já confirmada a devolve para o palpite do app.
 * No seu pick, muda a sua rota.
 */
export function moveLane(meta: Meta, rank: Rank, draft: DraftState, id: string, lane: Lane): DraftState {
  const spots = draftSpots(meta, rank, draft);
  const locks: Locks = { ...draft.locks };
  if (id === draft.pick) return setMyLane(draft, lane);
  const team = spots.allies.has(id) ? spots.allies : spots.enemies;
  const from = team.get(id);
  // A rota do jogador não está em disputa: para trocar com um aliado, ele muda a própria rota
  if (!from || (team === spots.allies && lane === draft.lane)) return draft;
  if (from.locked && from.lane === lane) delete locks[id];
  else {
    for (const other of team.keys()) if (other !== id && team.get(other)!.locked && locks[other] === lane) locks[other] = from.lane;
    locks[id] = lane;
  }
  return prune({ ...draft, locks });
}

// ---------- Nota de um pick ----------

interface Context {
  lane: Lane;
  rank: Rank;
  allies: Champion[];
  enemies: Champion[];
  allyLanes: Map<string, Lane>;
  enemyLanes: Map<string, Lane>;
  table: ReturnType<typeof standings>;
  allyAd: number;
  allyAp: number;
  hasFrontline: boolean;
}

const lanesOf = (spots: Map<string, Spot>) => new Map([...spots].map(([id, s]) => [id, s.lane]));

function context(meta: Meta, rank: Rank, draft: DraftState): Context {
  const allies = picked(draft.allies).map((id) => meta.champions[id]).filter(Boolean);
  const enemies = picked(draft.enemies).map((id) => meta.champions[id]).filter(Boolean);
  const spots = draftSpots(meta, rank, draft);
  return {
    lane: draft.lane,
    rank,
    allies,
    enemies,
    allyLanes: lanesOf(spots.allies),
    enemyLanes: lanesOf(spots.enemies),
    table: standings(meta, draft.lane, rank),
    allyAd: allies.filter((c) => c.dmg === 'ad').length,
    allyAp: allies.filter((c) => c.dmg === 'ap').length,
    hasFrontline: allies.some(isFrontline),
  };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Força no meta, encaixe na rota, confrontos com os inimigos, sinergia com aliados e equilíbrio da composição. */
function score(c: Champion, { lane, rank, allies, enemies, allyLanes, enemyLanes, table, allyAd, allyAp, hasFrontline }: Context): Suggestion {
  const st = table.get(c.id);
  const reasons: Reason[] = [];
  const parts: Parts = { meta: st ? st.power * WEIGHTS.meta : WEIGHTS.offMeta, lane: 0, counters: 0, synergy: 0, comp: 0 };
  if (st && st.power > 0.55) reasons.push({ kind: 'meta', text: `Forte no meta · ${st.stat.wr.toFixed(1)}% de vitória` });

  // Rota secundária: a estatística existe, mas vem de pouca gente. Sem estatística, o desconto já está em `meta`.
  if (st) {
    const share = laneShare(c, lane, rank);
    if (share < WEIGHTS.laneShare) {
      parts.lane = WEIGHTS.offLane * (1 - share / WEIGHTS.laneShare);
      if (parts.lane <= -2) reasons.push({ kind: 'bad', text: `Rota secundária · ${Math.round(share * 100)}% dos picks` });
    }
  }

  for (const e of enemies) {
    const eLane = enemyLanes.get(e.id) ?? e.lanes[0] ?? lane;
    const edge = threatGrade(e, eLane, c, lane);
    if (edge) {
      parts.counters += WEIGHTS.edge[edge];
      reasons.push({ kind: 'good', text: edge === 3 ? `Countera ${e.name} na rota` : `Countera ${e.name}` });
    }
    const threat = threatGrade(c, lane, e, eLane);
    if (threat) {
      parts.counters -= WEIGHTS.threat[threat];
      reasons.push({ kind: 'bad', text: threat === 3 ? `Sofre contra ${e.name} na rota` : `Sofre contra ${e.name}` });
    }
  }
  parts.counters = clamp(parts.counters, -WEIGHTS.countersCap, WEIGHTS.countersCap);

  for (const a of allies) {
    const grade = synergyGrade(c, lane, a, allyLanes.get(a.id) ?? a.lanes[0] ?? lane);
    if (grade) {
      parts.synergy += WEIGHTS.synergy[grade];
      reasons.push({ kind: 'good', text: grade === 3 ? `Sinergia ideal com ${a.name}` : `Sinergia com ${a.name}` });
    }
  }

  if (allies.length >= 2) {
    if (allyAp === 0 && c.dmg === 'ap') {
      parts.comp += WEIGHTS.comp.fills;
      reasons.push({ kind: 'good', text: 'Traz dano mágico que falta' });
    } else if (allyAd === 0 && c.dmg === 'ad') {
      parts.comp += WEIGHTS.comp.fills;
      reasons.push({ kind: 'good', text: 'Traz dano físico que falta' });
    } else if (allies.length >= 3 && allyAp === 0 && c.dmg === 'ad') {
      parts.comp += WEIGHTS.comp.mono;
      reasons.push({ kind: 'bad', text: 'Time todo de dano físico' });
    } else if (allies.length >= 3 && allyAd === 0 && c.dmg === 'ap') {
      parts.comp += WEIGHTS.comp.mono;
      reasons.push({ kind: 'bad', text: 'Time todo de dano mágico' });
    }
    if (!hasFrontline && lane !== 'adc' && lane !== 'mid' && isFrontline(c)) {
      parts.comp += WEIGHTS.comp.frontline;
      reasons.push({ kind: 'good', text: 'Linha de frente que falta' });
    }
  }

  // Os motivos mais pesados primeiro: confrontos e sinergias antes do desconto de rota
  const order = (r: Reason) => (r.kind === 'meta' ? 0 : r.text.startsWith('Rota secundária') ? 2 : 1);
  reasons.sort((a, b) => order(a) - order(b));

  const total = 50 + parts.meta + parts.lane + parts.counters + parts.synergy + parts.comp;
  return { champ: c, score: total, parts, tier: st?.tier ?? null, wr: st?.stat.wr ?? null, reasons };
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
  for (const lane of LANES) {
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

  const threats = new Map<string, { weight: number; hits: string[] }>();
  open.forEach((id) => {
    const weight = 1 - pool.indexOf(id) * 0.15;
    // Só os counters do favorito nesta rota: é onde ele vai jogar
    for (const k of new Set(linksFor(meta.champions[id], draft.lane, 'counters').links.map((l) => l.id))) {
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
    for (const lane of LANES) {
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

/** Campeões que este campeão countera (inverso de "countered by"). Com `lane`, só os que ele countera jogando nessa rota. */
export function strongAgainst(meta: Meta, id: string, lane?: Lane): Champion[] {
  if (!lane) return Object.values(meta.champions).filter((c) => c.counters.includes(id));
  return Object.values(meta.champions).filter((c) =>
    c.builds.some((b) => b.counters)
      ? c.builds.some((b) => b.counters?.some((l) => l.id === id && (l.lane ?? lane) === lane))
      : c.counters.includes(id),
  );
}

// ---------- A barra do draft ----------

export type DraftScore = Bar<Champion>;
export type Edge = BarEdge<Champion>;
export type Seat = BarSeat<Champion>;
/** Suas partidas por campeão, tiradas da Central de Partidas. */
export type MyRecord = Record<string, Games>;

/**
 * A barra de 100 pontos do draft: 50 a 50 sem nenhum pick, e cada campeão empurra para um lado conforme entra.
 * É uma estimativa só pelo draft. A conta está em `draftBar`, a mesma que a Estratégia recebe.
 */
export function draftScore(meta: Meta, rank: Rank, draft: DraftState, record: MyRecord = {}): DraftScore {
  const me = draft.pick ? meta.champions[draft.pick] : null;
  const spots = draftSpots(meta, rank, draft);
  const team = (map: Map<string, Spot>) => [...map].map(([id, s]) => ({ champ: meta.champions[id], lane: s.lane }));
  return draftBar([...(me ? [{ champ: me, lane: draft.lane }] : []), ...team(spots.allies)], team(spots.enemies), rank, draft.pick, me ? record[me.id] : undefined);
}

/** A barra em palavras. Até 1,5 ponto do meio, não há favorito. */
export function verdict(score: DraftScore): string {
  if (score.lead === 'even') return 'Draft equilibrado';
  return `${Math.abs(score.mine - 50) < 5 ? 'Leve vantagem' : 'Vantagem'} ${score.lead === 'mine' ? 'do seu time' : 'dos inimigos'}`;
}

/** O que a última mudança fez com a barra: quem entrou, saiu ou mudou de rota, e quantos pontos ela andou. */
export function lastMove(before: DraftScore, after: DraftScore): { text: string; points: number } | null {
  const at = (score: DraftScore, s: Seat) => score.seats.find((x) => x.side === s.side && x.champ.id === s.champ.id);
  const came = after.seats.filter((s) => !at(before, s));
  const gone = before.seats.filter((s) => !at(after, s));
  const moved = after.seats.filter((s) => at(before, s) && at(before, s)!.lane !== s.lane);
  const points = Math.round((after.mine - before.mine) * 10) / 10;
  if (came.length + gone.length > 1) return null;
  if (came.length) return { text: `${came[0].champ.name} ${atLane(came[0].lane)}`, points };
  if (gone.length) return { text: `Sem ${gone[0].champ.name}`, points };
  if (moved.length) return { text: moved.map((s) => `${s.champ.name} ${atLane(s.lane)}`).join(', '), points };
  return null;
}

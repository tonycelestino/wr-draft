import { standings } from './data';
import type { Champion, DraftState, Lane, Link, Meta, Rank, Tier } from './types';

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

export type Grade = 1 | 2 | 3;
export const THREAT_LABEL: Record<Grade, string> = { 1: 'leve', 2: 'de outra rota', 3: 'direto na rota' };
export const SYNERGY_LABEL: Record<Grade, string> = { 1: 'leve', 2: 'boa', 3: 'ideal' };

const LANES: Lane[] = ['top', 'jungle', 'mid', 'adc', 'support'];
const picked = (list: (string | null)[]) => list.filter((x): x is string => !!x);

export const emptyDraft = (lane: Lane): DraftState => ({ lane, allies: [null, null, null, null], enemies: [null, null, null, null, null], bans: [], pick: null });
const isFrontline = (c: Champion) => c.tags.includes('Tank');

// ---------- Rotas ----------

/** Fatia dos picks do campeão que acontece nesta rota, neste elo (0 a 1). Sem estatística, vale a lista de rotas do campeão. */
export function laneShare(c: Champion, lane: Lane, rank: Rank): number {
  const total = LANES.reduce((sum, l) => sum + (c.stats[l]?.[rank]?.pr ?? 0), 0);
  if (total > 0) return (c.stats[lane]?.[rank]?.pr ?? 0) / total;
  return c.lanes[0] === lane ? 1 : c.lanes.includes(lane) ? 0.5 : 0;
}

/** A rota mais provável de cada campeão de um time, sem repetir rota: a combinação com mais fatia de picks. */
export function assignLanes(champs: Champion[], rank: Rank, free: Lane[] = LANES): Map<string, Lane> {
  let best: { total: number; lanes: Lane[] } | null = null;
  const walk = (i: number, left: Lane[], lanes: Lane[], total: number) => {
    if (i === champs.length) {
      if (!best || total > best.total) best = { total, lanes };
      return;
    }
    for (const lane of left) walk(i + 1, left.filter((l) => l !== lane), [...lanes, lane], total + laneShare(champs[i], lane, rank));
  };
  walk(0, free, [], 0);
  const found = best as { total: number; lanes: Lane[] } | null;
  return new Map(champs.map((c, i) => [c.id, found?.lanes[i] ?? c.lanes[0] ?? free[0]]));
}

// ---------- Confrontos e sinergias graduados ----------

/**
 * Counters ou sinergias do campeão jogando nesta rota. `exact` diz se a lista é do guia desta rota;
 * sem guia para a rota, vale o que há nas outras rotas, com menos certeza. Dados antigos não têm rota.
 */
export function linksFor(c: Champion, lane: Lane, kind: 'counters' | 'synergies'): { links: Link[]; exact: boolean } {
  const own = c.builds.find((b) => b.lane === lane)?.[kind];
  if (own) return { links: own, exact: true };
  const other = c.builds.flatMap((b) => b[kind] ?? []);
  if (other.length) return { links: other.filter((l, i) => other.findIndex((o) => o.id === l.id) === i), exact: false };
  return { links: c[kind].map((id) => ({ id, lane: null })), exact: true };
}

/**
 * Quanto `foe` countera `victim`, dadas as rotas em que os dois estão jogando. 0 = nada registrado.
 * 3: confronto direto, na mesma rota. 2: o counter vem de outra rota. 1: o registro é para outra rota de um dos dois.
 */
export function threatGrade(victim: Champion, victimLane: Lane, foe: Champion, foeLane: Lane): 0 | Grade {
  const { links, exact } = linksFor(victim, victimLane, 'counters');
  const mine = links.filter((l) => l.id === foe.id);
  if (!mine.length) return 0;
  const inLane = exact && mine.some((l) => (l.lane ?? foe.lanes[0] ?? foeLane) === foeLane);
  if (!inLane) return 1;
  return foeLane === victimLane ? 3 : 2;
}

/** Sinergia entre dois aliados nas rotas em que estão. 3: os dois registram. 2: um registra. 1: só para outra rota. */
export function synergyGrade(a: Champion, aLane: Lane, b: Champion, bLane: Lane): 0 | Grade {
  const side = (x: Champion, xLane: Lane, y: Champion, yLane: Lane): 0 | 1 | 2 => {
    const { links, exact } = linksFor(x, xLane, 'synergies');
    const mine = links.filter((l) => l.id === y.id);
    if (!mine.length) return 0;
    return exact && mine.some((l) => (l.lane ?? yLane) === yLane) ? 2 : 1;
  };
  const ab = side(a, aLane, b, bLane);
  const ba = side(b, bLane, a, aLane);
  if (ab === 2 && ba === 2) return 3;
  if (ab === 2 || ba === 2) return 2;
  return ab || ba ? 1 : 0;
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

function context(meta: Meta, rank: Rank, draft: DraftState): Context {
  const allies = picked(draft.allies).map((id) => meta.champions[id]).filter(Boolean);
  const enemies = picked(draft.enemies).map((id) => meta.champions[id]).filter(Boolean);
  return {
    lane: draft.lane,
    rank,
    allies,
    enemies,
    allyLanes: assignLanes(allies, rank, LANES.filter((l) => l !== draft.lane)),
    enemyLanes: assignLanes(enemies, rank),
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

// ---------- Placar do draft: os dois times, fator por fator ----------

export type Side = 'mine' | 'theirs';
export type FactorKey = 'meta' | 'lane' | 'counters' | 'synergy' | 'comp';

export interface Factor {
  key: FactorKey;
  label: string;
  max: number;
  mine: number;
  theirs: number;
}

/** Um par que rendeu pontos: `from` countera `to`, ou os dois combinam. `side` é o time que leva o ponto. */
export interface Edge {
  kind: 'counter' | 'synergy';
  side: Side;
  from: Champion;
  to: Champion;
  grade: Grade;
}

export interface DraftScore {
  mine: number;
  theirs: number;
  /** Quem sai na frente; diferença pequena conta como empate. */
  lead: Side | 'even';
  factors: Factor[];
  edges: Edge[];
  notes: { side: Side; text: string }[];
  /** Algum dos times ainda não tem os cinco picks. */
  partial: boolean;
}

/** Teto de cada fator; a soma dá 100. */
export const FACTORS: { key: FactorKey; label: string; max: number }[] = [
  { key: 'meta', label: 'Força no meta', max: 40 },
  { key: 'counters', label: 'Confrontos', max: 20 },
  { key: 'lane', label: 'Encaixe nas rotas', max: 15 },
  { key: 'synergy', label: 'Sinergia', max: 15 },
  { key: 'comp', label: 'Composição', max: 10 },
];
/** Abaixo disso a diferença entre os times não diz nada. */
export const EVEN_MARGIN = 5;

interface Seat {
  champ: Champion;
  lane: Lane;
}

function composition(team: Seat[], side: Side, notes: DraftScore['notes']): number {
  const champs = team.map((s) => s.champ);
  const ap = champs.some((c) => c.dmg === 'ap' || c.dmg === 'mix');
  const ad = champs.some((c) => c.dmg === 'ad' || c.dmg === 'mix');
  const front = champs.some(isFrontline);
  let value = 5;
  if (champs.length >= 2 && ap && ad) value += 2.5;
  if (champs.length >= 3 && !(ap && ad)) {
    value -= 2.5;
    notes.push({ side, text: ap ? 'Só dano mágico' : 'Só dano físico' });
  }
  if (front) value += 2.5;
  else if (champs.length >= 4) {
    value -= 2.5;
    notes.push({ side, text: 'Sem linha de frente' });
  }
  return value;
}

/**
 * Compara os dois times pelo que os dados registram. É uma força modelada, não uma chance de vitória:
 * o que não está registrado (confronto, sinergia) conta como neutro, nunca é inventado.
 * Devolve null enquanto um dos lados não tem nenhum pick.
 */
export function draftScore(meta: Meta, rank: Rank, draft: DraftState): DraftScore | null {
  const byId = (ids: string[]) => ids.map((id) => meta.champions[id]).filter(Boolean);
  const me = draft.pick ? meta.champions[draft.pick] : null;
  const allies = byId(picked(draft.allies)).filter((c) => c.id !== me?.id);
  const enemies = byId(picked(draft.enemies));
  if (!enemies.length || (!me && !allies.length)) return null;

  // A rota do jogador é dele, com ou sem pick feito: os aliados se dividem nas outras quatro
  const allyLanes = assignLanes(allies, rank, LANES.filter((l) => l !== draft.lane));
  const enemyLanes = assignLanes(enemies, rank);
  const mine: Seat[] = [...(me ? [{ champ: me, lane: draft.lane }] : []), ...allies.map((c) => ({ champ: c, lane: allyLanes.get(c.id)! }))];
  const theirs: Seat[] = enemies.map((c) => ({ champ: c, lane: enemyLanes.get(c.id)! }));

  const mean = (team: Seat[], f: (s: Seat) => number) => team.reduce((sum, s) => sum + f(s), 0) / team.length;
  // Força: z-score na rota, de -2 a +2, vira 0 a 1. Sem estatística na rota, fica abaixo do meio.
  const power = (s: Seat) => {
    const st = standings(meta, s.lane, rank).get(s.champ.id);
    return st ? clamp((st.power + 2) / 4, 0, 1) : 0.3;
  };
  const fit = (s: Seat) => clamp(laneShare(s.champ, s.lane, rank) / WEIGHTS.laneShare, 0, 1);

  const edges: Edge[] = [];
  const notes: DraftScore['notes'] = [];
  let net = 0;
  for (const m of mine) {
    for (const t of theirs) {
      const ours = threatGrade(t.champ, t.lane, m.champ, m.lane);
      const their = threatGrade(m.champ, m.lane, t.champ, t.lane);
      if (ours) edges.push({ kind: 'counter', side: 'mine', from: m.champ, to: t.champ, grade: ours });
      if (their) edges.push({ kind: 'counter', side: 'theirs', from: t.champ, to: m.champ, grade: their });
      net += ours - their;
    }
  }
  const synergy = (team: Seat[], side: Side) => {
    let points = 0;
    for (let i = 0; i < team.length; i++) {
      for (let j = i + 1; j < team.length; j++) {
        const grade = synergyGrade(team[i].champ, team[i].lane, team[j].champ, team[j].lane);
        if (!grade) continue;
        points += grade;
        edges.push({ kind: 'synergy', side, from: team[i].champ, to: team[j].champ, grade });
      }
    }
    return points;
  };

  const max = Object.fromEntries(FACTORS.map((f) => [f.key, f.max])) as Record<FactorKey, number>;
  // Confrontos são soma zero em torno do meio: um confronto direto a mais (grau 3) move 3 pontos para cada lado
  const duel = clamp(max.counters / 2 + net, 0, max.counters);
  const value: Record<FactorKey, [number, number]> = {
    meta: [mean(mine, power) * max.meta, mean(theirs, power) * max.meta],
    lane: [mean(mine, fit) * max.lane, mean(theirs, fit) * max.lane],
    counters: [duel, max.counters - duel],
    synergy: [Math.min(max.synergy, synergy(mine, 'mine') * 2.5), Math.min(max.synergy, synergy(theirs, 'theirs') * 2.5)],
    comp: [composition(mine, 'mine', notes), composition(theirs, 'theirs', notes)],
  };
  const factors = FACTORS.map((f) => ({ ...f, mine: value[f.key][0], theirs: value[f.key][1] }));
  const total = (side: Side) => Math.round(factors.reduce((sum, f) => sum + f[side], 0));
  const [a, b] = [total('mine'), total('theirs')];
  edges.sort((x, y) => y.grade - x.grade);
  return {
    mine: a,
    theirs: b,
    lead: Math.abs(a - b) < EVEN_MARGIN ? 'even' : a > b ? 'mine' : 'theirs',
    factors,
    edges,
    notes,
    partial: mine.length < 5 || theirs.length < 5,
  };
}

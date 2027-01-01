// As rotas dos dez campeões, os confrontos graduados e a barra do draft. Uma regra só para a tela e para a Estratégia.
// Sem dependências: roda igual no navegador, no Deno (função) e no Node (testes).

export type Lane = 'top' | 'jungle' | 'mid' | 'adc' | 'support';
export type Rank = 'diamond' | 'master' | 'challenger' | 'peak';
export const LANES: Lane[] = ['top', 'jungle', 'mid', 'adc', 'support'];

export interface Link { id: string; lane: Lane | null }
/** O que estas contas precisam saber de um campeão. */
export interface DraftChamp {
  id: string;
  name: string;
  tags: string[];
  dmg: 'ad' | 'ap' | 'mix';
  lanes: Lane[];
  stats: Partial<Record<Lane, Partial<Record<Rank, { wr: number; pr: number }>>>>;
  builds: { lane: Lane; counters?: Link[]; synergies?: Link[] }[];
  counters: string[];
  synergies: string[];
}
/** Rotas que o jogador confirmou, por campeão. */
export type Locks = Record<string, Lane>;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// ---------- Rotas ----------

/** Fatia dos picks do campeão que acontece nesta rota, neste elo (0 a 1). Sem estatística, vale a lista de rotas do campeão. */
export function laneShare(c: DraftChamp, lane: Lane, rank: Rank): number {
  const total = LANES.reduce((sum, l) => sum + (c.stats[l]?.[rank]?.pr ?? 0), 0);
  if (total > 0) return (c.stats[lane]?.[rank]?.pr ?? 0) / total;
  return c.lanes[0] === lane ? 1 : c.lanes.includes(lane) ? 0.5 : 0;
}

/** Quanto pesa ver este campeão nesta rota: a taxa de escolha, com um resto pequeno para nenhuma rota ser impossível. */
function laneWeight(c: DraftChamp, lane: Lane, rank: Rank): number {
  const any = LANES.some((l) => c.stats[l]?.[rank]?.pr);
  return (any ? (c.stats[lane]?.[rank]?.pr ?? 0) : laneShare(c, lane, rank)) + 0.02;
}

export interface Spot {
  lane: Lane;
  /** A rota foi confirmada pelo jogador, não estimada. */
  locked: boolean;
  /** Chance estimada de o campeão estar em cada rota, dado quem mais está no time. Soma 1. */
  odds: Partial<Record<Lane, number>>;
}

/**
 * A rota de cada campeão de um time, sem repetir rota. As confirmadas valem; as outras se dividem pela
 * combinação mais provável segundo as taxas de escolha.
 */
export function teamSpots<C extends DraftChamp>(champs: C[], rank: Rank, free: Lane[] = LANES, locks: Locks = {}): Map<string, Spot> {
  const held = new Map<string, Lane>();
  for (const c of champs) {
    const lane = locks[c.id];
    if (lane && free.includes(lane) && ![...held.values()].includes(lane)) held.set(c.id, lane);
  }
  const open = champs.filter((c) => !held.has(c.id));
  const weights = open.map((c) => Object.fromEntries(LANES.map((l) => [l, laneWeight(c, l, rank)])) as Record<Lane, number>);
  const odds = open.map(() => ({}) as Partial<Record<Lane, number>>);
  let best = { weight: 0, lanes: [] as Lane[] };
  let total = 0;
  const walk = (i: number, left: Lane[], lanes: Lane[], weight: number) => {
    if (i === open.length) {
      total += weight;
      lanes.forEach((l, k) => (odds[k][l] = (odds[k][l] ?? 0) + weight));
      if (weight > best.weight) best = { weight, lanes };
      return;
    }
    for (const lane of left) walk(i + 1, left.filter((l) => l !== lane), [...lanes, lane], weight * weights[i][lane]);
  };
  walk(0, free.filter((l) => ![...held.values()].includes(l)), [], 1);
  return new Map(champs.map((c): [string, Spot] => {
    const lane = held.get(c.id);
    if (lane) return [c.id, { lane, locked: true, odds: { [lane]: 1 } }];
    const i = open.indexOf(c);
    const spread = Object.fromEntries(Object.entries(odds[i]).map(([l, w]) => [l, w / total]));
    return [c.id, { lane: best.lanes[i] ?? c.lanes[0] ?? free[0], locked: false, odds: spread }];
  }));
}

/** Só a rota de cada campeão, para quem não precisa das chances. */
export const assignLanes = <C extends DraftChamp>(champs: C[], rank: Rank, free: Lane[] = LANES, locks: Locks = {}): Map<string, Lane> =>
  new Map([...teamSpots(champs, rank, free, locks)].map(([id, s]) => [id, s.lane]));

// ---------- Confrontos e sinergias graduados ----------

export type Grade = 1 | 2 | 3;

/**
 * Counters ou sinergias do campeão jogando nesta rota. `exact` diz se a lista é do guia desta rota;
 * sem guia para a rota, vale o que há nas outras rotas, com menos certeza. Dados antigos não têm rota.
 */
export function linksFor(c: DraftChamp, lane: Lane, kind: 'counters' | 'synergies'): { links: Link[]; exact: boolean } {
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
export function threatGrade(victim: DraftChamp, victimLane: Lane, foe: DraftChamp, foeLane: Lane): 0 | Grade {
  const { links, exact } = linksFor(victim, victimLane, 'counters');
  const mine = links.filter((l) => l.id === foe.id);
  if (!mine.length) return 0;
  const inLane = exact && mine.some((l) => (l.lane ?? foe.lanes[0] ?? foeLane) === foeLane);
  if (!inLane) return 1;
  return foeLane === victimLane ? 3 : 2;
}

/** Sinergia entre dois aliados nas rotas em que estão. 3: os dois registram. 2: um registra. 1: só para outra rota. */
export function synergyGrade(a: DraftChamp, aLane: Lane, b: DraftChamp, bLane: Lane): 0 | Grade {
  const side = (x: DraftChamp, xLane: Lane, y: DraftChamp, yLane: Lane): 0 | 1 | 2 => {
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

// ---------- A barra de 100 pontos ----------

/**
 * Réguas da barra, na escala do logaritmo das chances: perto do meio, 0,04 vale 1 ponto da barra.
 * A taxa de vitória vem dos dados. Confronto, sinergia e composição são réguas escolhidas, porque a fonte registra
 * só quem countera quem, sem taxa de vitória. Mudou alguma régua, mude BAR_VERSION: as previsões guardadas dizem qual valia.
 */
export const BAR = {
  /** Taxa de escolha em que o número da fonte vale metade; abaixo disso ele é puxado para 50%. */
  trust: 0.5,
  /** Campeão sem estatística na rota. */
  offMeta: -0.08,
  counter: [0, 0.03, 0.06, 0.1],
  synergy: [0, 0.01, 0.025, 0.04],
  /** Quatro ou mais campeões com um tipo de dano só, ou sem linha de frente. */
  comp: -0.05,
  /** Partidas suas em que o seu histórico com o campeão passa a valer metade, e o teto dele. */
  you: { games: 100, cap: 0.2 },
} as const;
export const BAR_VERSION = 1;
/** Até esta distância dos 50, o draft conta como equilibrado. */
export const EVEN_MARGIN = 1.5;

export type Side = 'mine' | 'theirs';
export type FactorKey = 'power' | 'counters' | 'synergy' | 'comp' | 'you';
/** Suas partidas com um campeão. */
export interface Games { games: number; wins: number }

export interface Seat<C extends DraftChamp = DraftChamp> {
  champ: C;
  lane: Lane;
  side: Side;
  /** Quantos pontos da barra este campeão leva para o seu time (positivo) ou para o inimigo (negativo). */
  points: number;
  why: { text: string; points: number }[];
}
/** Um par registrado: `from` countera `to`, ou os dois combinam. `side` é o time que leva os pontos. */
export interface Edge<C extends DraftChamp = DraftChamp> {
  kind: 'counter' | 'synergy';
  side: Side;
  from: C;
  to: C;
  grade: Grade;
  /** Sempre positivo: quanto vale para `side`. */
  points: number;
}
export interface Factor {
  key: FactorKey;
  label: string;
  /** Positivo para o seu time, negativo para o inimigo. A soma dos fatores é `mine - 50`. */
  points: number;
}
export interface Bar<C extends DraftChamp = DraftChamp> {
  /** Os dois somam 100, com uma casa. */
  mine: number;
  theirs: number;
  lead: Side | 'even';
  factors: Factor[];
  seats: Seat<C>[];
  edges: Edge<C>[];
  notes: { side: Side; text: string; points: number }[];
  /** Algum dos times ainda não tem os cinco picks. */
  partial: boolean;
}

export const FACTORS: { key: FactorKey; label: string }[] = [
  { key: 'power', label: 'Força na rota' },
  { key: 'counters', label: 'Confrontos' },
  { key: 'synergy', label: 'Sinergia' },
  { key: 'comp', label: 'Composição' },
  { key: 'you', label: 'Você' },
];

const logit = (p: number) => Math.log(p / (1 - p));
const win = (z: number) => 1 / (1 + Math.exp(-z));
const pct = (n: number) => n.toFixed(1).replace('.', ',');

/** Força do campeão na rota: a taxa de vitória, puxada para 50% quando pouca gente o joga ali. Popularidade não soma. */
export function strength(c: DraftChamp, lane: Lane, rank: Rank): number {
  const st = c.stats[lane]?.[rank];
  return st ? logit(clamp(st.wr, 1, 99) / 100) * (st.pr / (st.pr + BAR.trust)) : BAR.offMeta;
}

/** Quanto o seu histórico com o campeão muda a conta, comparado ao que se espera dele. Poucas partidas mexem pouco. */
export function yourEdge(c: DraftChamp, lane: Lane, rank: Rank, games?: Games): number {
  if (!games?.games) return 0;
  const base = strength(c, lane, rank);
  const rate = (games.wins + BAR.you.games * win(base)) / (games.games + BAR.you.games);
  return clamp(logit(clamp(rate, 0.01, 0.99)) - base, -BAR.you.cap, BAR.you.cap);
}

const isFront = (c: DraftChamp) => c.tags.includes('Tank');

/**
 * A barra do draft. Começa em 50 a 50 e cada pick empurra para um lado: força na rota, confrontos, sinergias,
 * composição e o seu histórico com o campeão. O que a fonte não registra conta como neutro.
 * `me` é o id do seu pick, quando há.
 */
export function draftBar<C extends DraftChamp>(mine: { champ: C; lane: Lane }[], theirs: { champ: C; lane: Lane }[], rank: Rank, me: string | null = null, games?: Games): Bar<C> {
  const seat = (side: Side) => (s: { champ: C; lane: Lane }): Seat<C> => ({ ...s, side, points: 0, why: [] });
  const ours = mine.map(seat('mine'));
  const foes = theirs.map(seat('theirs'));
  const seats = [...ours, ...foes];
  const sum: Record<FactorKey, number> = { power: 0, counters: 0, synergy: 0, comp: 0, you: 0 };
  const sign = (side: Side) => (side === 'mine' ? 1 : -1);
  const add = (s: Seat<C>, text: string, z: number) => {
    s.points += z;
    s.why.push({ text, points: z });
  };

  for (const s of seats) {
    const st = s.champ.stats[s.lane]?.[rank];
    const z = sign(s.side) * strength(s.champ, s.lane, rank);
    sum.power += z;
    add(s, st ? `${pct(st.wr)}% de vitória na rota${st.pr < BAR.trust ? ', com pouca escolha' : ''}` : 'Sem estatística nesta rota', z);
    if (s.side === 'mine' && s.champ.id === me && games?.games) {
      const own = yourEdge(s.champ, s.lane, rank, games);
      sum.you += own;
      add(s, `Você com ${s.champ.name}: ${games.wins}V ${games.games - games.wins}D`, own);
    }
  }

  const edges: Edge<C>[] = [];
  // O par rende para um time só; cada um dos dois campeões leva metade na própria conta
  const pair = (kind: Edge['kind'], side: Side, a: Seat<C>, b: Seat<C>, grade: Grade) => {
    const size = BAR[kind][grade];
    edges.push({ kind, side, from: a.champ, to: b.champ, grade, points: size });
    sum[kind === 'counter' ? 'counters' : 'synergy'] += sign(side) * size;
    add(a, kind === 'counter' ? `Countera ${b.champ.name}` : `Sinergia com ${b.champ.name}`, (sign(side) * size) / 2);
    add(b, kind === 'counter' ? `Sofre contra ${a.champ.name}` : `Sinergia com ${a.champ.name}`, (sign(side) * size) / 2);
  };
  for (const a of ours) {
    for (const e of foes) {
      const good = threatGrade(e.champ, e.lane, a.champ, a.lane);
      const bad = threatGrade(a.champ, a.lane, e.champ, e.lane);
      if (good) pair('counter', 'mine', a, e, good);
      if (bad) pair('counter', 'theirs', e, a, bad);
    }
  }
  const notes: Bar['notes'] = [];
  for (const [team, side] of [[ours, 'mine'], [foes, 'theirs']] as const) {
    team.forEach((a, i) => team.slice(i + 1).forEach((b) => {
      const grade = synergyGrade(a.champ, a.lane, b.champ, b.lane);
      if (grade) pair('synergy', side, a, b, grade);
    }));
    if (team.length < 4) continue;
    const ap = team.some((s) => s.champ.dmg !== 'ad');
    const ad = team.some((s) => s.champ.dmg !== 'ap');
    const flaw = (text: string) => {
      sum.comp += sign(side) * BAR.comp;
      notes.push({ side, text, points: sign(side) * BAR.comp });
    };
    if (!ap || !ad) flaw(ap ? 'Só dano mágico' : 'Só dano físico');
    if (!team.some((s) => isFront(s.champ))) flaw('Sem linha de frente');
  }

  const z = Object.values(sum).reduce((a, b) => a + b, 0);
  const exact = 100 * win(z);
  // Converte cada parcela em pontos da barra, de modo que a soma das partes feche com o total
  const scale = Math.abs(z) > 1e-9 ? (exact - 50) / z : 25;
  for (const s of seats) {
    s.points *= scale;
    for (const w of s.why) w.points *= scale;
    s.why.sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  }
  for (const e of edges) e.points *= scale;
  for (const n of notes) n.points *= scale;
  edges.sort((a, b) => b.points - a.points);
  const shown = Math.round(exact * 10) / 10;
  return {
    mine: shown,
    theirs: Math.round((100 - shown) * 10) / 10,
    lead: Math.abs(shown - 50) < EVEN_MARGIN ? 'even' : shown > 50 ? 'mine' : 'theirs',
    factors: FACTORS.map((f) => ({ ...f, points: sum[f.key] * scale })),
    seats, edges, notes,
    partial: ours.length < 5 || foes.length < 5,
  };
}

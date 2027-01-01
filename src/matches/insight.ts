import { synergyGrade, threatGrade } from '../engine';
import { DATA_BASE } from '../data';
import type { Champion, Lane, Meta, Rank } from '../types';
import { goldSources, me as mine, rival as rivalOf, type GoldFrom, type Item, type MatchData, type Player, type Result, type Timeline } from '../../supabase/functions/matches/core';

// O que a página de uma partida mostra além dos números crus: os trechos da linha do tempo, as rotas lado a lado,
// o draft contra o Meta e a build contra o guia. Tudo aqui é conta do app, sem IA e sem rede (fora o catálogo de itens).

// ---------- Linha do tempo em trechos ----------

export type PhaseKind = 'lanes' | 'build' | 'recover' | 'drop' | 'behind' | 'contest' | 'control' | 'pressure' | 'turn';

export const PHASE_PT: Record<PhaseKind, string> = {
  lanes: 'Rotas',
  build: 'Construção',
  recover: 'Reação',
  drop: 'Queda',
  behind: 'Desvantagem',
  contest: 'Disputa',
  control: 'Controle',
  pressure: 'Sob pressão',
  turn: 'Virada',
};

export interface Phase {
  kind: PhaseKind;
  /** Minutos de jogo em que o trecho começa e termina. O último termina no fim da partida. */
  from: number;
  to: number;
  /** Vantagem de ouro do seu time, em milhares, nas duas pontas. */
  start: number;
  end: number;
  /** A menor e a maior vantagem dentro do trecho. */
  low: number;
  high: number;
  /** Para onde a vantagem andou: a seu favor, contra ou sem mudança que conte. */
  trend: 'up' | 'down' | 'flat';
}

/** Minutos das rotas: o trecho inicial é sempre este, em partidas que passaram dele com folga. */
const LANES_END = 5;
const LANES_MIN_GAME = 7;
const MAX_PHASES = 6;
/** Salto máximo, em milhares, entre a última leitura do gráfico e o ouro final: acima disso o total foi mal lido. */
const MAX_LAST_JUMP = 5;

export interface Series {
  /** Minuto de jogo de cada ponto. O primeiro é o zero; o último pode ser o instante final, entre dois minutos. */
  t: number[];
  /** Vantagem de ouro do seu time em milhares em cada ponto. */
  v: number[];
}

/**
 * A curva da vantagem de ouro: empate no zero, a leitura de cada minuto e, quando a partida acabou no meio de um minuto,
 * o ponto final, que sai dos totais de ouro dos dois times. null sem gráfico.
 */
export function series(tl: Timeline | null, duration: number | null): Series | null {
  const lead = tl?.lead ?? [];
  if (!tl || !lead.length) return null;
  const t = [0, ...lead.map((_, i) => i + 1)];
  const v = [0, ...lead];
  const end = duration ? duration / 60 : 0;
  const final = (tl.allyGold - tl.enemyGold) / 1000;
  if (end > lead.length && tl.allyGold > 0 && tl.enemyGold > 0 && Math.abs(final - lead[lead.length - 1]) <= MAX_LAST_JUMP) {
    t.push(end);
    v.push(Math.round(final * 10) / 10);
  }
  return { t, v };
}

/** Índices em que a curva muda de rumo: corta no ponto mais distante da reta entre as pontas, enquanto a distância passar de `eps`. */
/** As medidas do gráfico da vantagem: até onde vão os eixos, as linhas de grade e os pontos que levam número escrito. */
export interface ChartFrame {
  /** Minuto em que o eixo do tempo termina. */
  finish: number;
  /** Vantagem, em milhares, no alto e no pé do gráfico (com a folga para os números). */
  top: number;
  bottom: number;
  /** Linhas de grade da vantagem, em milhares. */
  grid: number[];
  /** Minutos marcados no eixo do tempo. */
  ticks: number[];
  /** Índices da curva com o número escrito: o ponto mais distante do zero e o fim. */
  tags: number[];
}

export function chartFrame(curve: Series, duration: number | null): ChartFrame {
  const finish = Math.max(curve.t[curve.t.length - 1], duration ? duration / 60 : 0, 1);
  const high = Math.max(0, ...curve.v);
  const low = Math.min(0, ...curve.v);
  // Folga para o número do pico caber em cima da curva e o do fundo, embaixo
  const room = (on: boolean) => Math.max(0.5, (high - low) * (on ? 0.24 : 0.1));
  const top = high + room(high > 0);
  const bottom = low - room(low < 0);
  const y = (v: number) => ((top - v) / (top - bottom)) * 100;
  // Degraus redondos, no máximo cinco linhas
  const step = [0.5, 1, 2, 2.5, 5, 10, 20].find((s) => (top - bottom) / s <= 5) ?? 50;
  const grid: number[] = [];
  for (let v = Math.ceil(bottom / step) * step; v <= top; v += step) if (Math.abs(v) > 1e-9 && y(v) > 12 && y(v) < 97) grid.push(Math.round(v * 10) / 10);
  const every = finish > 12 ? 5 : 2;
  const ticks: number[] = [];
  // O último degrau some quando encosta no fim da partida, que já tem o seu rótulo
  for (let t = every; t < finish * 0.93; t += every) ticks.push(t);
  let far = 1;
  curve.v.forEach((v, i) => {
    if (i && Math.abs(v) > Math.abs(curve.v[far])) far = i;
  });
  const end = curve.v.length - 1;
  return { finish, top, bottom, grid, ticks, tags: far === end ? [end] : [far, end] };
}

function cuts({ t, v }: Series, from: number, to: number, eps: number, out: number[]) {
  let worst = 0;
  let at = -1;
  for (let i = from + 1; i < to; i++) {
    const line = v[from] + ((v[to] - v[from]) * (t[i] - t[from])) / (t[to] - t[from]);
    const gap = Math.abs(v[i] - line);
    if (gap > worst) {
      worst = gap;
      at = i;
    }
  }
  if (at < 0 || worst <= eps) return;
  cuts({ t, v }, from, at, eps, out);
  out.push(at);
  cuts({ t, v }, at, to, eps, out);
}

/**
 * A partida em trechos, pela vantagem de ouro minuto a minuto.
 * Os cinco primeiros minutos são as rotas. Dali em diante o corte fica onde a vantagem muda de rumo com força,
 * e cada trecho ganha nome pelo que a vantagem fez nele. Sem gráfico, lista vazia.
 */
export function phases(tl: Timeline | null, duration: number | null, result: Result): Phase[] {
  const curve = series(tl, duration);
  if (!curve) return [];
  const { t, v } = curve;
  const last = v.length - 1;
  // Sem o ponto final (partida sem duração lida), o último trecho ainda vai até o fim que se conhece
  const finish = Math.max(t[last], duration ? duration / 60 : 0);
  const span = Math.max(...v) - Math.min(...v);
  const peak = Math.max(...v.map(Math.abs));
  // Mudança que conta como subida ou queda: um quarto de tudo o que a vantagem andou na partida, no mínimo mil de ouro
  const moved = Math.max(1, span * 0.25);
  const first = (tl?.lead.length ?? 0) >= LANES_MIN_GAME ? LANES_END : 0;
  const trend = (a: number, b: number): Phase['trend'] => (v[b] - v[a] >= moved ? 'up' : v[a] - v[b] >= moved ? 'down' : 'flat');

  let marks: number[] = [];
  // Trechos demais: a régua do corte cresce até caberem. Passando de tudo o que a vantagem andou, não sobra corte nenhum
  for (let eps = Math.max(0.5, span * 0.12); ; eps *= 1.3) {
    const found: number[] = [];
    cuts(curve, first, last, eps, found);
    marks = [first, ...found, last];
    // Vizinhos que andaram para o mesmo lado viram um trecho só; juntos, dois trechos parados podem virar uma subida
    for (let again = true; again; ) {
      again = false;
      for (let i = 1; i < marks.length - 1; i++) {
        if (trend(marks[i - 1], marks[i]) === trend(marks[i], marks[i + 1])) {
          marks.splice(i, 1);
          again = true;
          break;
        }
      }
    }
    if (marks.length - 1 + (first ? 1 : 0) <= MAX_PHASES || eps > span) break;
  }

  const slice = (a: number, b: number, kind: PhaseKind, tr: Phase['trend']): Phase => {
    const inside = v.slice(a, b + 1);
    return { kind, from: t[a], to: b === last ? finish : t[b], start: v[a], end: v[b], low: Math.min(...inside), high: Math.max(...inside), trend: tr };
  };
  const out: Phase[] = [];
  if (first) out.push(slice(0, first, 'lanes', trend(0, first)));
  for (let i = 0; i < marks.length - 1; i++) {
    const [a, b] = [marks[i], marks[i + 1]];
    const tr = trend(a, b);
    const inside = v.slice(a, b + 1);
    const mean = inside.reduce((s, x) => s + x, 0) / inside.length;
    const crossed = (v[a] > 0 && v[b] < 0) || (v[a] < 0 && v[b] > 0);
    // O jogo também vira quando o time que estava na frente em ouro perde a partida no último trecho, ou o contrário
    const lostAhead = b === last && ((result === 'loss' && tr === 'down' && v[a] > 0) || (result === 'win' && tr === 'up' && v[a] < 0));
    const kind: PhaseKind =
      tr === 'flat' ? (Math.abs(mean) < Math.max(moved, peak * 0.5) ? 'contest' : mean > 0 ? 'control' : 'pressure')
      : crossed || lostAhead ? 'turn'
      : tr === 'up' ? (v[a] >= 0 ? 'build' : 'recover')
      : v[a] > 0 ? 'drop' : 'behind';
    out.push(slice(a, b, kind, tr));
  }
  return out;
}

/**
 * O trecho que abre selecionado: a virada a favor de quem ganhou a partida, quando houve uma. Sem virada, a maior queda
 * numa derrota e a maior subida numa vitória (no empate, a primeira). Sem nenhuma, o trecho mais longo depois das rotas.
 */
export function focusPhase(list: Phase[], result: Result): number {
  if (!list.length) return -1;
  const want = result === 'win' ? 'up' : 'down';
  const turn = list.findIndex((p) => p.kind === 'turn' && p.trend === want);
  if (turn >= 0) return turn;
  const size = (p: Phase) => Math.abs(p.end - p.start);
  let best = -1;
  list.forEach((p, i) => {
    if (p.trend === want && (best < 0 || size(p) > size(list[best]) + 0.05)) best = i;
  });
  if (best >= 0) return best;
  list.forEach((p, i) => {
    if (p.kind !== 'lanes' && (best < 0 || p.to - p.from > list[best].to - list[best].from)) best = i;
  });
  return Math.max(best, 0);
}

export interface PhaseMarks {
  allyKills: number;
  enemyKills: number;
  /** Segundos de jogo de cada objetivo dentro do trecho. */
  allyObjectives: number[];
  enemyObjectives: number[];
}

/** As marcas do gráfico (abates e objetivos) que caem dentro do trecho. O último trecho inclui o instante final. */
export function phaseMarks(p: Phase, tl: Timeline, lastPhase: boolean): PhaseMarks {
  const inside = (s: number) => s >= p.from * 60 && (lastPhase || s < p.to * 60);
  return {
    allyKills: tl.allyKills.filter(inside).length,
    enemyKills: tl.enemyKills.filter(inside).length,
    allyObjectives: tl.allyObjectives.filter(inside),
    enemyObjectives: tl.enemyObjectives.filter(inside),
  };
}

/** Vantagem em milhares com sinal e vírgula: +5,3 · −2,1 · 0. */
export function signed(lead: number): string {
  const text = Math.abs(lead).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  return lead > 0 ? `+${text}` : lead < 0 ? `−${text}` : text;
}

/** O pico e o fundo da vantagem, com o minuto de cada um, e o valor no fim. null sem gráfico. */
export function leadEnds(tl: Timeline | null, duration: number | null): { best: number; bestAt: number; worst: number; worstAt: number; last: number } | null {
  const curve = series(tl, duration);
  if (!curve) return null;
  // O ponto zero não conta: é o empate do começo
  let hi = 1;
  let lo = 1;
  curve.v.forEach((x, i) => {
    if (i && x > curve.v[hi]) hi = i;
    if (i && x < curve.v[lo]) lo = i;
  });
  return { best: curve.v[hi], bestAt: Math.round(curve.t[hi]), worst: curve.v[lo], worstAt: Math.round(curve.t[lo]), last: curve.v[curve.v.length - 1] };
}

/** De quem foram os últimos objetivos seguidos do gráfico, e quantos. null sem objetivos ou com empate no mesmo segundo. */
export function lastObjectives(tl: Timeline | null): { side: 'ally' | 'enemy'; count: number } | null {
  if (!tl) return null;
  const all = [...tl.allyObjectives.map((s) => ({ s, side: 'ally' as const })), ...tl.enemyObjectives.map((s) => ({ s, side: 'enemy' as const }))].sort((a, b) => a.s - b.s);
  if (!all.length) return null;
  const side = all[all.length - 1].side;
  let count = 0;
  for (let i = all.length - 1; i >= 0 && all[i].side === side; i--) count++;
  return { side, count };
}

// ---------- Rotas lado a lado ----------

export const LANE_ORDER: Lane[] = ['top', 'jungle', 'mid', 'adc', 'support'];

export interface LanePair {
  lane: Lane;
  ally: Player | null;
  enemy: Player | null;
  /** Índices em `data.players`, para trocar o campeão de um retrato. */
  allyIndex: number;
  enemyIndex: number;
  /** Ouro do seu lado menos o do outro. null sem um dos dois. */
  goldDiff: number | null;
}

/** Os dez jogadores em cinco rotas: o seu time de um lado, quem jogou contra do outro. */
export function lanePairs(data: MatchData): LanePair[] {
  return LANE_ORDER.map((lane) => {
    const allyIndex = data.players.findIndex((p) => p.team === 'ally' && p.lane === lane);
    const enemyIndex = data.players.findIndex((p) => p.team === 'enemy' && p.lane === lane);
    const ally = data.players[allyIndex] ?? null;
    const enemy = data.players[enemyIndex] ?? null;
    return { lane, ally, enemy, allyIndex, enemyIndex, goldDiff: ally && enemy ? ally.gold - enemy.gold : null };
  });
}

export interface TeamSum { kills: number; deaths: number; assists: number; gold: number; damage: number | null }

export function teamSum(data: MatchData, team: 'ally' | 'enemy'): TeamSum {
  const players = data.players.filter((p) => p.team === team);
  const sum = (pick: (p: Player) => number) => players.reduce((s, p) => s + pick(p), 0);
  return {
    kills: sum((p) => p.kills), deaths: sum((p) => p.deaths), assists: sum((p) => p.assists), gold: sum((p) => p.gold),
    damage: players.length && players.every((p) => p.damage !== null) ? sum((p) => p.damage ?? 0) : null,
  };
}

/** Quem mais fez dano em cada time, com a fatia do dano do time. null sem a tela de dados. */
export function topDamage(data: MatchData, team: 'ally' | 'enemy'): { player: Player; share: number } | null {
  const players = data.players.filter((p) => p.team === team && p.damage !== null);
  const total = players.reduce((s, p) => s + (p.damage ?? 0), 0);
  if (!players.length || !total) return null;
  const player = players.reduce((a, b) => ((b.damage ?? 0) > (a.damage ?? 0) ? b : a));
  return { player, share: ((player.damage ?? 0) / total) * 100 };
}

/** Quem mais tirou ouro de cada fonte, em cada time. null sem a tela de ouro. */
export function topSources(data: MatchData): Record<keyof GoldFrom, { ally: Player; enemy: Player }> | null {
  if (!goldSources(data)) return null;
  const best = (team: 'ally' | 'enemy', key: keyof GoldFrom) =>
    data.players.filter((p) => p.team === team && p.from).reduce((a, b) => ((b.from?.[key] ?? 0) > (a.from?.[key] ?? 0) ? b : a));
  const row = (key: keyof GoldFrom) => ({ ally: best('ally', key), enemy: best('enemy', key) });
  return { kills: row('kills'), minions: row('minions'), monsters: row('monsters'), turrets: row('turrets') };
}

// ---------- Os números do topo ----------

export interface Headline {
  label: string;
  value: string;
  note: string;
  /** Quando o número é um placar: o lado do seu time e o do inimigo, para pintar cada um na sua cor. */
  pair?: [ally: string, enemy: string];
  /** Quando o número é bom ou ruim por si só. */
  tone?: 'good' | 'bad';
}

/** Até quatro números para o topo da página, cada um com uma linha de contexto tirada dos mesmos dados. */
export function headlines(data: MatchData): Headline[] {
  const out: Headline[] = [];
  const you = mine(data);
  const foe = rivalOf(data);
  const n = (v: number) => Math.round(v).toLocaleString('pt-BR');
  const share = you && data.allyKills > 0 ? Math.round(((you.kills + you.assists) / data.allyKills) * 100) : null;
  out.push({
    label: 'Abates',
    value: `${data.allyKills} a ${data.enemyKills}`,
    pair: [String(data.allyKills), String(data.enemyKills)],
    note: you?.fight !== null && you?.fight !== undefined ? `você esteve em ${n(you.fight)}% das lutas` : share !== null ? `você participou de ${Math.min(share, 100)}%` : 'seu time e o inimigo',
  });
  const ends = leadEnds(data.timeline, data.duration);
  if (ends) {
    const high = ends.best >= Math.abs(ends.worst);
    out.push({
      label: 'Ouro no fim',
      value: `${signed(ends.last)} mil`,
      ...(ends.last ? { tone: ends.last > 0 ? ('good' as const) : ('bad' as const) } : {}),
      note: high && ends.best > 0 ? `pico de ${signed(ends.best)} mil aos ${ends.bestAt} min` : ends.worst < 0 ? `chegou a ${signed(ends.worst)} mil aos ${ends.worstAt} min` : 'vantagem do seu time',
    });
  }
  if (data.timeline && data.timeline.allyObjectives.length + data.timeline.enemyObjectives.length > 0) {
    const run = lastObjectives(data.timeline);
    out.push({
      label: 'Objetivos',
      value: `${data.timeline.allyObjectives.length} a ${data.timeline.enemyObjectives.length}`,
      pair: [String(data.timeline.allyObjectives.length), String(data.timeline.enemyObjectives.length)],
      note: run && run.count > 1 ? `os ${run.count} últimos foram do ${run.side === 'ally' ? 'seu time' : 'inimigo'}` : run ? `o último foi do ${run.side === 'ally' ? 'seu time' : 'inimigo'}` : '',
    });
  }
  const sources = goldSources(data);
  if (sources) {
    const diff = sources.turrets.diff;
    out.push({
      label: 'Ouro de torres',
      value: `${n(sources.turrets.ally)} a ${n(sources.turrets.enemy)}`,
      pair: [n(sources.turrets.ally), n(sources.turrets.enemy)],
      note: diff === 0 ? 'igual dos dois lados' : `${n(Math.abs(diff))} a mais para o ${diff > 0 ? 'seu time' : 'inimigo'}`,
    });
  }
  if (out.length < 4 && you && foe) {
    const diff = you.gold - foe.gold;
    out.push({ label: 'Seu ouro', value: n(you.gold), note: diff === 0 ? 'igual ao da sua rota' : `${n(Math.abs(diff))} ${diff > 0 ? 'a mais' : 'a menos'} que a sua rota` });
  }
  return out.slice(0, 4);
}

// ---------- Draft contra o Meta ----------

export interface DraftSide {
  champion: Champion | null;
  /** Taxa de vitória do campeão nesta rota e neste elo. null fora do Meta da rota ou sem campeão reconhecido. */
  wr: number | null;
  tier: string | null;
}
export interface DraftLine { lane: Lane; ally: DraftSide; enemy: DraftSide; me: boolean }
export interface DraftLink { kind: 'synergy' | 'edge' | 'threat'; a: Champion; b: Champion; aLane: Lane; bLane: Lane }
export interface DraftView {
  lines: DraftLine[];
  /** Média da taxa de vitória dos campeões de cada time que têm número nesta rota. null sem nenhum. */
  allyWr: number | null;
  enemyWr: number | null;
  allyKnown: number;
  enemyKnown: number;
  links: DraftLink[];
}

/** Os dez campeões contra o Meta do elo: taxa de vitória e tier na rota em que jogaram, e as relações que o Meta registra entre eles. */
export function draftView(meta: Meta, rank: Rank, data: MatchData): DraftView {
  const side = (p: Player | null): DraftSide => {
    const champion = (p?.champion && meta.champions[p.champion]) || null;
    return {
      champion,
      wr: (champion && p && champion.stats[p.lane]?.[rank]?.wr) ?? null,
      tier: (champion && p && champion.builds.find((b) => b.lane === p.lane)?.tier) || null,
    };
  };
  const lines = lanePairs(data).map((pair) => ({ lane: pair.lane, ally: side(pair.ally), enemy: side(pair.enemy), me: !!pair.ally?.me }));
  const mean = (list: (number | null)[]) => {
    const known = list.filter((v): v is number => v !== null);
    return { value: known.length ? known.reduce((s, v) => s + v, 0) / known.length : null, known: known.length };
  };
  const ally = mean(lines.map((l) => l.ally.wr));
  const enemy = mean(lines.map((l) => l.enemy.wr));

  const links: DraftLink[] = [];
  const allies = lines.filter((l) => l.ally.champion).map((l) => ({ c: l.ally.champion!, lane: l.lane }));
  const enemies = lines.filter((l) => l.enemy.champion).map((l) => ({ c: l.enemy.champion!, lane: l.lane }));
  // Só o que o Meta registra para as rotas em que os dois jogaram (graus 2 e 3): o registro de outra rota fica de fora
  for (let i = 0; i < allies.length; i++) {
    for (let j = i + 1; j < allies.length; j++) {
      if (synergyGrade(allies[i].c, allies[i].lane, allies[j].c, allies[j].lane) >= 2) links.push({ kind: 'synergy', a: allies[i].c, b: allies[j].c, aLane: allies[i].lane, bLane: allies[j].lane });
    }
  }
  for (const a of allies) {
    for (const e of enemies) {
      if (threatGrade(a.c, a.lane, e.c, e.lane) >= 2) links.push({ kind: 'threat', a: e.c, b: a.c, aLane: e.lane, bLane: a.lane });
      if (threatGrade(e.c, e.lane, a.c, a.lane) >= 2) links.push({ kind: 'edge', a: a.c, b: e.c, aLane: a.lane, bLane: e.lane });
    }
  }
  return { lines, allyWr: ally.value, enemyWr: enemy.value, allyKnown: ally.known, enemyKnown: enemy.known, links };
}

// ---------- Build contra o guia ----------

export interface CatalogItem {
  name: string;
  cost: number | null;
  tier: number;
  type?: string;
  stats?: Record<string, number>;
  from?: string[];
  into?: string[];
  img?: boolean;
}
export type Catalog = Record<string, CatalogItem>;

let catalog: Promise<Catalog | null> | null = null;

/** O catálogo de itens do jogo (public/data/items.json), lido uma vez por visita. null quando não dá para ler. */
export function fetchCatalog(): Promise<Catalog | null> {
  catalog ??= fetch(`${DATA_BASE}items.json`)
    .then((res) => (res.ok ? (res.json() as Promise<{ items?: Catalog }>) : null))
    .then((body) => body?.items ?? null)
    .catch(() => null);
  // Falhou (offline): a próxima visita à aba tenta de novo
  void catalog.then((c) => {
    if (!c) catalog = null;
  });
  return catalog;
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** O item do catálogo com este nome, como veio escrito no print. */
export function findItem(cat: Catalog, name: string): string | null {
  const key = fold(name);
  if (!key) return null;
  for (const slug in cat) if (fold(cat[slug].name) === key || fold(slug) === key) return slug;
  return null;
}

export type BuildRole = 'core' | 'boots' | 'boots-up' | 'guide' | 'part' | 'off' | 'unknown';

export const BUILD_PT: Record<BuildRole, string> = {
  core: 'núcleo do guia',
  boots: 'bota do guia',
  'boots-up': 'bota do guia, evoluída',
  guide: 'opção do guia',
  part: 'componente',
  off: 'fora do guia',
  unknown: 'não identificado',
};

export interface BuildLine {
  name: string;
  cost: number | null;
  slug: string | null;
  /** Tem ícone em data/img/items. */
  img: boolean;
  role: BuildRole;
  /** Para um componente: o item do guia que ainda não está no inventário e que leva este na receita, quando há um. */
  towards: string | null;
}
export interface BuildView {
  lines: BuildLine[];
  total: number;
  /** Rota do guia usado na comparação. null sem guia do campeão. */
  guideLane: Lane | null;
  /** O guia é o da rota em que a partida foi jogada. */
  exact: boolean;
  tier: string | null;
  /** Itens do núcleo do guia que não aparecem no inventário. */
  missing: string[];
  coreHave: number;
  coreSize: number;
}

/**
 * O inventário do fim da partida contra o guia do campeão no Meta (núcleo, bota e opções).
 * `cat` null: sem catálogo ainda, os itens ficam sem ícone e sem classificação.
 */
export function buildView(meta: Meta, cat: Catalog | null, items: Item[], champion: string | null, lane: Lane | null): BuildView {
  const champ = champion ? meta.champions[champion] : null;
  const guide = champ ? (champ.builds.find((b) => b.lane === lane) ?? champ.builds[0] ?? null) : null;
  const core = guide?.core ?? [];
  const boots = guide?.boots ?? [];
  const other = [...(guide?.final ?? []), ...(guide?.situational ?? []).flatMap((x) => x.items), ...(guide?.start ?? [])];
  const found = items.map((it) => (cat ? findItem(cat, it.name) : null));
  const have = new Set(found);
  // O que o guia pede e ainda falta, do núcleo para as opções: é para onde um componente solto pode estar indo
  const wanted = [...core, ...other].filter((slug, i, all) => !have.has(slug) && all.indexOf(slug) === i);
  const lines = items.map((it, i): BuildLine => {
    const slug = found[i];
    const entry = slug && cat ? cat[slug] : null;
    if (!slug || !entry) return { name: it.name, cost: it.cost, slug: null, img: false, role: 'unknown', towards: null };
    const role: BuildRole = !guide ? (entry.tier < 3 && !isBoots(entry) ? 'part' : 'off')
      : core.includes(slug) ? 'core'
      : boots.includes(slug) ? 'boots'
      : (entry.from ?? []).some((f) => boots.includes(f)) ? 'boots-up'
      // A bota evoluída de uma bota que o guia dá como opção também é opção do guia
      : other.includes(slug) || (isBoots(entry) && (entry.from ?? []).some((f) => other.includes(f))) ? 'guide'
      : entry.tier < 3 && !isBoots(entry) ? 'part'
      : 'off';
    return { name: entry.name, cost: it.cost ?? entry.cost, slug, img: !!entry.img, role, towards: role === 'part' && cat ? (wanted.find((w) => feeds(cat, slug, w)) ?? null) : null };
  });
  return {
    lines,
    total: lines.reduce((s, l) => s + (l.cost ?? 0), 0),
    guideLane: guide?.lane ?? null,
    exact: !!guide && guide.lane === lane,
    tier: guide?.tier || null,
    missing: cat ? core.filter((c) => !have.has(c)) : [],
    coreHave: core.filter((c) => have.has(c)).length,
    coreSize: core.length,
  };
}

/** `part` entra na receita de `whole`, direto ou por um item intermediário. */
function feeds(cat: Catalog, part: string, whole: string): boolean {
  const into = cat[part]?.into ?? [];
  return into.includes(whole) || into.some((mid) => (cat[mid]?.into ?? []).includes(whole));
}

const isBoots = (it: CatalogItem) => (it.stats?.moveSpeed ?? 0) > 0;

/** "no Barão", "na Selva": a rota com a preposição certa, para o título da página. */
export function atLane(lane: Lane): string {
  return { top: 'no Barão', jungle: 'na Selva', mid: 'no Meio', adc: 'no Dragão', support: 'no Suporte' }[lane];
}

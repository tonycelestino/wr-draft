// As contas de uma partida que a página mostra e que a leitura por IA recebe prontas: os trechos da linha do tempo,
// as rotas lado a lado e a build contra o guia. Sem dependências: roda igual no Deno (função), no navegador e no Node.
import { goldSources, OBJECTIVE_KINDS, OBJECTIVE_PT, OBJECTIVES_PT, type GoldFrom, type Item, type Lane, type MatchData, type ObjectiveKind, type Player, type Result, type Timeline } from './core.ts';

/** O que estas contas precisam do Meta: o guia de cada campeão por rota. */
export interface Guide {
  lane: Lane;
  tier: string | null;
  start: string[];
  core: string[];
  boots: string[];
  final: string[];
  situational: { label: string; items: string[] }[];
}
export interface GuideMeta {
  champions: Record<string, { builds?: Guide[] } | undefined>;
}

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
  /** O tipo de cada objetivo do trecho, na mesma ordem; null onde o ícone não foi reconhecido ou a partida não guarda o tipo. */
  allyKinds: (ObjectiveKind | null)[];
  enemyKinds: (ObjectiveKind | null)[];
}

export interface Objective {
  /** Segundos de jogo. */
  s: number;
  side: 'ally' | 'enemy';
  kind: ObjectiveKind | null;
}

/** Os objetivos dos dois times em ordem de tempo, cada um com o tipo quando a partida o guarda. */
export function objectives(tl: Timeline | null): Objective[] {
  if (!tl) return [];
  const of = (side: 'ally' | 'enemy', at: number[], kinds?: (ObjectiveKind | null)[]) => at.map((s, i) => ({ s, side, kind: (kinds?.length === at.length && kinds[i]) || null }));
  return [...of('ally', tl.allyObjectives, tl.allyObjectiveKinds), ...of('enemy', tl.enemyObjectives, tl.enemyObjectiveKinds)].sort((a, b) => a.s - b.s);
}

/** A partida guarda o tipo de pelo menos um objetivo? Partidas importadas antes disso só têm o horário e o time. */
export const hasKinds = (tl: Timeline | null): boolean => objectives(tl).some((o) => o.kind);

/** "2 dragões e 1 arauto": quantos objetivos de cada tipo, na ordem dragão, arauto, barão. Vazio sem nenhum tipo. */
export function kindCount(list: (ObjectiveKind | null)[]): string {
  const parts = OBJECTIVE_KINDS.map((k) => [k, list.filter((x) => x === k).length] as const).filter(([, n]) => n).map(([k, n]) => `${n} ${n === 1 ? OBJECTIVE_PT[k] : OBJECTIVES_PT[k]}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}` : (parts[0] ?? '');
}

/** As marcas do gráfico (abates e objetivos) que caem dentro do trecho. O último trecho inclui o instante final. */
export function phaseMarks(p: Phase, tl: Timeline, lastPhase: boolean): PhaseMarks {
  const inside = (s: number) => s >= p.from * 60 && (lastPhase || s < p.to * 60);
  const all = objectives(tl).filter((o) => inside(o.s));
  return {
    allyKills: tl.allyKills.filter(inside).length,
    enemyKills: tl.enemyKills.filter(inside).length,
    allyObjectives: tl.allyObjectives.filter(inside),
    enemyObjectives: tl.enemyObjectives.filter(inside),
    allyKinds: all.filter((o) => o.side === 'ally').map((o) => o.kind),
    enemyKinds: all.filter((o) => o.side === 'enemy').map((o) => o.kind),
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
export function buildView(meta: GuideMeta, cat: Catalog | null, items: Item[], champion: string | null, lane: Lane | null): BuildView {
  const champ = champion ? meta.champions[champion] : null;
  const guide = champ?.builds?.find((b) => b.lane === lane) ?? champ?.builds?.[0] ?? null;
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

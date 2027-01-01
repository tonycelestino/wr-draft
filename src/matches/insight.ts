import { synergyGrade, threatGrade } from '../engine';
import { DATA_BASE } from '../data';
import type { Champion, Lane, Meta, Rank } from '../types';
import { goldSources, me as mine, rival as rivalOf, type MatchData, type Player } from '../../supabase/functions/matches/core';
import { lanePairs, lastObjectives, leadEnds, signed, type Catalog, type Series } from '../../supabase/functions/matches/facts';

// O que a página de uma partida mostra além dos números crus. As contas que a leitura por IA também recebe
// (trechos da linha do tempo, rotas lado a lado, build contra o guia) moram em `facts`, junto da função;
// aqui ficam as que só a tela usa: o quadro do gráfico, os números do topo e o draft contra o Meta.
export * from '../../supabase/functions/matches/facts';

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

/** "no Barão", "na Selva": a rota com a preposição certa, para o título da página. */
export function atLane(lane: Lane): string {
  return { top: 'no Barão', jungle: 'na Selva', mid: 'no Meio', adc: 'no Dragão', support: 'no Suporte' }[lane];
}

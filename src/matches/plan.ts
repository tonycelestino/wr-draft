// O plano da Estratégia ao lado do que a partida registrou. Só contas, sem rede nem tela (coberto por tests/plan.test.ts).
import { isLevelLine, parse, powerCurve, type Level, type Phase as Stage } from '../strategy';
import type { Lane, Meta } from '../types';
import type { Player } from '../../supabase/functions/matches/core';
import { findItem, phaseMarks, series, type Catalog, type Phase, type PhaseMarks } from '../../supabase/functions/matches/facts';
import type { Forecast } from '../forecast';
import type { Match, MatchData } from './stats';

/** Um draft com o pick do jogador: o que liga a partida importada ao plano que saiu dele. */
export interface PlayedDraft {
  lane: Lane;
  pick: string;
  allies: string[];
  enemies: string[];
}
/** Uma Estratégia gerada, como o servidor a guarda. */
export interface SavedPlan {
  at: string;
  draft: PlayedDraft;
  content: string;
}

/** O draft precisa de pelo menos tantos inimigos para a partida ser reconhecida por eles. */
export const MIN_ENEMIES = 3;
/** Até quanto tempo depois do plano uma partida importada ainda pode ser a dele. */
const WINDOW = 14 * 24 * 60 * 60_000;

const LANE_IDS = ['top', 'jungle', 'mid', 'adc', 'support'];
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export function tidyDraft(raw: unknown): PlayedDraft | null {
  const d = (raw ?? {}) as Record<string, unknown>;
  if (typeof d.pick !== 'string' || !LANE_IDS.includes(d.lane as string)) return null;
  return { lane: d.lane as Lane, pick: d.pick, allies: ids(d.allies), enemies: ids(d.enemies) };
}
/** Uma linha da tabela `strategies`; null quando não serve. */
export function tidyPlan(raw: unknown): SavedPlan | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const draft = tidyDraft(r.draft);
  return draft && typeof r.content === 'string' && typeof r.created_at === 'string' ? { at: r.created_at, draft, content: r.content } : null;
}

/** Os campeões do draft que não estão na partida, no time em que deveriam estar. */
export function missingFrom(draft: PlayedDraft, data: MatchData): { id: string; team: 'ally' | 'enemy' }[] {
  const has = (team: 'ally' | 'enemy', id: string) => data.players.some((p) => p.team === team && p.champion === id);
  return [
    ...[draft.pick, ...draft.allies].filter((id) => !has('ally', id)).map((id) => ({ id, team: 'ally' as const })),
    ...draft.enemies.filter((id) => !has('enemy', id)).map((id) => ({ id, team: 'enemy' as const })),
  ];
}

/** O plano desta partida: o último antes da importação em que os campeões batem, com folga para um retrato mal lido. */
export function planOf(match: Match, plans: SavedPlan[]): SavedPlan | null {
  if (!match.data || match.result === 'remake') return null;
  const data = match.data;
  const imported = Date.parse(match.createdAt);
  return plans
    .filter((p) => {
      const age = imported - Date.parse(p.at);
      return p.draft.pick === match.champion && age > 0 && age < WINDOW && p.draft.enemies.length >= MIN_ENEMIES && missingFrom(p.draft, data).length <= 1;
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0] ?? null;
}

/** Até quantos campeões diferentes ainda é o mesmo jogo com retratos mal lidos, e quantos precisam bater. */
const MAX_MISREAD = 2;
const MIN_MATCHED = 3;

/**
 * Na revisão dos prints: os campeões que estavam no draft desta partida e a leitura não trouxe. Procura, entre os drafts
 * recentes, o que mais bate. Vazio quando um bate por inteiro ou quando nenhum parece ser deste jogo.
 */
export function misread(data: MatchData, drafts: Forecast[], now: number): ReturnType<typeof missingFrom> {
  let best: ReturnType<typeof missingFrom> | null = null;
  for (const f of drafts) {
    const age = now - Date.parse(f.at);
    if (!(age > 0 && age < WINDOW)) continue;
    const gone = missingFrom({ lane: f.lane, pick: f.pick, allies: f.allies.map((p) => p.id), enemies: f.enemies.map((p) => p.id) }, data);
    if (gone.length > MAX_MISREAD || 1 + f.allies.length + f.enemies.length - gone.length < MIN_MATCHED) continue;
    if (!best || gone.length < best.length) best = gone;
  }
  return best ?? [];
}

// ---------- O plano contra a partida ----------

/** Onde o app corta as fases do plano, em minutos. O plano fala em momentos, não em minutos: o corte é uma convenção da tela. */
export const STAGE_CUTS = [5, 12] as const;

export interface StageLine {
  stage: Stage;
  title: string;
  level: Level | null;
  plan: string[];
  /** O trecho da partida. null sem gráfico de ouro, ou quando a partida acabou antes desta fase. */
  seen: { phase: Phase; marks: PhaseMarks; last: boolean } | null;
  /** A partida acabou antes desta fase começar. */
  never: boolean;
}
export interface ThreatLine {
  text: string;
  /** Os inimigos citados na linha e como cada um terminou. */
  players: Player[];
}
export interface ItemLine { slug: string; name: string; had: boolean }
export interface PlanView {
  win: string[];
  stages: StageLine[];
  threats: ThreatLine[];
  role: string[];
  item: { text: string[]; named: ItemLine[] } | null;
  /** Campeões do draft que a partida não tem. */
  missing: { id: string; team: 'ally' | 'enemy' }[];
}

const TITLES: [Stage, RegExp][] = [['early', /níveis|começo/i], ['mid', /meio de jogo/i], ['late', /fim de jogo/i]];
const LETTER = /[\p{L}\p{N}]/u;
/** O nome aparece no texto como palavra inteira: "Vi" não está em "Viktor". */
export function mentions(text: string, name: string): boolean {
  for (let i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1)) {
    if (!LETTER.test(text[i - 1] ?? '') && !LETTER.test(text[i + name.length] ?? '')) return true;
  }
  return false;
}

/** O trecho entre dois minutos, na curva da vantagem de ouro. */
function stretch(data: MatchData, from: number, until: number): StageLine['seen'] {
  const curve = series(data.timeline, data.duration);
  if (!curve || !data.timeline) return null;
  const end = curve.t[curve.t.length - 1];
  const finish = Math.max(end, data.duration ? data.duration / 60 : 0);
  if (finish <= from) return null;
  const last = finish <= until;
  const inside = curve.t.map((t, i) => [t, curve.v[i]] as const).filter(([t]) => t >= from && (last || t <= until)).map(([, v]) => v);
  // O gráfico parou antes do fim da partida: sem dois pontos no trecho não há o que comparar
  if (inside.length < 2) return null;
  const [start, close] = [inside[0], inside[inside.length - 1]];
  const phase: Phase = {
    kind: 'contest', from, to: last ? finish : until, start, end: close, low: Math.min(...inside), high: Math.max(...inside),
    trend: close - start >= 1 ? 'up' : start - close >= 1 ? 'down' : 'flat',
  };
  return { phase, marks: phaseMarks(phase, data.timeline, last), last };
}

/** O item está no inventário do fim, ele mesmo ou já evoluído (a bota com a melhoria). */
function owned(slug: string, name: string, data: MatchData, cat: Catalog | null): boolean {
  return data.items.some((i) => {
    if (i.name.toLowerCase() === name.toLowerCase()) return true;
    const have = cat && findItem(cat, i.name);
    return !!have && (have === slug || !!cat[slug]?.into?.includes(have));
  });
}

export function planView(meta: Meta, plan: SavedPlan, data: MatchData, cat: Catalog | null): PlanView {
  const sections = parse(plan.content);
  const body = (re: RegExp) => (sections.find((s) => re.test(s.title))?.lines ?? []).filter((l) => !isLevelLine(l));
  const curve = powerCurve(sections);
  const bounds = [0, ...STAGE_CUTS, Infinity];
  const finish = data.duration ? data.duration / 60 : null;
  const stages = TITLES.flatMap(([stage, re], i): StageLine[] => {
    const found = sections.find((s) => re.test(s.title));
    if (!found) return [];
    const never = finish !== null && finish <= bounds[i];
    return [{ stage, title: found.title, level: curve?.find((p) => p.phase === stage)?.level ?? null, plan: body(re), seen: never ? null : stretch(data, bounds[i], bounds[i + 1]), never }];
  });
  const enemies = data.players.filter((p) => p.team === 'enemy' && p.champion && meta.champions[p.champion]);
  const threats = body(/ameaças/i).map((l) => l.replace(/^- /, '')).map((text) => {
    // A linha abre com o nome da ameaça; os outros campeões que ela cita são contexto
    const head = text.includes(':') ? text.slice(0, text.indexOf(':')) : text;
    return { text, players: enemies.filter((p) => mentions(head, meta.champions[p.champion!].name)) };
  });
  const itemText = body(/item/i);
  const whole = itemText.join(' ');
  const named = Object.entries(meta.items)
    .map(([slug, a]) => ({ slug, name: a.name, at: mentions(whole, a.name) ? whole.indexOf(a.name) : -1 }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map(({ slug, name }) => ({ slug, name, had: owned(slug, name, data, cat) }));
  return {
    win: body(/vitória/i), stages, threats, role: body(/lutas/i),
    item: itemText.length ? { text: itemText, named } : null,
    missing: missingFrom(plan.draft, data),
  };
}

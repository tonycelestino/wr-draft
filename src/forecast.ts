// A previsão de cada draft, guardada como estava antes da partida, e a conferência dela com a partida importada.
// Só contas, sem rede nem tela (coberto por tests/forecast.test.ts).
import { BAR_VERSION, EVEN_MARGIN, type DraftScore, type MyRecord } from './engine';
import type { Match } from './matches/stats';
import type { DraftState, Lane, Meta, Rank } from './types';

export interface Placed {
  id: string;
  lane: Lane;
  /** A rota foi confirmada pelo jogador. */
  sure: boolean;
}
export interface Forecast {
  id: string;
  at: string;
  patch: string | null;
  rank: Rank;
  version: number;
  /** Pontos do seu time na barra, de 0 a 100. */
  points: number;
  lane: Lane;
  pick: string;
  allies: Placed[];
  enemies: Placed[];
}

/** Quantos inimigos o draft precisa ter para a previsão valer a pena guardar. */
const MIN_ENEMIES = 3;
/** Mudanças dentro deste prazo são do mesmo draft. */
const SESSION = 60 * 60_000;
/** Até quanto tempo depois do draft uma partida importada ainda pode ser a dele. */
const LINK_WINDOW = 14 * 24 * 60 * 60_000;

/** A previsão deste draft agora; null enquanto falta o seu pick ou o time inimigo mal começou. */
export function toForecast(meta: Meta, rank: Rank, draft: DraftState, score: DraftScore, id: string, at: string): Forecast | null {
  const team = (side: 'mine' | 'theirs'): Placed[] =>
    score.seats.filter((s) => s.side === side && s.champ.id !== draft.pick).map((s) => ({ id: s.champ.id, lane: s.lane, sure: draft.locks?.[s.champ.id] === s.lane }));
  const enemies = team('theirs');
  if (!draft.pick || enemies.length < MIN_ENEMIES) return null;
  return { id, at, patch: meta.patch, rank, version: BAR_VERSION, points: score.mine, lane: draft.lane, pick: draft.pick, allies: team('mine'), enemies };
}

const members = (f: Forecast) => [`a:${f.pick}`, ...f.allies.map((p) => `a:${p.id}`), ...f.enemies.map((p) => `e:${p.id}`)];
const content = (f: Forecast) => JSON.stringify([f.rank, f.lane, f.pick, [...f.allies, ...f.enemies].map((p) => `${p.id}${p.lane}${p.sure}`).sort(), f.enemies.length]);

/**
 * Junta a previsão à lista, da mais nova para a mais velha. O mesmo draft ainda sendo preenchido atualiza a linha dele.
 * Devolve null quando nada mudou: o mesmo draft aberto mais tarde, com o meta ou o seu histórico já diferentes,
 * não reescreve o que foi previsto.
 */
export function keep(list: Forecast[], next: Forecast): { list: Forecast[]; saved: Forecast } | null {
  const last = list[0];
  if (last && content(last) === content(next)) return null;
  if (last && Date.parse(next.at) - Date.parse(last.at) < SESSION) {
    const [a, b] = [new Set(members(last)), members(next)];
    if (b.filter((m) => a.has(m)).length >= 0.6 * Math.min(a.size, b.length)) {
      const saved = { ...next, id: last.id, at: last.at };
      return { list: [saved, ...list.slice(1)], saved };
    }
  }
  return { list: [next, ...list], saved: next };
}

/** A previsão desta partida: a mais recente antes da importação em que os campeões batem, com folga para um trocado. */
export function forecastOf(match: Match, list: Forecast[]): Forecast | null {
  if (!match.data || match.result === 'remake') return null;
  const played = new Set(match.data.players.filter((p) => p.champion).map((p) => `${p.team === 'ally' ? 'a' : 'e'}:${p.champion}`));
  const imported = Date.parse(match.createdAt);
  return list.find((f) => {
    const all = members(f);
    const age = imported - Date.parse(f.at);
    return f.pick === match.champion && age > 0 && age < LINK_WINDOW && all.filter((m) => !played.has(m)).length <= 1;
  }) ?? null;
}

export interface Accuracy {
  /** Partidas com previsão guardada. */
  linked: number;
  /** As que a barra apontou um favorito, e em quantas ele venceu. */
  called: number;
  hit: number;
  even: number;
}
/** Quantas vezes o favorito da barra venceu. Só entram previsões da versão atual das réguas. */
export function accuracy(matches: Match[], list: Forecast[]): Accuracy {
  const out: Accuracy = { linked: 0, called: 0, hit: 0, even: 0 };
  const used = new Set<string>();
  const now = list.filter((f) => f.version === BAR_VERSION);
  for (const m of matches) {
    const f = forecastOf(m, now.filter((x) => !used.has(x.id)));
    if (!f) continue;
    used.add(f.id);
    out.linked++;
    if (Math.abs(f.points - 50) < EVEN_MARGIN) out.even++;
    else {
      out.called++;
      if (f.points > 50 === (m.result === 'win')) out.hit++;
    }
  }
  return out;
}

/** Suas partidas por campeão. Refeitas e sem campeão reconhecido ficam de fora. */
export function recordOf(rows: { champion: string | null; result: string }[]): MyRecord {
  const out: MyRecord = {};
  for (const r of rows) {
    if (!r.champion || (r.result !== 'win' && r.result !== 'loss')) continue;
    const line = (out[r.champion] ??= { games: 0, wins: 0 });
    line.games++;
    if (r.result === 'win') line.wins++;
  }
  return out;
}

const LANE_IDS = ['top', 'jungle', 'mid', 'adc', 'support'];
/** Uma previsão vinda do servidor ou da cópia do aparelho; null quando a linha não serve. */
export function tidyForecast(raw: unknown): Forecast | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const d = (r.draft ?? r) as { allies?: unknown; enemies?: unknown };
  const team = (v: unknown) =>
    (Array.isArray(v) ? v : []).filter((p): p is Placed => typeof p?.id === 'string' && LANE_IDS.includes(p.lane)).map((p) => ({ id: p.id, lane: p.lane, sure: !!p.sure }));
  const points = Number(r.points);
  const at = r.at ?? r.created_at;
  if (typeof r.id !== 'string' || typeof at !== 'string' || typeof r.pick !== 'string' || !LANE_IDS.includes(r.lane as string) || !(points >= 0 && points <= 100)) return null;
  return {
    id: r.id, at, patch: typeof r.patch === 'string' ? r.patch : null, rank: r.rank as Rank, version: Number(r.version) || 0, points,
    lane: r.lane as Lane, pick: r.pick, allies: team(d.allies), enemies: team(d.enemies),
  };
}
export const toRow = (f: Forecast, uid: string) => ({
  id: f.id, user_id: uid, patch: f.patch, rank: f.rank, version: f.version, points: f.points, lane: f.lane, pick: f.pick,
  draft: { allies: f.allies, enemies: f.enemies }, created_at: f.at,
});

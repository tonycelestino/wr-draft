// O arquivo de partidas do usuário: como uma leitura vira uma partida guardada, como importações repetidas
// se juntam e o que o retrospecto conta. Só contas, sem rede nem tela (coberto por tests/matches.test.ts).
import { fingerprint, me, quickKey, toMatch, type Badge, type Lane, type ListRow, type MatchData, type MetaLite, type Result } from '../../supabase/functions/matches/core';
import { storedReading, tidyReport, type Reading } from '../../supabase/functions/matches/reading';

export type { Badge, GoldFrom, Item, Lane, ListRow, MatchData, MetaLite, Player, Result, Screen, Timeline } from '../../supabase/functions/matches/core';

/** Uma partida no arquivo. Só `detail` tem a partida inteira em `data`; `list` é uma linha do histórico do jogo. */
export interface Match {
  id: string;
  fingerprint: string;
  source: 'detail' | 'list';
  /** Data e hora como o jogo mostra ("2026-12-28T21:14:00"), sem fuso. Só a lista de histórico traz. */
  playedAt: string | null;
  result: Result;
  lane: Lane | null;
  champion: string | null;
  kills: number;
  deaths: number;
  assists: number;
  gold: number;
  badge: Badge | null;
  data: MatchData | null;
  /** A leitura em texto (duas listas). É o que as análises antigas têm, e o que a leitura nova também deixa. */
  analysis: string | null;
  /** A leitura rica: título, frases com origem e evidência, crítica do build, pergunta e plano. null nas análises antigas. */
  reading: Reading | null;
  /** O que o jogador contou sobre a partida e entrou na leitura. */
  report: string | null;
  createdAt: string;
}

/** Uma leitura conferida (com o "eu" marcado) vira uma partida do arquivo. null sem o jogador marcado. */
export function fromDetail(data: MatchData, id: string, now: string): Match | null {
  const mine = me(data);
  if (!mine) return null;
  return {
    id, fingerprint: fingerprint(data), source: 'detail', playedAt: null, result: data.result, lane: mine.lane, champion: mine.champion,
    kills: mine.kills, deaths: mine.deaths, assists: mine.assists, gold: mine.gold, badge: mine.badge, data, analysis: null, reading: null, report: null, createdAt: now,
  };
}

/** Uma linha da lista de histórico vira uma partida do arquivo. */
export function fromRow(row: ListRow, playedAt: string | null, id: string, now: string): Match {
  return {
    id, fingerprint: `l1-${playedAt ?? 'sem-data'}-${quickKey(row)}`, source: 'list', playedAt, result: row.result, lane: null, champion: row.champion,
    kills: row.kills, deaths: row.deaths, assists: row.assists, gold: row.gold, badge: row.badge, data: null, analysis: null, reading: null, report: null, createdAt: now,
  };
}

export interface Merge {
  /** Partidas novas. */
  add: Match[];
  /** Partidas que já existiam e ganharam dados (a mesma partida vista pela lista e pelo detalhe). */
  update: Match[];
  /** Quantas das recebidas já estavam no arquivo. */
  repeated: number;
}

/**
 * Junta uma importação ao arquivo sem duplicar. A mesma partida pode chegar duas vezes pelo mesmo caminho
 * (prints repetidos ou sobrepostos) ou por caminhos diferentes: a lista traz a data, o detalhe traz o resto.
 * As duas se reconhecem pelo placar e pelo ouro do jogador, que aparecem iguais nas duas telas.
 */
export function merge(existing: Match[], incoming: Match[]): Merge {
  const out: Merge = { add: [], update: [], repeated: 0 };
  const all = [...existing];
  const replace = (next: Match) => {
    all[all.findIndex((m) => m.id === next.id)] = next;
    const i = out.add.findIndex((m) => m.id === next.id);
    if (i >= 0) out.add[i] = next;
    else {
      const j = out.update.findIndex((m) => m.id === next.id);
      if (j >= 0) out.update[j] = next;
      else out.update.push(next);
    }
  };
  for (const m of incoming) {
    if (all.some((x) => x.fingerprint === m.fingerprint)) {
      out.repeated++;
      continue;
    }
    const key = quickKey(m);
    if (m.source === 'detail') {
      // A lista já tinha esta partida: ela ganha o detalhe e guarda a data
      const row = all.find((x) => x.source === 'list' && quickKey(x) === key);
      if (row) {
        replace({ ...m, id: row.id, playedAt: row.playedAt, createdAt: row.createdAt });
        continue;
      }
    } else {
      // O detalhe já estava aqui: com a mesma data é a mesma partida de novo; sem data, a lista só completa
      const detail = all.find((x) => x.source === 'detail' && quickKey(x) === key && (!x.playedAt || !m.playedAt || x.playedAt === m.playedAt));
      if (detail) {
        if (m.playedAt && !detail.playedAt) replace({ ...detail, playedAt: m.playedAt });
        else out.repeated++;
        continue;
      }
    }
    all.push(m);
    out.add.push(m);
  }
  return out;
}

/** Mais recentes primeiro. Partida sem data (só o detalhe) entra pela hora em que foi importada. */
export function byRecent(matches: Match[]): Match[] {
  const when = (m: Match) => m.playedAt ?? m.createdAt.slice(0, 19);
  return [...matches].sort((a, b) => (when(a) < when(b) ? 1 : when(a) > when(b) ? -1 : 0));
}

export interface Line {
  games: number;
  wins: number;
  /** Em %, sobre partidas com resultado (refazer não conta). null sem nenhuma. */
  winRate: number | null;
  kills: number;
  deaths: number;
  assists: number;
  /** (abates + assistências) / mortes, com as mortes valendo pelo menos 1. */
  kda: number;
  gold: number;
}
export interface ChampLine extends Line {
  champion: string;
}

export interface Retro {
  /** Partidas com resultado. */
  all: Line;
  remakes: number;
  /** As dez mais recentes com resultado; null com menos de dez no total. */
  recent: Line | null;
  /** A sequência atual de vitórias ou derrotas; null se só há uma partida ou a última foi refeita. */
  streak: { result: 'win' | 'loss'; count: number } | null;
  /** Por campeão, do mais jogado para o menos. Partida sem campeão reconhecido fica de fora. */
  champions: ChampLine[];
  mvp: number;
  svp: number;
  /** Quantas partidas não têm o campeão reconhecido. */
  unknown: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
function line(list: Match[]): Line {
  const n = list.length || 1;
  const sum = (f: (m: Match) => number) => list.reduce((s, m) => s + f(m), 0);
  const wins = list.filter((m) => m.result === 'win').length;
  const kills = sum((m) => m.kills);
  const deaths = sum((m) => m.deaths);
  const assists = sum((m) => m.assists);
  return {
    games: list.length, wins, winRate: list.length ? round1((wins / list.length) * 100) : null,
    kills: round1(kills / n), deaths: round1(deaths / n), assists: round1(assists / n),
    kda: Math.round(((kills + assists) / Math.max(1, deaths)) * 100) / 100, gold: Math.round(sum((m) => m.gold) / n),
  };
}

/** O retrospecto do arquivo: números do próprio jogador, sem IA. */
export function retrospect(matches: Match[]): Retro {
  const sorted = byRecent(matches);
  const played = sorted.filter((m) => m.result !== 'remake');
  const groups = new Map<string, Match[]>();
  for (const m of played) if (m.champion) groups.set(m.champion, [...(groups.get(m.champion) ?? []), m]);
  let streak: Retro['streak'] = null;
  if (sorted.length > 1 && sorted[0].result !== 'remake') {
    const result = sorted[0].result;
    let count = 0;
    for (const m of played) {
      if (m.result !== result) break;
      count++;
    }
    streak = { result, count };
  }
  return {
    all: line(played),
    remakes: sorted.length - played.length,
    recent: played.length >= 10 ? line(played.slice(0, 10)) : null,
    streak,
    champions: [...groups].map(([champion, list]) => ({ champion, ...line(list) })).sort((a, b) => b.games - a.games || (b.winRate ?? 0) - (a.winRate ?? 0)),
    mvp: sorted.filter((m) => m.badge === 'mvp').length,
    svp: sorted.filter((m) => m.badge === 'svp').length,
    unknown: played.filter((m) => !m.champion).length,
  };
}

/** A partir de quantas partidas com um campeão a taxa de vitória dele entra na comparação. */
export const MIN_GAMES = 3;

/** O campeão com a melhor e o com a pior taxa de vitória, entre os que têm partidas suficientes. null sem dois para comparar. */
export function extremes(retro: Retro): { best: ChampLine; worst: ChampLine } | null {
  const enough = retro.champions.filter((c) => c.games >= MIN_GAMES && c.winRate !== null);
  if (enough.length < 2) return null;
  const sorted = [...enough].sort((a, b) => b.winRate! - a.winRate! || b.games - a.games);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  return best.winRate === worst.winRate ? null : { best, worst };
}

const RESULTS: Result[] = ['win', 'loss', 'remake'];
const LANE_IDS: Lane[] = ['top', 'jungle', 'mid', 'adc', 'support'];
const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : null);

/**
 * Uma partida vinda do servidor ou da cópia do aparelho (colunas da tabela `matches`), conferida campo a campo.
 * null quando a linha não serve. A partida inteira (`data`) passa pela mesma conferência da leitura.
 */
export function tidyMatch(raw: unknown, meta: MetaLite): Match | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const result = RESULTS.find((x) => x === r.result);
  const kills = num(r.kills, 99);
  const deaths = num(r.deaths, 99);
  const assists = num(r.assists, 99);
  const gold = num(r.gold, 200_000);
  if (typeof r.id !== 'string' || typeof r.fingerprint !== 'string' || !result || kills === null || deaths === null || assists === null || gold === null) return null;
  const data = r.data ? toMatch(r.data, meta) : null;
  const source = r.source === 'detail' && data ? 'detail' : 'list';
  const playedAt = typeof r.played_at === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(r.played_at) ? r.played_at.slice(0, 19) : null;
  return {
    id: r.id, fingerprint: r.fingerprint, source, playedAt, result,
    lane: LANE_IDS.find((x) => x === r.lane) ?? null,
    champion: typeof r.champion === 'string' && meta.champions[r.champion] ? r.champion : null,
    kills, deaths, assists, gold,
    badge: r.badge === 'mvp' || r.badge === 'svp' ? r.badge : null,
    data,
    analysis: typeof r.analysis === 'string' && r.analysis.trim() ? r.analysis : null,
    reading: data ? storedReading(r.reading) : null,
    report: tidyReport(r.report),
    createdAt: typeof r.created_at === 'string' ? r.created_at : new Date(0).toISOString(),
  };
}

/** As colunas que o app escreve na tabela `matches` (a análise é só da função). */
export function toRow(m: Match, uid: string) {
  return {
    id: m.id, user_id: uid, fingerprint: m.fingerprint, source: m.source, played_at: m.playedAt, result: m.result, lane: m.lane, champion: m.champion,
    kills: m.kills, deaths: m.deaths, assists: m.assists, gold: m.gold, badge: m.badge, data: m.data,
  };
}

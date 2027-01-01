import type { Champion, Lane, Meta, Rank, Stat, Tier } from './types';


// No Capacitor, aponte VITE_DATA_BASE para a URL pública (GitHub Pages) para receber dados novos sem republicar o app.
export const DATA_BASE: string = import.meta.env.VITE_DATA_BASE ?? './data/';
const CACHE_KEY = 'wr-draft:meta';

export const LANES: { id: Lane; label: string }[] = [
  { id: 'top', label: 'Barão' },
  { id: 'jungle', label: 'Selva' },
  { id: 'mid', label: 'Meio' },
  { id: 'adc', label: 'Dragão' },
  { id: 'support', label: 'Suporte' },
];
export const RANKS: { id: Rank; label: string }[] = [
  { id: 'diamond', label: 'Diamante+' },
  { id: 'master', label: 'Mestre+' },
  { id: 'challenger', label: 'Desafiante' },
  { id: 'peak', label: 'Lendária' },
];
export const laneLabel = (l: Lane) => LANES.find((x) => x.id === l)!.label;
/** "no Barão", "na Selva": a rota com a preposição certa. */
export const atLane = (l: Lane) => `${l === 'jungle' ? 'na' : 'no'} ${laneLabel(l)}`;

export function cachedMeta(): Meta | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Meta) : null;
  } catch {
    return null;
  }
}

export async function fetchMeta(): Promise<Meta> {
  const res = await fetch(`${DATA_BASE}meta.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const meta = (await res.json()) as Meta;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(meta));
  } catch {
    /* armazenamento cheio: segue só em memória */
  }
  return meta;
}

/** Os dias que o sync guardou em data/history. Lista vazia quando não dá para ler (offline, app antigo). */
export async function fetchHistoryDates(): Promise<string[]> {
  try {
    const res = await fetch(`${DATA_BASE}history/index.json`, { cache: 'no-cache' });
    const body = res.ok ? ((await res.json()) as { dates?: unknown }) : null;
    return Array.isArray(body?.dates) ? body.dates.filter((d): d is string => typeof d === 'string') : [];
  } catch {
    return [];
  }
}

/** Um dia do histórico; null quando não dá para ler. */
export async function fetchSnapshot<T>(date: string): Promise<T | null> {
  try {
    const res = await fetch(`${DATA_BASE}history/${date}.json`);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

const DD = 'https://ddragon.leagueoflegends.com/cdn';
export const champIcon = (meta: Meta, c: Champion) => c.icon ?? `${DD}/${meta.ddragon}/img/champion/${c.id}.png`;
// Campeões com skin de Arcane no Data Dragon usam essa ilustração na ficha; os demais, a arte base.
const ARCANE_SKIN: Record<string, number> = { Jinx: 37, Vi: 29, Caitlyn: 28, Jayce: 24, Ekko: 36, Viktor: 24, Heimerdinger: 33, Singed: 28, Warwick: 56, Mel: 1 };
export const champSplash = (c: Champion) => c.splash ?? `${DD}/img/champion/splash/${c.id}_${ARCANE_SKIN[c.id] ?? 0}.jpg`;
export const assetIcon = (kind: 'items' | 'runes' | 'spells', slug: string) => `${DATA_BASE}img/${kind}/${slug}.png`;

// ---------- Força no meta ----------
export interface Standing {
  stat: Stat;
  power: number; // z-score dentro da rota/elo
  tier: Tier;
}

const tierOf = (z: number): Tier => (z > 1.3 ? 'S+' : z > 0.55 ? 'S' : z > -0.15 ? 'A' : z > -0.9 ? 'B' : 'C');

const standingsCache = new WeakMap<Meta, Map<string, Map<string, Standing>>>();

/** Classificação de todos os campeões de uma rota/elo, pela taxa de vitória ponderada por presença. */
export function standings(meta: Meta, lane: Lane, rank: Rank): Map<string, Standing> {
  let byKey = standingsCache.get(meta);
  if (!byKey) standingsCache.set(meta, (byKey = new Map()));
  const key = `${lane}:${rank}`;
  const hit = byKey.get(key);
  if (hit) return hit;

  const rows = Object.values(meta.champions).flatMap((c) => {
    const stat = c.stats[lane]?.[rank];
    // vitória manda; pick e ban altos indicam que o resultado se sustenta com volume
    return stat ? [{ id: c.id, stat, raw: stat.wr + 0.9 * Math.sqrt(stat.pr) + 0.35 * Math.sqrt(stat.br) }] : [];
  });
  const mean = rows.reduce((s, r) => s + r.raw, 0) / (rows.length || 1);
  const sd = Math.sqrt(rows.reduce((s, r) => s + (r.raw - mean) ** 2, 0) / (rows.length || 1)) || 1;
  const out = new Map<string, Standing>();
  for (const r of rows) {
    const power = (r.raw - mean) / sd;
    out.set(r.id, { stat: r.stat, power, tier: tierOf(power) });
  }
  byKey.set(key, out);
  return out;
}

/** A partir de quanto a taxa de vitória é pintada como forte, e abaixo de quanto como fraca. */
export const WR_STRONG = 52;
export const WR_WEAK = 49;
/**
 * A classe de cor de uma taxa de vitória: 'up' a partir de 52%, 'down' abaixo de 49%, neutra entre os dois.
 * Vale o número como aparece na tela (uma casa): 51,96% é mostrado como 52,0% e pinta como 52,0%.
 */
export function wrTone(wr: number): 'up' | 'down' | '' {
  const shown = Math.round(wr * 10) / 10;
  return shown >= WR_STRONG ? 'up' : shown < WR_WEAK ? 'down' : '';
}

/** Pontos da barra: "51,3", e "50" quando é redondo. */
export const fmtBar = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));
/** Quanto algo moveu a barra, com sinal: "+1,2", "−0,8", "0,0". */
export const fmtMove = (n: number) => {
  const v = Math.round(n * 10) / 10;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')}`;
};
export const fmtPct = (n: number) => `${n.toFixed(1)}%`;

export function fmtDate(iso: string) {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

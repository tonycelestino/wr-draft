// Histórico diário das estatísticas oficiais.
// Cada dia vira um arquivo pequeno em public/data/history/AAAA-MM-DD.json:
//   { date, ranks: { <elo>: { <rota>: { <campeão>: [vitória, pick, ban, posição oficial?] } } } }
// e public/data/history/index.json lista as datas guardadas, da mais antiga para a mais nova.
// A posição falta nos dias reconstruídos a partir de snapshots antigos do meta.json.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const KEEP_DAYS = 90;
/** Acima disso a comparação atravessa dias demais para ser lida como "variação recente". */
export const MAX_GAP_DAYS = 7;

const DAY = 24 * 60 * 60 * 1000;
const gapDays = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const round2 = (n) => +n.toFixed(2);

/** Snapshot compacto de um dia. `extra` recebe faixas que o app não usa (ex.: todos os elos), já no formato de `ranks`. */
export function toSnapshot(date, champions, extra = {}) {
  const ranks = structuredClone(extra);
  for (const c of Object.values(champions)) {
    for (const [lane, byRank] of Object.entries(c.stats)) {
      for (const [rank, s] of Object.entries(byRank)) {
        ((ranks[rank] ??= {})[lane] ??= {})[c.id] = s.pos == null ? [s.wr, s.pr, s.br] : [s.wr, s.pr, s.br, s.pos];
      }
    }
  }
  return { date, ranks };
}

/** A data guardada mais recente que seja anterior a `date` e não esteja longe demais. */
export function previousDate(dates, date) {
  const prev = dates.filter((d) => d < date).sort().at(-1);
  return prev && gapDays(prev, date) <= MAX_GAP_DAYS ? prev : null;
}

/**
 * Grava em cada estatística `d = [Δvitória, Δpick, Δban]` (pontos percentuais) em relação a `prev`.
 * Quem não tinha número naquele dia fica sem `d`. Devolve quantas estatísticas receberam variação.
 */
export function applyDeltas(champions, prev) {
  let n = 0;
  for (const c of Object.values(champions)) {
    for (const [lane, byRank] of Object.entries(c.stats)) {
      for (const [rank, s] of Object.entries(byRank)) {
        const old = prev?.ranks?.[rank]?.[lane]?.[c.id];
        if (!old) continue;
        s.d = [round2(s.wr - old[0]), round2(s.pr - old[1]), round2(s.br - old[2])];
        n++;
      }
    }
  }
  return n;
}

const readJson = async (file) => {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return null;
  }
};

/** Datas com arquivo no disco. O índice é derivado delas, então nunca aponta para um dia que não existe. */
async function storedDates(dir) {
  const files = await readdir(dir).catch(() => []);
  return files.map((f) => /^(\d{4}-\d{2}-\d{2})\.json$/.exec(f)?.[1]).filter(Boolean).sort();
}

export async function loadPrevious(dir, date) {
  const prev = previousDate(await storedDates(dir), date);
  return prev ? readJson(path.join(dir, `${prev}.json`)) : null;
}

/** Grava o dia, descarta o que passou da janela e reescreve o índice. Rodar duas vezes no mesmo dia dá o mesmo resultado. */
export async function saveSnapshot(dir, snapshot, keep = KEEP_DAYS) {
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${snapshot.date}.json`), JSON.stringify(snapshot));
  const dates = await storedDates(dir);
  const drop = dates.slice(0, Math.max(0, dates.length - keep));
  await Promise.all(drop.map((d) => rm(path.join(dir, `${d}.json`))));
  const kept = dates.slice(drop.length);
  await writeFile(path.join(dir, 'index.json'), JSON.stringify({ dates: kept }));
  return kept;
}

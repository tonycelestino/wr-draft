// Sincroniza os dados do app:
//  1. Estatísticas oficiais (win/pick/ban e posição no ranking, por rota e elo) — Tencent/Riot, servidor CN, atualizadas diariamente
//  2. Nomes, tags e artes dos campeões — Riot Data Dragon
//  3. Builds, runas, feitiços, ordem de skills, counters e sinergias (por rota) — WildRiftFire
// Gera public/data/meta.json e baixa os ícones de itens/runas/feitiços para public/data/img.
// Guarda também um snapshot das estatísticas por dia em public/data/history (ver scripts/history.mjs)
// e usa o dia anterior para gravar a variação de cada taxa.
//
// Uso: node scripts/sync.mjs [--only=garen,lux] [--no-images]
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseGuide, norm } from './parse-guide.mjs';
import { applyDeltas, loadPrevious, saveSnapshot, toSnapshot } from './history.mjs';
import { kitTraits } from './kit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'data');
const OUT_FILE = path.join(OUT_DIR, 'meta.json');
const HISTORY_DIR = path.join(OUT_DIR, 'history');
const UA = 'Mozilla/5.0 (compatible; wr-draft-sync/1.0)';
const WRF = 'https://www.wildriftfire.com';
const STATS_URL = 'https://mlol.qt.qq.com/go/lgame_battle_info/hero_rank_list_v2';
const HEROES_URL = 'https://game.gtimg.cn/images/lgamem/act/lrlib/js/heroList/hero_list.js';
const DD = 'https://ddragon.leagueoflegends.com';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  }),
);

// Rota no JSON oficial -> id interno
const POSITION = { 1: 'mid', 2: 'top', 3: 'adc', 4: 'support', 5: 'jungle' };
// Elo no JSON oficial -> id interno (abas da página oficial lolm.qq.com)
const RANK = { 1: 'diamond', 2: 'master', 3: 'challenger', 4: 'peak' };
// Faixa 0 = todos os elos somados. O app não mostra, mas o histórico guarda: o dia que passa não volta.
const RANK_ALL = '0';
const CN_ROLE = { 战士: 'Fighter', 法师: 'Mage', 刺客: 'Assassin', 坦克: 'Tank', 射手: 'Marksman', 辅助: 'Support' };
const CN_LANE = { 单人路: 'top', 打野: 'jungle', 中路: 'mid', 射手: 'adc', 辅助: 'support' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchRetry(url, { tries = 4, binary = false } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
    } catch (e) {
      lastErr = e;
      await sleep(1000 * 2 ** i);
    }
  }
  throw new Error(`${url}: ${lastErr.message}`);
}
const fetchJson = async (url) => JSON.parse(await fetchRetry(url));

async function pool(items, size, fn) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (queue.length) await fn(queue.shift());
    }),
  );
}

const exists = (p) => access(p).then(() => true, () => false);

async function main() {
  const previous = (await exists(OUT_FILE)) ? JSON.parse(await readFile(OUT_FILE, 'utf8')) : null;

  // ---------- 1. Data Dragon ----------
  const ddVersion = (await fetchJson(`${DD}/api/versions.json`))[0];
  const [ddEn, ddPt, ddFull] = await Promise.all([
    fetchJson(`${DD}/cdn/${ddVersion}/data/en_US/champion.json`),
    fetchJson(`${DD}/cdn/${ddVersion}/data/pt_BR/champion.json`),
    // Textos das habilidades, para saber quem tem cura, escudo e controle. Sem isso o sync segue, só sem `kit`.
    fetchJson(`${DD}/cdn/${ddVersion}/data/en_US/championFull.json`).catch(() => ({ data: {} })),
  ]);
  const ddByNorm = new Map();
  for (const c of Object.values(ddEn.data)) {
    ddByNorm.set(norm(c.id), c);
    ddByNorm.set(norm(c.name), c);
  }

  const fromDd = (dd, lanes) => {
    const pt = ddPt.data[dd.id];
    const kit = kitTraits(ddFull.data?.[dd.id]);
    return {
      ...(kit ? { kit } : {}),
      id: dd.id,
      name: pt?.name ?? dd.name,
      title: pt?.title ?? dd.title,
      tags: dd.tags,
      dmg: Math.abs(dd.info.attack - dd.info.magic) <= 1 ? 'mix' : dd.info.magic > dd.info.attack ? 'ap' : 'ad',
      lanes,
      stats: {},
      builds: [],
      counters: [],
      synergies: [],
    };
  };

  // ---------- 2. Estatísticas oficiais ----------
  const [statsRaw, heroesRaw] = await Promise.all([fetchJson(STATS_URL), fetchJson(HEROES_URL)]);
  const heroList = heroesRaw.heroList;
  const champions = {};
  const byHeroId = {};
  for (const h of Object.values(heroList)) {
    const key = /Posters\/(.+?)_\d+\.\w+$/.exec(h.poster)?.[1];
    const dd = key && ddByNorm.get(norm(key));
    if (!key) continue;
    const lanes = h.lane.split(';').map((l) => CN_LANE[l]).filter(Boolean);
    if (dd) {
      champions[dd.id] = byHeroId[h.heroId] = fromDd(dd, lanes);
    } else {
      // Campeão exclusivo do Wild Rift (fora do Data Dragon): usa nome e artes oficiais da Tencent
      const tags = h.roles.map((r) => CN_ROLE[r]).filter(Boolean);
      champions[key] = byHeroId[h.heroId] = {
        id: key,
        name: key,
        title: '',
        tags,
        dmg: tags.includes('Mage') || tags.includes('Support') ? 'ap' : 'ad',
        lanes,
        icon: h.avatar,
        splash: h.poster,
        stats: {},
        builds: [],
        counters: [],
        synergies: [],
      };
      ddByNorm.set(norm(key), { id: key });
    }
  }

  let statsDate = null;
  const allRanks = {};
  for (const [rankKey, byPos] of Object.entries(statsRaw.data)) {
    const rank = RANK[rankKey];
    if (!rank && rankKey !== RANK_ALL) continue;
    for (const [posKey, rows] of Object.entries(byPos)) {
      const lane = POSITION[posKey];
      if (!lane) continue;
      for (const r of rows) {
        const c = byHeroId[r.hero_id];
        if (!c) continue;
        const stat = {
          wr: +(+r.win_rate * 100).toFixed(2),
          pr: +(+r.appear_rate * 100).toFixed(2),
          br: +(+r.forbid_rate * 100).toFixed(2),
        };
        // `strength` é a posição do campeão no ranking oficial da rota (1 = o mais forte)
        const pos = Number.parseInt(r.strength, 10);
        if (pos > 0) stat.pos = pos;
        if (rank) {
          statsDate = r.dtstatdate;
          (c.stats[lane] ??= {})[rank] = stat;
        } else {
          (allRanks[lane] ??= {})[c.id] = [stat.wr, stat.pr, stat.br, ...(stat.pos ? [stat.pos] : [])];
        }
      }
    }
  }
  if (!statsDate) throw new Error('Estatísticas oficiais vieram vazias');
  statsDate = `${statsDate.slice(0, 4)}-${statsDate.slice(4, 6)}-${statsDate.slice(6, 8)}`;

  // ---------- 3. Builds (WildRiftFire) ----------
  const home = await fetchRetry(`${WRF}/`);
  let slugs = [...new Set([...home.matchAll(/href="\/guide\/([a-z0-9-]+)"/g)].map((m) => m[1]))];
  if (args.only) slugs = slugs.filter((s) => args.only.split(',').includes(s));
  if (slugs.length < 50 && !args.only) throw new Error(`Só ${slugs.length} guias encontrados — layout mudou?`);

  const slugToId = (slug) => ddByNorm.get(norm(slug.replace(/-amp-/g, '-')))?.id ?? ddByNorm.get(norm(slug.split('-')[0]))?.id;
  const assets = { items: {}, runes: {}, spells: {} };
  const patches = {};
  const failed = [];

  await pool(slugs, 3, async (slug) => {
    const id = slugToId(slug);
    if (!id) {
      console.warn(`! guia sem campeão correspondente: ${slug}`);
      return;
    }
    // Campeões ainda fora da lista oficial CN entram sem estatísticas
    const champ = (champions[id] ??= fromDd(ddEn.data[id], []));
    try {
      const g = parseGuide(await fetchRetry(`${WRF}/guide/${slug}`));
      if (!g.builds.length) throw new Error('nenhuma build extraída');
      // Por rota: quem countera e quem combina, com a rota em que o outro joga
      const linked = (list) => list.map((l) => ({ id: slugToId(l.slug), lane: l.lane })).filter((l) => l.id && l.id !== id);
      champ.builds = g.builds.map((b) => ({ ...b, counters: linked(b.counters), synergies: linked(b.synergies) }));
      if (!champ.lanes.length) champ.lanes = g.builds.map((b) => b.lane);
      champ.counters = g.counters.map(slugToId).filter(Boolean);
      champ.synergies = g.synergies.map(slugToId).filter(Boolean);
      champ.source = `${WRF}/guide/${slug}`;
      if (g.patch) patches[g.patch] = (patches[g.patch] ?? 0) + 1;
      for (const kind of Object.keys(assets)) Object.assign(assets[kind], g.assets[kind]);
    } catch (e) {
      failed.push(slug);
      console.warn(`! ${slug}: ${e.message}`);
    }
    await sleep(250);
  });

  // Mantém os dados anteriores de quem falhou nesta rodada (ou ficou fora do --only)
  for (const [id, c] of Object.entries(champions)) {
    const old = previous?.champions?.[id];
    if (!c.builds.length && old?.builds?.length) {
      Object.assign(c, { builds: old.builds, counters: old.counters, synergies: old.synergies, source: old.source });
    }
  }
  for (const kind of Object.keys(assets)) assets[kind] = { ...previous?.[kind], ...assets[kind] };

  // Sem build e sem estatística não há o que mostrar
  for (const [id, c] of Object.entries(champions)) {
    if (!c.builds.length && !Object.keys(c.stats).length) delete champions[id];
  }

  const withBuild = Object.values(champions).filter((c) => c.builds.length).length;
  console.log(`builds: ${withBuild}/${Object.keys(champions).length} campeões, ${failed.length} falhas`);
  if (!args.only && failed.length > slugs.length * 0.3) {
    throw new Error(`Muitas falhas ao extrair builds (${failed.length}/${slugs.length}) — abortando sem sobrescrever`);
  }

  // ---------- 4. Ícones ----------
  if (!args['no-images']) {
    const jobs = [];
    for (const [kind, map] of Object.entries(assets)) {
      for (const [slug, a] of Object.entries(map)) jobs.push({ kind, slug, src: a.src });
    }
    await pool(jobs, 4, async ({ kind, slug, src }) => {
      const file = path.join(OUT_DIR, 'img', kind, `${slug}.png`);
      if (!src || (await exists(file))) return;
      try {
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, await fetchRetry(src, { binary: true }));
      } catch (e) {
        console.warn(`! ícone ${kind}/${slug}: ${e.message}`);
      }
    });
  }
  const strip = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, { name: v.name, ...(v.tree && { tree: v.tree }), ...(v.keystone && { keystone: true }) }]));

  // ---------- 5. Histórico diário e variação ----------
  // O snapshot sai antes das variações: o arquivo do dia guarda só os números do dia.
  const snapshot = toSnapshot(statsDate, champions, Object.keys(allRanks).length ? { all: allRanks } : {});
  const before = await loadPrevious(HISTORY_DIR, statsDate);
  const moved = before ? applyDeltas(champions, before) : 0;

  const patch = Object.entries(patches).sort((a, b) => b[1] - a[1])[0]?.[0] ?? previous?.patch ?? null;
  const meta = {
    updatedAt: new Date().toISOString(),
    statsDate,
    ...(moved > 0 && { deltaFrom: before.date }),
    patch,
    ddragon: ddVersion,
    champions,
    items: strip(assets.items),
    runes: strip(assets.runes),
    spells: strip(assets.spells),
  };
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(OUT_FILE, JSON.stringify(meta));
  const days = await saveSnapshot(HISTORY_DIR, snapshot);
  console.log(`histórico: ${days.length} dia(s) guardado(s)${moved ? `, variação desde ${before.date} em ${moved} estatísticas` : ', sem dia anterior para comparar'}`);
  console.log(`ok: ${OUT_FILE} (stats ${meta.statsDate}, patch ${patch})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

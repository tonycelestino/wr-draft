// Catálogo de itens do Wild Rift → public/data/items.json + ícones em public/data/img/items.
//
// Três fontes, cada uma com um papel:
//   - Biblioteca oficial (Tencent/Riot CN): a verdade de preço, atributos, receita e texto do efeito. Em chinês.
//   - Fichas do WildRiftFire: nome, efeitos e ícone em inglês. Pode estar atrasada em preço — por isso o preço é o oficial.
//   - Data Dragon (LoL de PC): só a ponte do nome chinês para o nome em inglês.
//
// A lista oficial é lida a cada rodada (um pedido). As ~260 fichas só são baixadas de novo quando a lista
// oficial mudou, quando o catálogo tem mais de uma semana ou com --force.
//
// Uso: node scripts/items.mjs [--force] [--no-images]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';
import { exists, fetchJson, fetchRetry, pool, sleep } from './net.mjs';

const WRF = 'https://www.wildriftfire.com';
const EQUIP_URL = 'https://game.gtimg.cn/images/lgamem/act/lrlib/js/equip/equip.js';
const DD = 'https://ddragon.leagueoflegends.com';
const WEEK = 7 * 24 * 3600 * 1000;

// Rótulo oficial do atributo → chave do catálogo. Valor com % ganha o sufixo Pct (moveSpeed 45, moveSpeedPct 4).
const ZH_STAT = {
  最大生命值: 'health',
  最大法力值: 'mana',
  攻击力: 'attackDamage',
  法术强度: 'abilityPower',
  护甲: 'armor',
  魔法抗性: 'magicResist',
  攻击速度: 'attackSpeed',
  暴击率: 'critChance',
  技能急速: 'abilityHaste',
  移动速度: 'moveSpeed',
  护甲穿透: 'armorPen',
  护甲穿透率: 'armorPen',
  法术穿透: 'magicPen',
  基础生命回复: 'healthRegen',
  基础法力回复: 'manaRegen',
  韧性: 'tenacity',
  物理吸血: 'physicalVamp',
};
const LEVEL = { 初级: 1, 中级: 2, 高级: 3 };

// Atributos usados para reconhecer a mesma peça nas duas fontes quando o nome não ajuda
const SIGNATURE = {
  Health: 'health',
  Mana: 'mana',
  'Attack Damage': 'attackDamage',
  'Ability Power': 'abilityPower',
  Armor: 'armor',
  'Magic Resist': 'magicResist',
  'Attack Speed': 'attackSpeedPct',
  'Critical Strike Chance': 'critChancePct',
};

// Pares que nem o nome nem os atributos resolvem; conferidos pelo ícone (id oficial → slug da ficha)
const MANUAL = { 2113: 'ring-of-revelation', 2326: 'jaurims-fist', 2408: 'gluttonous-greaves' };

export const slugify = (name) =>
  name
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// "Lord Dominik's Regards" (PC) e "Lord Dominik's Regard" (Wild Rift) são a mesma peça
const nameKey = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/s$/, '');

/** Um item da biblioteca oficial: atributos e efeitos saem do texto, que é o que o jogo mostra. */
export function parseEquip(raw) {
  const stats = {};
  const rest = [];
  let inStats = true;
  for (const line of String(raw.description?.[0] ?? '').split('\n')) {
    const text = line.trim();
    const m = inStats && /^\S*\s*\+\s*([\d.]+)(%?)\s*(\S+)$/.exec(text);
    const key = m && ZH_STAT[m[3]];
    if (key) stats[key + (m[2] ? 'Pct' : '')] = Number(m[1]);
    else {
      if (text) inStats = false;
      rest.push(text);
    }
  }
  const official = rest
    .join('\n')
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);
  return {
    id: Number(raw.equipId),
    zh: raw.name,
    cost: Number(raw.price) || 0,
    tier: LEVEL[raw.level] ?? 0,
    type: raw.type,
    from: (raw.from ?? []).map(Number),
    stats,
    official,
    icon: raw.iconPath,
  };
}

/** Uma ficha do WildRiftFire (/ajax/tooltip). Id sem ficha devolve null. */
export function parseTooltip(html, id) {
  const $ = load(html);
  const root = $('.tt--item');
  const name = root.find('.tt__info__title span').first().text().trim();
  const slug = /\/images\/items\/([^/."]+)\.png/.exec(root.find('.tt__image img').attr('src') ?? '')?.[1];
  if (!name || !slug) return null;
  const stats = root
    .find('.tt__info__stats > span')
    .map((_, el) => {
      const value = $(el).children('span').first().text().trim();
      return [[value, $(el).text().replace(value, '').trim()]];
    })
    .get();
  const effects = (root.find('.tt__info__uniques').html() ?? '')
    .split(/<br\s*\/?>/i)
    .map((part) => load(`<i>${part}</i>`).text().replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return { id, slug, name, cost: Number(root.find('.tt__info__cost span').first().text().replace(/\D/g, '')) || 0, stats, effects };
}

const sheetSignature = (sheet) => {
  const s = {};
  for (const [value, label] of sheet.stats) if (SIGNATURE[label]) s[SIGNATURE[label]] = Number(value.replace(/[^\d.]/g, ''));
  return s;
};
const signature = (cost, stats) => {
  const keys = Object.values(SIGNATURE).filter((k) => stats[k] != null).sort();
  return keys.length ? `${cost}|${keys.map((k) => `${k}=${stats[k]}`).join(',')}` : null;
};

/**
 * Junta as fontes num catálogo por slug.
 * @param equips itens de parseEquip
 * @param sheets fichas de parseTooltip
 * @param pcNames Map nome chinês → nomes em inglês no LoL de PC
 */
export function buildCatalog(equips, sheets, pcNames = new Map()) {
  const byName = new Map();
  for (const sheet of sheets) byName.set(nameKey(sheet.name), [...(byName.get(nameKey(sheet.name)) ?? []), sheet]);
  const bySlug = new Map(sheets.map((s) => [s.slug, s]));
  const ordered = [...equips].sort((a, b) => a.id - b.id);
  const english = (e) => [...new Set([...(pcNames.get(e.zh) ?? [])].map(nameKey))];
  const named = (e) => english(e).flatMap((key) => byName.get(key) ?? []);

  const pair = new Map(); // id oficial → ficha
  for (const e of ordered) if (MANUAL[e.id] && bySlug.has(MANUAL[e.id])) pair.set(e.id, bySlug.get(MANUAL[e.id]));
  // 1. Mesmo nome e mesmo preço
  for (const e of ordered) {
    const cands = named(e);
    if (!pair.has(e.id) && cands.length === 1 && cands[0].cost === e.cost) pair.set(e.id, cands[0]);
  }
  // 2. Mesmo preço e mesmos atributos, entre as fichas que sobraram. Item com nome em inglês conhecido
  //    e sem ficha com esse nome fica de fora: peça de nome diferente com os mesmos números é outra peça.
  const used = new Set([...pair.values()].map((s) => s.id));
  const bySig = new Map();
  for (const sheet of sheets) {
    const sig = signature(sheet.cost, sheetSignature(sheet));
    if (sig && !used.has(sheet.id)) bySig.set(sig, [...(bySig.get(sig) ?? []), sheet]);
  }
  for (const e of ordered) {
    if (pair.has(e.id) || (english(e).length && !named(e).length)) continue;
    const cands = bySig.get(signature(e.cost, e.stats)) ?? [];
    if (cands.length === 1) pair.set(e.id, cands[0]);
  }
  // 3. Mesmo nome com preço diferente: a ficha está atrasada, vale o preço oficial
  for (const e of ordered) {
    const cands = named(e);
    if (!pair.has(e.id) && cands.length === 1) pair.set(e.id, cands[0]);
  }

  const items = {};
  const slugOf = new Map();
  for (const e of ordered) {
    const sheet = pair.get(e.id);
    const pc = [...(pcNames.get(e.zh) ?? [])].sort((a, b) => a.length - b.length || a.localeCompare(b));
    const name = sheet?.name ?? (english(e).length === 1 ? pc[0] : null);
    const base = sheet?.slug ?? (name ? slugify(name) : `item-${e.id}`);
    const slug = items[base] ? `${base}-${e.id}` : base;
    slugOf.set(e.id, slug);
    items[slug] = {
      id: e.id,
      name: name ?? e.zh,
      zh: e.zh,
      cost: e.cost,
      tier: e.tier,
      type: e.type,
      ...(slug !== base && { variantOf: base }),
      stats: e.stats,
      ...(sheet?.effects.length && { effects: sheet.effects }),
      ...(e.official.length && { official: e.official }),
      ...(sheet && { wrf: sheet.id }),
    };
  }
  // Receita nos dois sentidos, já em slugs
  for (const e of ordered) {
    const from = e.from.map((id) => slugOf.get(id)).filter(Boolean);
    if (!from.length) continue;
    items[slugOf.get(e.id)].from = from;
    for (const part of new Set(from)) (items[part].into ??= []).push(slugOf.get(e.id));
  }
  const unpaired = sheets.filter((s) => ![...pair.values()].includes(s));
  return { items, pairs: pair, slugOf, unpaired };
}

async function fetchSheets(log) {
  const sheets = [];
  // Os ids são corridos; para quando um lote inteiro vem vazio
  for (let start = 1; start < 2000; start += 30) {
    const ids = Array.from({ length: 30 }, (_, i) => start + i);
    const batch = [];
    await pool(ids, 3, async (id) => {
      const sheet = parseTooltip(await fetchRetry(`${WRF}/ajax/tooltip?relation_type=Item&relation_id=${id}&lang=en`), id);
      if (sheet) batch.push(sheet);
      await sleep(250);
    });
    if (!batch.length) break;
    sheets.push(...batch);
  }
  log(`itens: ${sheets.length} fichas em inglês`);
  return sheets.sort((a, b) => a.id - b.id);
}

async function fetchPcNames(ddVersion) {
  const version = ddVersion ?? (await fetchJson(`${DD}/api/versions.json`))[0];
  const [zh, en] = await Promise.all(['zh_CN', 'en_US'].map((lang) => fetchJson(`${DD}/cdn/${version}/data/${lang}/item.json`)));
  const names = new Map();
  for (const [id, item] of Object.entries(zh.data)) {
    if (en.data[id]) names.set(item.name, (names.get(item.name) ?? new Set()).add(en.data[id].name));
  }
  return names;
}

export async function syncItems({ outDir, ddVersion, force = false, images = true, log = console.log }) {
  const outFile = path.join(outDir, 'items.json');
  const previous = (await exists(outFile)) ? JSON.parse(await readFile(outFile, 'utf8')) : null;
  const library = await fetchJson(EQUIP_URL);
  const equips = (library.equipList ?? []).map(parseEquip);
  if (equips.length < 150) throw new Error(`só ${equips.length} itens na biblioteca oficial — formato mudou?`);

  const fresh = previous && previous.source?.fileTime === library.fileTime && Date.now() - Date.parse(previous.updatedAt) < WEEK;
  if (fresh && !force) return log(`itens: catálogo em dia (${Object.keys(previous.items).length} itens, biblioteca ${library.fileTime})`);

  const [sheets, pcNames] = await Promise.all([fetchSheets(log), fetchPcNames(ddVersion)]);
  if (sheets.length < 100) throw new Error(`só ${sheets.length} fichas em inglês — layout mudou?`);
  const { items, pairs, unpaired } = buildCatalog(equips, sheets, pcNames);

  // Ícone: quem já tem arquivo (as builds do app) fica como está. Para os novos, a arte oficial,
  // que é a do jogo de hoje; quando o servidor oficial não tem a imagem, a da ficha.
  const dir = path.join(outDir, 'img', 'items');
  await mkdir(dir, { recursive: true });
  const bySheet = new Map(sheets.map((s) => [s.id, s]));
  const byId = new Map(equips.map((e) => [e.id, e]));
  await pool(Object.entries(items), 4, async ([slug, item]) => {
    const file = path.join(dir, `${slug}.png`);
    if (!(await exists(file)) && images) {
      const sources = [byId.get(item.id).icon, item.wrf && `${WRF}/images/items/${bySheet.get(item.wrf).slug}.png`].filter(Boolean);
      for (const src of sources) {
        // Uma tentativa só: parte dos ícones oficiais simplesmente não existe no servidor
        const png = await fetchRetry(src, { binary: true, tries: 1 }).catch(() => null);
        if (!png || png[0] === 0x3c) continue; // 0x3c = '<': página de erro no lugar da imagem
        await writeFile(file, png);
        break;
      }
    }
    if (await exists(file)) item.img = true;
  });

  const count = (fn) => Object.values(items).filter(fn).length;
  const catalog = {
    updatedAt: new Date().toISOString(),
    source: { version: library.version, fileTime: library.fileTime },
    items,
  };
  await writeFile(outFile, JSON.stringify(catalog));
  log(
    `itens: ${Object.keys(items).length} no catálogo (${pairs.size} com ficha em inglês, ${count((i) => i.img)} com ícone, ` +
      `${count((i) => i.name === i.zh)} só com nome oficial); ${unpaired.length} fichas antigas ficaram de fora`,
  );
  return catalog;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data');
  const flags = process.argv.slice(2);
  syncItems({ outDir, force: flags.includes('--force'), images: !flags.includes('--no-images') }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

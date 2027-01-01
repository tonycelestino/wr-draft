// Monta public/data/img/portraits.json: os retratos oficiais dos campeões do Wild Rift numa imagem só.
// É com eles que a importação de partidas reconhece os campeões dos prints, no aparelho e sem IA (src/matches/vision.ts).
// A arte do Wild Rift difere da do Data Dragon em alguns campeões; por isso a fonte é a lista oficial da Tencent.
//
// Uso: node scripts/portraits.mjs   (roda junto com `npm run sync`; sem campeão novo, não baixa nada)
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { norm } from './parse-guide.mjs';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data');
const OUT = path.join(DATA, 'img', 'portraits.json');
const HEROES_URL = 'https://game.gtimg.cn/images/lgamem/act/lrlib/js/heroList/hero_list.js';
const SIZE = 48;
const COLS = 12;

async function get(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (i === tries) throw new Error(`${url}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
}

const meta = JSON.parse(await readFile(path.join(DATA, 'meta.json'), 'utf8'));
const byNorm = new Map(Object.keys(meta.champions).map((id) => [norm(id), id]));
const { heroList } = JSON.parse((await get(HEROES_URL)).toString('utf8'));
const faces = Object.values(heroList)
  .map((h) => ({ id: byNorm.get(norm(/Posters\/(.+?)_\d+\.\w+$/.exec(h.poster)?.[1] ?? '')), url: h.avatar }))
  .filter((f) => f.id && f.url)
  .sort((a, b) => (a.id < b.id ? -1 : 1));
if (faces.length < 100) throw new Error(`Só ${faces.length} retratos: a lista oficial mudou?`);

const source = faces.map((f) => `${f.id} ${f.url}`).join('\n');
const old = await readFile(OUT, 'utf8').then(JSON.parse, () => null);
if (old?.source === source && !process.argv.includes('--force')) {
  console.log(`Retratos: ${faces.length}, sem mudança`);
} else {
  const tiles = [];
  for (let i = 0; i < faces.length; i += 12) {
    tiles.push(...(await Promise.all(faces.slice(i, i + 12).map(async (f) => sharp(await get(f.url)).flatten({ background: '#000' }).resize(SIZE, SIZE, { fit: 'fill' }).png().toBuffer()))));
  }
  const image = await sharp({ create: { width: COLS * SIZE, height: Math.ceil(tiles.length / COLS) * SIZE, channels: 3, background: '#000' } })
    .composite(tiles.map((input, i) => ({ input, left: (i % COLS) * SIZE, top: Math.floor(i / COLS) * SIZE })))
    .webp({ quality: 88 })
    .toBuffer();
  await writeFile(OUT, JSON.stringify({ size: SIZE, cols: COLS, ids: faces.map((f) => f.id), image: `data:image/webp;base64,${image.toString('base64')}`, source }));
  console.log(`Retratos: ${faces.length} gravados`);
}
const missing = Object.keys(meta.champions).filter((id) => !faces.some((f) => f.id === id));
if (missing.length) console.log(`Sem retrato oficial: ${missing.join(', ')}`);

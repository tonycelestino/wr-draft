// Prepara as ilustrações dos campeões para o vídeo: cor ampliada, recorte do personagem e fundo sem o personagem.
// As ilustrações são da Riot Games (Data Dragon). O recorte usa @imgly/background-removal-node, que não é
// dependência do projeto: `npm i --no-save @imgly/background-removal-node` antes de rodar.
//   node promo/tools/art.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import sharp from 'sharp';

const require = createRequire(import.meta.url);
const entry = require.resolve(process.env.IMGLY ?? '@imgly/background-removal-node');
const { removeBackground } = require(entry);
// o modelo vem dentro do pacote, ao lado do código
const publicPath = `file://${entry.replace(/[^/]+$/, '')}`;

// Sem argumentos, prepara o elenco do vídeo em promo/art. Para outros campeões (os das imagens):
//   node promo/tools/art.mjs --out promo/posts/art Hwei Skarner:0 Lux
const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
const OUT = outAt >= 0 ? `${args.splice(outAt, 2)[1].replace(/\/$/, '')}/` : new URL('../art/', import.meta.url).pathname;
const DD = 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash';
// id do campeão → número da skin (as de Arcane, como em src/data.ts)
export const CAST = { Vi: 29, Jinx: 37, Caitlyn: 28, Ekko: 36, Jayce: 24, Viktor: 24, Mel: 0, Ambessa: 0, Warwick: 56 };

mkdirSync(OUT, { recursive: true });
const list = args.length ? Object.fromEntries(args.map((a) => [a.split(':')[0], Number(a.split(':')[1] ?? 0)])) : CAST;
const meta = existsSync(`${OUT}cast.json`) ? JSON.parse(readFileSync(`${OUT}cast.json`, 'utf8')) : {};
for (const [id, skin] of Object.entries(list)) {
  const src = Buffer.from(await (await fetch(`${DD}/${id}_${skin}.jpg`)).arrayBuffer());
  const { width: w, height: h } = await sharp(src).metadata();

  // 1. recorte: o alfa do personagem
  const cut = Buffer.from(await (await removeBackground(new Blob([src], { type: 'image/jpeg' }), { publicPath, model: 'medium', output: { format: 'image/png' } })).arrayBuffer());
  const matte = await sharp(cut).extractChannel('alpha').raw().toBuffer();

  // 2. fundo sem o personagem: média dos vizinhos de fora do recorte (o fundo sempre aparece desfocado)
  const grown = await sharp(matte, { raw: { width: w, height: h, channels: 1 } }).dilate(14).blur(6).raw().toBuffer();
  const rgb = await sharp(src).removeAlpha().raw().toBuffer();
  const keep = Buffer.alloc(w * h);
  const held = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const k = 255 - grown[i];
    keep[i] = k;
    for (let c = 0; c < 3; c++) held[i * 3 + c] = (rgb[i * 3 + c] * k) / 255;
  }
  let fill = Buffer.from(rgb);
  // do mais largo para o mais estreito: o estreito acerta perto da borda, o largo cobre o miolo
  for (const sigma of [90, 40, 16]) {
    const a = await sharp(held, { raw: { width: w, height: h, channels: 3 } }).blur(sigma).raw().toBuffer();
    const b = await sharp(keep, { raw: { width: w, height: h, channels: 1 } }).blur(sigma).raw().toBuffer();
    for (let i = 0; i < w * h; i++) {
      if (b[i] < (sigma === 90 ? 1 : 24)) continue;
      for (let c = 0; c < 3; c++) fill[i * 3 + c] = Math.min(255, (a[i * 3 + c] * 255) / b[i]);
    }
  }
  const bg = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const m = grown[i] / 255;
    for (let c = 0; c < 3; c++) bg[i * 3 + c] = rgb[i * 3 + c] * (1 - m) + fill[i * 3 + c] * m;
  }

  await sharp(src).resize(w * 2, h * 2, { kernel: 'lanczos3' }).sharpen({ sigma: 0.8, m1: 0.6, m2: 1.2 }).jpeg({ quality: 88, mozjpeg: true }).toFile(`${OUT}${id}.jpg`);
  await sharp(matte, { raw: { width: w, height: h, channels: 1 } }).png({ compressionLevel: 9 }).toFile(`${OUT}${id}.m.png`);
  await sharp(bg, { raw: { width: w, height: h, channels: 3 } }).blur(1.2).jpeg({ quality: 82, mozjpeg: true }).toFile(`${OUT}${id}.bg.jpg`);
  meta[id] = { w, h, skin };
  console.log(id, w, h);
}
writeFileSync(`${OUT}cast.json`, JSON.stringify(meta));

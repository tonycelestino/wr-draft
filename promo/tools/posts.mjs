// As imagens para o Instagram: abre promo/posts.html num Chromium sem janela e fotografa cada quadro.
//
//   node promo/tools/posts.mjs                 todos os posts, em promo/out/posts
//   node promo/tools/posts.mjs --only 12,14    só os posts cujo id começa com 12 ou 14
//   node promo/tools/posts.mjs --png           PNG em vez de JPEG
//
// Para cada quadro saem dois arquivos: o 9:16 inteiro (Stories, Reels, capa) em stories/ e o recorte 4:5 do
// meio (feed) em feed/. As legendas vão todas para legendas.md.

import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? def : process.argv[i + 1]; };
const only = arg('only', null)?.split(',');
const png = process.argv.includes('--png');
const out = arg('out', `${root}out/posts`);
const ext = png ? 'png' : 'jpg';
const shot = png ? { type: 'png' } : { type: 'jpeg', quality: 95 };
const FEED = { x: 0, y: 285, width: 1080, height: 1350 }; // o 4:5 que o feed mostra de uma imagem 9:16
const EXE = existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined;

const server = await createServer({ configFile: `${root}vite.config.js`, server: { port: 4322, strictPort: false }, logLevel: 'error' });
await server.listen();
const { POSTS } = await server.ssrLoadModule('/posts/content.js');

// Miniaturas dos campeões citados nos raios-X: baixa do Data Dragon as que faltarem.
mkdirSync(`${root}posts/art/icons`, { recursive: true });
for (const f of POSTS.flatMap((p) => p.frames).filter((fr) => fr.tpl === 'xray')) {
  for (const { id } of [...f.counters, ...f.synergies]) {
    const file = `${root}posts/art/icons/${id}.jpg`;
    if (existsSync(file)) continue;
    const res = await fetch(`https://ddragon.leagueoflegends.com/cdn/img/champion/tiles/${id}_0.jpg`);
    if (res.ok) writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    else console.error(`sem miniatura de ${id}`);
  }
}
const browser = await chromium.launch({
  executablePath: EXE,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-checker-imaging', '--hide-scrollbars', '--force-color-profile=srgb'],
});
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('erro na página:', e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.error('console:', m.text()); });
await page.goto(`${server.resolvedUrls.local[0]}posts.html?render&v=9x16`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 120000 });

const frames = (await page.evaluate(() => window.FRAMES)).filter((f) => !only || only.some((o) => f.id.startsWith(o)));
if (!only) rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/stories`, { recursive: true });
mkdirSync(`${out}/feed`, { recursive: true });

for (const f of frames) {
  await page.evaluate((key) => window.showPost(key), f.key);
  const name = f.n > 1 ? `${f.id}-${f.i + 1}` : f.id;
  await page.screenshot({ path: `${out}/stories/${name}.${ext}`, ...shot });
  await page.screenshot({ path: `${out}/feed/${name}.${ext}`, clip: FEED, ...shot });
  console.log(name);
}

const md = ['# WR Draft · legendas dos posts', '',
  'Cada post tem duas versões da imagem: `stories/` (9:16, 1080×1920) e `feed/` (4:5, 1080×1350).',
  'Nos carrosséis, publique os quadros na ordem do número no fim do nome do arquivo.', ''];
for (const p of POSTS) {
  const n = p.frames.length;
  md.push(`## ${p.id}`, '', `- Formato: ${n > 1 ? `carrossel de ${n} imagens` : 'imagem única'} · ${p.uso}`,
    `- Arquivos: ${n > 1 ? `\`${p.id}-1\` a \`${p.id}-${n}\`` : `\`${p.id}\``}`, '', '```', p.caption, '```', '');
}
writeFileSync(`${out}/legendas.md`, md.join('\n'));
console.log(`${frames.length} imagens em ${out}`);
await browser.close();
await server.close();

// Render do vídeo: abre a página num Chromium sem janela, avança quadro a quadro com seek(t)
// e manda cada quadro direto para o ffmpeg. Vários navegadores dividem o trabalho em trechos.
//
//   node promo/tools/render.mjs                    vídeo inteiro, 60 fps, em promo/out/video.mp4
//   node promo/tools/render.mjs --from 8 --to 12   só um trecho
//   node promo/tools/render.mjs --stills 0.5       uma imagem a cada 0,5 s em promo/out/stills
//   node promo/tools/render.mjs --v 9x16           o formato em pé (1080×1920), em promo/out/video-9x16.mp4
//   node promo/tools/render.mjs --page reel.html   outra página do mesmo palco (o Reel de dicas, sempre em pé)

import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const root = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? def : process.argv[i + 1]; };
const FPS = Number(arg('fps', 60));
const from = Number(arg('from', 0));
const stills = arg('stills', null);
const at = arg('at', null);
const workers = Number(arg('workers', Math.max(1, Math.min(4, os.cpus().length))));
const pageFile = arg('page', '');
const tall = arg('v', '16x9') === '9x16' || pageFile === 'reel.html';
const VW = tall ? 1080 : 1920, VH = tall ? 1920 : 1080;
const out = arg('out', pageFile === 'reel.html' ? `${root}out/reel-erros-video.mp4` : `${root}out/video${tall ? '-9x16' : ''}.mp4`);
const scale = Number(arg('scale', 1));
const EXE = existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined;

mkdirSync(`${root}out`, { recursive: true });
const server = await createServer({ configFile: `${root}vite.config.js`, server: { port: 4321, strictPort: false }, logLevel: 'error' });
await server.listen();
const url = `${server.resolvedUrls.local[0]}${pageFile}?render${tall ? '&v=9x16' : ''}`;

async function open() {
  const browser = await chromium.launch({
    executablePath: EXE,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-checker-imaging', '--hide-scrollbars', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: scale });
  page.on('pageerror', (e) => console.error('erro na página:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 120000 });
  return { browser, page };
}

if (stills || at) {
  const { browser, page } = await open();
  const total = await page.evaluate(() => window.TOTAL);
  const to = Number(arg('to', total));
  const times = at ? at.split(',').map(Number) : [];
  if (stills) for (let t = from; t < to - 1e-6; t += Number(stills)) times.push(Number(t.toFixed(3)));
  const dir = arg('dir', `${root}out/stills`);
  mkdirSync(dir, { recursive: true });
  for (const t of times) {
    await page.evaluate((x) => window.seekFrame(x), t);
    await page.screenshot({ path: `${dir}/${t.toFixed(3).padStart(7, '0')}.jpg`, type: 'jpeg', quality: 88 });
  }
  console.log(`${times.length} imagens em ${dir}`);
  await browser.close();
  await server.close();
  process.exit(0);
}

const probe = await open();
const total = await probe.page.evaluate(() => window.TOTAL);
await probe.browser.close();
const to = Number(arg('to', total));
const f0 = Math.round(from * FPS), f1 = Math.round(to * FPS);
const per = Math.ceil((f1 - f0) / workers);
const parts = [];
const started = Date.now();
let done = 0;

await Promise.all(Array.from({ length: workers }, async (_, w) => {
  const a = f0 + w * per, b = Math.min(f1, a + per);
  if (a >= b) return;
  const file = `${root}out/part${tall ? '-9x16' : ''}-${String(w).padStart(2, '0')}.mp4`;
  parts[w] = file;
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '15', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-vf', `scale=${VW}:${VH}:flags=lanczos,format=yuv420p`, '-r', String(FPS), file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const closed = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg saiu com ${c}`)))));
  const { browser, page } = await open();
  for (let f = a; f < b; f++) {
    await page.evaluate((x) => window.seekFrame(x), f / FPS);
    // Uma captura pode travar de vez em quando (o Chromium sem placa de vídeo engasga): tenta de novo antes de desistir.
    let buf;
    for (let n = 0; !buf; n++) {
      try { buf = await page.screenshot({ type: 'jpeg', quality: 96, timeout: 20000 }); } catch (e) {
        if (n >= 3) throw e;
        console.error(`captura do quadro ${f} travou; tentando de novo`);
        await page.evaluate((x) => window.seekFrame(x), f / FPS);
      }
    }
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    done++;
    if (done % 120 === 0) {
      const rate = done / ((Date.now() - started) / 1000);
      console.log(`${done}/${f1 - f0} quadros · ${rate.toFixed(1)} q/s · faltam ${Math.round((f1 - f0 - done) / rate)} s`);
    }
  }
  ff.stdin.end();
  await closed;
  await browser.close();
}));

const list = `${root}out/parts${tall ? '-9x16' : ''}.txt`;
writeFileSync(list, parts.filter(Boolean).map((p) => `file '${p}'`).join('\n'));
await new Promise((res, rej) => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', out], { stdio: 'inherit' }).on('close', (c) => (c === 0 ? res() : rej(new Error('concat')))));
for (const p of parts.filter(Boolean)) rmSync(p);
rmSync(list);
console.log(`vídeo em ${out} · ${((Date.now() - started) / 1000).toFixed(0)} s`);
await server.close();
process.exit(0);

// Página do vídeo: expõe seek(t) para o render quadro a quadro e, fora dele, um tocador simples para conferir.

import '@fontsource-variable/antonio';
import '@fontsource-variable/inter';
import '@fontsource/permanent-marker';
import './style.css';
import { W, H, PORTRAIT, rnd, noise1 } from './lib.js';
import { createBack, createFront } from './gl.js';
import { IMAGES } from './stage.js';
import { build, CAST, TOTAL } from './scenes.js';

const $ = (id) => document.getElementById(id);
document.documentElement.classList.toggle('portrait', PORTRAIT);
document.documentElement.style.setProperty('--W', `${W}px`);
document.documentElement.style.setProperty('--H', `${H}px`);
const rendering = new URLSearchParams(location.search).has('render');

const back = createBack($('back'));
const front = createFront($('front'));
const shots = await (await fetch('./shots/shots.json')).json();

await Promise.all([
  document.fonts.load('700 100px "Antonio Variable"'),
  document.fonts.load('600 30px "Antonio Variable"'),
  document.fonts.load('500 24px "Inter Variable"'),
  document.fonts.load('400 40px "Permanent Marker"'),
]);
const show = build($('dom'), back, shots);
await Promise.all([...CAST.map((id) => back.load(id, './art')), ...IMAGES.map((img) => img.decode())]);

const stage = $('stage'), flash = $('flash'), grain = $('grain'), fade = $('fade');

function seek(t) {
  const fx = { strokes: [], flash: 0, shake: 0, dust: 0.3, fade: 0 };
  back.clear();
  show(t, fx);
  front.draw(fx.strokes, { dust: fx.dust, time: t });
  flash.style.opacity = Math.min(1, fx.flash).toFixed(3);
  flash.style.background = 'radial-gradient(closest-side at 50% 45%, #fff6dc, rgba(255,241,201,.82) 45%, rgba(242,221,164,.5))';
  const sh = Math.min(1.6, fx.shake);
  stage.style.transform = sh > 0.002 ? `translate(${(noise1(t * 34, 1) * sh * 16).toFixed(2)}px,${(noise1(t * 39, 2) * sh * 16).toFixed(2)}px) scale(${(1 + sh * 0.012).toFixed(4)})` : '';
  const f = Math.floor(t * 30);
  grain.style.transform = `translate(${Math.floor(rnd(f) * 128)}px,${Math.floor(rnd(f + 0.37) * 128)}px)`;
  fade.style.opacity = fx.fade.toFixed(3);
}

window.TOTAL = TOTAL;
window.seek = seek;
/** Para o render: desenha e só responde depois que o navegador compôs o quadro. */
window.seekFrame = (t) => new Promise((done) => {
  seek(t);
  requestAnimationFrame(() => requestAnimationFrame(done));
});

if (!rendering) {
  const fit = $('fit'), bar = $('bar'), clock = $('clock'), play = $('play');
  const audio = new Audio('./out/audio.m4a');
  const size = () => {
    const k = Math.min(innerWidth / W, (innerHeight - 52) / H);
    fit.style.transform = `translate(${(innerWidth - W * k) / 2}px,0) scale(${k})`;
  };
  addEventListener('resize', size);
  size();
  $('player').hidden = false;
  let t0 = null;
  const at = Number(new URLSearchParams(location.search).get('t') ?? 0);
  const set = (t) => { seek(t); bar.value = t; clock.value = t.toFixed(2); };
  bar.addEventListener('input', () => { t0 = null; audio.pause(); play.textContent = '▶'; set(Number(bar.value)); });
  play.addEventListener('click', () => {
    if (t0 !== null) { t0 = null; audio.pause(); play.textContent = '▶'; return; }
    const from = Number(bar.value) >= TOTAL - 0.05 ? 0 : Number(bar.value);
    t0 = performance.now() / 1000 - from;
    audio.currentTime = from;
    audio.play().catch(() => {});
    play.textContent = '❚❚';
    const loop = () => {
      if (t0 === null) return;
      const t = performance.now() / 1000 - t0;
      if (t >= TOTAL) { t0 = null; play.textContent = '▶'; set(TOTAL); return; }
      set(t);
      requestAnimationFrame(loop);
    };
    loop();
  });
  set(at);
}
window.ready = true;

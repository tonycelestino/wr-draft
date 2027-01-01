// Reel de dicas em 9:16: a capa, os cinco erros e a marca, no tempo da narração (promo/reel/erros.js).
// Como a página do vídeo, expõe seek(t) para o render quadro a quadro e, fora dele, um tocador para conferir.

import '@fontsource-variable/antonio';
import '@fontsource-variable/inter';
import '@fontsource/permanent-marker';
import './style.css';
import './posts.css';
import './reel.css';
import { W, H, PORTRAIT, h, put, rise, split, go, lerp, ease, rnd, noise1 } from './lib.js';
import { createBack, createFront } from './gl.js';
import { IMAGES, makeNote, makeLogo, lines, wipe } from './stage.js';
import { FOCUS } from '../../src/art.ts';
import brushLatao from '../../src/assets/brush-latao.webp';
import stats from '../posts/data.json';
import { TOTAL, SITE, COVER, ERRORS, END, CAST } from '../reel/erros.js';

if (!PORTRAIT) {
  const q = new URLSearchParams(location.search);
  q.set('v', '9x16');
  location.replace(`?${q}`);
}

const SK = 0.1763; // a inclinação de 10° da marca
const INK = { ally: 'hextec', enemy: 'cintila' };
const px = (n) => `${n}px`;
const pct = (n) => `${n.toFixed(1).replace('.', ',')}%`;
/** 1 no instante do golpe, caindo até 0. */
const hit = (t, at, dur = 0.5) => (t < at ? 0 : 1 - ease.out3(go(t, at, dur)));
const scene = (z) => h('div.scene', { style: { zIndex: z } });
const stroke = (x, y, angle, color, seed, { len = 1500, width = 300, alpha = 0.92, dry = 0.72, head = 1 } = {}) => ({ x, y, angle, len, width, head, color, seed, dry, alpha });

const $ = (id) => document.getElementById(id);
document.documentElement.classList.add('portrait', 'posts');
document.documentElement.style.setProperty('--W', `${W}px`);
document.documentElement.style.setProperty('--H', `${H}px`);
const rendering = new URLSearchParams(location.search).has('render');
const back = createBack($('back'));
const front = createFront($('front'));
const dom = $('dom');

await Promise.all([
  document.fonts.load('700 100px "Antonio Variable"'),
  document.fonts.load('600 30px "Antonio Variable"'),
  document.fonts.load('500 24px "Inter Variable"'),
  document.fonts.load('400 40px "Permanent Marker"'),
]);

// ─────────────────────────────────────────────────────────── Capa

function cover() {
  const el = scene(10);
  const shade = h('div.rl-veil');
  const rule = h('i');
  const kick = split(COVER.kicker);
  const hd = h('div.pt-h.pt-h--xl', { style: { fontSize: '140px' } });
  const bits = lines(hd, COVER.title, 'var(--bad)');
  const sub = split(COVER.sub);
  const box = h('div.pt-block', { style: { bottom: px(H - 1440) } }, h('div.pt-kick', {}, rule, kick), hd, h('div.pt-sub', {}, sub));
  el.append(h('div.rl-veil', { style: { background: 'linear-gradient(180deg, rgba(11,10,20,.72) 0%, rgba(11,10,20,.4) 14%, rgba(11,10,20,0) 24%)' } }), shade, box);
  const f = FOCUS[COVER.id];
  return {
    a: 0, b: ERRORS[0].at, el,
    /** O véu acompanha a altura do texto: fecha logo acima da primeira linha e abre para a arte. */
    layout() {
      const top = box.offsetTop;
      shade.style.background = `linear-gradient(0deg, rgba(11,10,20,.97) 0, rgba(11,10,20,.95) ${H - top - 150}px, rgba(11,10,20,.8) ${H - top - 10}px, rgba(11,10,20,0) ${H - top + 230}px)`;
    },
    draw(t, fx) {
      const k = ease.out3(go(t, 0, 4.6));
      fx.flash = Math.max(fx.flash, hit(t, 0, 0.6) * 0.55);
      fx.shake += hit(t, 0, 0.5) * 0.9;
      fx.dust = 0.5;
      back.plate(COVER.id, {
        focus: [f[0], f[1] + 0.08], at: [520, 810], zoom: 3.05 * (1 + 0.06 * k), fgZoom: 1.06 + 0.02 * k, par: [lerp(34, -12, k), 0],
        blurBg: 4.5, expo: 1.2, seed: 11, reveal: go(t, 0, 0.22), angle: -0.24, ink: 'cintila',
        rim: 'hextec', rimAmt: 0.9, rimDir: [-7, 2],
        strokes: [
          stroke(W / 2 - 60, 1140, -0.16, 'cintila', 20, { width: 330, head: ease.out3(go(t, 0.02, 0.34)) }),
          stroke(W / 2 + 140, 480, Math.PI - 0.1, 'hextec', 14, { len: 1100, width: 150, dry: 0.8, alpha: 0.88, head: ease.out3(go(t, 0.14, 0.34)) }),
        ],
      });
      shade.style.opacity = go(t, 0, 0.3).toFixed(3);
      put(rule, { sx: ease.out4(go(t, 0.1, 0.4)), sy: 1 });
      rule.style.transformOrigin = '0 50%';
      rise(kick.bits, t, { at: 0.14, gap: 0.04, dur: 0.4 });
      // O título inteiro entra no primeiro segundo: quem assiste sem som decide aí se fica.
      rise(bits, t, { at: 0.16, gap: 0.075, dur: 0.5 });
      rise(sub.bits, t, { at: 2.3, gap: 0.03, dur: 0.45 });
    },
  };
}

// ─────────────────────────────────────────────────────────── Os cinco erros

function error(i) {
  const e = ERRORS[i];
  const el = scene(11 + i);
  const ink = INK[e.tone];
  const f = FOCUS[e.id];
  const dir = i % 2 ? -1 : 1;
  const y0 = 450, y1 = 990, hgt = y1 - y0;
  const num = h('div.pt-num.rl-num', { text: `0${i + 1}`, style: { color: 'var(--bad)' } });
  const rule = h('div.rl-rule');
  const hd = h('div.pt-h');
  const bits = lines(hd, e.head, 'var(--bad)');
  const line = split(e.text);
  el.append(
    h('div.rl-veil', { style: { background: 'linear-gradient(180deg, rgba(11,10,20,.92) 0%, rgba(11,10,20,.78) 15%, rgba(11,10,20,0) 26%)' } }),
    num, h('div.rl-block', {}, hd, h('div.rl-line', {}, line)));
  const accent = bits.filter((b) => b.classList.contains('acc'));
  let under = null;
  let note = null;
  if (e.note) {
    const yi = stats.lanes.jungle.traps.find((x) => x.id === e.id);
    note = makeNote(`Master Yi: ${pct(yi.br)} de ban, ${pct(yi.wr)} de vitória`, { x: 96, y: 862, color: 'var(--bad)', rot: -3, size: 38 });
    el.append(note.el);
  }
  el.append(rule);
  return {
    a: e.at, b: ERRORS[i + 1]?.at ?? END.at, el,
    /** O título diminui sozinho se a linha mais larga passar da coluna de botões do Reels. */
    layout() {
      const r = document.createRange();
      const w = Math.max(...[...hd.querySelectorAll('.ln')].map((ln) => { r.selectNodeContents(ln); return r.getBoundingClientRect().width; }));
      if (w > 860) hd.style.fontSize = px(Math.floor((92 * 860) / w));
      const a = accent[0].parentElement.getBoundingClientRect(), b = accent.at(-1).parentElement.getBoundingClientRect();
      const k = W / $('fit').getBoundingClientRect().width;
      under = { x: ((a.left + b.right) / 2) * k, y: b.bottom * k + 12, len: (b.right - a.left) * k + 60 };
    },
    draw(t, fx) {
      const u = t - e.at;
      const k = ease.out3(go(u, 0, 6));
      fx.dust = 0.4;
      fx.shake += hit(t, e.at + 0.04, 0.3) * 0.45;
      back.plate(e.id, { focus: f, at: [540, 700], zoom: 3.05 + 0.03 * u, blurBg: 18, blurFg: 13, expo: 0.2, tint: 'fuligem', tintAmt: 0.3, desat: 0.2, paint: 0 });
      back.plate(e.id, {
        focus: f, at: [e.x, (y0 + y1) / 2 - (e.x - W / 2) * SK + hgt * 0.04], zoom: (hgt / 262) * (1 + 0.08 * k), fgZoom: 1.05 + 0.02 * k,
        par: [dir * lerp(22, -10, k), 0], band: [y0, y1, SK, 6], bounds: [0, W, y0 - 110, y1 + 110], seed: 3 + i, blurBg: 6,
        reveal: go(u, 0, 0.2), angle: dir > 0 ? 0 : Math.PI, ink,
        rim: ink, rimAmt: 1.0, rimDir: [0, 7],
        strokes: [stroke(620, 690, -0.12, ink, 21 + i, { width: 260, len: 1300, head: ease.out3(go(u, 0.04, 0.32)) })],
      });
      // O número bate junto com a narração ("Um:"); o título e a frase sobem quando ela chega neles.
      put(num, { s: lerp(2.3, 1, ease.out5(go(u, 0.04, 0.2))), r: lerp(-7, 0, ease.out3(go(u, 0.04, 0.3))), o: u < 0.04 ? 0 : 1 });
      put(rule, { sx: ease.out4(go(t, e.title - 0.2, 0.4)), sy: 1, skew: -10 });
      rise(bits, t, { at: e.title - 0.12, gap: 0.05, dur: 0.45 });
      rise(line.bits, t, { at: e.line - 0.1, gap: 0.03, dur: 0.42 });
      // Um risco de tinta sublinha o que está errado.
      const hu = ease.out3(go(t, e.title + 0.55, 0.3));
      if (hu > 0) fx.strokes.push(stroke(under.x, under.y, -0.035, 'brasa', 70 + i, { len: under.len, width: 17, dry: 0.82, alpha: 0.95, head: hu }));
      note?.draw(t, e.line + 1.1, 99);
    },
  };
}

// ─────────────────────────────────────────────────────────── Marca

function end() {
  const el = scene(40);
  const A = END.at;
  const logo = makeLogo(300);
  const word = h('div.word', { style: { top: '676px', fontSize: '150px' } });
  const letters = [];
  for (const [i, ch] of [...'WR DRAFT'].entries()) {
    if (ch === ' ') { word.append(h('span', { html: '&nbsp;', style: { display: 'inline-block', width: '.12em' } })); continue; }
    const inner = h('span.bit__in', { text: ch });
    if (i < 2) inner.style.color = 'var(--gold-hi)';
    letters.push(inner);
    word.append(h('span.bit', {}, inner));
  }
  const said = h('div.tag.rl-tag');
  const saidBits = lines(said, END.said, 'var(--gold-hi)');
  const tag = h('div.tag.rl-tag');
  const tagBits = lines(tag, END.tag, 'var(--gold-hi)');
  const brush = h('img', { src: brushLatao, alt: '', decoding: 'sync' });
  IMAGES.push(brush);
  const go_ = h('div.cta__go', {}, brush, h('span', { text: 'ACESSE' }));
  const site = h('span', { text: SITE });
  const url = h('div.cta__url', {}, site);
  const legal = h('div.rl-legal', { text: END.legal });
  el.append(
    h('div.rl-veil', { style: { background: 'radial-gradient(90% 60% at 50% 46%, rgba(11,10,20,.66) 0%, rgba(11,10,20,.52) 55%, rgba(11,10,20,.2) 100%)' } }),
    h('div.aura'), logo.el, word, said, tag, h('div.cta.pt-cta.rl-cta', {}, go_, url), legal);
  return {
    a: A, b: TOTAL + 0.1, el,
    draw(t, fx) {
      const k = Math.max(0, t - A);
      fx.flash = Math.max(fx.flash, hit(t, A, 0.9));
      fx.shake += hit(t, A, 0.7) * 1.2 + hit(t, END.swap, 0.3) * 0.3;
      fx.dust = 0.55;
      fx.fade = go(t, TOTAL - 0.45, 0.42);
      const common = { zoom: 2.0 + 0.02 * k, fgZoom: 1.05, expo: 0.34, tint: 'fuligem', tintAmt: 0.25, blurBg: 12, blurFg: 7, desat: 0.1, paint: 0, rimAmt: 0.35 };
      back.plate('Vi', { ...common, focus: FOCUS.Vi, par: [-4 * k, 0], rim: 'cintila', at: [470, 560], band: [-1e5, 957, SK, 0], bounds: [0, W, 0, 1150], rimDir: [-4, -9] });
      back.plate('Jinx', { ...common, focus: FOCUS.Jinx, par: [4 * k, 0], rim: 'hextec', at: [620, 1230], band: [963, 1e5, SK, 0], bounds: [0, W, 770, H], rimDir: [4, 9] });
      logo.draw(t - (A - logo.HIT), { x: W / 2, y: 490 });
      rise(letters, t, { at: A + 0.14, gap: 0.04, dur: 0.5 });
      rise(saidBits, t, { at: A + 0.9, gap: 0.07, dur: 0.5, out: END.swap - 0.18 });
      rise(tagBits, t, { at: END.swap + 0.08, gap: 0.06, dur: 0.5 });
      put(go_, { s: ease.outBack(go(t, END.swap, 0.3), 2), o: t < END.swap ? 0 : 1 });
      put(url, { sx: ease.out4(go(t, END.swap + 0.12, 0.35)), sy: 1, skew: -10, o: t < END.swap + 0.12 ? 0 : 1 });
      site.style.opacity = go(t, END.swap + 0.4, 0.3).toFixed(3);
      legal.style.opacity = (0.9 * go(t, A + 1.2, 0.6)).toFixed(3);
    },
  };
}

// ─────────────────────────────────────────────────────────── Palco

/** Barra da marca em cima, enquanto as dicas passam: o logo e, a cada erro, em qual deles estamos. */
function topBar() {
  const logo = makeLogo(78);
  logo.draw(10, { x: 39, y: 78 * 0.4414 });
  Object.assign(logo.el.style, { position: 'relative', transform: 'none', flex: 'none' });
  const count = h('span', { text: '' });
  const tag = h('div.pt-serie', {}, count);
  const el = h('div.rl-top', {}, h('div.pt-brand', {}, logo.el, h('span', { html: '<b>WR</b> DRAFT' })), tag);
  let shown = -2;
  return {
    el,
    draw(t) {
      el.style.visibility = t < END.at ? '' : 'hidden';
      el.style.opacity = go(t, 0.25, 0.4).toFixed(3);
      const i = ERRORS.findLastIndex((e) => t >= e.at);
      if (i !== shown) { shown = i; count.textContent = i < 0 ? '' : `Erro ${i + 1}/${ERRORS.length}`; }
      tag.style.visibility = i < 0 ? 'hidden' : '';
      put(tag, { skew: -10, s: i < 0 ? 1 : lerp(1.18, 1, ease.out4(go(t, ERRORS[i].at + 0.04, 0.3))) });
    },
  };
}

const scenes = [cover(), ...ERRORS.map((_, i) => error(i)), end()];
const bar = topBar();
for (const s of scenes) dom.append(s.el);
dom.append(bar.el);
for (const s of scenes) s.layout?.();
await Promise.all([...CAST.map((id) => back.load(id, id === 'Vi' || id === 'Jinx' ? './art' : './posts/art')), ...IMAGES.map((img) => img.decode().catch(() => {}))]);

const WIPES = [
  ...ERRORS.map((e, i) => [e.at, { colors: i % 2 ? ['fuligem', 'brasa', 'fuligem', INK[e.tone]] : [INK[e.tone], 'fuligem', 'brasa', 'fuligem'], angle: i % 2 ? Math.PI - 0.2 : -0.2, seed: 3 + i * 2 }]),
  [END.at, { colors: ['hextec', 'fuligem', 'cintila', 'fuligem'], angle: Math.PI + 0.2, seed: 15 }],
];

const stage = $('stage'), flash = $('flash'), grain = $('grain'), fade = $('fade');

function seek(t) {
  const fx = { strokes: [], flash: 0, shake: 0, dust: 0.3, fade: 0 };
  back.clear();
  for (const s of scenes) {
    const on = t >= s.a && t < s.b;
    s.el.style.display = on ? '' : 'none';
    if (on) s.draw(t, fx);
  }
  bar.draw(t);
  // Duas pinceladas na base, onde o Reels põe a legenda: a tela não termina num vazio.
  fx.strokes.push(
    stroke(330, 1812, -SK, 'cintila', 41, { len: 1000, width: 120, dry: 0.78, alpha: 0.9, head: ease.out3(go(t, 0.1, 0.5)) }),
    stroke(800, 1770, Math.PI - SK, 'hextec', 57, { len: 760, width: 70, dry: 0.84, alpha: 0.85, head: ease.out3(go(t, 0.25, 0.5)) }));
  for (const [at, o] of WIPES) fx.strokes.push(...wipe(t, at, o));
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
  const fit = $('fit'), range = $('bar'), clock = $('clock'), play = $('play');
  const audio = new Audio('./out/reel-erros.m4a');
  const size = () => {
    const k = Math.min(innerWidth / W, (innerHeight - 52) / H);
    fit.style.transform = `translate(${(innerWidth - W * k) / 2}px,0) scale(${k})`;
  };
  addEventListener('resize', size);
  size();
  range.max = TOTAL;
  $('player').hidden = false;
  let t0 = null;
  const set = (t) => { seek(t); range.value = t; clock.value = t.toFixed(2); };
  range.addEventListener('input', () => { t0 = null; audio.pause(); play.textContent = '▶'; set(Number(range.value)); });
  play.addEventListener('click', () => {
    if (t0 !== null) { t0 = null; audio.pause(); play.textContent = '▶'; return; }
    const from = Number(range.value) >= TOTAL - 0.05 ? 0 : Number(range.value);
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
  set(Number(new URLSearchParams(location.search).get('t') ?? 0));
}
window.ready = true;

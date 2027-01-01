// As imagens para o Instagram (1080×1920): o mesmo palco do vídeo, parado. Cada quadro de cada post é
// montado por um modelo (capa, dica, feature, ranking, raio-X, marca) a partir de promo/posts/content.js.
//   posts.html?v=9x16            abre um navegador simples (setas trocam de quadro)
//   window.showPost('id/2')      desenha o quadro 2 do post `id`; é o que tools/posts.mjs chama
//
// O Instagram corta a imagem em cima e embaixo no feed (4:5) e cobre as pontas com a interface nos Stories:
// o que importa fica entre TOP e BOTTOM; as artes sangram para fora disso.

import '@fontsource-variable/antonio';
import '@fontsource-variable/inter';
import '@fontsource/permanent-marker';
import './style.css';
import './posts.css';
import { W, H, PORTRAIT, h } from './lib.js';
import { createBack, createFront } from './gl.js';
import { IMAGES, makeScreen, makeTitle, makeNote, makeLogo, lines } from './stage.js';
import { FOCUS } from '../../src/art.ts';
import brushLatao from '../../src/assets/brush-latao.webp';
import { POSTS, SITE } from '../posts/content.js';

if (!PORTRAIT) {
  const q = new URLSearchParams(location.search);
  q.set('v', '9x16');
  location.replace(`?${q}`);
}

const SK = 0.1763; // a inclinação de 10° da marca
const SPARK = '<svg viewBox="-40 -40 80 80" width="100%" height="100%"><path d="M0-40 9-9 40 0 9 9 0 40-9 9-40 0-9-9z" fill="#fff1c9"/></svg>';
const LEGAL = 'Projeto de fã, sem fins comerciais. Não é endossado pela Riot Games.';
const LEGAL_FULL = 'Projeto de fã, sem fins comerciais. WR Draft não é endossado pela Riot Games e não reflete as opiniões da Riot Games ou de qualquer pessoa oficialmente envolvida na produção ou na gestão de League of Legends: Wild Rift. League of Legends, Wild Rift e Arcane são marcas da Riot Games, Inc.';
const TONE = { ally: 'var(--ally)', enemy: 'var(--enemy)', gold: 'var(--gold-hi)', good: 'var(--good)', bad: 'var(--bad)' };
const INK = { ally: 'hextec', enemy: 'cintila', gold: 'ouro', good: 'quimtec', bad: 'brasa' };
const pct = (n) => `${n.toFixed(1).replace('.', ',')}%`;
const px = (n) => `${n}px`;

const $ = (id) => document.getElementById(id);
document.documentElement.classList.add('portrait', 'posts');
document.documentElement.style.setProperty('--W', `${W}px`);
document.documentElement.style.setProperty('--H', `${H}px`);
const back = createBack($('back'));
const front = createFront($('front'));
const dom = $('dom');

await Promise.all([
  document.fonts.load('700 100px "Antonio Variable"'),
  document.fonts.load('600 30px "Antonio Variable"'),
  document.fonts.load('500 24px "Inter Variable"'),
  document.fonts.load('400 40px "Permanent Marker"'),
]);

// As artes ficam em duas pastas: o elenco do vídeo (promo/art) e os campeões das imagens (promo/posts/art).
const bases = {};
for (const base of ['./art', './posts/art']) {
  const res = await fetch(`${base}/cast.json`).catch(() => null);
  if (res?.ok) for (const id of Object.keys(await res.json())) bases[id] = base;
}
const loaded = new Set();
async function need(ids) {
  await Promise.all(ids.filter((id) => !loaded.has(id)).map(async (id) => {
    if (!bases[id]) throw new Error(`Falta a arte de ${id}: rode promo/tools/art.mjs --out promo/posts/art ${id}`);
    await back.load(id, bases[id]);
    loaded.add(id);
  }));
}

// ─────────────────────────────────────────────────────────── Artes

/** Letreiro gigante com o nome, que entra entre o fundo e o personagem. */
const midCanvas = document.createElement('canvas');
midCanvas.width = W; midCanvas.height = H;
function nameCanvas(text, { x = W / 2, y = 520, max = 520, width = 960, alpha = 0.94, tilt = 0 } = {}) {
  const mx = midCanvas.getContext('2d');
  mx.setTransform(1, 0, 0, 1, 0, 0);
  mx.clearRect(0, 0, W, H);
  mx.font = '700 100px "Antonio Variable"';
  const size = Math.min(max, (width / mx.measureText(text.toUpperCase()).width) * 100);
  mx.font = `700 ${size}px "Antonio Variable"`;
  mx.textAlign = 'center';
  mx.textBaseline = 'alphabetic';
  mx.fillStyle = `rgba(239,230,210,${alpha})`;
  mx.translate(x, y);
  mx.rotate(tilt);
  mx.fillText(text.toUpperCase(), 0, size * 0.36);
  return midCanvas;
}

const stroke = (x, y, angle, color, seed, { len = 1500, width = 300, alpha = 0.92, dry = 0.72 } = {}) => ({ x, y, angle, len, width, head: 1, color, seed, dry, alpha });

/** Arte em tela cheia: o personagem grande, com pinceladas atrás dele. */
function artFull(c, { id, at = [560, 760], zoom = 3.05, name, nameY, tone = 'ally', dy = 0.08, expo = 1, strokes = true, seed = 11 }) {
  const f = FOCUS[id] ?? [0.5, 0.25];
  c.back.plate(id, {
    focus: [f[0], f[1] + dy], at, zoom, fgZoom: 1.06, blurBg: 4.5, expo, seed,
    rim: tone === 'enemy' ? 'hextec' : 'cintila', rimAmt: 0.9, rimDir: [-7, 2],
    strokes: strokes ? [
      stroke(W / 2 - 60, at[1] + 330, -0.16, INK[tone], seed + 9, { width: 330 }),
      stroke(W / 2 + 140, at[1] - 330, Math.PI - 0.1, tone === 'enemy' ? 'hextec' : 'cintila', seed + 3, { len: 1100, width: 150, dry: 0.8, alpha: 0.88 }),
    ] : [],
    mid: name ? nameCanvas(name, { y: nameY ?? at[1] - 330 }) : 0,
  });
}

/** Arte escura e desfocada ao fundo, para o texto e as telas do app ficarem na frente. */
function artBackdrop(c, id, { expo = 0.34, at = [540, 700], zoom = 3.05 } = {}) {
  c.back.plate(id, { focus: FOCUS[id], at, zoom, blurBg: 18, blurFg: 13, expo, tint: 'fuligem', tintAmt: 0.3, desat: 0.2, paint: 0 });
}

/** Uma faixa inclinada com a arte de um campeão (as faixas sobem para a direita, como tudo na marca). */
function artBand(c, { id, y0, y1, x = 560, zoom, tone = 'ally', seed = 3, soft = 6, expo = 1, blurBg = 6, strokes = [], mid = 0, lift = 0.04 }) {
  const f = FOCUS[id] ?? [0.5, 0.25];
  const hgt = y1 - y0;
  c.back.plate(id, {
    focus: f, at: [x, (y0 + y1) / 2 - (x - W / 2) * SK + hgt * lift], zoom: zoom ?? Math.max(1.66, hgt / 250), fgZoom: 1.05,
    band: [y0, y1, SK, soft], bounds: [0, W, y0 - 110, y1 + 110], seed, blurBg, expo,
    rim: tone === 'enemy' ? 'cintila' : 'hextec', rimAmt: 1.0, rimDir: [0, 7], strokes, mid,
  });
}

/** Seu time em cima, os inimigos embaixo, e a faísca na divisa. */
function artDuel(c, { top = 'Vi', bottom = 'Jinx', seam = 800, labels = true }) {
  const el = c.el;
  c.back.plate(top, {
    focus: FOCUS[top], zoom: 2.02, fgZoom: 1.05, seed: 3, blurBg: 6, rim: 'cintila', rimAmt: 1.4, rimDir: [-4, -9],
    at: [470, seam - 350], band: [-1e5, seam - 3, SK, 0], bounds: [0, W, 0, seam + 190],
    strokes: [stroke(560, seam - 210, Math.PI - 0.26, 'hextec', 2, { width: 250 }), stroke(420, seam - 550, Math.PI + 0.12, 'hextecLo', 5, { width: 250 })],
  });
  c.back.plate(bottom, {
    focus: FOCUS[bottom], zoom: 2.02, fgZoom: 1.05, seed: 6, blurBg: 6, rim: 'hextec', rimAmt: 1.4, rimDir: [4, 9], expo: 0.96,
    at: [600, seam + 225], band: [seam + 3, 1e5, SK, 0], bounds: [0, W, seam - 190, H],
    strokes: [stroke(520, seam + 340, -0.26, 'cintila', 8, { width: 250 }), stroke(660, seam + 710, 0.12, 'cintilaLo', 9, { width: 250 })],
  });
  const rift = h('div.rift', { style: { top: px(seam - 3), transform: 'rotate(-10deg)' } });
  const spark = h('div.spark', { html: SPARK, style: { left: px(W / 2), top: px(seam), transform: 'scale(1.15) rotate(8deg)' } });
  el.append(rift, spark);
  if (labels) el.append(
    h('div.side', { text: 'Seu time', style: { left: '64px', top: px(seam - 214), color: 'var(--ally)' } }),
    h('div.side', { text: 'Inimigos', style: { right: '64px', top: px(seam + 24), color: 'var(--enemy)' } }));
}

/** Faixas empilhadas: uma por campeão. */
function artRows(c, { ids, y0, rh, gap = 8, tones = [], first = false }) {
  ids.forEach((id, i) => {
    const a = y0 + i * rh;
    artBand(c, { id, y0: first && !i ? -500 : a + gap / 2, y1: a + rh - gap / 2, x: i % 2 ? 650 : 430, tone: tones[i] ?? 'ally', seed: i + 1 });
  });
}

const ART = { full: artFull, backdrop: (c, a) => artBackdrop(c, a.id, a), band: artBand, duel: artDuel, rows: artRows };
const artIds = (a) => (!a ? [] : a.kind === 'duel' ? [a.top ?? 'Vi', a.bottom ?? 'Jinx'] : a.kind === 'rows' ? a.ids : [a.id]);
const drawArt = (c, a) => a && ART[a.kind](c, a);

// ─────────────────────────────────────────────────────────── Peças

/** Título em linhas, com *destaque*; diminui sozinho se a linha mais larga não couber. */
function heading(lns, { cls = 'pt-h', size, tone = 'gold', max = W - 128, style = {} } = {}) {
  const el = h(`div.${cls}`, { style: { ...(size ? { fontSize: px(size) } : {}), ...style } });
  for (const b of lines(el, lns, TONE[tone])) { b.style.transform = 'none'; b.style.opacity = '1'; }
  el.fit = () => {
    const w = Math.max(...[...el.querySelectorAll('.ln')].map((ln) => { const r = document.createRange(); r.selectNodeContents(ln); return r.getBoundingClientRect().width; }));
    if (w > max) el.style.fontSize = px(Math.floor((parseFloat(getComputedStyle(el).fontSize) * max) / w));
  };
  return el;
}
const still = (els) => { for (const b of els.querySelectorAll('.bit__in')) { b.style.transform = 'none'; b.style.opacity = '1'; } return els; };

function logoMark(size) {
  const logo = makeLogo(size);
  logo.draw(10, { x: size / 2, y: size * 0.4414 });
  logo.el.style.position = 'relative';
  logo.el.style.transform = 'none';
  logo.el.style.flex = 'none';
  return logo.el;
}

function note(c, n) {
  if (!n) return;
  const m = makeNote(n.text, { x: n.x, y: n.y, color: TONE[n.tone ?? 'gold'], rot: n.rot ?? -4, size: n.size ?? 52, plain: n.plain });
  c.el.append(m.el);
  m.draw(9, 0, 99);
}

/** Barra da marca em cima, endereço e aviso embaixo. */
function chrome(c, { url = true, legal = LEGAL, top = true } = {}) {
  const { post, i, n } = c;
  if (top) {
    const tag = [post.serie, n > 1 ? `${i + 1}/${n}` : null].filter(Boolean);
    c.el.append(h('div.pt-top', {},
      h('div.pt-brand', {}, logoMark(78), h('span', { html: '<b>WR</b> DRAFT' })),
      tag.length ? h('div.pt-serie', {}, h('span', { text: tag.join(' · ') })) : null));
  }
  const foot = h('div.pt-foot', {});
  if (url) foot.append(h('div.pt-url', {}, h('small', { text: 'Acesse' }), h('span', { text: SITE })));
  if (n > 1 && i < n - 1) foot.append(h('div.pt-next', { html: 'arraste <b>→</b>' }));
  c.el.append(foot);
  if (legal) c.el.append(h('div.pt-legal', { text: legal }));
  const ink = INK[c.frame.tone] ?? 'hextec';
  c.strokes.push(
    stroke(330, 1812, -SK, ink === 'ouro' ? 'latao' : ink, 41 + i, { len: 1000, width: 120, dry: 0.78, alpha: 0.9 }),
    stroke(800, 1770, Math.PI - SK, ink === 'cintila' ? 'hextec' : 'cintila', 57 + i, { len: 760, width: 70, dry: 0.84, alpha: 0.85 }));
}

const veil = (c, css) => c.el.append(h('div.abs', { style: { width: px(W), height: px(H), background: css } }));
const VEIL_TOP = 'linear-gradient(180deg, rgba(11,10,20,.92) 0%, rgba(11,10,20,.78) 15%, rgba(11,10,20,0) 26%)';

// ─────────────────────────────────────────────────────────── Modelos

/** Capa: arte grande, chamada enorme e um complemento. Também serve de peça única. */
function cover(c, f) {
  drawArt(c, f.art);
  if (f.art?.kind !== 'duel') veil(c, 'linear-gradient(180deg, rgba(11,10,20,.72) 0%, rgba(11,10,20,.4) 14%, rgba(11,10,20,0) 24%)');
  const shade = h('div.abs', { style: { width: px(W), height: px(H) } });
  c.el.append(shade);
  if (f.clock) c.el.append(h('div.clock.pt-clock', { style: { top: px(f.clock.y) } }, h('span', { text: f.clock.text }), h('small', { text: f.clock.label })));
  const box = h('div.pt-block', { style: { bottom: px(H - (f.bottom ?? 1470)) } });
  if (f.kicker) box.append(h('div.pt-kick', {}, h('i'), h('span', { text: f.kicker })));
  const hd = heading(f.title, { cls: 'pt-h.pt-h--xl', size: f.size, tone: f.tone });
  box.append(hd);
  if (f.sub) box.append(h('div.pt-sub', { text: f.sub }));
  c.el.append(box);
  hd.fit();
  // O véu acompanha a altura do texto: fecha logo acima da primeira linha e abre para a arte.
  const top = box.offsetTop;
  shade.style.background = `linear-gradient(0deg, rgba(11,10,20,.97) 0, rgba(11,10,20,.95) ${H - top - 150}px, rgba(11,10,20,.8) ${H - top - 10}px, rgba(11,10,20,0) ${H - top + 230}px)`;
  note(c, f.note);
  chrome(c);
}

/** Uma dica de carrossel: arte em faixa, número, título e um parágrafo curto. */
function tip(c, f) {
  artBackdrop(c, f.art.id, { expo: 0.2 });
  artBand(c, { y0: 470, y1: 880, ...f.art, strokes: [stroke(620, 650, -0.12, INK[f.art.tone ?? 'ally'], 21, { width: 230, len: 1300 })] });
  veil(c, VEIL_TOP);
  c.el.append(h('div.pt-num', { text: f.num, style: { color: TONE[f.tone ?? 'gold'] } }));
  const box = h('div.pt-block.pt-block--tip', {});
  const hd = heading(f.title, { cls: 'pt-h', tone: f.tone });
  box.append(hd, h('div.pt-body', { html: f.body }));
  c.el.append(box);
  hd.fit();
  note(c, f.note);
  chrome(c);
}

/** Uma função do app: a tela de verdade, inclinada, com o que importa marcado. */
function feature(c, f) {
  artBackdrop(c, f.bg ?? 'Ekko');
  const scr = makeScreen([f.shot]);
  scr.show(f.shot);
  c.el.append(scr.el);
  scr.cam({ cx: W / 2, cy: 745, rx: 3, ry: -3, rz: 0, ...f.cam });
  for (const m of f.marks ?? []) scr.mark(m.rect, TONE[m.tone ?? 'gold'], m.pad ?? 6).draw(9, 0, 99);
  veil(c, 'linear-gradient(180deg, rgba(11,10,20,.97) 0%, rgba(11,10,20,.95) 20%, rgba(11,10,20,0) 26.5%)');
  const title = makeTitle({ num: f.num, kicker: f.kicker, title: f.title, sub: f.sub, color: TONE[f.tone ?? 'gold'] });
  c.el.append(...title.els);
  title.draw(9, 0, 99);
  const hd = title.els[1].querySelector('.ttl__h');
  const r = document.createRange();
  const w = Math.max(...[...hd.querySelectorAll('.ln')].map((ln) => { r.selectNodeContents(ln); return r.getBoundingClientRect().width; }));
  if (w > W - 128) hd.style.fontSize = px(Math.floor((parseFloat(getComputedStyle(hd).fontSize) * (W - 128)) / w));
  note(c, f.note);
  chrome(c);
}

/** O app no celular: as telas lado a lado. */
function phones(c, f) {
  artBackdrop(c, f.bg ?? 'Jinx', { expo: 0.3 });
  veil(c, VEIL_TOP);
  f.shots.forEach((name, i) => {
    const s = makeScreen([name], { w: 390, hgt: 844, cls: '.scr--phone' });
    s.show(name);
    c.el.append(s.el);
    s.cam({ cx: 192 + i * 232, cy: 1066 + (i % 2 ? 24 : -20), s: 0.7, rx: 5, ry: -14 + i * 4, rz: i % 2 ? 1.5 : -1.5 });
  });
  const box = h('div.pt-block.pt-block--top', { style: { top: '424px' } });
  const hd = heading(f.title, { cls: 'pt-h.pt-h--xl', size: 140, tone: f.tone ?? 'ally' });
  box.append(hd);
  c.el.append(box, h('div.pt-sub.abs', { text: f.sub, style: { left: '64px', top: '1424px', width: '900px', marginTop: '0' } }));
  hd.fit();
  chrome(c);
}

/** Ranking: uma faixa por campeão, com a arte e os números reais do app. */
function rank(c, f) {
  const n = f.rows.length;
  const big = n <= 3;
  // As faixas sobem para a direita: sobra o canto de cima à esquerda para o título e o de baixo à direita para a fonte.
  const y0 = big ? 566 : 624, y1 = 1392, rh = (y1 - y0) / n;
  c.back.plate(f.rows[0].id, { focus: FOCUS[f.rows[0].id], at: [540, 500], zoom: 3.05, blurBg: 20, blurFg: 16, expo: 0.18, paint: 0, desat: 0.3 });
  f.rows.forEach((row, i) => {
    const a = y0 + i * rh;
    artBand(c, { id: row.id, y0: a + 5, y1: a + rh - 5, x: big ? 560 : 600, zoom: big ? 1.95 : 1.7, tone: f.tone === 'bad' ? 'enemy' : 'ally', seed: i + 2, blurBg: 7, expo: 0.96 });
    c.el.append(h(`div.pt-row${big ? '.pt-row--big' : ''}`, { style: { top: px(a + 5), height: px(rh - 10) } },
      h('div.pt-row__shade'),
      h('div.pt-row__l', {},
        row.tag === '' ? null : h('b', { text: row.tag ?? String(i + 1) }),
        h('div', {}, h('em', { text: row.name }), h('span', {}, row.tier ? h('i.pt-tier', { text: row.tier }) : null, row.lane ? h('u', { text: row.lane }) : null))),
      h('div.pt-row__r', { style: { color: TONE[f.tone ?? 'good'] } },
        h('strong', { text: pct(row.wr) }), h('small', { text: 'de vitória' }),
        h('span', { text: `pick ${pct(row.pr)} · ban ${pct(row.br)}` }))));
  });
  veil(c, VEIL_TOP);
  const box = h('div.pt-block.pt-block--top', { style: { top: '410px' } });
  box.append(h('div.pt-kick', {}, h('i'), h('span', { text: f.kicker })));
  const hd = heading(f.title, { cls: 'pt-h', size: f.size ?? 84, tone: f.tone ?? 'gold', max: f.max ?? 560 });
  box.append(hd);
  c.el.append(box, h('div.pt-src', { text: f.source }));
  hd.fit();
  note(c, f.note);
  chrome(c);
}

/** Raio-X de um campeão: a arte numa faixa larga com o nome atrás, os números e os confrontos. */
function xray(c, f) {
  const y0 = 474, y1 = 934;
  artBackdrop(c, f.id, { expo: 0.16 });
  artBand(c, {
    id: f.id, y0, y1, x: f.x ?? 620, zoom: f.zoom ?? 2.0, lift: f.lift ?? -0.02, tone: 'ally', seed: 5, blurBg: 5,
    strokes: [stroke(520, 850, -SK, 'hextec', 31, { width: 170, len: 1400, dry: 0.8 }), stroke(700, 560, Math.PI - SK, 'cintila', 33, { width: 90, len: 900, dry: 0.84, alpha: 0.85 })],
    mid: nameCanvas(f.name, { x: 540, y: (y0 + y1) / 2, max: 400, width: 940, tilt: -Math.atan(SK), alpha: 0.9 }),
  });
  veil(c, VEIL_TOP);
  const chip = (x, tone) => h('div.pt-chip', { style: { '--c': TONE[tone] } }, h('img', { src: `./posts/art/icons/${x.id}.jpg`, alt: '' }), h('span', { text: x.name }));
  c.el.append(h('div.pt-kick.abs', { style: { left: '64px', top: '416px' } }, h('i'), h('span', { text: f.kicker })));
  const box = h('div.pt-block', { style: { bottom: px(H - 1474) } },
    h('div.pt-xhead', {}, h('em', { text: f.name }), h('span', { text: f.title })),
    h('div.pt-stats', {},
      h('div', {}, h('i.pt-tier.pt-tier--big', { text: f.tier }), h('small', { text: 'tier na rota' })),
      h('div', {}, h('strong', { text: pct(f.wr), style: { color: 'var(--good)' } }), h('small', { text: 'vitória' })),
      h('div', {}, h('strong', { text: pct(f.pr) }), h('small', { text: 'pick' })),
      h('div', {}, h('strong', { text: pct(f.br) }), h('small', { text: 'ban' }))),
    h('div.pt-links', {}, h('b', { text: 'Sofre contra', style: { color: 'var(--enemy)' } }), ...f.counters.map((x) => chip(x, 'enemy'))),
    h('div.pt-links', {}, h('b', { text: 'Combina com', style: { color: 'var(--good)' } }), ...f.synergies.map((x) => chip(x, 'good'))),
    h('div.pt-src.pt-src--flow', { text: f.source }));
  for (const img of box.querySelectorAll('img')) { img.decoding = 'sync'; IMAGES.push(img); }
  c.el.append(box);
  note(c, f.note);
  chrome(c);
}

/** A marca: logo, nome, frase e a chamada. Fecha os carrosséis e serve de peça institucional. */
function brand(c, f) {
  drawArt(c, f.art ?? { kind: 'duel', seam: 960, labels: false });
  veil(c, 'radial-gradient(90% 60% at 50% 46%, rgba(11,10,20,.93) 0%, rgba(11,10,20,.88) 55%, rgba(11,10,20,.72) 100%)');
  c.el.append(h('div.aura'));
  const size = f.logo ?? 300;
  const logo = makeLogo(size);
  c.el.append(logo.el);
  const y = f.y ?? 520;
  logo.draw(10, { x: W / 2, y });
  c.el.append(h('div.word', { html: '<b>WR</b>DRAFT', style: { top: px(y + size * 0.62), fontSize: '150px' } }));
  let top = y + size * 0.62 + 190;
  if (f.claim) { c.el.append(h('div.claim', { text: f.claim, style: { top: px(top), whiteSpace: 'pre-line' } })); top += 150; }
  if (f.title) {
    const hd = heading(f.title, { cls: 'pt-h.pt-h--center', size: f.size ?? 96, tone: 'gold', style: { top: px(top) } });
    c.el.append(hd);
    hd.fit();
    top += f.title.length * (f.size ?? 96) * 1.08 + 40;
  }
  if (f.chips) {
    c.el.append(h('div.chips', { style: { top: px(top) } }, ...f.chips.map((t) => h('div.chip', {}, h('span', { text: t })))));
    top += Math.ceil(f.chips.length / 3) * 118 + 30;
  }
  if (f.text) { c.el.append(h('div.pt-body.pt-body--center', { html: f.text, style: { top: px(top) } })); top += f.textH ?? 170; }
  if (f.cta !== false) {
    const go = h('div.cta__go', {}, h('img', { src: brushLatao, alt: '', decoding: 'sync' }), h('span', { text: 'ACESSE' }));
    IMAGES.push(go.firstChild);
    c.el.append(h('div.cta.pt-cta', { style: { top: px(f.ctaY ?? Math.max(top, 1180)) } }, go, h('div.cta__url', {}, h('span', { text: SITE }))));
  }
  chrome(c, { url: f.cta === false, legal: f.legal === 'full' ? LEGAL_FULL : LEGAL, top: false });
  if (c.n > 1) c.el.append(h('div.pt-serie.pt-serie--solo', {}, h('span', { text: `${c.post.serie} · ${c.i + 1}/${c.n}` })));
}

const TPL = { cover, tip, feature, phones, rank, xray, brand };

// ─────────────────────────────────────────────────────────── Página

const FRAMES = POSTS.flatMap((post) => post.frames.map((frame, i) => ({ key: `${post.id}/${i + 1}`, post, frame, i, n: post.frames.length })));
const ids = (f) => [...artIds(f.art), ...(f.tpl === 'feature' ? [f.bg ?? 'Ekko'] : []), ...(f.tpl === 'phones' ? [f.bg ?? 'Jinx'] : []),
  ...(f.tpl === 'rank' ? f.rows.map((r) => r.id) : []), ...(f.tpl === 'xray' ? [f.id] : []), ...(f.tpl === 'brand' && !f.art ? ['Vi', 'Jinx'] : [])];

async function showPost(key) {
  const it = FRAMES.find((f) => f.key === key);
  if (!it) throw new Error(`Não existe o quadro ${key}`);
  await need(ids(it.frame));
  back.clear();
  const el = h('div.scene');
  dom.replaceChildren(el);
  const c = { el, back, strokes: [], ...it };
  TPL[it.frame.tpl](c, it.frame);
  await Promise.all(IMAGES.splice(0).map((img) => img.decode().catch(() => {})));
  front.draw(c.strokes, { dust: it.frame.dust ?? 0.35, time: 3 + FRAMES.indexOf(it) * 1.7 });
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  return key;
}

window.FRAMES = FRAMES.map((f) => ({ key: f.key, id: f.post.id, n: f.n, i: f.i }));
window.showPost = showPost;

if (!new URLSearchParams(location.search).has('render')) {
  const fit = $('fit');
  const size = () => { const k = Math.min(innerWidth / W, innerHeight / H); fit.style.transform = `translate(${(innerWidth - W * k) / 2}px,0) scale(${k})`; };
  addEventListener('resize', size);
  size();
  let at = Math.max(0, FRAMES.findIndex((f) => f.key === new URLSearchParams(location.search).get('p')));
  const go = (d) => { at = (at + d + FRAMES.length) % FRAMES.length; document.title = FRAMES[at].key; showPost(FRAMES[at].key); };
  addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); });
  addEventListener('click', () => go(1));
  go(0);
}
window.ready = true;

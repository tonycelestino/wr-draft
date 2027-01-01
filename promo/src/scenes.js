// O roteiro. A trilha está a 120 BPM: cada cena começa num compasso e os cortes caem nas batidas.
// Cada cena tem duas composições, escolhidas com pv(deitado, em pé): 16:9 e 9:16. No formato em pé as artes
// se empilham em faixas inclinadas e o que importa fica entre 250 e 1500 px de altura.
//  0 gancho · 8 duelo · 12 elenco · 16 marca · 20 bans · 24 melhor pick · 32 plano · 36 meta · 40 partidas · 44 celular · 46 recapitulação · 48 final

import { W, H, PORTRAIT as P, pv, h, put, rise, split, go, seg, lerp, ease, clamp } from './lib.js';
import { makeScreen, makeTitle, makeNote, makeLogo, track, wipe, lines } from './stage.js';
import brushLatao from '../../src/assets/brush-latao.webp';
import brushCintila from '../../src/assets/brush-cintila.webp';
import brushFuligem from '../../src/assets/brush-fuligem.webp';

export const TOTAL = 54;
export const CAST = ['Vi', 'Jinx', 'Caitlyn', 'Ekko', 'Jayce', 'Viktor', 'Mel', 'Ambessa', 'Warwick'];
/** Onde está o rosto em cada arte (fração da largura e da altura). */
const FACE = {
  Vi: [0.4, 0.25], Jinx: [0.56, 0.2], Caitlyn: [0.73, 0.2], Ekko: [0.63, 0.24], Jayce: [0.54, 0.22],
  Viktor: [0.48, 0.28], Mel: [0.5, 0.17], Ambessa: [0.49, 0.14], Warwick: [0.52, 0.31],
};
const SK = 0.1763; // a inclinação de 10° da marca
const SPARK = '<svg viewBox="-40 -40 80 80" width="100%" height="100%"><path d="M0-40 9-9 40 0 9 9 0 40-9 9-40 0-9-9z" fill="#fff1c9"/></svg>';

/** 1 no instante do golpe, caindo até 0. */
const hit = (t, at, dur = 0.5) => (t < at ? 0 : 1 - ease.out3(go(t, at, dur)));
const scene = (z) => h('div.scene', { style: { zIndex: z } });
/** A inclinação de 10° aplicada a um elemento: deitado entorta, em pé gira (as faixas são horizontais). */
const TILT = pv({ skew: -10 }, { r: -10 });

/** Arte desfocada e escura ao fundo das telas do app: dá profundidade sem competir com a interface. */
function backdrop(back, id, t, a, opts = {}) {
  back.plate(id, {
    focus: FACE[id], at: pv([1280, 430], [540, 620]), zoom: pv(2.05, 3.0) + 0.025 * (t - a), par: [-5 * (t - a), 0],
    blurBg: 18, blurFg: 13, expo: 0.36, tint: 'fuligem', tintAmt: 0.3, desat: 0.2, paint: 0, ...opts,
  });
}

// ─────────────────────────────────────────────────────────── 0 · Gancho
function hook(back) {
  const el = scene(10);
  const CW = (W - 70) / 5;
  // Em pé, as vagas viram faixas: quatro do time e, embaixo, a do jogador.
  const RH = 225, rowY = (i) => 90 + i * RH;
  const team = [['Vi', 0.5, 6.0], ['Jayce', 1.0, 6.5], ['Caitlyn', 1.5, 7.0], ['Mel', 2.0, 7.5]];
  const frames = team.map((_, i) => h('div.slot', { style: pv({ left: `${i * CW}px`, width: `${CW}px` }, { top: `${rowY(i)}px` }) }));
  const tags = team.map(([id], i) => h('div.slot__tag', { text: id, style: pv({ left: `${i * CW + 118}px`, top: '58px' }, { left: '64px', top: `${rowY(i) + (i ? 104 : 176)}px`, fontSize: '28px' }) }));
  const me = h('div.slot.slot--me', { style: pv({ left: `${4 * CW + 8}px`, width: `${CW - 34}px` }, { top: `${rowY(4)}px`, height: '212px' }) });
  const digits = h('span', { text: '30' });
  const clock = h('div.clock', { style: pv({ left: `${4.5 * CW + 36 - 190}px`, top: '170px', width: '380px' }, { left: '590px', top: '962px', width: '400px' }) }, digits, h('small', { text: 'VOCÊ · MEIO' }));
  const shade = h('div.abs', { style: { inset: '0', width: `${W}px`, height: `${H}px`, background: pv('linear-gradient(0deg, rgba(11,10,20,.94) 4%, rgba(11,10,20,.55) 30%, transparent 56%)', 'linear-gradient(0deg, rgba(11,10,20,.94) 0%, rgba(11,10,20,.9) 27%, transparent 34%)') } });
  const mkLine = (text, size, top, color) => {
    const box = h('div.big', { style: { top: `${top}px`, fontSize: `${size}px`, color: color ?? '' } });
    return { box, bits: lines(box, [].concat(text)) };
  };
  const L = [
    { ...mkLine('30 segundos.', pv(230, 190), pv(690, 1322)), a: 0.0, b: 2.0 },
    { ...mkLine('Um pick.', 230, pv(690, 1300)), a: 2.0, b: 4.0 },
    { ...mkLine('Errou?', 250, pv(680, 1290), 'var(--bad)'), a: 4.0, b: 6.0 },
    { ...mkLine(pv('Perdeu antes de começar.', ['Perdeu antes', 'de começar.']), pv(156, 134), pv(750, 1310)), a: 6.0, b: 7.86 },
  ];
  el.append(...frames, me, shade, ...tags, clock, ...L.map((l) => l.box));

  return {
    a: 0, b: 8, el,
    draw(t, fx) {
      fx.flash = Math.max(fx.flash, hit(t, 0, 0.7) * 0.85);
      fx.shake += hit(t, 0, 0.5) * 0.8 + hit(t, 4, 0.3) * 0.35;
      fx.dust = 0.45;
      const gone = go(t, 7.84, 0.1);
      team.forEach(([id, tin, tout], i) => {
        const k = Math.max(0, t - tin);
        const common = {
          reveal: go(t, tin, 0.3), seed: i + 1, hide: go(t, tout, 0.28), ink: t < tout ? 'hextecHi' : 'brasa',
          blurBg: 6, desat: 0.15 + 0.45 * seg(t, 4, 5), tint: 'brasa', tintAmt: 0.3 * seg(t, 4, 4.4), expo: 0.8 - 0.12 * seg(t, 4, 6),
          rim: 'hextec', rimAmt: 1.1,
        };
        if (P) {
          const y0 = rowY(i), y1 = y0 + RH, x = i % 2 ? 650 : 430;
          back.plate(id, {
            ...common, focus: FACE[id], at: [x, (y0 + y1) / 2 - (x - W / 2) * SK + 14], zoom: 1.66 * (1 + 0.018 * k), par: [(i % 2 ? 6 : -6) * k, 0],
            band: [i ? y0 + 4 : -500, y1 - 4, SK, 6], bounds: [0, W, y0 - 120, y1 + 120], angle: i % 2 ? Math.PI : 0, rimDir: [0, 7],
          });
        } else {
          const x0 = i * CW + 5, x1 = (i + 1) * CW - 5;
          back.plate(id, {
            ...common, focus: FACE[id], at: [(i + 0.5) * CW + 34, 350], zoom: 2.3 * (1 + 0.018 * k), par: [0, -5 * k],
            clip: [x0, x1, SK, 6], bounds: [x0 - 110, x1 + 110, 0, H], angle: Math.PI / 2, rimDir: [7, 0],
          });
        }
        put(frames[i], { ...TILT, o: P && !i ? 0 : 0.9 * go(t, 0.1, 0.4) * (1 - gone) });
        put(tags[i], { o: Math.min(go(t, tin + 0.12, 0.2), 1 - go(t, tout, 0.15)), y: lerp(14, 0, ease.out3(go(t, tin + 0.12, 0.3))) });
      });
      // Depois que o time trava (2 s), a vaga do jogador pulsa a cada batida: é a vez dele.
      const turn = t >= 2 ? 1 - ease.out3((t * 2) % 1) : 0;
      put(me, { ...TILT, o: go(t, 0.05, 0.3) * (1 - gone) * (t >= 2 ? 0.72 + 0.28 * turn : 0.72), s: 1 });
      me.style.outlineColor = t >= 4 ? 'var(--bad)' : 'var(--gold)';
      const left = Math.max(0, Math.ceil(30 * (1 - clamp(t / 7.8) ** 1.6)));
      digits.textContent = String(left).padStart(2, '0');
      const tick = 1 - ease.out3(((t * 2) % 1));
      put(clock, { o: go(t, 0.08, 0.3) * (1 - gone), s: 1 + 0.035 * tick });
      clock.style.color = t >= 4 ? 'var(--bad)' : '';
      shade.style.opacity = (1 - gone).toFixed(3);
      for (const l of L) {
        l.box.style.visibility = t >= l.a - 0.01 && t < l.b ? 'visible' : 'hidden';
        rise(l.bits, t, { at: l.a, gap: 0.06, dur: 0.36, out: l.b - 0.14, outDur: 0.14 });
      }
    },
  };
}

// ─────────────────────────────────────────────────────────── 8 · Duelo
function duel(back) {
  const el = scene(11);
  const SEAM = 850; // em pé, a divisa fica acima do meio para o título caber embaixo
  const rift = h('div.rift', { style: pv({}, { top: `${SEAM - 3}px` }) });
  const spark = h('div.spark', { html: SPARK, style: { left: `${W / 2}px`, top: pv('470px', `${SEAM}px`) } });
  const ally = h('div.side', { text: 'Seu time', style: { left: pv('96px', '70px'), top: pv('', '250px'), color: 'var(--ally)' } });
  const enemy = h('div.side', { text: 'Inimigos', style: { right: pv('96px', '70px'), top: pv('', `${SEAM + 12}px`), color: 'var(--enemy)' } });
  const title = h('div.big', { style: { top: pv('716px', '1262px'), fontSize: pv('178px', '160px') } });
  const bits = lines(title, pv(['Cada draft é um *duelo.*'], ['Cada draft é', 'um *duelo.*']), 'var(--gold-hi)');
  const shade = h('div.abs', { style: { width: `${W}px`, height: `${H}px`, background: pv('linear-gradient(0deg, rgba(11,10,20,.9) 3%, rgba(11,10,20,.4) 30%, transparent 50%)', 'linear-gradient(0deg, rgba(11,10,20,.92) 10%, rgba(11,10,20,.6) 24%, transparent 40%)') } });
  el.append(shade, rift, spark, ally, enemy, title);

  return {
    a: 8, b: 12.3, el,
    draw(t, fx) {
      const k = t - 8;
      fx.flash = Math.max(fx.flash, hit(t, 8, 0.8));
      fx.shake += hit(t, 8, 0.6) * 1.2 + hit(t, 10, 0.3) * 0.3;
      fx.dust = 0.6;
      const punch = lerp(2.5, 1.95, ease.out5(go(t, 8, 0.7))) + 0.05 * k;
      const rack = ease.io3(seg(t, 9.8, 10.25));
      const rev = lerp(0.4, 1, ease.out3(go(t, 8, 0.45)));
      const drift = lerp(-26, 18, seg(t, 8, 12.3));
      const st = (x, y, angle, color, seed, at) => ({ x, y, angle, len: 1500, width: 250, head: ease.out3(go(t, at, 0.32)), color, seed, dry: 0.7, alpha: 0.92 });
      const vi = { focus: FACE.Vi, zoom: punch, fgZoom: 1.05, reveal: rev, seed: 3, ink: 'hextecHi', blurBg: 5 + 6 * rack, blurFg: 10 * rack, rim: 'cintila', rimAmt: 1.5, expo: 1.02 - 0.2 * rack };
      const jinx = { focus: FACE.Jinx, zoom: punch, fgZoom: 1.05, reveal: rev, seed: 6, ink: 'cintilaHi', blurBg: 11 - 6 * rack, blurFg: 10 * (1 - rack), rim: 'hextec', rimAmt: 1.5, expo: 0.82 + 0.2 * rack };
      if (P) {
        // Em pé o duelo é de cima para baixo: o seu time no alto, os inimigos embaixo.
        back.plate('Vi', {
          ...vi, at: [470, 500], par: [drift, 0], band: [-1e5, SEAM - 3, SK, 0], bounds: [0, W, 0, SEAM + 190], angle: -Math.PI / 2, rimDir: [-4, -9],
          strokes: [st(560, 640, Math.PI - 0.26, 'hextec', 2, 8.04), st(420, 300, Math.PI + 0.12, 'hextecLo', 5, 10.0)],
        });
        back.plate('Jinx', {
          ...jinx, at: [600, 1075], par: [-drift, 0], band: [SEAM + 3, 1e5, SK, 0], bounds: [0, W, SEAM - 190, H], angle: Math.PI / 2, rimDir: [4, 9],
          strokes: [st(520, 1190, -0.26, 'cintila', 8, 8.04), st(660, 1560, 0.12, 'cintilaLo', 9, 10.0)],
        });
        put(rift, { r: -10, sx: ease.out5(go(t, 8, 0.35)), sy: 1, o: 0.55 + 0.45 * hit(t, 8, 1.2) + 0.25 * hit(t, 10, 0.6) });
      } else {
        back.plate('Vi', {
          ...vi, at: [505, 420], par: [drift, 0], clip: [-1e5, 957, SK, 0], bounds: [0, 1060, 0, H], angle: Math.PI, rimDir: [-10, 1],
          strokes: [st(430, 560, Math.PI - 0.3, 'hextec', 2, 8.04), st(380, 260, Math.PI + 0.12, 'hextecLo', 5, 10.0)],
        });
        back.plate('Jinx', {
          ...jinx, at: [1420, 420], par: [-drift, 0], clip: [963, 1e5, SK, 0], bounds: [860, W, 0, H], angle: 0, rimDir: [10, 1],
          strokes: [st(1500, 600, -0.3, 'cintila', 8, 8.04), st(1560, 250, 0.12, 'cintilaLo', 9, 10.0)],
        });
        put(rift, { skew: -10, sx: 1, sy: ease.out5(go(t, 8, 0.35)), o: 0.55 + 0.45 * hit(t, 8, 1.2) + 0.25 * hit(t, 10, 0.6) });
      }
      const sp = go(t, 8, 0.6);
      put(spark, { s: (sp < 0.3 ? lerp(0, 2.6, ease.out3(sp / 0.3)) : lerp(2.6, 1.1, ease.out3((sp - 0.3) / 0.7))) * (1 + 0.5 * hit(t, 10, 0.4)), r: lerp(-90, 0, ease.out3(sp)) + k * 6 });
      put(ally, { o: go(t, 8.3, 0.25) * (1 - go(t, 11.8, 0.2)), x: lerp(-60, 0, ease.out4(go(t, 8.3, 0.5))) });
      put(enemy, { o: go(t, 8.3, 0.25) * (1 - go(t, 11.8, 0.2)), x: lerp(60, 0, ease.out4(go(t, 8.3, 0.5))) });
      rise(bits, t, { at: 8.5, gap: 0.07, dur: 0.45, out: 11.72 });
      shade.style.opacity = (go(t, 8.3, 0.4) * (1 - go(t, 11.9, 0.15))).toFixed(3);
    },
  };
}

// ─────────────────────────────────────────────────────────── 12 · Elenco
function cast(back) {
  const el = scene(12);
  const LIST = ['Caitlyn', 'Ekko', 'Jayce', 'Viktor', 'Mel', 'Ambessa', 'Warwick'];
  const ANG = [-0.24, Math.PI + 0.24, Math.PI / 2 - 0.3, Math.PI - 0.2, 0.2, -Math.PI / 2 + 0.3, Math.PI + 0.1];
  const INK = ['hextecHi', 'cintilaHi', 'ouro'];
  const mid = document.createElement('canvas');
  mid.width = W; mid.height = H;
  const mx = mid.getContext('2d');
  const sizes = {};
  const name = (id, x, right, alpha) => {
    const text = id.toUpperCase();
    if (!sizes[id]) {
      mx.font = '700 100px "Antonio Variable"';
      sizes[id] = Math.min(pv(620, 540), (pv(1180, 960) / mx.measureText(text).width) * 100);
    }
    mx.clearRect(0, 0, W, H);
    mx.font = `700 ${sizes[id]}px "Antonio Variable"`;
    mx.textBaseline = 'alphabetic';
    mx.textAlign = right ? 'right' : 'left';
    mx.fillStyle = `rgba(239,230,210,${alpha})`;
    mx.fillText(text, x, pv(560, 420) + sizes[id] * 0.36);
    return mid;
  };
  const ink = h('img', { src: brushFuligem, alt: '', style: { position: 'absolute', left: '-70px', right: '-70px', top: '-26px', width: 'calc(100% + 140px)', height: 'calc(100% + 52px)', zIndex: -1 } });
  const capBox = h('div.abs', { style: { left: '50%', top: pv('898px', '1296px'), font: `700 ${pv(76, 88)}px/${pv(1, 1.08)} var(--display)`, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '.03em', whiteSpace: 'nowrap' } }, ink);
  const capBits = lines(capBox, pv(['Pra todo pick existe uma *resposta.*'], ['Pra todo pick', 'existe uma *resposta.*']), 'var(--gold-hi)');
  el.append(capBox);

  return {
    a: 12, b: 16.05, el,
    draw(t, fx) {
      fx.dust = 0.5;
      const i = Math.min(LIST.length - 1, Math.floor((t - 12) / 0.5));
      for (const j of [i - 1, i]) {
        if (j < 0 || t >= 15.5 + 0.2) continue;
        const ti = 12 + j * 0.5;
        if (j < i && go(t, ti + 0.5, 0.26) >= 1) continue;
        const id = LIST[j];
        const dir = j % 2 ? -1 : 1;
        const k = ease.out3(go(t, ti, 0.9));
        fx.shake += hit(t, ti, 0.22) * 0.28;
        back.plate(id, {
          focus: [FACE[id][0], FACE[id][1] + pv(0.14, 0.1)], at: pv([dir > 0 ? 1290 : 630, 500], [dir > 0 ? 580 : 500, 800]), zoom: pv(1.74, 3.1) * (1 + pv(0.11, 0.07) * k), fgZoom: 1.06,
          par: [dir * lerp(40, -16, k), 0], reveal: go(t, ti, 0.2), angle: ANG[j], seed: 10 + j, ink: INK[j % 3],
          blurBg: 4.5, rim: j % 2 ? 'cintila' : 'hextec', rimAmt: 1.0, rimDir: [dir * -8, 2],
          strokes: [{ x: W / 2 - dir * pv(160, 90), y: pv(650, 1080), angle: dir > 0 ? -0.16 : Math.PI + 0.16, len: pv(1900, 1500), width: pv(310, 340), head: ease.out3(go(t, ti + 0.02, 0.3)), color: j % 2 ? 'cintila' : 'hextec', seed: 20 + j, dry: 0.75, alpha: 0.9 }],
          mid: name(id, dir > 0 ? pv(70, 44) + lerp(pv(-150, -110), pv(30, 16), k) : W - pv(70, 44) - lerp(pv(-150, -110), pv(30, 16), k), dir < 0, 0.96),
        });
      }
      if (t >= 15.5) {
        const CW = W / LIST.length, RH = H / LIST.length;
        LIST.forEach((id, j) => {
          const x0 = j * CW + 3, x1 = (j + 1) * CW - 3, y0 = j * RH + 3, y1 = (j + 1) * RH - 3, x = j % 2 ? 660 : 420;
          back.plate(id, {
            focus: FACE[id], zoom: pv(1.62, 1.7) + 0.3 * (t - 15.5),
            ...pv(
              { at: [(j + 0.5) * CW + 20, 400], clip: [x0, x1, SK, 5], bounds: [x0 - 110, x1 + 110, 0, H], angle: j % 2 ? -Math.PI / 2 : Math.PI / 2, rimDir: [7, 0] },
              { at: [x, (y0 + y1) / 2 - (x - W / 2) * SK + 16], band: [j ? y0 : -500, j < LIST.length - 1 ? y1 : 1e5, SK, 5], bounds: [0, W, y0 - 120, y1 + 120], angle: j % 2 ? Math.PI : 0, rimDir: [0, 7] },
            ),
            reveal: go(t, 15.5 + j * 0.04, 0.16), seed: 30 + j, ink: INK[j % 3],
            blurBg: 4, rim: j % 2 ? 'cintila' : 'hextec', rimAmt: 1,
          });
        });
      }
      put(capBox, { x: -capBox.offsetWidth / 2, o: t >= 12.25 && t < 15.5 ? 1 : 0 });
      put(ink, { sx: ease.out4(go(t, 12.25, 0.35)) * (1 - ease.in3(go(t, 15.3, 0.2))), sy: 1 });
      rise(capBits, t, { at: 12.3, gap: 0.05, dur: 0.4, out: 15.25 });
    },
  };
}

// ─────────────────────────────────────────────────────────── 16 · Marca
function brand() {
  const el = scene(30);
  const hl = h('div.half.half--l'), hr = h('div.half.half--r');
  const aura = h('div.aura');
  const logo = makeLogo(pv(350, 420));
  const word = h('div.word', { style: { top: pv('575px', '832px') } });
  const letters = [];
  for (const [i, ch] of [...'WR DRAFT'].entries()) {
    if (ch === ' ') { word.append(h('span', { html: '&nbsp;', style: { display: 'inline-block', width: '.12em' } })); continue; }
    const inner = h('span.bit__in', { text: ch });
    if (i < 2) inner.style.color = 'var(--gold-hi)';
    letters.push(inner);
    word.append(h('span.bit', {}, inner));
  }
  const claim = h('div.claim', { style: { top: pv('792px', '1078px') } });
  const claimBits = lines(claim, pv(['Seu copiloto de draft no Wild Rift'], ['Seu copiloto de draft', 'no Wild Rift']));
  const chips = ['Bans', 'Picks', 'Plano de jogo', 'Meta', 'Partidas'].map((tx) => h('div.chip', {}, h('span', { text: tx })));
  const row = h('div.chips', { style: { top: pv('884px', '1262px') } }, ...chips);
  el.append(hl, hr, aura, logo.el, word, claim, row);

  return {
    a: 15.6, b: 20.6, el,
    draw(t, fx) {
      fx.flash = Math.max(fx.flash, hit(t, 16, 0.8) * 0.95);
      fx.shake += hit(t, 16, 0.6) * 1.1;
      const slam = ease.in3(go(t, 15.8, 0.2));
      const part = ease.io3(go(t, 20.02, 0.52));
      const off = lerp(1250, 0, slam) + part * 1400;
      put(hl, { x: -off, skew: -10 });
      put(hr, { x: off, skew: -10 });
      const seam = t < 16 ? 1 : Math.max(hit(t, 16, 0.5), go(t, 19.95, 0.08));
      hl.style.setProperty('--seam', seam.toFixed(3));
      hr.style.setProperty('--seam', seam.toFixed(3));
      const gone = go(t, 19.9, 0.14);
      aura.style.opacity = (go(t, 16, 0.6) * (1 - gone)).toFixed(3);
      logo.draw(t - (16 - logo.HIT), { x: W / 2, y: pv(330, 560), s: 1 + 0.16 * ease.in3(gone), o: 1 - gone });
      rise(letters, t, { at: 16.12, gap: 0.04, dur: 0.5, out: 19.82, outDur: 0.14 });
      rise(claimBits, t, { at: 17.0, gap: 0.045, dur: 0.45, out: 19.8, outDur: 0.14 });
      chips.forEach((c, i) => {
        const a = 17.5 + i * 0.25;
        put(c, { s: ease.outBack(go(t, a, 0.28), 2.2) * (1 + 0.06 * hit(t, a, 0.4)), skew: -10, o: t < a ? 0 : 1 - go(t, 19.78, 0.14) });
        c.style.borderColor = hit(t, a, 0.6) > 0.02 ? `rgba(242,221,164,${0.7 + 0.3 * hit(t, a, 0.6)})` : '';
      });
    },
  };
}

// ─────────────────────────────────────────────────────────── 20 · Bans
function bans(back) {
  const el = scene(20);
  const scr = makeScreen(['draft-00', 'draft-ban1', 'draft-ban2', 'draft-ban3']);
  const cam = track(pv([
    [20.0, { fx: 720, fy: 405, cx: 1010, cy: 500, s: 0.98, rx: 10, ry: -14, rz: 1.5 }],
    [20.95, { fx: 700, fy: 232, cx: 960, cy: 330, s: 2.0, rx: 3, ry: -3, rz: 0 }, 'io5'],
    [22.7, { s: 2.14, fx: 660 }, 'lin'],
    [23.5, { fx: 720, fy: 330, cy: 400, s: 1.5, rx: 5, ry: 4 }, 'io3'],
    [24.0, { s: 1.54 }, 'lin'],
  ], [
    // Em pé: a tela inteira, depois a coluna do meio (bans, recomendação e campeões), que cabe certinho na largura.
    [20.0, { fx: 720, fy: 405, cx: 540, cy: 540, s: 0.98, rx: 10, ry: -14, rz: 1.5 }],
    [20.95, { fx: 745, fy: 236, cx: 540, cy: 440, s: 1.38, rx: 3, ry: -3, rz: 0 }, 'io5'],
    [22.7, { s: 1.44 }, 'lin'],
    [23.5, { fx: 720, fy: 420, cy: 520, s: 1.3, rx: 5, ry: 4 }, 'io3'],
    [24.0, { s: 1.33 }, 'lin'],
  ]));
  const AT = [21.0, 21.5, 22.0];
  const stamps = [[431, 229], [478, 229], [526, 229]].map(([x, y]) => scr.stamp(x, y));
  const tips = scr.mark([640, 201, 486, 56], 'var(--ally)', 4);
  const note = makeNote('quem mais ameaça o SEU pool', { ...pv({ x: 1000, y: 470 }, { x: 250, y: 545, size: 50 }), color: 'var(--ally)', rot: -3 });
  const title = makeTitle({ num: '01', kicker: 'Bans', title: ['Bans que protegem', 'o *seu pool*'], sub: 'O app aponta quem mais ameaça os campeões que você joga.', color: 'var(--ally)' });
  el.append(scr.el, ...title.els, note.el);

  return {
    a: 20, b: 24, el,
    draw(t, fx) {
      backdrop(back, 'Viktor', t, 20);
      scr.show(t < AT[0] ? 'draft-00' : t < AT[1] ? 'draft-ban1' : t < AT[2] ? 'draft-ban2' : 'draft-ban3');
      scr.cam(cam(t));
      stamps.forEach((s, i) => { s.draw(t, AT[i]); fx.shake += hit(t, AT[i], 0.22) * 0.4; });
      tips.draw(t, 20.95, 22.9);
      note.draw(t, 21.1, 22.9);
      title.draw(t, 20.4, 24.0);
    },
  };
}

// ─────────────────────────────────────────────────────────── 24 · Melhor pick
function pick(back, shots) {
  const el = scene(21);
  const S = shots['draft-05'].slots;
  const STEPS = [
    [24.5, 'draft-01', 5], [25.0, 'draft-02', 1], [25.5, 'draft-03', 6], [26.0, 'draft-04', 2], [27.0, 'draft-05', 7],
    [28.5, 'draft-06', 3], [29.0, 'draft-07', 8], [29.5, 'draft-08', 4], [30.0, 'draft-09', 9], [30.5, 'draft-pick', 0],
  ];
  const scr = makeScreen(['draft-ban3', ...STEPS.map((s) => s[1])]);
  const ALLY = 514, ENEMY = 926; // em pé: o centro da câmera quando mostra o lado do seu time ou o dos inimigos
  const cam = track(pv([
    [24.0, { fx: 720, fy: 330, cx: 960, cy: 400, s: 1.54, rx: 5, ry: 4, rz: 0, o: 1 }],
    [24.6, { fx: 720, fy: 405, cx: 960, cy: 448, s: 1.15, rx: 7, ry: -5 }, 'io3'],
    [26.1, { s: 1.19, ry: 5 }, 'lin'],
    [26.6, { fx: 800, fy: 470, cx: 960, cy: 420, s: 1.5, rx: 4, ry: 3 }, 'io3'],
    [27.25, { s: 1.56 }, 'lin'],
    [27.75, { fx: 490, fy: 545, cx: 1000, cy: 400, s: 2.55, rx: 3, ry: -6 }, 'io5'],
    [28.3, { s: 2.68 }, 'lin'],
    [28.8, { fx: 720, fy: 405, cx: 960, cy: 448, s: 1.15, rx: 7, ry: 5 }, 'io3'],
    [30.45, { s: 1.21, ry: -4 }, 'lin'],
    [30.8, { fx: 161, fy: 176, cx: 960, cy: 440, s: 7, rx: 0, ry: 0, o: 0 }, 'in3'],
  ], [
    // Em pé não cabem as duas pontas da tela em tamanho legível: a cada pick a câmera chicoteia para o lado
    // em que ele cai; depois vai da recomendação à vaga inimiga (a Orianna entra) e volta para ver a recomendação mudar.
    [24.0, { fx: 720, fy: 420, cx: 540, cy: 520, s: 1.33, rx: 5, ry: 4, rz: 0, o: 1 }],
    [24.46, { fx: ENEMY, s: 1.05, ry: -6 }, 'io3'], [24.8, { s: 1.07 }, 'lin'],
    [24.98, { fx: ALLY, ry: 6 }, 'io5'], [25.3, { s: 1.09 }, 'lin'],
    [25.48, { fx: ENEMY, ry: -6 }, 'io5'], [25.8, { s: 1.07 }, 'lin'],
    [25.98, { fx: ALLY, ry: 6 }, 'io5'], [26.15, { s: 1.08 }, 'lin'],
    [26.5, { fx: 490, fy: 545, s: 2.3, rx: 4, ry: 3 }, 'io3'], [26.72, { s: 2.34 }, 'lin'],
    [26.98, { fx: 1279, fy: 412, s: 2.5, ry: -4 }, 'io5'], [27.45, { s: 2.58 }, 'lin'],
    [27.75, { fx: 490, fy: 545, s: 2.4, ry: 4 }, 'io5'], [28.58, { s: 2.52 }, 'lin'],
    [28.97, { fx: ENEMY, fy: 420, s: 1.05, rx: 5, ry: -6 }, 'io3'], [29.3, { s: 1.09 }, 'lin'],
    [29.48, { fx: ALLY, ry: 6 }, 'io5'], [29.8, { s: 1.07 }, 'lin'],
    [29.98, { fx: ENEMY, ry: -6 }, 'io5'], [30.3, { s: 1.09 }, 'lin'],
    [30.47, { fx: ALLY, ry: 6 }, 'io5'],
    [30.8, { fx: 161, fy: 176, s: 7, rx: 0, ry: 0, o: 0 }, 'in3'],
  ]));
  const pulses = STEPS.map(([at, , slot]) => ({ p: scr.pulse(S[slot], slot === 0 ? 'var(--gold-hi)' : slot < 5 ? 'var(--ally)' : 'var(--enemy)'), at }));
  const best4 = scr.mark(shots['draft-04'].rec[0], 'var(--gold-hi)', 5);
  const best5 = scr.mark(shots['draft-05'].rec[0], 'var(--gold-hi)', 5);
  const n1 = makeNote('Orianna entrou…', { ...pv({ x: 1300, y: 250 }, { x: 250, y: 700, size: 58 }), color: 'var(--enemy)', rot: -4 });
  const n2 = makeNote('…Ekko vira o melhor pick!', { ...pv({ x: 1250, y: 352 }, { x: 170, y: 690, size: 56 }), color: 'var(--gold-hi)', rot: -2 });
  const title = makeTitle({ num: '02', kicker: 'Melhor pick', title: pv(['O melhor pick,', '*recalculado* a cada escolha'], ['O melhor pick,', '*recalculado*', 'a cada escolha']), sub: 'Meta, confrontos, sinergia e composição, pesados em tempo real.', color: 'var(--gold-hi)' });

  // O pick confirmado: Ekko pintado em tela cheia.
  const veil = h('div.abs', { style: { width: `${W}px`, height: `${H}px`, background: pv('linear-gradient(90deg, rgba(11,10,20,.9) 0%, rgba(11,10,20,.62) 30%, transparent 58%)', 'linear-gradient(0deg, rgba(11,10,20,.95) 14%, rgba(11,10,20,.72) 34%, transparent 56%)') } });
  const kick = h('div.kick.abs', { style: { left: pv('150px', '76px'), top: pv('236px', '922px'), fontSize: pv('34px', '36px') } });
  const heroK = { bits: lines(kick, ['Pick confirmado']) };
  const heroN = split('Ekko', 'char');
  const nameEl = h('div.abs', { style: { left: pv('140px', '66px'), top: pv('286px', '962px'), font: `700 ${pv(380, 310)}px/1 var(--display)`, textTransform: 'uppercase', textShadow: '0 10px 60px rgba(0,0,0,.7)' } }, heroN);
  const sub = h('div.abs', { style: { left: pv('150px', '76px'), top: pv('716px', '1284px'), font: `600 ${pv(50, 54)}px/${pv(1, 1.12)} var(--display)`, letterSpacing: '.06em', textTransform: 'uppercase' } });
  const heroS = { bits: lines(sub, pv(['O melhor do seu pool contra este time.'], ['O melhor do seu pool', 'contra este time.'])) };
  const seal = makeNote('SEU PICK', { ...pv({ x: 690, y: 420 }, { x: 520, y: 1000 }), color: 'var(--gold-hi)', rot: -7, size: 64 });
  const score = h('div.abs', { text: '52', style: { left: pv('150px', '76px'), top: pv('800px', '1408px'), font: '700 130px/1 var(--display)', color: 'var(--gold-hi)' } });
  const scoreL = h('div.abs', { text: 'nota de encaixe no draft', style: { left: pv('300px', '226px'), top: pv('860px', '1468px'), font: `500 ${pv(30, 32)}px/1.2 var(--body)`, color: 'var(--soft)' } });
  el.append(veil, scr.el, ...title.els, n1.el, n2.el, kick, nameEl, sub, seal.el, score, scoreL);

  return {
    a: 24, b: 32.02, el,
    draw(t, fx) {
      backdrop(back, 'Ekko', t, 24, pv({ at: [1240, 420] }, {}));
      let shot = 'draft-ban3';
      for (const [at, name] of STEPS) if (t >= at) shot = name;
      scr.show(shot);
      scr.cam(cam(t));
      for (const { p, at } of pulses) { p.draw(t, at); fx.shake += hit(t, at, 0.18) * 0.2; }
      best4.draw(t, pv(26.45, 26.4), pv(27.0, 26.84));
      best5.draw(t, pv(27.04, 27.7), 28.6);
      fx.flash = Math.max(fx.flash, hit(t, 27, 0.35) * 0.3, hit(t, 30.5, 0.6) * 0.9);
      fx.shake += hit(t, 27, 0.3) * 0.5 + hit(t, 30.5, 0.5) * 1.0;
      n1.draw(t, pv(27.8, 27.06), pv(28.62, 27.52));
      n2.draw(t, pv(28.0, 27.78), pv(28.66, 28.58));
      title.draw(t, 24.05, 30.5);

      if (t >= 30.5) {
        fx.dust = 0.6;
        const k = ease.out3(go(t, 30.5, 1.5));
        back.plate('Ekko', {
          focus: [FACE.Ekko[0], FACE.Ekko[1] + pv(0.08, 0.1)], at: pv([1400, 450], [600, 760]), zoom: pv(1.72, 3.1) * (1 + pv(0.08, 0.06) * k), fgZoom: 1.06, par: [lerp(44, -10, k), 0],
          reveal: go(t, 30.52, 0.32), angle: -0.22, seed: 41, ink: 'ouro', blurBg: 5, rim: 'hextec', rimAmt: 1.2, rimDir: [-8, 2],
          strokes: [
            { ...pv({ x: 900, y: 690, len: 2100 }, { x: 540, y: 880, len: 1500 }), angle: -0.14, width: 300, head: ease.out3(go(t, 30.55, 0.35)), color: 'hextec', seed: 42, dry: 0.7, alpha: 0.92 },
            { ...pv({ x: 1300, y: 250, len: 1300 }, { x: 700, y: 300, len: 1100 }), angle: Math.PI - 0.1, width: 150, head: ease.out3(go(t, 31.0, 0.3)), color: 'cintila', seed: 43, dry: 0.8, alpha: 0.9 },
          ],
        });
      }
      veil.style.opacity = (go(t, 30.55, 0.3) * (1 - go(t, 31.85, 0.15))).toFixed(3);
      rise(heroK.bits, t, { at: 30.62, gap: 0.05, out: 31.82 });
      rise(heroN.bits, t, { at: 30.58, gap: 0.05, dur: 0.5, out: 31.8 });
      rise(heroS.bits, t, { at: 30.95, gap: 0.035, out: 31.82 });
      seal.draw(t, 31.0, 31.9);
      const sc = go(t, 31.2, 0.3);
      put(score, { o: Math.min(sc, 1 - go(t, 31.8, 0.15)), y: lerp(30, 0, ease.out4(sc)) });
      put(scoreL, { o: Math.min(go(t, 31.3, 0.3), 1 - go(t, 31.8, 0.15)) });
      score.textContent = String(Math.round(lerp(0, 52, ease.out3(go(t, 31.2, 0.5)))));
    },
  };
}

// ─────────────────────────────────────────────────────────── 32 · Plano de jogo
function plan(back) {
  const el = scene(22);
  const scr = makeScreen(['plan']);
  const cam = track(pv([
    [32.0, { fx: 720, fy: 405, cx: 960, cy: 470, s: 1.12, rx: 8, ry: 10, rz: -1 }],
    [32.9, { fx: 945, fy: 158, cx: 1010, cy: 290, s: 1.8, rx: 3, ry: 4, rz: 0 }, 'io5'],
    [33.55, { fy: 170 }, 'lin'],
    [34.1, { fy: 330, cy: 360 }, 'io3'],
    [34.6, { fy: 342 }, 'lin'],
    [35.15, { fy: 540, cy: 380 }, 'io3'],
    [36.0, { fy: 556, s: 1.86 }, 'lin'],
  ], [
    // Em pé a coluna do plano cabe inteira na largura: a câmera só desce devagar enquanto as marcas andam.
    [32.0, { fx: 900, fy: 390, cx: 540, cy: 520, s: 0.95, rx: 8, ry: 10, rz: -1 }],
    [32.9, { fx: 949, fy: 300, cx: 540, cy: 470, s: 1.18, rx: 3, ry: 4, rz: 0 }, 'io5'],
    [33.55, { fy: 306 }, 'lin'],
    [34.1, { fy: 360, s: 1.2 }, 'io3'],
    [34.6, { fy: 366 }, 'lin'],
    [35.15, { fy: 440, ry: -3 }, 'io3'],
    [36.0, { fy: 450, s: 1.24 }, 'lin'],
  ]));
  const marks = [
    [scr.mark([496, 100, 906, 112], 'var(--gold-hi)', 4), 32.95, 33.95],
    [scr.mark([496, 229, 867, 197], 'var(--ally)', 8), 34.1, 35.0],
    [scr.mark([496, 440, 867, 214], 'var(--enemy)', 6), 35.15, 35.95],
  ];
  const title = makeTitle({ num: '03', kicker: 'Plano de jogo', title: pv(['Um plano escrito por *IA*', 'para este draft'], ['Um plano escrito', 'por *IA*', 'para este draft']), sub: 'Condição de vitória, fases do jogo, ameaças e itens.', color: 'var(--enemy)' });
  el.append(scr.el, ...title.els);
  return {
    a: 32, b: 36, el,
    draw(t) {
      backdrop(back, 'Ekko', t, 32, pv({ at: [700, 430], zoom: 2.3 }, {}));
      scr.show('plan');
      scr.cam(cam(t));
      for (const [m, a, b] of marks) m.draw(t, a, b);
      title.draw(t, 32.2, 36.0);
    },
  };
}

// ─────────────────────────────────────────────────────────── 36 · Observatório do Meta
function meta(back) {
  const el = scene(23);
  const scr = makeScreen(['meta', 'meta-panorama']);
  const camA = track(pv([
    [36.0, { fx: 720, fy: 405, cx: 960, cy: 470, s: 1.12, rx: 8, ry: -10, rz: 1 }],
    [36.9, { fx: 1106, fy: 430, cx: 1120, cy: 400, s: 1.6, rx: 3, ry: -5, rz: 0 }, 'io5'],
    [38.0, { s: 1.74 }, 'lin'],
  ], [
    // Em pé: primeiro a tabela, depois o mapa do meta.
    [36.0, { fx: 480, fy: 430, cx: 540, cy: 520, s: 1.0, rx: 8, ry: -10, rz: 1 }],
    [36.75, { fx: 402, fy: 449, cy: 500, s: 1.36, rx: 3, ry: -4, rz: 0 }, 'io5'],
    [37.1, { s: 1.39 }, 'lin'],
    [37.5, { fx: 1106, s: 1.5, ry: 4 }, 'io5'],
    [38.0, { s: 1.56 }, 'lin'],
  ]));
  const camB = track(pv([
    [38.0, { fx: 760, fy: 300, cx: 960, cy: 400, s: 1.56, rx: 5, ry: 6, rz: 0 }],
    [40.0, { fy: 520, s: 1.44, ry: -3 }, 'io2'],
  ], [
    // O panorama passa de lado, rota por rota.
    [38.0, { fx: 330, fy: 449, cx: 540, cy: 500, s: 1.36, rx: 5, ry: 6, rz: 0 }],
    [40.0, { fx: 1110, ry: -5 }, 'io2'],
  ]));
  const note = makeNote('ache as joias escondidas', { ...pv({ x: 1020, y: 250 }, { x: 170, y: 250, size: 52 }), color: 'var(--good)', rot: -4 });
  const title = makeTitle({ num: '04', kicker: 'Observatório do Meta', title: pv(['Quem sobe, quem cai,', 'quem *domina* cada rota'], ['Quem sobe, quem cai,', 'quem *domina*', 'cada rota']), sub: 'Estatísticas oficiais, por elo e por rota.', color: 'var(--good)' });
  el.append(scr.el, ...title.els, note.el);
  return {
    a: 36, b: 40, el,
    draw(t, fx) {
      backdrop(back, 'Mel', t, 36);
      scr.show(t < 38 ? 'meta' : 'meta-panorama');
      scr.cam(t < 38 ? camA(t) : camB(t));
      fx.flash = Math.max(fx.flash, hit(t, 38, 0.3) * 0.35);
      fx.shake += hit(t, 38, 0.25) * 0.4;
      note.draw(t, pv(37.0, 37.5), 37.92);
      title.draw(t, 36.2, 40.0);
    },
  };
}

// ─────────────────────────────────────────────────────────── 40 · Análise de partidas
function match(back, shots) {
  const el = scene(24);
  const scr = makeScreen(['partidas', 'partida']);
  const camA = track(pv([
    [40.0, { fx: 720, fy: 405, cx: 960, cy: 470, s: 1.12, rx: 8, ry: 10, rz: -1 }],
    [41.0, { fx: 900, fy: 360, cy: 400, s: 1.5, ry: 4, rz: 0 }, 'io3'],
  ], [
    [40.0, { fx: 860, fy: 420, cx: 540, cy: 520, s: 0.95, rx: 8, ry: 10, rz: -1 }],
    [41.0, { fx: 938, fy: 430, cy: 500, s: 1.28, ry: 4, rz: 0 }, 'io3'],
  ]));
  const camB = track(pv([
    [41.0, { fx: 850, fy: 418, cx: 960, cy: 380, s: 2.15, rx: 3, ry: -4, rz: 0 }],
    [42.9, { fx: 1215 }, 'io2'],
    [43.15, { fx: 1222 }, 'lin'],
    [43.8, { fx: 720, fy: 470, cx: 960, cy: 420, s: 1.26, rx: 6, ry: 6 }, 'io3'],
    [44.0, { s: 1.28 }, 'lin'],
  ], [
    // Em pé o painel da partida cabe na largura; a câmera fecha no fim do gráfico, onde o jogo vira.
    [41.0, { fx: 1004, fy: 430, cx: 540, cy: 500, s: 1.34, rx: 3, ry: -4, rz: 0 }],
    [42.9, { fx: 1150, fy: 410, s: 1.8 }, 'io2'],
    [43.15, { fx: 1156 }, 'lin'],
    [43.8, { fx: 1004, fy: 430, s: 1.1, rx: 6, ry: 6 }, 'io3'],
    [44.0, { s: 1.12 }, 'lin'],
  ]));
  const row = scr.pulse(shots.partidas.rows[0], 'var(--gold-hi)');
  const rowM = scr.mark(shots.partidas.rows[0], 'var(--gold-hi)', 3);
  const note = makeNote('a virada!', { ...pv({ x: 1130, y: 236, size: 56 }, { x: 640, y: 250, size: 66 }), color: 'var(--good)', rot: -6 });
  const title = makeTitle({ num: '05', kicker: 'Análise de partidas', title: pv(['Do print da partida ao que', '*mudar* no próximo jogo'], ['Do print da partida', 'ao que *mudar* no', 'próximo jogo']), sub: 'A IA lê os números e mostra onde o jogo virou.', color: 'var(--gold-hi)' });
  el.append(scr.el, ...title.els, note.el);
  return {
    a: 40, b: 44, el,
    draw(t, fx) {
      backdrop(back, 'Ekko', t, 40, pv({ at: [1300, 430] }, {}));
      scr.show(t < 41 ? 'partidas' : 'partida');
      scr.cam(t < 41 ? camA(t) : camB(t));
      row.draw(t, 40.5);
      rowM.draw(t, 40.5, 41.0);
      fx.flash = Math.max(fx.flash, hit(t, 41, 0.3) * 0.35);
      fx.shake += hit(t, 41, 0.25) * 0.4;
      note.draw(t, 42.5, 43.3);
      title.draw(t, 40.2, 44.0);
    },
  };
}

// ─────────────────────────────────────────────────────────── 44 · No bolso
function phones(back) {
  const el = scene(25);
  const list = ['phone-inicio', 'phone-draft', 'phone-meta', 'phone-partidas'].map((n) => {
    const s = makeScreen([n], { w: 390, hgt: 844, cls: '.scr--phone' });
    s.show(n);
    return s;
  });
  const big = h('div.abs', { style: { left: pv('96px', '70px'), top: pv('250px', '250px'), font: `700 ${pv(168, 158)}px/1.0 var(--display)`, textTransform: 'uppercase' } });
  const bits = lines(big, pv(['O draft', 'no seu', '*bolso.*'], ['O draft', 'no seu *bolso.*']), 'var(--ally)');
  const subLn = split('Celular, tablet ou computador.');
  const sub = h('div.abs', { style: { left: pv('100px', '76px'), top: pv('800px', '1440px'), font: `500 ${pv(32, 38)}px/1.3 var(--body)`, color: 'var(--soft)' } }, subLn);
  el.append(...list.map((s) => s.el), big, sub);
  return {
    a: 44, b: 46, el,
    draw(t, fx) {
      backdrop(back, 'Jinx', t, 44, pv({ at: [500, 430], expo: 0.3 }, { expo: 0.3 }));
      list.forEach((s, i) => {
        const a = 44 + i * 0.5;
        const k = ease.outBack(go(t, a - 0.12, 0.5), 1.1);
        const d = t - a;
        fx.shake += hit(t, a + 0.1, 0.2) * 0.25;
        s.cam({
          cx: pv(800 + i * 284, 186 + i * 236), cy: lerp(pv(1800, 2500), pv(536, 1010) + (i % 2 ? 30 : -24), k) - 6 * d, s: pv(0.86, 0.79),
          rx: lerp(30, 5, k), ry: lerp(-50, pv(-20 + i * 5, -14 + i * 4), k) + d * 1.5, rz: lerp(10, i % 2 ? 1.5 : -1.5, k), o: t < a - 0.12 ? 0 : 1,
        });
      });
      rise(bits, t, { at: 44.1, gap: 0.08, dur: 0.45, out: 45.82, outDur: 0.14 });
      rise(subLn.bits, t, { at: 44.7, gap: 0.03, out: 45.82, outDur: 0.14 });
    },
  };
}

// ─────────────────────────────────────────────────────────── 46 · Recapitulação em aceleração
function recap(back) {
  const el = scene(26);
  const CUTS = [[46.0, 'command', 'Bans'], [46.5, 'draft-pick', 'Picks'], [47.0, 'plan', 'Plano'], [47.25, 'meta', 'Meta'], [47.5, 'partida', 'Partidas'], [47.625, 'draft-05', ''], [47.75, 'meta-panorama', '']];
  const scr = makeScreen(CUTS.map((c) => c[1]));
  const word = h('div.recap');
  el.append(scr.el, word);
  return {
    a: 46, b: 48, el,
    draw(t, fx) {
      let i = 0;
      CUTS.forEach((c, j) => { if (t >= c[0]) i = j; });
      const [at, shot, text] = CUTS[i];
      const dark = t >= 47.875;
      const d = t - at;
      scr.show(shot);
      scr.cam({ fx: 720, fy: 405, cx: W / 2, cy: pv(520, 760), s: pv(1.22, 1.55) + 0.5 * d + 0.06 * i, rx: 6, ry: (i % 2 ? 9 : -9) * (1 - d), rz: (i % 2 ? -1.5 : 1.5), o: dark ? 0 : 1, dim: text ? 0.5 : 0.1 });
      word.textContent = text;
      put(word, { s: lerp(1.35, 1, ease.out5(go(t, at, 0.3))) + d * 0.1, o: dark || !text ? 0 : 1 });
      fx.flash = Math.max(fx.flash, hit(t, at, 0.14) * 0.5);
      fx.shake += hit(t, at, 0.14) * 0.6 + seg(t, 46, 47.875) * 0.25;
      fx.dust = 0;
    },
  };
}

// ─────────────────────────────────────────────────────────── 48 · Final
function end(back) {
  const el = scene(40);
  const aura = h('div.aura');
  const logo = makeLogo(pv(300, 340));
  const word = h('div.word', { style: { top: pv('478px', '716px'), fontSize: pv('128px', '168px') } });
  const letters = [];
  for (const [i, ch] of [...'WR DRAFT'].entries()) {
    if (ch === ' ') { word.append(h('span', { html: '&nbsp;', style: { display: 'inline-block', width: '.12em' } })); continue; }
    const inner = h('span.bit__in', { text: ch });
    if (i < 2) inner.style.color = 'var(--gold-hi)';
    letters.push(inner);
    word.append(h('span.bit', {}, inner));
  }
  const tag = h('div.tag', { style: { top: pv('660px', '936px') } });
  const tagBits = lines(tag, pv(['Vença *antes* da partida começar.'], ['Vença *antes*', 'da partida começar.']), 'var(--gold-hi)');

  const go_ = h('div.cta__go', {}, h('img', { src: brushLatao, alt: '' }), 'ACESSE');
  const inkImg = h('img', { src: brushCintila, alt: '' });
  const inkWin = h('div.cta__ink', {}, inkImg);
  const url = h('div.cta__url', {}, inkWin);
  const cta = h('div.cta', { style: { top: pv('790px', '1210px') } }, go_, url);
  const soon = makeNote('em breve', { ...pv({ x: 1130, y: 872 }, { x: 530, y: 1468 }), color: 'var(--text)', rot: -5, plain: true, size: 62 });
  const legal = h('div.legal', { text: 'Projeto de fã, sem fins comerciais. WR Draft não é endossado pela Riot Games e não reflete as opiniões da Riot Games ou de qualquer pessoa oficialmente envolvida na produção ou na gestão de League of Legends: Wild Rift. League of Legends, Wild Rift e Arcane são marcas da Riot Games, Inc.' });
  el.append(aura, logo.el, word, tag, cta, soon.el, legal);

  return {
    a: 47.6, b: TOTAL + 0.1, el,
    draw(t, fx) {
      const k = Math.max(0, t - 48);
      fx.flash = Math.max(fx.flash, hit(t, 48, 0.9));
      fx.shake += hit(t, 48, 0.7) * 1.3;
      fx.dust = 0.55 * go(t, 48, 0.5);
      fx.fade = go(t, 53.25, 0.7);
      if (t >= 48) {
        const common = { zoom: 2.0 + 0.02 * k, fgZoom: 1.05, expo: 0.3, tint: 'fuligem', tintAmt: 0.25, blurBg: 12, blurFg: 7, desat: 0.1, paint: 0 };
        back.plate('Vi', { ...common, focus: FACE.Vi, par: [-4 * k, 0], rim: 'cintila', rimAmt: 0.35, ...pv({ at: [430, 440], clip: [-1e5, 957, SK, 0], bounds: [0, 1060, 0, H], rimDir: [-9, 1] }, { at: [470, 560], band: [-1e5, 957, SK, 0], bounds: [0, W, 0, 1150], rimDir: [-4, -9] }) });
        back.plate('Jinx', { ...common, focus: FACE.Jinx, par: [4 * k, 0], rim: 'hextec', rimAmt: 0.35, ...pv({ at: [1500, 440], clip: [963, 1e5, SK, 0], bounds: [860, W, 0, H], rimDir: [9, 1] }, { at: [620, 1230], band: [963, 1e5, SK, 0], bounds: [0, W, 770, H], rimDir: [4, 9] }) });
      }
      // Dois golpes de tinta cruzam a tela e se encontram na faísca.
      const head = ease.out2(go(t, 47.8, 0.2)), tail = ease.out2(go(t, 48.0, 0.3));
      if (head > 0 && tail < 1) {
        fx.strokes.push({ ...pv({ x: 350, y: 406, angle: -0.204 }, { x: 4, y: 867, angle: -0.6 }), len: 1300, width: 170, head, tail, color: 'hextec', seed: 51, dry: 0.5 });
        fx.strokes.push({ ...pv({ x: 1570, y: 406, angle: Math.PI + 0.204 }, { x: 1076, y: 867, angle: Math.PI + 0.6 }), len: 1300, width: 170, head, tail, color: 'cintila', seed: 52, dry: 0.5 });
      }
      aura.style.opacity = go(t, 48, 0.6).toFixed(3);
      logo.draw(t - (48 - logo.HIT), { x: W / 2, y: pv(280, 500) });
      rise(letters, t, { at: 48.14, gap: 0.04, dur: 0.5 });
      rise(tagBits, t, { at: 49.0, gap: 0.06, dur: 0.5 });
      put(go_, { s: ease.outBack(go(t, 50.0, 0.3), 2), o: t < 50 ? 0 : 1 });
      put(url, { sx: ease.out4(go(t, 50.12, 0.35)), sy: 1, skew: -10, o: t < 50.12 ? 0 : 1 });
      url.style.transformOrigin = '0 50%';
      const p = ease.out2(go(t, 50.5, 0.26));
      inkWin.style.transform = `skewX(10deg) translateX(${(-100 * (1 - p)).toFixed(3)}%)`;
      inkImg.style.transform = `translateX(${(100 * (1 - p)).toFixed(3)}%)`;
      inkWin.style.visibility = p <= 0 ? 'hidden' : 'visible';
      soon.draw(t, 51.0, 99);
      legal.style.opacity = (0.85 * go(t, 49.6, 0.6)).toFixed(3);
    },
  };
}

/** Monta tudo e devolve a função que desenha o instante `t`. */
export function build(dom, back, shots) {
  const scenes = [hook(back), duel(back), cast(back), brand(), bans(back), pick(back, shots), plan(back), meta(back), match(back, shots), phones(back), recap(back), end(back)];
  for (const s of scenes) dom.append(s.el);
  const WIPES = [
    [32, { colors: ['cintila', 'fuligem', 'hextec', 'fuligem'], angle: -0.2, seed: 3 }],
    [36, { colors: ['quimtec', 'fuligem', 'fuligem', 'latao'], angle: Math.PI - 0.2, seed: 5 }],
    [40, { colors: ['latao', 'fuligem', 'ouro', 'fuligem'], angle: -0.2, seed: 7 }],
    [44, { colors: ['hextec', 'fuligem', 'cintila', 'fuligem'], angle: Math.PI + 0.2, seed: 9 }],
  ];
  return (t, fx) => {
    for (const s of scenes) {
      const on = t >= s.a && t < s.b;
      s.el.style.display = on ? '' : 'none';
      if (on) s.draw(t, fx);
    }
    for (const [at, o] of WIPES) fx.strokes.push(...wipe(t, at, o));
    // Um risco de tinta marca a troca de assunto dentro do draft.
    const sw = go(t, 23.9, 0.5);
    if (sw > 0 && sw < 1) fx.strokes.push({ ...pv({ x: 960, y: 1000, len: 2300 }, { x: 540, y: 960, len: 1500 }), angle: -0.03, width: 90, head: ease.out2(go(t, 23.9, 0.22)), tail: ease.in2(go(t, 24.08, 0.3)), color: 'ouro', seed: 61, dry: 0.4 });
  };
}

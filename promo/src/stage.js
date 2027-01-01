// Peças de palco: tela do app com câmera, bloco de título, recado à mão, logo pintado e as transições a pincel.

import { W, H, h, put, rise, split, go, seg, lerp, ease, clamp } from './lib.js';
import blueLong from '../../src/intro/blue-long.webp';
import blueShort from '../../src/intro/blue-short.webp';
import pinkLong from '../../src/intro/pink-long.webp';
import pinkShort from '../../src/intro/pink-short.webp';

export const IMAGES = [];

/** Valor de uma trilha de quadros-chave: [[tempo, {props}, curva], ...]. Cada chave herda as props da anterior. */
export function track(keys) {
  const full = [];
  let prev = {};
  for (const [t, props, e] of keys) {
    prev = { ...prev, ...props };
    full.push([t, prev, e ?? 'io3']);
  }
  return (t) => {
    if (t <= full[0][0]) return full[0][1];
    for (let i = 1; i < full.length; i++) {
      const [tb, b, e] = full[i];
      if (t <= tb) {
        const [ta, a] = full[i - 1];
        const k = ease[e](seg(t, ta, tb));
        const o = {};
        for (const key in b) o[key] = lerp(a[key] ?? b[key], b[key], k);
        return o;
      }
    }
    return full[full.length - 1][1];
  };
}

/** Centro e escala para enquadrar um retângulo da tela numa janela de `fw`×`fh` pixels do palco. */
export const frame = ([x, y, w, hh], fw, fh) => ({ fx: x + w / 2, fy: y + hh / 2, s: Math.min(fw / w, fh / hh) });

/** Uma tela do app (captura real) com câmera 3D e marcações presas a ela. */
export function makeScreen(names, { w = 1440, hgt = 810, cls = '', dir = 'shots' } = {}) {
  const el = h(`div.scr${cls}`, { style: { width: `${w}px`, height: `${hgt}px` } });
  const imgs = {};
  for (const name of names) {
    const img = h('img', { src: `./${dir}/${name}.webp`, decoding: 'sync', alt: '' });
    img.style.visibility = 'hidden';
    imgs[name] = img;
    IMAGES.push(img);
    el.append(img);
  }
  const dim = h('div.scr__dim');
  el.append(dim);
  let shown = null;
  return {
    el,
    show(name) {
      if (shown === name) return;
      if (shown) imgs[shown].style.visibility = 'hidden';
      imgs[name].style.visibility = '';
      shown = name;
    },
    /** fx, fy: ponto da tela que vai para (cx, cy) do palco; s: escala; rx, ry, rz: inclinação. */
    cam({ fx = w / 2, fy = hgt / 2, cx = W / 2, cy = H / 2, s = 1, rx = 0, ry = 0, rz = 0, o = 1, dim: d = 0, blur = 0 }) {
      if (o <= 0.001) { el.style.visibility = 'hidden'; return; }
      el.style.visibility = '';
      el.style.opacity = o >= 0.999 ? '' : o.toFixed(4);
      el.style.transformOrigin = `${fx.toFixed(2)}px ${fy.toFixed(2)}px`;
      el.style.transform = `translate3d(${(cx - fx).toFixed(2)}px,${(cy - fy).toFixed(2)}px,0) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) rotateZ(${rz.toFixed(3)}deg) scale(${s.toFixed(4)})`;
      el.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : '';
      dim.style.opacity = d.toFixed(3);
    },
    /** Moldura luminosa sobre um retângulo da tela. */
    mark([x, y, ww, hh], color = 'var(--gold-hi)', pad = 6) {
      const m = h('div.mark', { style: { left: `${x - pad}px`, top: `${y - pad}px`, width: `${ww + pad * 2}px`, height: `${hh + pad * 2}px`, '--c': color } });
      m.style.setProperty('--c', color);
      el.append(m);
      return {
        el: m,
        draw(t, a, b) {
          const k = ease.out4(go(t, a, 0.3));
          put(m, { s: lerp(1.12, 1, k), o: Math.min(k, 1 - go(t, b - 0.18, 0.18)) });
        },
      };
    },
    /** Clarão colorido que pisca sobre um retângulo (uma vaga preenchida, uma linha escolhida). */
    pulse([x, y, ww, hh], color) {
      const m = h('div.pulse', { style: { left: `${x}px`, top: `${y}px`, width: `${ww}px`, height: `${hh}px` } });
      m.style.setProperty('--c', color);
      el.append(m);
      return { el: m, draw(t, at) { put(m, { o: t < at ? 0 : 0.85 * (1 - ease.out3(go(t, at, 0.45))), s: 1 + 0.06 * ease.out3(go(t, at, 0.45)) }); } };
    },
    stamp(x, y) {
      const m = h('div.stamp', { style: { left: `${x}px`, top: `${y}px` } });
      el.append(m);
      return { el: m, draw(t, at) { const k = go(t, at, 0.5); put(m, { o: t < at ? 0 : 1 - ease.in3(k), s: lerp(2.6, 1, ease.out5(go(t, at, 0.16))), r: -12 }); } };
    },
  };
}

/** Converte "texto com *destaque*" em linhas com palavras animáveis. */
export function lines(el, texts, color) {
  const bits = [];
  for (const text of texts) {
    const ln = h('span.ln');
    for (const chunk of text.split(/(\*[^*]+\*)/)) {
      if (!chunk) continue;
      const accent = chunk.startsWith('*');
      const part = split(accent ? chunk.slice(1, -1) : chunk.trim());
      for (const bit of part.bits) {
        if (accent) { bit.classList.add('acc'); bit.style.setProperty('--c', color); }
        bits.push(bit);
      }
      while (part.firstChild) ln.append(part.firstChild);
      ln.append(' ');
    }
    el.append(ln);
  }
  return bits;
}

/** Bloco de título no canto inferior esquerdo: número, rótulo, duas linhas e um complemento. */
export function makeTitle({ num, kicker, title, sub, color = 'var(--gold-hi)' }) {
  const scrim = h('div.scrim');
  const line = h('i');
  const k = split(kicker);
  const hd = h('div.ttl__h');
  const bits = lines(hd, title, color);
  const s = h('div.ttl__s', {}, split(sub));
  const nb = h('b', { text: num });
  const el = h('div.ttl', {}, h('div.ttl__k', {}, nb, line, k), hd, s);
  el.style.setProperty('--c', color);
  const sbits = [...s.querySelectorAll('.bit__in')];
  return {
    els: [scrim, el],
    draw(t, a, b) {
      const out = b - 0.32;
      scrim.style.opacity = Math.min(go(t, a, 0.4), 1 - go(t, b - 0.25, 0.25)).toFixed(3);
      put(nb, { o: Math.min(go(t, a + 0.05, 0.2), 1 - go(t, out, 0.2)), x: lerp(-30, 0, ease.out4(go(t, a + 0.05, 0.4))) });
      put(line, { sx: ease.out4(go(t, a + 0.1, 0.4)) * (1 - ease.in3(go(t, out, 0.2))), sy: 1 });
      rise(k.bits, t, { at: a + 0.14, gap: 0.03, out });
      rise(bits, t, { at: a + 0.18, gap: 0.045, dur: 0.5, out });
      rise(sbits, t, { at: a + 0.5, gap: 0.012, dur: 0.4, out });
    },
  };
}

/** Recado com fonte de marcador, que entra com um estalo. */
export function makeNote(text, { x, y, color = 'var(--enemy)', rot = -4, plain = false, size = 44 }) {
  const el = h(`div.note${plain ? '.note--plain' : ''}`, { text, style: { fontSize: `${size}px` } });
  el.style.setProperty('--c', color);
  return {
    el,
    draw(t, a, b) {
      const k = go(t, a, 0.26);
      put(el, { x, y, s: ease.outBack(k, 2.4) * (1 - ease.in3(go(t, b - 0.16, 0.16))), r: rot + (1 - ease.out3(k)) * -8, o: t < a || t > b ? 0 : 1 });
    },
  };
}

/** O logo: dois traços de cada lado pintam o W dentro do hexágono de latão e se encontram na faísca. */
let logos = 0;
export function makeLogo(size) {
  const gid = `lg-brass-${++logos}`;
  const frameSvg = `<svg viewBox="0 0 512 512"><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f6e2ae"/><stop offset=".5" stop-color="#c9a45c"/><stop offset="1" stop-color="#8a6a34"/></linearGradient><g fill="none" stroke="url(#${gid})"><polygon points="256,40 443.1,148 443.1,364 256,472 68.9,364 68.9,148" fill="#0d0b17" stroke-width="11"/><polygon points="256,64 422.3,160 422.3,352 256,448 89.7,352 89.7,160" stroke-width="2.5" opacity=".6"/></g><path d="M256 22l11 18-11 18-11-18zM256 454l11 18-11 18-11-18z" fill="url(#${gid})"/></svg>`;
  const mk = (src, left, top, rot) => {
    const img = h('img', { src, alt: '', decoding: 'sync' });
    IMAGES.push(img);
    const wipe = h('div.lg-wipe', {}, img);
    const el = h('div.lg-stroke', { style: { left, top, transform: `rotate(${rot}deg)` } }, wipe);
    return { el, wipe, img };
  };
  const strokes = [
    { ...mk(blueLong, '21.875%', '24.609%', 69), d: 0, t: 0.24 },
    { ...mk(pinkLong, '70.312%', '24.609%', 111), d: 0, t: 0.24 },
    { ...mk(blueShort, '35.938%', '63.281%', -67.95), d: 0.18, t: 0.2 },
    { ...mk(pinkShort, '56.250%', '63.281%', -112.05), d: 0.18, t: 0.2 },
  ];
  const fr = h('div.lg-frame', { html: frameSvg });
  const glow = h('div.lg-glow');
  const spark = h('div.lg-spark', { html: '<svg viewBox="-40 -40 80 80"><path d="M0-40 9-9 40 0 9 9 0 40-9 9-40 0-9-9z" fill="#fff1c9"/></svg>' });
  const punch = h('div', {}, fr, glow, ...strokes.map((s) => s.el), spark);
  const el = h('div.logo', { style: { width: `${size}px`, height: `${size}px` } }, punch);
  const HIT = 0.34;
  return {
    el,
    HIT,
    /** `t` conta a partir do começo dos traços; a faísca acontece em t = HIT. */
    draw(t, { x, y, s = 1, o = 1 }) {
      put(el, { x: x - size / 2, y: y - size * 0.4414, s, o });
      el.style.transformOrigin = '50% 44.14%';
      const k = go(t, HIT, 0.6);
      put(punch, { s: lerp(1.16, 1, ease.out5(k)) });
      punch.style.transformOrigin = '50% 44.14%';
      put(fr, { o: go(t, HIT - 0.02, 0.1), s: lerp(0.7, 1, ease.out5(k)) });
      put(glow, { o: go(t, HIT, 0.3) * (0.75 + 0.25 * Math.sin(t * 2.2)) });
      for (const s of strokes) {
        const p = ease.out2(go(t, s.d, s.t));
        s.wipe.style.transform = `translateX(${(-100 * (1 - p)).toFixed(3)}%)`;
        s.img.style.transform = `translateX(${(100 * (1 - p)).toFixed(3)}%)`;
        s.el.style.visibility = p <= 0 ? 'hidden' : '';
      }
      const sp = go(t, HIT - 0.04, 0.55);
      const sc = sp < 0.35 ? lerp(0, 2.3, ease.out3(sp / 0.35)) : lerp(2.3, 1, ease.out3((sp - 0.35) / 0.65));
      put(spark, { s: sc, r: lerp(-90, 0, ease.out3(sp)), o: t < HIT - 0.04 ? 0 : 1 });
    },
  };
}

/**
 * Transição a pincel: faixas de tinta cobrem a tela até `at` (o corte) e depois se desfazem.
 * Devolve as pinceladas do quadro para a tela da frente.
 */
export function wipe(t, at, { colors = ['fuligem'], angle = -0.2, n = 4, inDur = 0.24, outDur = 0.32, seed = 1 } = {}) {
  if (t < at - inDur - 0.08 || t > at + outDur + 0.16) return [];
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const across = Math.abs(W * sa) + Math.abs(H * ca);
  const step = across / n;
  const out = [];
  for (let i = 0; i < n; i++) {
    const off = (i + 0.5) * step - across / 2;
    const head = ease.io2(clamp((t - (at - inDur) - i * 0.018) / (inDur - n * 0.018)));
    const tail = ease.in2(clamp((t - at - 0.02 - (n - 1 - i) * 0.03) / outDur));
    if (head <= 0 || tail >= 1) continue;
    out.push({
      x: W / 2 - sa * off, y: H / 2 + ca * off, angle, len: 2900, width: step * 1.5,
      head, tail, seed: seed + i * 1.37, color: colors[i % colors.length], dry: -1,
    });
  }
  return out;
}

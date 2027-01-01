// Matemática, curvas e pequenos ajudantes de DOM. Tudo aqui é função do tempo: nada de relógio nem de sorteio.

/** O mesmo vídeo em dois formatos: 16:9 (padrão) e 9:16 com `?v=9x16` no endereço. */
export const PORTRAIT = new URLSearchParams(globalThis.location?.search ?? '').get('v') === '9x16';
export const W = PORTRAIT ? 1080 : 1920;
export const H = PORTRAIT ? 1920 : 1080;
/** Escolhe um valor conforme o formato: pv(deitado, em pé). */
export const pv = (wide, tall) => (PORTRAIT ? tall : wide);
/** A trilha está a 120 BPM: uma batida = 0,5 s. Os cortes caem em múltiplos disso. */
export const BEAT = 0.5;

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
/** 0 antes de `a`, 1 depois de `b`. */
export const seg = (t, a, b) => clamp((t - a) / (b - a));
/** Progresso de um movimento de duração `d` que começa em `a`. */
export const go = (t, a, d) => clamp((t - a) / d);
/** Sobe em [a, a+din], fica, e desce em [b-dout, b]. */
export const hold = (t, a, b, din = 0.2, dout = 0.2) => Math.min(go(t, a, din), 1 - go(t, b - dout, dout));

export const ease = {
  lin: (x) => x,
  in2: (x) => x * x,
  out2: (x) => 1 - (1 - x) * (1 - x),
  out3: (x) => 1 - (1 - x) ** 3,
  out4: (x) => 1 - (1 - x) ** 4,
  out5: (x) => 1 - (1 - x) ** 5,
  in3: (x) => x ** 3,
  in4: (x) => x ** 4,
  io2: (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2),
  io3: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  io5: (x) => (x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2),
  outExpo: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)),
  inExpo: (x) => (x <= 0 ? 0 : 2 ** (10 * x - 10)),
  ioExpo: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 2 ** (20 * x - 10) / 2 : (2 - 2 ** (-20 * x + 10)) / 2),
  /** Passa do alvo e volta. */
  outBack: (x, s = 1.7) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2,
  /** Mola: chega rápido e assenta. */
  spring: (x) => (x >= 1 ? 1 : 1 - Math.exp(-7 * x) * Math.cos(11 * x)),
};

/** Sorteio fixo: o mesmo número para a mesma semente, em qualquer quadro. */
export function rnd(seed) {
  let x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}
/** Ruído suave de uma dimensão (para tremores e derivas). */
export function noise1(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(rnd(i + seed * 17.3), rnd(i + 1 + seed * 17.3), u) * 2 - 1;
}

export const COLORS = {
  fuligem: [11, 10, 20],
  painel: [21, 19, 31],
  pergaminho: [239, 230, 210],
  nevoa: [169, 164, 186],
  ouro: [242, 221, 164],
  latao: [201, 164, 92],
  bronze: [122, 91, 42],
  hextec: [76, 203, 245],
  hextecHi: [127, 233, 255],
  hextecLo: [43, 182, 232],
  cintila: [245, 83, 159],
  cintilaHi: [255, 122, 184],
  cintilaLo: [224, 37, 127],
  quimtec: [166, 227, 107],
  brasa: [255, 106, 77],
  branco: [255, 241, 201],
};
export const rgb = (name, a = 1) => {
  const c = typeof name === 'string' ? COLORS[name] : name;
  return a >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`;
};
export const gl3 = (name) => (typeof name === 'string' ? COLORS[name] : name).map((v) => v / 255);

/** Cria um elemento: h('div.classe.outra', { style }, ...filhos). */
export function h(spec, props = {}, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k === 'style') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) el.append(kid);
  return el;
}

/** Quebra um texto em palavras (ou letras), cada uma dentro de uma máscara, para subir de dentro dela. */
export function split(text, by = 'word') {
  const line = h('span.ln');
  const parts = by === 'char' ? [...text] : text.split(/(\s+)/);
  const bits = [];
  for (const part of parts) {
    if (/^\s+$/.test(part)) {
      line.append(by === 'char' ? h('span.sp', { html: '&nbsp;' }) : ' ');
      continue;
    }
    const inner = h('span.bit__in', { text: part });
    line.append(h('span.bit', {}, inner));
    bits.push(inner);
  }
  line.bits = bits;
  return line;
}

/** Aplica transform e opacidade de uma vez; opacidade 0 some com o elemento. */
export function put(el, { x = 0, y = 0, s = 1, sx, sy, r = 0, o = 1, blur = 0, skew = 0, origin } = {}) {
  if (o <= 0.001) {
    el.style.visibility = 'hidden';
    return;
  }
  el.style.visibility = '';
  el.style.opacity = o >= 0.999 ? '' : o.toFixed(4);
  el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${r.toFixed(3)}deg) skewX(${skew}deg) scale(${(sx ?? s).toFixed(4)},${(sy ?? s).toFixed(4)})`;
  if (origin) el.style.transformOrigin = origin;
  el.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : '';
}

/**
 * Palavras que sobem de dentro da máscara, uma depois da outra, e descem na saída.
 * `t` é o tempo local; `out` é quando começam a sair (Infinity = ficam).
 */
export function rise(bits, t, { at = 0, gap = 0.05, dur = 0.45, out = Infinity, outDur = 0.22, dist = 112 } = {}) {
  bits.forEach((el, i) => {
    const a = ease.out4(go(t, at + i * gap, dur));
    const b = ease.in3(go(t, out + i * 0.02, outDur));
    el.style.transform = `translate3d(0,${((1 - a) * dist - b * dist).toFixed(2)}%,0) rotate(${((1 - a) * 6).toFixed(2)}deg)`;
    el.style.opacity = a <= 0 || b >= 1 ? '0' : '1';
  });
}

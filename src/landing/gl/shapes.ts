// As formas que o campo de partículas assume ao longo da página.
// Unidades: meia altura da tela = 1; x vai de -proporção a +proporção.

export const SHAPE = { EMBERS: 0, MAP: 1, SLOTS: 2, CORE: 3, FIELD: 4, RIBBON: 5, LOGO: 6 } as const;
/** por forma: tremor em repouso, tamanho do ponto, sobe como brasa (1) ou não (0) */
export const FX = [[0.02, 1.9, 1], [0.01, 1, 0], [0.01, 1, 0], [0.016, 1, 0], [0.05, 1.3, 0], [0.028, 1.05, 0], [0.006, 0.95, 0]];

export type Slots = { how: { x: number; y: number; s: number }; mark: { x: number; y: number; s: number } };

type V3 = [number, number, number];
const HEX: V3 = [0.3, 0.8, 0.96], PINK: V3 = [0.96, 0.33, 0.62], GOLD: V3 = [0.95, 0.87, 0.64], BRASS: V3 = [0.79, 0.64, 0.36], WHITE: V3 = [1, 0.95, 0.82], COOL: V3 = [0.72, 0.8, 1];
const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** azul do lado aliado, ouro no meio, magenta do lado inimigo */
const sides = (t: number) => (t < 0.5 ? mix3(HEX, GOLD, t * 2) : mix3(GOLD, PINK, t * 2 - 2 + 1));

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** ponto ao longo de uma linha quebrada, com t de 0 a 1 medido pelo comprimento */
function along(pts: number[][], t: number) {
  const len = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let d = t * len.reduce((s, l) => s + l, 0);
  for (let i = 0; i < len.length; i++) {
    if (d <= len[i] || i === len.length - 1) { const k = Math.min(1, d / len[i]); return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; }
    d -= len[i];
  }
  return pts[0];
}

export function buildShapes(n: number, aspect: number, slots: Slots) {
  const pos = FX.map(() => new Float32Array(n * 3)), col = FX.map(() => new Float32Array(n * 3));
  const r = rng(7);
  const put = (s: number, i: number, x: number, y: number, z: number, c: V3, b: number) => {
    pos[s].set([x, y, z], i * 3); col[s].set([c[0] * b, c[1] * b, c[2] * b], i * 3);
  };
  const dust = (s: number, i: number, c: V3, b: number, deep = false) =>
    put(s, i, (r() * 2 - 1) * aspect * 1.25, (r() * 2 - 1) * 1.25, deep ? -6 + r() * 9 : -4 + r() * 5.5, c, b);
  const { how, mark } = slots;

  for (let i = 0; i < n; i++) {
    const f = i / n, u = r();

    // brasas sobre a cidade: poucas, quentes
    if (u < 0.085) put(SHAPE.EMBERS, i, (r() * 2 - 1) * aspect * 1.1, (r() * 2 - 1) * 1.3, -2 + r() * 4.4, r() < 0.6 ? GOLD : r() < 0.5 ? PINK : HEX, 0.5 + r() * 0.5);
    else dust(SHAPE.EMBERS, i, GOLD, 0);

    // o mapa: três rotas entre as duas bases, o rio cruzando, visto de cima e inclinado
    {
      const A = [-0.85, -0.85], B = [0.85, 0.85];
      let p = [0, 0], c: V3 = COOL, b = 0.14, j = 0.02, z = 0;
      if (f < 0.5) {
        const lane = i % 3, t = r();
        p = along(lane === 0 ? [A, [-0.85, 0.85], B] : lane === 1 ? [A, B] : [A, [0.85, -0.85], B], t);
        c = sides(t); b = 0.7 + r() * 0.3;
      } else if (f < 0.6) {
        const ally = i % 2 === 0, a = r() * 6.283, d = Math.sqrt(r()) * 0.17;
        p = [(ally ? A[0] : B[0]) + Math.cos(a) * d, (ally ? A[1] : B[1]) + Math.sin(a) * d];
        c = ally ? HEX : PINK; b = 0.9; z = r() * 0.05;
      } else if (f < 0.68) {
        const t = r();
        p = [-0.85 + t * 1.7 + Math.sin(t * 9) * 0.04, 0.85 - t * 1.7 + Math.sin(t * 9) * 0.04];
        c = HEX; b = 0.3; j = 0.03;
      } else if (f < 0.88) { p = [(r() * 2 - 1) * 0.84, (r() * 2 - 1) * 0.84]; b = 0.07 + r() * 0.1; j = 0; }
      if (f < 0.88) {
        const x0 = p[0] + (r() - 0.5) * j * 2, y0 = p[1] + (r() - 0.5) * j * 2;
        const xr = (x0 - y0) * 0.7071, yr = (x0 + y0) * 0.7071, k = how.s * 0.82;
        put(SHAPE.MAP, i, how.x + xr * k, how.y + yr * 0.56 * k + z, -yr * 0.83 * k, c, b);
      } else dust(SHAPE.MAP, i, COOL, 0.1);
    }

    // os dez lugares do draft: cinco de cada lado, em dois arcos
    if (f < 0.72) {
      const h = Math.floor((f / 0.72) * 10), left = h < 5, a = ((-56 + 28 * (h % 5)) * Math.PI) / 180;
      const rx = Math.min(how.s * 0.95, aspect * 0.74), ry = how.s * 0.92, rh = how.s * 0.15;
      const cx = how.x + (left ? -1 : 1) * rx * Math.cos(a), cy = how.y + ry * Math.sin(a);
      const e = Math.floor(r() * 6), t = r(), fill = r() < 0.16;
      const v = (q: number) => [Math.sin((q / 6) * 6.2832) * rh, Math.cos((q / 6) * 6.2832) * rh];
      const p0 = v(e), p1 = v(e + 1), g = fill ? Math.sqrt(r()) * 0.9 : 1;
      put(SHAPE.SLOTS, i, cx + (p0[0] + (p1[0] - p0[0]) * t) * g + (r() - 0.5) * 0.008, cy + (p0[1] + (p1[1] - p0[1]) * t) * g + (r() - 0.5) * 0.008, (r() - 0.5) * 0.04, left ? HEX : PINK, fill ? 0.16 : 0.6 + r() * 0.4);
    } else dust(SHAPE.SLOTS, i, COOL, 0.1);

    // a resposta: anéis de ouro em volta do cristal e um feixe na vertical
    if (f < 0.66) {
      const k = i % 3, rad = how.s * (0.56 + k * 0.2) * (1 + (r() - 0.5) * 0.02), a = r() * 6.2832, rz = [-0.36, 0.2, 0.66][k];
      const x = Math.cos(a) * rad, y = Math.sin(a) * rad * 0.31, z = Math.sin(a) * rad * 0.95;
      put(SHAPE.CORE, i, how.x + x * Math.cos(rz) - y * Math.sin(rz), how.y + x * Math.sin(rz) + y * Math.cos(rz), z, k === 1 ? GOLD : BRASS, 0.5 + r() * 0.5);
    } else if (f < 0.76) put(SHAPE.CORE, i, how.x + (r() - 0.5) * 0.012, how.y + (r() * 2 - 1) * how.s * 1.7, (r() - 0.5) * 0.02, WHITE, 0.4 * r());
    else dust(SHAPE.CORE, i, GOLD, 0.14);

    // campo de estrelas, fundo dos atos de conteúdo
    {
      const t = r(), c = t < 0.55 ? COOL : t < 0.8 ? HEX : t < 0.95 ? PINK : GOLD;
      dust(SHAPE.FIELD, i, c, 0.06 + Math.pow(r(), 3) * 0.85, true);
    }

    // fitas que atravessam a tela, do azul ao magenta
    if (f < 0.8) {
      const k = i % 6, t = r(), x = (t * 2 - 1) * aspect * 1.3;
      const y = -0.05 + 0.2 * Math.sin(x * 1.5 + k * 0.5) + (k - 2.5) * 0.035 + (r() - 0.5) * 0.012;
      put(SHAPE.RIBBON, i, x, y, 0.7 * Math.sin(x * 1.1 + k * 0.4) - 0.6, sides(t), 0.2 + r() * 0.35);
    } else dust(SHAPE.RIBBON, i, GOLD, 0.12);

    // o logo: hexágono de latão, os dois Vs e a centelha no cruzamento
    {
      const at = (X: number, Y: number): [number, number] => [mark.x + ((X - 256) / 256) * mark.s, mark.y - ((Y - 256) / 256) * mark.s];
      const hexa = (q: number, rad: number) => [256 + Math.sin((q / 6) * 6.2832) * rad, 256 - Math.cos((q / 6) * 6.2832) * rad];
      const z = (r() - 0.5) * 0.02;
      if (f < 0.4) {
        const inner = f > 0.3, e = Math.floor(r() * 6), t = r(), a = hexa(e, inner ? 192 : 216), b = hexa(e + 1, inner ? 192 : 216);
        const w = inner ? 1 : 5, p = at(a[0] + (b[0] - a[0]) * t + (r() - 0.5) * w, a[1] + (b[1] - a[1]) * t + (r() - 0.5) * w);
        put(SHAPE.LOGO, i, p[0], p[1], z, inner ? BRASS : GOLD, inner ? 0.45 : 0.6 + r() * 0.4);
      } else if (f < 0.84) {
        const blue = f < 0.62, t = r(), w = t < 0.54 ? 20 : 15;
        const q = along(blue ? [[132, 158], [208, 362], [273, 186]] : [[380, 158], [304, 362], [239, 186]], t);
        const p = at(q[0] + (r() - 0.5) * w * 2, q[1] + (r() - 0.5) * w * 0.6);
        put(SHAPE.LOGO, i, p[0], p[1], z, blue ? HEX : PINK, 0.55 + r() * 0.45);
      } else if (f < 0.88) {
        const a = r() * 6.2832, d = Math.sqrt(r()) * 16, p = at(256 + Math.cos(a) * d, 226 + Math.sin(a) * d);
        put(SHAPE.LOGO, i, p[0], p[1], z, WHITE, 1);
      } else {
        const a = r() * 6.2832, d = mark.s * (1.3 + r() * 0.7);
        put(SHAPE.LOGO, i, mark.x + Math.cos(a) * d, mark.y + Math.sin(a) * d, -1 + r() * 2, GOLD, 0.1 + r() * 0.18);
      }
    }
  }
  return { pos, col };
}

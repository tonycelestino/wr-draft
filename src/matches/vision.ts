// Leitura dos prints no aparelho, sem IA: os dez retratos e o gráfico de ouro. Só contas sobre pixels, sem DOM,
// para rodar igual no navegador e nos testes. Cada leitura confere a si mesma e devolve null na dúvida:
// quem chama manda esse pedaço para a leitura por IA, como era antes.
import type { MatchData, ObjectiveKind, Timeline } from '../../supabase/functions/matches/core';

/** Uma imagem em RGBA, como o canvas entrega. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

// ---------- Retratos ----------

/** Os retratos oficiais lado a lado numa imagem só (public/data/img/portraits.json, feito por scripts/portraits.mjs). */
export interface Atlas {
  size: number;
  cols: number;
  ids: string[];
  pixels: Pixels;
}

/** Onde ficam os dez retratos numa tela, em fração da largura: os aliados e depois os inimigos, de cima para baixo. */
interface Layout {
  /** Largura ÷ altura do print em que as posições foram medidas. */
  aspect: number;
  gray: boolean;
  radius: number;
  top: number;
  step: number;
  ally: number;
  enemy: number;
}

// Medidos em prints de iPad. Na tela Item os retratos vêm coloridos e maiores: é a primeira tentativa.
// Outro aparelho entra aqui com as posições dele; enquanto não entra, os nomes saem da leitura por IA.
const LAYOUTS: Layout[] = [
  { aspect: 2388 / 1668, gray: false, radius: 0.029, top: 0.127, step: 0.105, ally: 0.056, enemy: 0.8205 },
  { aspect: 2388 / 1668, gray: true, radius: 0.0245, top: 0.1455, step: 0.10225, ally: 0.0915, enemy: 0.5485 },
];

const GRID = 24;
/** O miolo do retrato: fora dele ficam o aro e o número do nível. */
const DISC: number[] = [];
for (let i = 0; i < GRID * GRID; i++) {
  if (Math.hypot((i % GRID) - (GRID - 1) / 2, Math.floor(i / GRID) - (GRID - 1) / 2) < GRID * 0.42) DISC.push(i);
}

/** Um quadrado da imagem como lista de números comparável: sem brilho nem contraste, só o desenho. */
function signature(img: Pixels, left: number, top: number, side: number, gray: boolean): Float32Array {
  const bands = gray ? 1 : 3;
  const out = new Float32Array(DISC.length * bands);
  const cell = side / GRID;
  DISC.forEach((d, n) => {
    const x0 = left + (d % GRID) * cell;
    const y0 = top + Math.floor(d / GRID) * cell;
    let r = 0, g = 0, b = 0, count = 0;
    for (let y = Math.round(y0); y < Math.max(Math.round(y0) + 1, Math.round(y0 + cell)); y++) {
      for (let x = Math.round(x0); x < Math.max(Math.round(x0) + 1, Math.round(x0 + cell)); x++) {
        if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
        const p = (y * img.width + x) * 4;
        r += img.data[p];
        g += img.data[p + 1];
        b += img.data[p + 2];
        count++;
      }
    }
    if (!count) return;
    if (gray) out[n] = (0.299 * r + 0.587 * g + 0.114 * b) / count;
    else {
      out[n * 3] = r / count;
      out[n * 3 + 1] = g / count;
      out[n * 3 + 2] = b / count;
    }
  });
  for (let band = 0; band < bands; band++) {
    let mean = 0;
    for (let i = band; i < out.length; i += bands) mean += out[i];
    mean /= DISC.length;
    for (let i = band; i < out.length; i += bands) out[i] -= mean;
  }
  const size = Math.hypot(...out) || 1;
  return out.map((v) => v / size);
}

type Library = { id: string; list: Float32Array[] }[];
const libraries = new WeakMap<Atlas, Partial<Record<'gray' | 'color', Library>>>();

/** Os recortes de cada retrato oficial: o jogo mostra o mesmo desenho com um pouco mais ou menos de aproximação. Feitos uma vez só. */
function signatures(atlas: Atlas, gray: boolean): Library {
  const kept = libraries.get(atlas) ?? {};
  libraries.set(atlas, kept);
  return (kept[gray ? 'gray' : 'color'] ??= atlas.ids.map((id, i) => {
    const x = (i % atlas.cols) * atlas.size;
    const y = Math.floor(i / atlas.cols) * atlas.size;
    const list: Float32Array[] = [];
    for (const zoom of [1, 0.94, 0.88, 0.82]) {
      const pad = (atlas.size * (1 - zoom)) / 2;
      for (const dx of [-0.03, 0, 0.03]) for (const dy of [-0.03, 0, 0.03]) list.push(signature(atlas.pixels, x + pad + dx * atlas.size, y + pad + dy * atlas.size, atlas.size * zoom, gray));
    }
    return { id, list };
  }));
}

/** Nos prints medidos o campeão certo fica acima de 0,9 e o segundo, abaixo de 0,86. */
const SURE = 0.88;
const MARGIN = 0.08;

export interface Faces {
  /** Aliados e depois inimigos, na ordem das rotas; null onde a semelhança não basta. */
  ids: (string | null)[];
  /** A semelhança do mais parecido, de 0 a 1. */
  scores: number[];
}

/** Os dez campeões de um print, pelos retratos. null quando o print não é uma tela conhecida com retratos. */
export function readFaces(img: Pixels, atlas: Atlas): Faces | null {
  let best: Faces | null = null;
  for (const layout of LAYOUTS) {
    if (Math.abs(img.width / img.height / layout.aspect - 1) > 0.02) continue;
    const side = layout.radius * 2 * img.width;
    const library = signatures(atlas, layout.gray);
    const faces: Faces = { ids: [], scores: [] };
    for (let i = 0; i < 10; i++) {
      const x = (i < 5 ? layout.ally : layout.enemy) * img.width;
      const y = (layout.top + layout.step * (i % 5)) * img.width;
      const mine = signature(img, x - side / 2, y - side / 2, side, layout.gray);
      let top = { id: '', score: -1 };
      let second = -1;
      for (const { id, list } of library) {
        let score = -1;
        for (const s of list) {
          let dot = 0;
          for (let k = 0; k < mine.length; k++) dot += mine[k] * s[k];
          if (dot > score) score = dot;
        }
        if (score > top.score) {
          second = top.score;
          top = { id, score };
        } else if (score > second) second = score;
      }
      faces.ids.push(top.score >= SURE && top.score - second >= MARGIN ? top.id : null);
      faces.scores.push(top.score);
    }
    const known = faces.ids.filter(Boolean);
    // Numa tela que não é esta, um ou outro recorte pode bater por acaso; seis campeões diferentes, não
    if (known.length < 6 || new Set(known).size !== known.length) continue;
    if (!best || known.length > best.ids.filter(Boolean).length) best = faces;
    if (known.length === 10) break;
  }
  return best;
}

// ---------- Gráfico de ouro ----------

interface Blob {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  area: number;
}
const wide = (b: Blob) => b.x1 - b.x0 + 1;
const tall = (b: Blob) => b.y1 - b.y0 + 1;
const midX = (b: Blob) => (b.x0 + b.x1) / 2;
const midY = (b: Blob) => (b.y0 + b.y1) / 2;

/** As manchas de pixels vizinhos que passam no teste, dentro de um retângulo. `join` une pedaços separados por poucos pixels. */
function blobs(img: Pixels, box: { x0: number; y0: number; x1: number; y1: number }, test: (r: number, g: number, b: number) => boolean, join = 1): Blob[] {
  const x0 = Math.max(0, Math.round(box.x0)), y0 = Math.max(0, Math.round(box.y0));
  const w = Math.min(img.width, Math.round(box.x1)) - x0, h = Math.min(img.height, Math.round(box.y1)) - y0;
  if (w <= 0 || h <= 0) return [];
  const on = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = ((y + y0) * img.width + x + x0) * 4;
      if (test(img.data[p], img.data[p + 1], img.data[p + 2])) on[y * w + x] = 1;
    }
  }
  const out: Blob[] = [];
  for (let start = 0; start < on.length; start++) {
    if (!on[start]) continue;
    const b: Blob = { x0: w, y0: h, x1: 0, y1: 0, area: 0 };
    const queue = [start];
    on[start] = 0;
    while (queue.length) {
      const at = queue.pop()!;
      const x = at % w, y = (at - x) / w;
      b.area++;
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x);
      b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
      for (let dy = -join; dy <= join; dy++) {
        for (let dx = -join; dx <= join; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || !on[ny * w + nx]) continue;
          on[ny * w + nx] = 0;
          queue.push(ny * w + nx);
        }
      }
    }
    out.push({ x0: b.x0 + x0, x1: b.x1 + x0, y0: b.y0 + y0, y1: b.y1 + y0, area: b.area });
  }
  return out;
}

const isBlue = (r: number, g: number, b: number) => b > 150 && r < 110 && g > 140;
const isRed = (r: number, g: number, b: number) => r > 140 && g < 90 && b < 110;
/** A linha da curva, que é fina e sai misturada com o fundo num print reduzido. */
const isLine = (r: number, g: number, b: number) => (b > 120 && g > 90 && b - r > 70) || (r > 95 && r - g > 45 && r - b > 30);

const SHAPE = 12;
/** O desenho de uma mancha numa grade de 12 por 12, sem esticar: quanto de cada casa passa no teste de cor. */
function shape(img: Pixels, b: Blob, test: (r: number, g: number, b: number) => boolean): number[] {
  const side = Math.max(wide(b), tall(b));
  const left = b.x0 - (side - wide(b)) / 2, top = b.y0 - (side - tall(b)) / 2;
  const out = new Array(SHAPE * SHAPE).fill(0);
  for (let y = 0; y < SHAPE; y++) {
    for (let x = 0; x < SHAPE; x++) {
      const ax = left + (x * side) / SHAPE, ay = top + (y * side) / SHAPE;
      let sum = 0, n = 0;
      for (let py = Math.floor(ay); py < Math.max(Math.floor(ay) + 1, Math.round(ay + side / SHAPE)); py++) {
        for (let px = Math.floor(ax); px < Math.max(Math.floor(ax) + 1, Math.round(ax + side / SHAPE)); px++) {
          if (px < b.x0 || px > b.x1 || py < b.y0 || py > b.y1) { n++; continue; }
          const p = (py * img.width + px) * 4;
          if (test(img.data[p], img.data[p + 1], img.data[p + 2])) sum++;
          n++;
        }
      }
      out[y * SHAPE + x] = n ? sum / n : 0;
    }
  }
  return out;
}

/**
 * O desenho dos três ícones de objetivo, 12 por 12, de 0 a f, tirados da legenda do próprio gráfico (dragão, arauto, barão).
 * O barão entra duas vezes: o queixo dele é um pedaço solto, que numa marca pequena pode ficar de fora da mancha.
 */
const KINDS: [ObjectiveKind, string][] = [
  ['dragon', '00300000030000c002200c3010f41bb45f51a2fdcffddf7afffffffffffcbfb5bffe5df927c02dd50da2005a2550a30000094860a00000000aa0200000000fc20000000008500000'],
  ['herald', '000000000000220007500022c5003ff2005afd20dffa02dfcfd3affa5dfa2dffffffffd2007cffffc7027d00cffa02d70dd83dd3add002dd7237dd200002800a2000000000000000'],
  ['baron', '008000000a4000e100001d2000f605606f4000fc3ad2cf4005dff97fff830dfff40fffe308faf52faf9001d4aa9b5d300048bffb941003704dd50760007233232500000005700000'],
  ['baron', '0830000000800a80000005700ad0022008800af30cc23da00afc7dd8cfa0dafff33dffcadffff00afffd8fdff00afdf80ac5d77f57a203d5cddd7d300305affd52330c702aa303a3'],
];
/** Nas marcas medidas o ícone certo fica de 0,80 para cima e uma marca meio coberta por outra, ou de outro desenho, até 0,62. */
const KIND_SURE = 0.72;
const KIND_MARGIN = 0.15;
let kindModels: [ObjectiveKind, number[]][] | null = null;

/** Qual objetivo é a marca, pelo desenho. null quando não parece nenhum dos três (marca coberta por outra, ou um ícone que o app não conhece). */
function objectiveKind(img: Pixels, b: Blob, test: (r: number, g: number, b: number) => boolean): ObjectiveKind | null {
  kindModels ??= KINDS.map(([kind, hex]) => [kind, center([...hex].map((c) => parseInt(c, 16)))]);
  const drawn = center(shape(img, b, test));
  const best: Partial<Record<ObjectiveKind, number>> = {};
  for (const [kind, model] of kindModels) best[kind] = Math.max(best[kind] ?? -1, model.reduce((s, v, i) => s + v * drawn[i], 0));
  const [first, second] = (Object.entries(best) as [ObjectiveKind, number][]).sort((x, y) => y[1] - x[1]);
  return first[1] >= KIND_SURE && first[1] - second[1] >= KIND_MARGIN ? first[0] : null;
}

/** O desenho de cada algarismo da escala, 12 por 14, de 0 a f. O 0, o 3, o 6 e o 9 vêm de um print; os outros, de uma fonte parecida. */
const DW = 12, DH = 14;
const DIGITS = '003999aa610002a83238c70018b10001ad304d7000006f707e5000003fa08e4000002da09d4000002db08d4000002db08e4000002da07e5000003e904e8000005e602ac200019a1003ca5348a4000049aa994000,000006efc0000001afdfc000000cf81fc000000a400fc0000000000fc0000000000fc0000000000fc0000000000fc0000000000fc0000000000fc0000000000fc0000000000fc0000000000fc0000000000fc000,0006bca5000001bfecef900009f70019f6000ed00001fb0003300001fb0000000006f7000000002ee100000003ee200000001df400000000bf500000000af700000001af800000000bfd999999000fffffffff00,00269aa8300003bc979cd4000bd50004fc2009610000bf4000000000cd3000000005d810000178bda2000000568ac81000000001bf60000000005fa0095000005fa00fc30001af600afc656ae810028bddcb6100,0000004ff300000000dff300000005fbf30000002e88f3000000be08f3000006f708f300001ec008f300008f3008f30001e90008f3000af6555af7500dfffffffff000000008f30000000008f30000000008f300,00bcccccc10000fdbbbbb10002f60000000004f40000000005f20100000007f8dfe9100009fd98cfa00000000006f60000000000ea0000000000cb0007600000ea000ae30008f40001dfb9df9000002aefc70000,000489984000005db88cd50003c81003cc202ac1000069205e80000000007e71344200008fb9abbca4008f931113ce408e5000007f807f6000005f804ea000006f7018e61003cc2001ac755ab3000027aaa83000,0ccccccccc000bbbbbbbff0000000004fa000000000be2000000004f7000000000be1000000004f8000000000cf2000000004fa000000000cf3000000005f9000000000ce1000000003f8000000000be10000000,0005aca5000000afb9bfa00004f70007f40007f10001f70006f20002f60001db303cd100002dfffd200000bfb9bfb00008f40004f8000ea00000ae000fa00000af000be10001eb0003ee979ee2000029efd92000,00279aa9400001cd957ee60007d51005dd100c8000005f600d7000001d900da000001ca00ae732237eb0019cdcba9ea0000024202d90000000003e60075000019e2008d51019e80003eeb8be91000038ab941000'.split(',');
const center = (v: number[]) => {
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  const c = v.map((x) => x - mean);
  const size = Math.hypot(...c) || 1;
  return c.map((x) => x / size);
};
const DIGIT = DIGITS.map((d) => center([...d].map((c) => parseInt(c, 16))));

/** Um algarismo do print na mesma forma dos modelos. */
function glyph(img: Pixels, b: Blob): number[] {
  const w = Math.max(1, Math.min(DW, Math.round((wide(b) * DH) / tall(b))));
  const left = Math.floor((DW - w) / 2);
  const out = new Array(DW * DH).fill(0);
  for (let y = 0; y < DH; y++) {
    for (let x = 0; x < w; x++) {
      const ax = b.x0 + (x * wide(b)) / w, bx = b.x0 + ((x + 1) * wide(b)) / w;
      const ay = b.y0 + (y * tall(b)) / DH, by = b.y0 + ((y + 1) * tall(b)) / DH;
      let sum = 0, n = 0;
      for (let py = Math.floor(ay); py < Math.max(Math.floor(ay) + 1, Math.round(by)); py++) {
        for (let px = Math.floor(ax); px < Math.max(Math.floor(ax) + 1, Math.round(bx)); px++) {
          const p = (py * img.width + px) * 4;
          sum += Math.max(0, img.data[p + 1] - 60);
          n++;
        }
      }
      out[y * DW + left + x] = sum / n;
    }
  }
  return center(out);
}

/** De quanto em quanto a escala pode andar, em milhares. */
const STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 7.5, 8, 9, 10, 12, 15, 20];

/** Quantos pixels vale cada mil de ouro e onde fica o zero, pelas etiquetas à esquerda do gráfico. */
function scale(img: Pixels, left: number, y0: number, y1: number): { zero: number; perK: number } | null {
  const H = img.height;
  const marks = blobs(img, { x0: left - H * 0.075, x1: left - 1, y0, y1 }, (r, g, b) => Math.min(r, g, b) > 105 && r - b < 90).filter((b) => tall(b) < H * 0.03);
  // Cada etiqueta é uma linha de manchas: os algarismos, o ponto (pequeno) e o "k" no fim
  const rows: Blob[][] = [];
  for (const b of marks.filter((m) => tall(m) > H * 0.01).sort((a, c) => midY(a) - midY(c))) {
    const last = rows.at(-1);
    if (last && Math.abs(midY(last[0]) - midY(b)) < H * 0.006) last.push(b);
    else rows.push([b]);
  }
  rows.forEach((r) => r.sort((a, c) => a.x0 - c.x0));
  const middle = rows.findIndex((r) => r.length === 1);
  if (middle < 1 || rows.length !== middle * 2 + 1 || rows.filter((r) => r.length === 1).length !== 1) return null;
  const drawn = rows.map((r) => r.slice(0, r.length === 1 ? 1 : -1).map((b) => glyph(img, b)));
  const fits = STEPS.map((step) => {
    let sum = 0, n = 0;
    for (let i = 0; i < rows.length; i++) {
      const text = i === middle ? '0' : (Math.abs(i - middle) * step).toFixed(1).replace('.', '');
      if (text.length !== drawn[i].length) return { step, fit: -1 };
      [...text].forEach((c, k) => {
        sum += DIGIT[Number(c)].reduce((s, v, j) => s + v * drawn[i][k][j], 0);
        n++;
      });
    }
    return { step, fit: sum / n };
  }).sort((a, b) => b.fit - a.fit);
  if (fits[0].fit < 0.7 || fits[0].fit - fits[1].fit < 0.05) return null;
  const y = (i: number) => rows[i].reduce((s, b) => s + midY(b), 0) / rows[i].length;
  const perStep = (y(rows.length - 1) - y(0)) / (rows.length - 1);
  // As etiquetas têm de estar igualmente espaçadas
  if (rows.some((_, i) => Math.abs(y(i) - y(0) - perStep * i) > perStep * 0.06)) return null;
  return { zero: y(middle), perK: perStep / fits[0].step };
}

/** O gráfico como desenhado: posições de 0 (começo) a 1 (fim da partida) e valores em milhares. */
export interface Graph {
  /** A duração que o espaço entre os pontos indica, em segundos. Serve para conferir com a do placar. */
  seconds: number;
  points: { at: number; lead: number }[];
  allyKills: number[];
  enemyKills: number[];
  allyObjectives: number[];
  enemyObjectives: number[];
  /** Qual objetivo é cada marca, na mesma ordem; null onde o desenho não foi reconhecido. */
  allyObjectiveKinds: (ObjectiveKind | null)[];
  enemyObjectiveKinds: (ObjectiveKind | null)[];
}

/** O jogo marca um ponto a cada 59,4 segundos, medido contra a régua de tempo do próprio gráfico. */
const BEAT = 59.4;

/** Os pontos brancos da curva, da esquerda para a direita: pequenos, redondos e com a linha azul ou vermelha encostada. */
function curveDots(img: Pixels, white: number): Blob[] {
  const H = img.height, W = img.width;
  return blobs(img, { x0: 0, y0: H * 0.15, x1: W, y1: H }, (r, g, b) => Math.min(r, g, b) > white)
    .filter((b) => {
      const w = wide(b), h = tall(b);
      if (w < H * 0.004 || w > H * 0.016 || h < H * 0.004 || h > H * 0.016 || w / h < 0.7 || w / h > 1.45 || b.area < w * h * 0.6) return false;
      const reach = Math.round(w * 0.5) + 3;
      let line = 0;
      for (let y = b.y0 - reach; y <= b.y1 + reach; y++) {
        for (const x of [b.x0 - 3, b.x0 - reach, b.x1 + 3, b.x1 + reach]) {
          const p = (Math.round(y) * W + Math.round(x)) * 4;
          if (x >= 0 && x < W && y >= 0 && y < H && isLine(img.data[p], img.data[p + 1], img.data[p + 2])) line++;
        }
      }
      return line >= 2;
    })
    .sort((a, b) => a.x0 - b.x0);
}

/** Um ponto que a redução do print deixou apagado: o trecho mais claro da coluna em que ele tem de estar. */
function faintDot(img: Pixels, x: number, like: Blob): Blob | null {
  const H = img.height, W = img.width;
  const r = Math.max(1, Math.round(wide(like) / 4));
  let best = 0, at = 0;
  for (let y = Math.round(H * 0.3); y < H * 0.75; y++) {
    let sum = 0, n = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const p = ((y + dy) * W + Math.round(x) + dx) * 4;
        sum += Math.min(img.data[p], img.data[p + 1], img.data[p + 2]);
        n++;
      }
    }
    if (sum / n > best) {
      best = sum / n;
      at = y;
    }
  }
  const half = (wide(like) - 1) / 2;
  return best > 130 ? { x0: x - half, x1: x + half, y0: at - half, y1: at + half, area: like.area } : null;
}

/**
 * Todos os pontos da curva e a distância entre eles. O jogo marca o primeiro no começo da partida, o segundo meio
 * passo depois e os outros sempre no mesmo passo, até o último, no fim. null quando o que se vê não segue esse desenho.
 */
function curve(img: Pixels, white: number): { dots: Blob[]; beat: number } | null {
  const seen = curveDots(img, white);
  if (seen.length < 6) return null;
  const gaps = seen.slice(1).map((d, i) => midX(d) - midX(seen[i]));
  const rough = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
  const steps = gaps.slice(1, -1).map((g) => Math.round(g / rough));
  if (steps.some((n) => n < 1 || n > 3)) return null;
  const beat = gaps.slice(1, -1).reduce((s, g) => s + g, 0) / steps.reduce((s, n) => s + n, 0);
  if (steps.some((n, i) => Math.abs(gaps[i + 1] / (beat * n) - 1) > 0.06)) return null;
  if (Math.abs(gaps[0] / beat - 0.5) > 0.1) return null;
  const dots = [seen[0]];
  for (let i = 1; i < seen.length; i++) {
    const from = midX(seen[i - 1]);
    // No último trecho o passo pode sobrar: o fim da partida não cai num ponto certo
    const last = i === seen.length - 1;
    const n = i === 1 ? 1 : last ? Math.ceil(gaps[i - 1] / beat - 0.1) : steps[i - 2];
    for (let k = 1; k < n; k++) {
      const dot = faintDot(img, from + beat * k, seen[i - 1]);
      // Quando a partida acaba pouco depois de um ponto cheio, o jogo não desenha esse ponto: o último trecho passa de um passo
      if (!dot && last && k === n - 1 && gaps[i - 1] < beat * 1.6) break;
      if (!dot) return null;
      dots.push(dot);
    }
    dots.push(seen[i]);
  }
  // Poucos pontos refeitos é imagem reduzida; muitos é outra coisa
  return dots.length - seen.length <= dots.length / 4 ? { dots, beat } : null;
}

/** A aba Graph · Gold de um print. null quando o print não é essa tela ou quando alguma parte não fecha. */
export function readGraph(img: Pixels): Graph | null {
  // Um print reduzido ou mais escuro tem os pontos menos brancos: a exigência cai aos poucos
  return graphAt(img, 195) ?? graphAt(img, 175) ?? graphAt(img, 155);
}

function graphAt(img: Pixels, white: number): Graph | null {
  const H = img.height, W = img.width;
  const found = curve(img, white);
  if (!found) return null;
  const { dots, beat } = found;

  const light = (x: number, y: number) => {
    const p = (Math.round(y) * W + Math.round(x)) * 4;
    return img.data[p] + img.data[p + 1] + img.data[p + 2];
  };
  const right = midX(dots.at(-1)!);
  // A faixa dos marcadores, mais clara que o fundo, logo abaixo do gráfico: as linhas em que o miolo difere do lado de fora da borda direita
  const lowest = Math.max(...dots.map((d) => d.y1));
  const strip: number[] = [];
  const inside = [8, 11, 14, 17].map((v) => (v * W) / 2000);
  const glow = (y: number) => inside.reduce((s, d) => s + light(right - d, y) - light(Math.min(W - 1, right + d), y), 0) / inside.length;
  for (let y = lowest + 4; y < H - 4; y++) if (glow(y) > 45) strip.push(y);
  const runs: [number, number][] = [];
  for (const y of strip) {
    const last = runs.at(-1);
    if (last && y - last[1] <= 4) last[1] = y;
    else runs.push([y, y]);
  }
  const band = runs.filter(([a, b]) => b - a > H * 0.03 && b - a < H * 0.1).at(-1);
  if (!band) return null;
  const [top, bottom] = band;
  // A borda esquerda da faixa é o minuto zero: o maior degrau de brilho antes do primeiro ponto
  let left = 0, jump = 0;
  for (let x = Math.round(midX(dots[0]) - beat * 0.5); x < midX(dots[0]); x++) {
    if (x < 3) continue;
    let d = 0;
    for (let y = top + 4; y < top + (bottom - top) * 0.45; y += 2) d += light(x + 2, y) - light(x - 2, y);
    if (d > jump) {
      jump = d;
      left = x;
    }
  }
  if (!left) return null;

  const ruler = scale(img, left, H * 0.15, top);
  if (!ruler) return null;
  // O primeiro ponto é o começo da partida, sem vantagem para ninguém
  const zero = midY(dots[0]);
  if (Math.abs(zero - ruler.zero) > ruler.perK * 0.25 + H * 0.003) return null;

  const span = right - left;
  const at = (x: number) => Math.min(1, Math.max(0, (x - left) / span));
  const half = (top + bottom) / 2;
  const icons = (y0: number, y1: number, test: typeof isBlue) =>
    blobs(img, { x0: left, x1: right + H * 0.01, y0, y1 }, test, Math.max(2, Math.round(H * 0.003)))
      .filter((b) => wide(b) > H * 0.008 && b.area > H * H * 0.00002)
      .map((b) => ({ at: at(midX(b)), kind: objectiveKind(img, b, test) }))
      .sort((a, b) => a.at - b.at);
  const ally = icons(top, half - 2, isBlue), enemy = icons(top, half - 2, isRed);
  return {
    seconds: (span / beat) * BEAT,
    points: dots.map((d, i) => ({ at: i ? at(midX(d)) : 0, lead: (zero - midY(d)) / ruler.perK })),
    allyKills: icons(half + 2, bottom, isBlue).map((m) => m.at),
    enemyKills: icons(half + 2, bottom, isRed).map((m) => m.at),
    allyObjectives: ally.map((m) => m.at),
    enemyObjectives: enemy.map((m) => m.at),
    allyObjectiveKinds: ally.map((m) => m.kind),
    enemyObjectiveKinds: enemy.map((m) => m.kind),
  };
}

/**
 * A linha do tempo da partida, juntando o gráfico com a duração e o ouro lidos das outras telas.
 * null quando as telas não combinam: gráfico de outra partida, de outra aba, ou lido errado.
 */
export function toTimeline(g: Graph, m: MatchData): Timeline | null {
  // Nas medições a diferença foi de 0,1%; um ponto a menos no fim de uma partida longa já daria 4%
  if (!m.duration || Math.abs(g.seconds / m.duration - 1) > 0.02) return null;
  const gold = (team: 'ally' | 'enemy') => m.players.filter((p) => p.team === team).reduce((s, p) => s + p.gold, 0);
  const allyGold = gold('ally'), enemyGold = gold('enemy');
  const diff = (allyGold - enemyGold) / 1000;
  // O último ponto sai um pouco antes do fim: perto do ouro final, mas não igual
  if (Math.abs(g.points.at(-1)!.lead - diff) > Math.max(2.5, Math.abs(diff) * 0.3)) return null;
  // Os pontos caem no meio dos minutos; a vantagem no fim de cada minuto sai da reta entre os dois vizinhos
  const leadAt = (at: number) => {
    const i = Math.max(1, g.points.findIndex((p) => p.at >= at));
    const a = g.points[i - 1], b = g.points[i];
    return a.lead + ((b.lead - a.lead) * (at - a.at)) / (b.at - a.at);
  };
  const lead = Array.from({ length: Math.floor(m.duration / 60) }, (_, i) => Math.round(leadAt(((i + 1) * 60) / m.duration!) * 10) / 10 || 0);
  const clock = (list: number[]) => list.map((at) => Math.round(at * m.duration!));
  return {
    allyGold, enemyGold, lead, allyKills: clock(g.allyKills), enemyKills: clock(g.enemyKills),
    allyObjectives: clock(g.allyObjectives), enemyObjectives: clock(g.enemyObjectives),
    allyObjectiveKinds: g.allyObjectiveKinds, enemyObjectiveKinds: g.enemyObjectiveKinds,
  };
}

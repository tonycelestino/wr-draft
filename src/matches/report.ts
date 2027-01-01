// A análise de uma partida como relatório em PDF: folhas A4 desenhadas em canvas com a identidade do app
// e empacotadas em um arquivo no próprio aparelho. Os números e as frases são os mesmos da página da partida.
import { fmtClock, goldSources, me as mine, OBJECTIVE_KINDS, OBJECTIVE_PT, parseAnalysis, SCREEN_PT, type ObjectiveKind, type Player } from '../../supabase/functions/matches/core';
import { artOffset, FOCUS } from '../art';
import { assetIcon, champIcon, champSplash, laneLabel } from '../data';
import { loadImage } from '../share';
import type { Meta, Rank } from '../types';
import { buildView, chartFrame, draftView, focusPhase, hasKinds, headlines, lanePairs, objectives, phaseMarks, phases, series, signed, teamSum, topSources, type Catalog } from './insight';
import { num, RESULT_PT } from './parts';
import { A4, pdfFromJpegs, type PdfPage } from './pdf';
import {
  AI_NOTE, buildFine, buildLead, buildRole, diffText, draftFine, draftLead, eloLabel, EVIDENCE_PT, evidenceLabel, goldFine, goldGap, goldLead, historyText, historyTitle, killMarksNote, LINK_PT, linkText,
  matchEyebrow, matchSub, matchTitle, metaRuns, metaTitle, minute, nameOf, NO_LINKS, objectivesNote, pct, phaseLabel, phaseText, phaseTitle, phaseWhen, readingMode, readingNote, REPORT_LEFT_OUT, rivalName, SOURCES, teamCards,
  wrClass, youLead, youRows, type Card, type Run,
} from './phrases';
import { KIND_PT, type Claim, type Goal } from '../../supabase/functions/matches/reading';
import { retrospect, type Match, type MatchData } from './stats';

export interface ReportInput {
  meta: Meta;
  rank: Rank;
  match: Match;
  /** Todas as partidas do arquivo, para o histórico com o campeão. */
  matches: Match[];
  /** O catálogo de itens; null quando não abriu (a build sai sem ícones e sem comparação). */
  catalog: Catalog | null;
  /** false deixa o relato do jogador e as frases que partem dele fora do PDF. Sem o campo, entram. */
  withReport?: boolean;
}

export interface Report {
  pdf: Blob;
  /** Nome do arquivo, sem acento: "wr-draft-shen-barao.pdf". */
  name: string;
  title: string;
  /** Cada folha como imagem, na ordem: a primeira serve de miniatura. */
  pages: Blob[];
  /** O que cada folha traz, para listar na janela. */
  contents: string[];
}

/** Pixels por ponto: 2,5 dá uma folha de 1488 × 2105, nítida na tela do iPad e leve para compartilhar. */
const SCALE = 2.5;
const JPEG_QUALITY = 0.9;
const W = A4.w;
const H = A4.h;
const M = 40;
const INNER = W - M * 2;
/** Onde o conteúdo de uma folha termina, acima do rodapé. */
const FLOOR = H - 58;

const C = {
  bg: '#0b0a14', panel: '#15131f', text: '#efe6d2', soft: '#d2ccdf', muted: '#a9a4ba', dim: '#5e596e', goldHi: '#f2dda4', gold: '#c9a45c',
  line: 'rgba(201, 164, 92, 0.2)', lineStrong: 'rgba(201, 164, 92, 0.45)', ally: '#4ccbf5', enemy: '#f5539f', good: '#a6e36b', bad: '#ff6a4d',
  glow: 'rgba(242, 221, 164, 0.07)', grid: 'rgba(169, 164, 186, 0.25)', zero: 'rgba(169, 164, 186, 0.6)',
};
const DISPLAY = '"Antonio Variable", "Arial Narrow", sans-serif';
const BODY = '"Inter Variable", system-ui, sans-serif';
const TONE = { good: C.good, bad: C.bad, '': C.text } as const;

/** Família ('d' de display, 'b' de corpo), tamanho em pontos e peso. */
type Font = readonly [family: 'd' | 'b', size: number, weight: number];
type Img = HTMLImageElement | null;
interface Word { t: string; w: number; color: string | null; weight: number | null; space: boolean }
type Line = Word[];
interface TextOpt { align?: 'left' | 'right' | 'center'; track?: number }

/** O lápis de uma folha: tudo em pontos, com a origem no canto de cima. */
class Pen {
  constructor(readonly ctx: CanvasRenderingContext2D) {}

  private set([family, size, weight]: Font, override?: number | null) {
    this.ctx.font = `${override ?? weight} ${size}px ${family === 'd' ? DISPLAY : BODY}`;
  }

  /** Largura de um texto; `track` é o espaço entre letras, em fração do tamanho. */
  width(text: string, font: Font, track = 0): number {
    this.set(font);
    if (!track) return this.ctx.measureText(text).width;
    let w = 0;
    for (const ch of text) w += this.ctx.measureText(ch).width + track * font[1];
    return w - track * font[1];
  }

  /** Uma linha de texto com a base em `y`. Devolve a largura desenhada. */
  text(text: string, x: number, y: number, font: Font, color: string, opt: TextOpt = {}): number {
    const track = opt.track ?? 0;
    const w = this.width(text, font, track);
    const left = opt.align === 'right' ? x - w : opt.align === 'center' ? x - w / 2 : x;
    this.ctx.fillStyle = color;
    this.ctx.textAlign = 'left';
    this.ctx.textBaseline = 'alphabetic';
    if (!track) {
      this.ctx.fillText(text, left, y);
      return w;
    }
    // O espaço entre letras do canvas ainda falta em navegador antigo: letra a letra sai igual em todos
    let at = left;
    for (const ch of text) {
      this.ctx.fillText(ch, at, y);
      at += this.ctx.measureText(ch).width + track * font[1];
    }
    return w;
  }

  /** Corta o texto com reticências para caber na largura. */
  fit(text: string, max: number, font: Font, track = 0): string {
    if (this.width(text, font, track) <= max) return text;
    let cut = text;
    while (cut.length > 1 && this.width(`${cut.trimEnd()}…`, font, track) > max) cut = cut.slice(0, -1);
    return `${cut.trimEnd()}…`;
  }

  /** Quebra um parágrafo em linhas. Pedaços com cor ou peso próprios continuam na mesma frase. */
  wrap(runs: string | Run[], width: number, font: Font, maxLines = 0): Line[] {
    const words: Word[] = [];
    let space = false;
    for (const run of typeof runs === 'string' ? [runs] : runs) {
      const tone = typeof run === 'string' ? null : run.tone;
      const weight = tone === null ? null : 600;
      this.set(font, weight);
      for (const part of (typeof run === 'string' ? run : run.t).split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) space = true;
        else {
          words.push({ t: part, w: this.ctx.measureText(part).width, color: tone ? TONE[tone] : null, weight, space: space && words.length > 0 });
          space = false;
        }
      }
    }
    this.set(font);
    const gap = this.ctx.measureText(' ').width;
    const lines: Line[] = [];
    let line: Line = [];
    let used = 0;
    for (const word of words) {
      const add = (line.length && word.space ? gap : 0) + word.w;
      if (line.length && word.space && used + add > width) {
        lines.push(line);
        line = [];
        used = 0;
      }
      used += line.length ? add : word.w;
      line.push(line.length ? word : { ...word, space: false });
    }
    if (line.length) lines.push(line);
    if (maxLines && lines.length > maxLines) {
      lines.length = maxLines;
      const last = lines[maxLines - 1];
      const end = last[last.length - 1];
      last[last.length - 1] = { ...end, t: `${end.t.replace(/[.,;:]$/, '')}…` };
    }
    return lines;
  }

  /** Desenha as linhas com a base da primeira em `y`. Devolve a base da linha seguinte à última. */
  lines(lines: Line[], x: number, y: number, font: Font, color: string, lead: number): number {
    this.set(font);
    const gap = this.ctx.measureText(' ').width;
    this.ctx.textAlign = 'left';
    this.ctx.textBaseline = 'alphabetic';
    for (const line of lines) {
      let at = x;
      for (const word of line) {
        if (word.space) at += gap;
        this.set(font, word.weight);
        this.ctx.fillStyle = word.color ?? color;
        this.ctx.fillText(word.t, at, y);
        at += word.w;
      }
      y += lead;
    }
    return y;
  }

  /** Um parágrafo: quebra e desenha. Devolve a base da linha seguinte. */
  para(runs: string | Run[], x: number, y: number, width: number, font: Font, color: string, lead: number, maxLines = 0): number {
    return this.lines(this.wrap(runs, width, font, maxLines), x, y, font, color, lead);
  }

  rule(x: number, y: number, width: number, color: string = C.line) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, width, 0.6);
  }

  box(x: number, y: number, w: number, h: number, stroke: string | null, fill: string | null = null) {
    if (fill) {
      this.ctx.fillStyle = fill;
      this.ctx.fillRect(x, y, w, h);
    }
    if (stroke) {
      this.ctx.strokeStyle = stroke;
      this.ctx.lineWidth = 0.6;
      this.ctx.strokeRect(x + 0.3, y + 0.3, w - 0.6, h - 0.6);
    }
  }

  /** Etiqueta de contorno, como as do app. Devolve a largura. */
  tag(label: string, x: number, y: number, color: string, minWidth = 0): number {
    const font: Font = ['d', 7.5, 500];
    const w = Math.max(minWidth, this.width(label.toUpperCase(), font, 0.14) + 12);
    this.box(x, y, w, 13, color);
    this.text(label.toUpperCase(), x + w / 2, y + 9.4, font, color, { align: 'center', track: 0.14 });
    return w;
  }

  /** Um retrato ou ícone quadrado; sem a imagem, o quadro com "?" que o app usa. */
  face(img: Img, x: number, y: number, size: number, border: string = C.lineStrong, mark = '?') {
    if (img) this.ctx.drawImage(img, x, y, size, size);
    else {
      this.box(x, y, size, size, null, C.panel);
      if (mark) this.text(mark, x + size / 2, y + size * 0.68, ['d', size * 0.5, 600], C.dim, { align: 'center' });
    }
    this.box(x, y, size, size, border);
  }
}

// ---------- O que entra no relatório ----------

interface Kit extends ReportInput {
  data: MatchData;
  title: string;
  eyebrow: string;
  faces: Map<string, Img>;
  icons: Map<string, Img>;
  splash: Img;
  logo: Img;
  made: string;
}

type Draw = (pen: Pen, kit: Kit, counter: { n: number }) => void;

const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const two = (n: number) => String(n).padStart(2, '0');
const faceOf = (kit: Kit, p: Player | null): Img => (p?.champion ? kit.faces.get(p.champion) ?? null : null);

// ---------- Moldura das folhas ----------

function brand(pen: Pen, kit: Kit, y: number) {
  if (kit.logo) pen.ctx.drawImage(kit.logo, M, y - 12, 15, 15);
  const x = M + (kit.logo ? 21 : 0);
  const w = pen.text('WR DRAFT', x, y, ['d', 9, 600], C.goldHi, { track: 0.2 });
  return x + w;
}

function header(pen: Pen, kit: Kit) {
  const end = brand(pen, kit, 42);
  pen.text('·  ANÁLISE DE PARTIDA', end + 9, 42, ['d', 9, 500], C.muted, { track: 0.2 });
  pen.text(pen.fit(`${kit.title} · ${kit.eyebrow}`, 250, ['b', 8.5, 400]), W - M, 42, ['b', 8.5, 400], C.soft, { align: 'right' });
  pen.rule(M, 54, INNER, C.lineStrong);
}

function footer(pen: Pen, kit: Kit, page: number, total: number) {
  pen.rule(M, H - 44, INNER);
  const patch = kit.meta.patch ? ` · Patch ${kit.meta.patch}` : '';
  pen.text(`WR Draft · relatório gerado em ${kit.made}${patch} · Meta ${eloLabel(kit.rank)}`, M, H - 29, ['b', 8, 400], C.muted);
  pen.text(`${page} / ${total}`, W - M, H - 29, ['d', 9.5, 600], C.soft, { align: 'right', track: 0.12 });
}

/** O título numerado de uma seção e a frase que a abre. Devolve onde o conteúdo começa. */
function heading(pen: Pen, counter: { n: number }, title: string, lead: string | Run[], y: number, again = false): number {
  if (!again) counter.n += 1;
  const w = pen.text(two(counter.n), M, y, ['d', 8, 500], C.gold, { track: 0.3 });
  pen.text(pen.fit(title.toUpperCase(), INNER - w - 12, ['d', 15, 600], 0.13), M + w + 12, y, ['d', 15, 600], C.goldHi, { track: 0.13 });
  return lead ? pen.para(lead, M, y + 19, INNER, ['b', 9.5, 400], C.soft, 14) + 2 : y + 14;
}

const label = (pen: Pen, text: string, x: number, y: number, color: string = C.gold, opt: TextOpt = {}) =>
  pen.text(text.toUpperCase(), x, y, ['d', 7.5, 600], color, { track: 0.16, ...opt });

const fine = (pen: Pen, text: string, y: number): number => pen.para(text, M, y, INNER, ['b', 8, 400], C.muted, 11.5);

/** Cartões lado a lado, todos da altura do mais alto. Devolve onde eles terminam. */
function cards(pen: Pen, list: { title: string; body: string | Run[] }[], y: number): number {
  if (!list.length) return y;
  const gap = 10;
  const w = (INNER - gap * (list.length - 1)) / list.length;
  const font: Font = ['b', 9, 400];
  const wrapped = list.map((c) => pen.wrap(c.body, w - 24, font));
  const h = 30 + Math.max(...wrapped.map((l) => l.length)) * 12.5 + 6;
  list.forEach((c, i) => {
    const x = M + i * (w + gap);
    pen.box(x, y, w, h, C.line, 'rgba(21, 19, 31, 0.6)');
    label(pen, c.title, x + 12, y + 17);
    pen.lines(wrapped[i], x + 12, y + 32, font, C.text, 12.5);
  });
  return y + h;
}

// ---------- A leitura, que corre de uma folha para a outra ----------

/** Um pedaço da leitura. `y` é a linha de base do próximo texto; `first` diz que o pedaço abre a folha. */
interface Block {
  /** Quanto a folha avança depois dele. */
  advance: (first: boolean) => number;
  /** Até onde a tinta dele desce, a partir de `y`. */
  tail: number;
  /** Título: só fica na folha se o pedaço seguinte couber junto. */
  keep?: boolean;
  /** A lista a que o item pertence: se ele abrir uma folha, o nome dela volta por cima. */
  group?: string;
  draw: (pen: Pen, y: number, first: boolean) => void;
}

interface Placed {
  block: Block;
  y: number;
  first: boolean;
}

const READ_FONT: Font = ['b', 11.5, 400];
const READ_LEAD = 17;
const RAW_FONT: Font = ['b', 10.5, 400];
const RAW_LEAD = 15.5;
/** Onde a leitura recomeça numa folha de continuação, abaixo do título. */
const CONTINUED = 120;

/** O nome de uma lista da leitura. `divided` põe um fio por cima quando há outra lista antes na mesma folha. */
const listTitle = (text: string, divided: boolean): Block => ({
  advance: (first) => (divided && !first ? 33 : 25),
  tail: divided ? 10 : 3,
  keep: true,
  draw: (p, y, first) => {
    if (divided && !first) p.rule(M, y - 13, INNER, C.lineStrong);
    label(p, text, M, divided && !first ? y + 8 : y);
  },
});

const KIND_COLOR = { n: C.gold, r: C.ally, h: C.muted } as const;
const GOAL_FONT: Font = ['b', 9.5, 400];
const GOAL_LEAD = 14;

/** As frases que entram no PDF: sem o relato, as que partem dele ficam de fora. */
const shown = (claims: Claim[], withReport: boolean) => claims.filter((c) => withReport || c.kind !== 'r');

function readingBlocks(pen: Pen, match: Match, withReport: boolean): Block[] {
  const item = (group: string) => (text: string, i: number): Block => {
    const lines = pen.wrap(text, INNER - 34, READ_FONT);
    return {
      group,
      advance: () => lines.length * READ_LEAD + 17,
      tail: (lines.length - 1) * READ_LEAD + 5,
      draw: (p, y, first) => {
        if (i && !first) p.rule(M, y - 17, INNER);
        p.text(String(i + 1), M + 2, y + 2.5, ['d', 18, 600], C.goldHi);
        p.lines(lines, M + 34, y, READ_FONT, C.text, READ_LEAD);
      },
    };
  };
  const para = (text: string, color: string): Block => {
    const lines = pen.wrap(text, INNER, RAW_FONT);
    return {
      advance: () => lines.length * RAW_LEAD + 8,
      tail: (lines.length - 1) * RAW_LEAD + 8,
      draw: (p, y) => void p.lines(lines, M, y + 4, RAW_FONT, color, RAW_LEAD),
    };
  };

  const reading = match.reading;
  if (reading) {
    const headline = pen.wrap(reading.headline.charAt(0).toUpperCase() + reading.headline.slice(1), INNER, ['d', 17, 600]);
    const claim = (c: Claim, i: number): Block => {
      const lines = pen.wrap(c.text, INNER, READ_FONT);
      return {
        group: 'O que a leitura diz',
        advance: () => 20 + lines.length * READ_LEAD + 15,
        tail: 20 + (lines.length - 1) * READ_LEAD + 5,
        draw: (p, y, first) => {
          if (i && !first) p.rule(M, y - 17, INNER);
          p.tag(KIND_PT[c.kind], M, y - 9, KIND_COLOR[c.kind], 58);
          if (c.at) p.text(evidenceLabel(c, EVIDENCE_PT[c.at]), M + INNER, y, ['b', 8, 400], C.muted, { align: 'right' });
          p.lines(lines, M, y + 20, READ_FONT, C.text, READ_LEAD);
        },
      };
    };
    const goal = (g: Goal, i: number): Block => {
      const title = pen.wrap(g.title, INNER - 34, ['b', 11.5, 600]);
      const why = pen.wrap(`Evidência: ${g.evidence}`, INNER - 34, GOAL_FONT);
      const check = pen.wrap(`Como conferir: ${g.check}`, INNER - 34, GOAL_FONT);
      const tall = title.length * READ_LEAD + (why.length + check.length) * GOAL_LEAD;
      return {
        group: 'Na próxima partida',
        advance: () => tall + 15,
        tail: tall - GOAL_LEAD + 5,
        draw: (p, y, first) => {
          if (i && !first) p.rule(M, y - 17, INNER);
          p.text(String(i + 1), M + 2, y + 2.5, ['d', 18, 600], C.goldHi);
          let at = p.lines(title, M + 34, y, ['b', 11.5, 600], C.text, READ_LEAD);
          at = p.lines(why, M + 34, at - 1, GOAL_FONT, C.soft, GOAL_LEAD);
          p.lines(check, M + 34, at, GOAL_FONT, C.soft, GOAL_LEAD);
        },
      };
    };
    const mode = para(reading.used.report && !withReport ? REPORT_LEFT_OUT : readingMode(reading), C.muted);
    const told = withReport && match.report ? pen.wrap(match.report.replace(/\s*\n+\s*/g, ' '), INNER - 14, RAW_FONT) : null;
    const claims = shown(reading.claims, withReport);
    return [
      {
        advance: () => headline.length * 22 + 8,
        tail: (headline.length - 1) * 22 + 4,
        draw: (p, y) => void p.lines(headline, M, y + 6, ['d', 17, 600], C.goldHi, 22),
      },
      { ...mode, advance: () => mode.advance(false) + 10 },
      listTitle('O que a leitura diz', false),
      ...claims.map(claim),
      ...(told
        ? [
            listTitle('Seu relato', true),
            {
              advance: () => told.length * RAW_LEAD + 12,
              tail: (told.length - 1) * RAW_LEAD + 6,
              draw: (p: Pen, y: number) => {
                p.box(M, y - 6, 1.2, told.length * RAW_LEAD + 2, null, C.ally);
                p.lines(told, M + 14, y + 4, RAW_FONT, C.soft, RAW_LEAD);
              },
            },
          ]
        : []),
      listTitle('Na próxima partida', true),
      ...reading.plan.map(goal),
    ];
  }
  if (!match.analysis) return [para('Esta partida ainda não tem a leitura. Peça a leitura na página da partida e exporte de novo: ela entra nesta folha.', C.soft)];
  const analysis = parseAnalysis(match.analysis);
  // Texto fora do formato de observações e ações entra como veio, parágrafo a parágrafo
  if (!analysis) return match.analysis.split('\n').map((l) => l.replace(/\*\*/g, '').trim()).filter(Boolean).map((l) => para(l, C.text));
  return [
    ...(analysis.notes.length ? [listTitle('Observações', false), ...analysis.notes.map(item('Observações'))] : []),
    ...(analysis.actions.length ? [listTitle('Na próxima partida', analysis.notes.length > 0), ...analysis.actions.map(item('Na próxima partida'))] : []),
  ];
}

/** Distribui a leitura: a capa leva o que cabe a partir de `start`, e o resto segue em folhas de continuação. Nada é cortado. */
function paginate(blocks: Block[], start: number): Placed[][] {
  const pages: Placed[][] = [[]];
  let y = start;
  blocks.forEach((block, i) => {
    const next = blocks[i + 1];
    const reach = block.keep && next ? block.advance(false) + next.tail : block.tail;
    if (pages[pages.length - 1].length && y + reach > FLOOR) {
      pages.push([]);
      y = CONTINUED;
    }
    const page = pages[pages.length - 1];
    const first = !page.length;
    // Um item que abre a folha de continuação leva de novo o nome da lista dele
    if (first && pages.length > 1 && block.group) {
      const again = listTitle(`${block.group} · continuação`, false);
      page.push({ block: again, y, first });
      y += again.advance(first);
    }
    page.push({ block, y, first });
    y += block.advance(first);
  });
  return pages;
}

const place = (pen: Pen, placed: Placed[]) => placed.forEach(({ block, y, first }) => block.draw(pen, y, first));

// ---------- 1. Capa e leitura ----------

/** O topo da capa: arte, título, os dois times, os números e o título da leitura. Devolve onde a leitura começa. */
function coverTop(pen: Pen, kit: Kit, counter: { n: number }): number {
  const { ctx } = pen;
  const { match, data, meta } = kit;
  const heroH = 214;
  const champ = match.champion ? meta.champions[match.champion] : null;

  if (kit.splash) {
    const art = kit.splash;
    const scale = Math.max(W / art.width, heroH / art.height);
    const focus = champ && FOCUS[champ.id];
    const at = focus && artOffset({ w: W, h: heroH }, { w: art.width, h: art.height }, focus, [0.72, 0.4]);
    const [sx, sy] = at ? [-at.x / scale, -at.y / scale] : [(art.width - W / scale) / 2, Math.max(0, (art.height - heroH / scale) * 0.2)];
    ctx.drawImage(art, sx, sy, W / scale, heroH / scale, 0, 0, W, heroH);
  } else {
    ctx.fillStyle = C.panel;
    ctx.fillRect(0, 0, W, heroH);
  }
  const side = ctx.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, C.bg);
  side.addColorStop(0.34, 'rgba(11, 10, 20, 0.92)');
  side.addColorStop(1, 'rgba(11, 10, 20, 0.28)');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, W, heroH);
  const down = ctx.createLinearGradient(0, heroH * 0.55, 0, heroH);
  down.addColorStop(0, 'rgba(11, 10, 20, 0)');
  down.addColorStop(1, 'rgba(11, 10, 20, 0.9)');
  ctx.fillStyle = down;
  ctx.fillRect(0, heroH * 0.55, W, heroH * 0.45);

  brand(pen, kit, 42);
  pen.text('ANÁLISE DE PARTIDA', W - M, 42, ['d', 9, 500], C.soft, { align: 'right', track: 0.24 });

  const tone = match.result === 'win' ? C.good : match.result === 'loss' ? C.bad : C.muted;
  pen.text(kit.eyebrow.toUpperCase(), M, 92, ['d', 9.5, 500], tone, { track: 0.22 });
  const big = kit.title.toUpperCase();
  const size = pen.width(big, ['d', 40, 700], 0.01) > INNER * 0.86 ? 30 : 40;
  pen.text(pen.fit(big, INNER, ['d', size, 700], 0.01), M, 92 + size + 2, ['d', size, 700], C.text, { track: 0.01 });
  pen.text(matchSub(match), M, 152, ['b', 9.5, 400], C.soft);

  let x = M;
  const faceSize = 23;
  const lineup = (team: 'ally' | 'enemy') => {
    for (const p of data.players) {
      if (p.team !== team) continue;
      pen.face(faceOf(kit, p), x, 168, faceSize, p.me ? C.goldHi : team === 'ally' ? C.ally : C.enemy);
      if (p.me) pen.box(x - 1, 167, faceSize + 2, faceSize + 2, C.goldHi);
      x += faceSize + 4;
    }
  };
  lineup('ally');
  pen.text('VS', x + 6, 183.5, ['d', 8.5, 500], C.soft, { track: 0.14 });
  x += 28;
  lineup('enemy');
  pen.rule(0, heroH, W, C.lineStrong);

  // Os números do topo da página, lado a lado
  const heads = headlines(data);
  let y = heroH + 26;
  if (heads.length) {
    const colW = INNER / heads.length;
    let tall = 0;
    heads.forEach((h, i) => {
      const left = M + i * colW;
      if (i) pen.box(left - 10, y - 10, 0.6, 58, null, C.line);
      label(pen, h.label, left, y);
      const font: Font = ['d', 19, 600];
      if (h.pair) {
        let at = left + pen.text(h.pair[0], left, y + 25, font, C.ally, { track: 0.02 });
        at += pen.text('a', at + 5, y + 25, ['d', 11, 500], C.muted) + 10;
        pen.text(h.pair[1], at, y + 25, font, C.enemy, { track: 0.02 });
      } else pen.text(h.value, left, y + 25, font, h.tone ? TONE[h.tone] : C.text, { track: 0.02 });
      tall = Math.max(tall, pen.para(h.note, left, y + 39, colW - 16, ['b', 8, 400], C.soft, 11, 2));
    });
    y = tall + 18;
  }

  const lead = match.reading ? readingNote(match.reading, kit.withReport !== false && (match.reading.used.report || !!match.reading.used.answer)) : match.analysis ? AI_NOTE : '';
  return heading(pen, counter, 'Leitura', lead, y + 4) + 10;
}

// ---------- 2. Linha do tempo ----------

const timelinePage: Draw = (pen, kit, counter) => {
  const { ctx } = pen;
  const { data, match } = kit;
  const tl = data.timeline!;
  const curve = series(tl, data.duration)!;
  const parts = phases(tl, data.duration, match.result);
  const picked = focusPhase(parts, match.result);
  const { finish, top, bottom, grid, ticks, tags } = chartFrame(curve, data.duration);

  let y = heading(pen, counter, 'Linha do tempo', `A vantagem de ouro do seu time minuto a minuto, com os objetivos e as marcas de abate de cada lado.${parts.length ? ' A faixa clara marca o trecho que mais pesou no resultado.' : ''}`, 84) + 6;

  // Os trechos primeiro, para saber quanto da folha fica para o gráfico
  const col = 112;
  const note = `${killMarksNote(tl, data)}${objectivesNote(tl)}`;
  const noteLines = pen.wrap(note, INNER, ['b', 8, 400]);
  const floor = FLOOR - noteLines.length * 11.5 - 6;
  const rows = parts.map((p, i) => {
    const last = i === parts.length - 1;
    const body = pen.wrap(phaseText(phaseMarks(p, tl, last), last, data.duration, match.result), INNER - col - 10, ['b', 9, 400], 3);
    return { p, last, body, h: 24 + body.length * 12.5 + 8 };
  });
  const lane = 17;
  const under = lane * 2 + 11 + (parts.length ? 35 : 0) + 30;
  const gut = 58;
  const x0 = M + gut;
  const pw = INNER - gut;
  const ph = Math.max(150, Math.min(290, floor - y - under - rows.reduce((sum, r) => sum + r.h, 0) - 12));
  const x = (t: number) => x0 + (t / finish) * pw;
  const v = (value: number) => y + ((top - value) / (top - bottom)) * ph;

  pen.box(x0, y, pw, ph + lane * 2, C.line, 'rgba(255, 255, 255, 0.02)');
  for (const t of ticks) pen.box(x(t), y, 0.5, ph + lane * 2, null, 'rgba(169, 164, 186, 0.1)');
  ctx.save();
  ctx.strokeStyle = C.grid;
  ctx.lineWidth = 0.5;
  ctx.setLineDash([1, 2.5]);
  for (const g of grid) {
    ctx.beginPath();
    ctx.moveTo(x0, v(g));
    ctx.lineTo(x0 + pw, v(g));
    ctx.stroke();
  }
  ctx.strokeStyle = C.zero;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(x0, v(0));
  ctx.lineTo(x0 + pw, v(0));
  ctx.stroke();
  ctx.restore();
  for (const g of grid) pen.text(`${signed(g)} mil`, x0 + 4, v(g) - 3, ['b', 7.5, 400], C.muted);

  const focus = parts[picked];
  if (focus) {
    const left = x(focus.from);
    const width = x(focus.to) - left;
    pen.box(left, y, width, ph + lane * 2, null, 'rgba(242, 221, 164, 0.09)');
    pen.box(left, y, 0.6, ph + lane * 2, null, C.lineStrong);
    pen.box(left + width - 0.6, y, 0.6, ph + lane * 2, null, C.lineStrong);
  }

  // A curva: azul enquanto o seu time está à frente, rosa quando está atrás
  const trace = () => {
    ctx.beginPath();
    curve.t.forEach((t, i) => (i ? ctx.lineTo(x(t), v(curve.v[i])) : ctx.moveTo(x(t), v(curve.v[i]))));
  };
  const half = (above: boolean, color: string) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, above ? y : v(0), pw, above ? v(0) - y : y + ph - v(0));
    ctx.clip();
    trace();
    ctx.lineTo(x(curve.t[curve.t.length - 1]), v(0));
    ctx.lineTo(x0, v(0));
    ctx.closePath();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    trace();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  };
  half(true, C.ally);
  half(false, C.enemy);
  for (const i of tags) {
    const below = curve.v[i] < 0;
    const color = below ? C.enemy : C.ally;
    const [px, py] = [x(curve.t[i]), v(curve.v[i])];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, 2.6, 0, Math.PI * 2);
    ctx.fill();
    const leftSide = (px - x0) / pw > 0.88;
    pen.text(signed(curve.v[i]), px + (leftSide ? -6 : 6), py + (below ? 13 : -6), ['d', 10.5, 600], color, { align: leftSide ? 'right' : 'left', track: 0.04 });
  }

  // As duas faixas de marcas: objetivos e abates, o seu time em cima e o inimigo embaixo
  const laneY = y + ph;
  pen.rule(x0, laneY, pw);
  pen.rule(x0, laneY + lane, pw);
  const diamond = (cx: number, cy: number, color: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = color;
    ctx.fillRect(-2.3, -2.3, 4.6, 4.6);
    ctx.restore();
  };
  // Com o tipo guardado, cada objetivo tem a sua forma: dragão em losango, arauto em círculo, barão em triângulo
  const named = hasKinds(tl);
  const mark = (kind: ObjectiveKind | null, cx: number, cy: number, color: string) => {
    if (!named || kind === 'dragon') return diamond(cx, cy, color);
    ctx.beginPath();
    if (kind === 'herald') ctx.arc(cx, cy, 2.9, 0, Math.PI * 2);
    else if (kind === 'baron') {
      ctx.moveTo(cx, cy - 3.2);
      ctx.lineTo(cx + 3.5, cy + 2.8);
      ctx.lineTo(cx - 3.5, cy + 2.8);
      ctx.closePath();
    } else {
      // Sem tipo reconhecido: o losango só no contorno
      ctx.moveTo(cx, cy - 3.2);
      ctx.lineTo(cx + 3.2, cy);
      ctx.lineTo(cx, cy + 3.2);
      ctx.lineTo(cx - 3.2, cy);
      ctx.closePath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.9;
      ctx.stroke();
      return;
    }
    ctx.fillStyle = color;
    ctx.fill();
  };
  const marksList = objectives(tl);
  marksList.forEach((o) => mark(o.kind, x(o.s / 60), o.side === 'ally' ? laneY + 5.2 : laneY + 11.8, o.side === 'ally' ? C.ally : C.enemy));
  const tick = (s: number, at: number, color: string) => pen.box(x(s / 60) - 0.9, at, 1.8, 5.6, null, color);
  tl.allyKills.forEach((s) => tick(s, laneY + lane + 2.4, C.ally));
  tl.enemyKills.forEach((s) => tick(s, laneY + lane + 9, C.enemy));

  const gutter = (text: string, at: number) => label(pen, text, x0 - 9, at, C.muted, { align: 'right' });
  gutter('Vantagem', y + ph / 2 - 2);
  gutter('de ouro', y + ph / 2 + 9);
  gutter('Objetivos', laneY + 11.5);
  gutter('Abates', laneY + lane + 11.5);

  y = laneY + lane * 2 + 11;
  pen.text('0', x0, y, ['b', 7.5, 400], C.muted);
  for (const t of ticks) pen.text(String(t), x(t), y, ['b', 7.5, 400], C.muted, { align: 'center' });
  pen.text(data.duration ? fmtClock(data.duration) : `${Math.round(finish)} min`, x0 + pw, y, ['b', 7.5, 400], C.soft, { align: 'right' });

  // Os trechos, na ordem: o mesmo seletor da página, com o do destaque aceso
  if (parts.length) {
    y += 8;
    const weights = parts.map((p) => Math.max(p.to - p.from, finish * 0.13));
    const sum = weights.reduce((a, b) => a + b, 0);
    let at = x0;
    pen.box(x0, y, pw, 27, C.lineStrong);
    parts.forEach((p, i) => {
      const w = (weights[i] / sum) * pw;
      if (i === picked) pen.box(at, y, w, 27, null, C.goldHi);
      else if (i) pen.box(at, y, 0.6, 27, null, C.line);
      pen.text(pen.fit(phaseLabel(p).toUpperCase(), w - 8, ['d', 8.5, 600], 0.06), at + 6, y + 12, ['d', 8.5, 600], i === picked ? C.bg : C.text, { track: 0.06 });
      pen.text(minute(p.from), at + 6, y + 22, ['b', 7.5, 400], i === picked ? '#3d3622' : C.muted);
      at += w;
    });
    y += 27;
  }

  // Legenda
  y += 16;
  let lx = x0;
  if (named) {
    for (const kind of [...OBJECTIVE_KINDS, ...(marksList.some((o) => !o.kind) ? [null] : [])]) {
      mark(kind, lx + 3, y - 2.6, C.soft);
      lx += 10 + pen.text(kind ? OBJECTIVE_PT[kind] : 'sem tipo', lx + 10, y, ['b', 8, 400], C.muted) + 12;
    }
  } else {
    diamond(lx + 3, y - 2.6, C.ally);
    diamond(lx + 11, y - 2.6, C.enemy);
    lx += 18 + pen.text('objetivo', lx + 18, y, ['b', 8, 400], C.muted) + 14;
  }
  pen.box(lx, y - 6, 1.8, 6, null, C.ally);
  pen.box(lx + 5, y - 6, 1.8, 6, null, C.enemy);
  lx += 11 + pen.text('marca de abate', lx + 11, y, ['b', 8, 400], C.muted) + 14;
  lx += pen.text('seu time', lx, y, ['b', 8, 400], C.ally) + 10;
  pen.text('inimigo', lx, y, ['b', 8, 400], C.enemy);

  // Cada trecho em uma linha: o que mudou na vantagem e o que o gráfico marca dentro dele
  y += 14;
  rows.forEach(({ p, last, body, h }, i) => {
    if (y + h > floor) return;
    if (i === picked) pen.box(M, y, INNER, h, null, C.glow);
    pen.rule(M, y, INNER, i === picked ? C.lineStrong : C.line);
    pen.text(phaseLabel(p).toUpperCase(), M + 8, y + 17, ['d', 11, 600], C.goldHi, { track: 0.08 });
    pen.text(phaseWhen(p, last), M + 8, y + 30, ['b', 8, 400], C.muted);
    pen.text(phaseTitle(p).toUpperCase(), M + col, y + 16, ['d', 8.5, 600], C.text, { track: 0.1 });
    pen.lines(body, M + col, y + 30, ['b', 9, 400], C.soft, 12.5);
    y += h;
  });
  if (parts.length) pen.rule(M, y, INNER);
  pen.lines(noteLines, M, Math.max(y + 18, floor + 12), ['b', 8, 400], C.muted, 11.5);
};

// ---------- 3. Você e o seu time ----------

/** O retrato, o nome e o KDA de um jogador, do lado esquerdo ou do direito da célula. */
function who(pen: Pen, kit: Kit, p: Player | null, x: number, y: number, side: 'left' | 'right', faceSize = 20) {
  if (!p) return;
  const fx = side === 'left' ? x : x - faceSize;
  pen.face(faceOf(kit, p), fx, y, faceSize, p.me ? C.goldHi : p.team === 'ally' ? C.ally : C.enemy);
  const tx = side === 'left' ? x + faceSize + 7 : x - faceSize - 7;
  const name = pen.fit(nameOf(kit.meta, p), 86, ['b', 9.5, 600]);
  const w = pen.text(name, tx, y + 8.5, ['b', 9.5, 600], C.text, { align: side });
  if (p.badge) pen.text(p.badge.toUpperCase(), side === 'left' ? tx + w + 5 : tx - w - 5, y + 8.5, ['d', 7, 600], C.goldHi, { align: side, track: 0.14 });
  pen.text(`${p.kills} / ${p.deaths} / ${p.assists}`, tx, y + 19, ['b', 8, 400], C.muted, { align: side });
}

const youAndTeam: Draw = (pen, kit, counter) => {
  const { data, meta, match, rank } = kit;
  const you = mine(data);
  const champ = match.champion ? meta.champions[match.champion] : null;
  const rows = youRows(data);
  const rival = rivalName(meta, data);

  let y = heading(pen, counter, rows.length ? `Você contra ${rival}` : 'Você', youLead(meta, data), 84) + 4;
  const num11: Font = ['d', 11, 500];
  if (rows.length) {
    const cols = [M + 300, M + 405, M + INNER];
    label(pen, 'Métrica', M + 6, y + 10, C.muted);
    label(pen, 'Você', cols[0], y + 10, C.ally, { align: 'right' });
    label(pen, rival, cols[1], y + 10, C.enemy, { align: 'right' });
    label(pen, 'Diferença', cols[2] - 6, y + 10, C.muted, { align: 'right' });
    y += 16;
    pen.rule(M, y, INNER, C.lineStrong);
    for (const r of rows) {
      pen.text(r.label, M + 6, y + 14, ['b', 9.5, 400], C.text);
      pen.text(r.a, cols[0], y + 14, num11, C.text, { align: 'right', track: 0.02 });
      pen.text(r.b, cols[1], y + 14, num11, C.text, { align: 'right', track: 0.02 });
      if (r.diff !== null) {
        const color = r.tone === 'none' || r.diff === 0 ? C.text : r.diff > 0 ? C.good : C.bad;
        pen.text(diffText(r.diff, r.unit), cols[2] - 6, y + 14, num11, color, { align: 'right', track: 0.02 });
      }
      y += 21;
      pen.rule(M, y, INNER);
    }
    y += 12;
  }
  if (you) {
    const past = retrospect(kit.matches).champions.find((c) => c.champion === match.champion) ?? null;
    y = cards(pen, [
      { title: historyTitle(champ), body: historyText(champ, past, you) },
      { title: metaTitle(rank), body: metaRuns(champ, you.lane, rank) },
    ], y) + 30;
  }

  y = heading(pen, counter, 'Seu time, rota a rota', 'Os dois times lado a lado. No meio, a diferença de ouro de cada rota.', y) + 4;
  const ally = teamSum(data, 'ally');
  const enemy = teamSum(data, 'enemy');
  const damage = ally.damage !== null && enemy.damage !== null;
  const mid = M + INNER / 2;
  // As colunas de número, do centro para fora: ouro e, quando a página Data veio, dano
  const goldX = [mid - 46, mid + 46];
  const dmgX = [mid - 104, mid + 104];
  label(pen, 'Seu time', M + 6, y + 10, C.ally);
  label(pen, 'Inimigo', M + INNER - 6, y + 10, C.enemy, { align: 'right' });
  label(pen, 'Ouro', goldX[0], y + 10, C.muted, { align: 'right' });
  label(pen, 'Ouro', goldX[1], y + 10, C.muted);
  if (damage) {
    label(pen, 'Dano', dmgX[0], y + 10, C.muted, { align: 'right' });
    label(pen, 'Dano', dmgX[1], y + 10, C.muted);
  }
  label(pen, 'Rota', mid, y + 10, C.muted, { align: 'center' });
  y += 16;
  pen.rule(M, y, INNER, C.lineStrong);
  for (const pair of lanePairs(data)) {
    if (pair.ally?.me) pen.box(M, y + 0.6, INNER, 31.4, null, C.glow);
    who(pen, kit, pair.ally, M + 6, y + 6, 'left');
    who(pen, kit, pair.enemy, M + INNER - 6, y + 6, 'right');
    if (pair.ally) pen.text(num(pair.ally.gold), goldX[0], y + 19, num11, C.text, { align: 'right', track: 0.02 });
    if (pair.enemy) pen.text(num(pair.enemy.gold), goldX[1], y + 19, num11, C.text, { track: 0.02 });
    if (damage && pair.ally?.damage != null) pen.text(num(pair.ally.damage), dmgX[0], y + 19, ['d', 10, 400], C.soft, { align: 'right', track: 0.02 });
    if (damage && pair.enemy?.damage != null) pen.text(num(pair.enemy.damage), dmgX[1], y + 19, ['d', 10, 400], C.soft, { track: 0.02 });
    label(pen, laneLabel(pair.lane), mid, y + 13.5, C.gold, { align: 'center' });
    if (pair.goldDiff !== null) pen.text(diffText(pair.goldDiff), mid, y + 25, ['d', 9.5, 500], pair.goldDiff > 0 ? C.good : pair.goldDiff < 0 ? C.bad : C.text, { align: 'center', track: 0.02 });
    y += 32;
    pen.rule(M, y, INNER);
  }
  pen.text(`${ally.kills} / ${ally.deaths} / ${ally.assists}`, M + 6, y + 15, ['b', 9, 600], C.text);
  pen.text(`${enemy.kills} / ${enemy.deaths} / ${enemy.assists}`, M + INNER - 6, y + 15, ['b', 9, 600], C.text, { align: 'right' });
  pen.text(num(ally.gold), goldX[0], y + 15, num11, C.text, { align: 'right', track: 0.02 });
  pen.text(num(enemy.gold), goldX[1], y + 15, num11, C.text, { track: 0.02 });
  if (damage) {
    pen.text(num(ally.damage ?? 0), dmgX[0], y + 15, ['d', 10, 400], C.soft, { align: 'right', track: 0.02 });
    pen.text(num(enemy.damage ?? 0), dmgX[1], y + 15, ['d', 10, 400], C.soft, { track: 0.02 });
  }
  const gap = ally.gold - enemy.gold;
  pen.text(diffText(gap), mid, y + 15, ['d', 9.5, 500], gap > 0 ? C.good : gap < 0 ? C.bad : C.text, { align: 'center', track: 0.02 });
  y += 23;
  pen.rule(M, y, INNER, C.lineStrong);
  cards(pen, teamCards(meta, data).map((c: Card) => ({ title: c.title, body: c.text })), y + 14);
};

// ---------- 4. Ouro e draft ----------

const goldAndDraft: Draw = (pen, kit, counter) => {
  const { data, meta, rank } = kit;
  let y = 84;
  const sources = goldSources(data);
  const tops = topSources(data);
  if (sources && tops) {
    y = heading(pen, counter, 'De onde veio o ouro', goldLead(sources), y) + 2;
    const gap = goldGap(sources);
    const peak = Math.max(1, ...SOURCES.flatMap(([k]) => [sources[k].ally, sources[k].enemy]));
    const barX = M + 70;
    const barMax = 196;
    const topX = M + 348;
    pen.rule(M, y, INNER, C.lineStrong);
    for (const [key, name] of SOURCES) {
      const on = key === gap.key && gap.diff !== 0;
      if (on) pen.box(M, y + 0.6, INNER, 39.4, C.lineStrong, C.glow);
      label(pen, name, M + 8, y + 23, C.muted);
      (['ally', 'enemy'] as const).forEach((team, i) => {
        const at = y + 8 + i * 14;
        const w = Math.max(1.5, (sources[key][team] / peak) * barMax);
        pen.box(barX, at, w, 8, null, team === 'ally' ? C.ally : C.enemy);
        pen.text(num(sources[key][team]), barX + w + 7, at + 7.6, ['d', 10.5, 500], C.text, { track: 0.02 });
        const top = tops[key][team];
        pen.face(faceOf(kit, top), topX, at - 2, 12, C.lineStrong, '');
        const w2 = pen.text(pen.fit(nameOf(meta, top), 90, ['b', 8.5, 400]), topX + 17, at + 7.4, ['b', 8.5, 400], C.soft);
        pen.text(num(top.from?.[key] ?? 0), topX + 17 + w2 + 6, at + 7.6, ['d', 9.5, 500], C.text, { track: 0.02 });
      });
      y += 40;
      pen.rule(M, y, INNER);
    }
    y = fine(pen, goldFine(data), y + 15) + 26;
  }

  const view = draftView(meta, rank, data);
  y = heading(pen, counter, 'Draft contra o Meta', draftLead(view, rank), y) + 4;
  const sideW = (INNER - 62) / 2;
  const a0 = M + 62;
  const e0 = a0 + sideW;
  const wrAt = (x: number) => x + sideW - 66;
  const tierAt = (x: number) => x + sideW - 30;
  label(pen, 'Rota', M + 6, y + 10, C.muted);
  for (const [x0, text, color] of [[a0, 'Seu time', C.ally], [e0, 'Inimigo', C.enemy]] as const) {
    label(pen, text, x0, y + 10, color);
    label(pen, 'Vitória', wrAt(x0), y + 10, C.muted, { align: 'right' });
    label(pen, 'Tier', tierAt(x0), y + 10, C.muted, { align: 'center' });
  }
  y += 16;
  pen.rule(M, y, INNER, C.lineStrong);
  for (const l of view.lines) {
    if (l.me) pen.box(M, y + 0.6, INNER, 24.4, null, C.glow);
    pen.text(laneLabel(l.lane), M + 6, y + 16, ['b', 9.5, 400], C.text);
    for (const [x0, cell, team] of [[a0, l.ally, 'ally'], [e0, l.enemy, 'enemy']] as const) {
      const id = cell.champion?.id ?? null;
      pen.face(id ? kit.faces.get(id) ?? null : null, x0, y + 4, 17, team === 'ally' ? C.ally : C.enemy);
      pen.text(pen.fit(cell.champion?.name ?? 'Não reconhecido', sideW - 136, ['b', 9.5, 400]), x0 + 24, y + 16, ['b', 9.5, 400], C.text);
      if (cell.wr === null) pen.text('sem número', wrAt(x0), y + 16, ['b', 8, 400], C.dim, { align: 'right' });
      else pen.text(pct(cell.wr), wrAt(x0), y + 16, ['d', 10.5, 500], TONE[wrClass(cell.wr)], { align: 'right', track: 0.02 });
      if (cell.tier) pen.text(cell.tier, tierAt(x0), y + 16, ['d', 10.5, 600], C.text, { align: 'center' });
    }
    y += 25;
    pen.rule(M, y, INNER);
  }

  y += 24;
  label(pen, 'O que o Meta registra entre estes campeões', M, y);
  y += 10;
  const closing = pen.wrap(draftFine(meta), INNER, ['b', 8, 400]);
  const floor = FLOOR - closing.length * 11.5 - 8;
  if (!view.links.length) y = fine(pen, NO_LINKS, y + 8);
  else {
    const fits = Math.max(1, Math.floor((floor - y - 14) / 19));
    const shown = view.links.length > fits ? view.links.slice(0, fits - 1) : view.links;
    const color = { synergy: C.ally, edge: C.good, threat: C.bad } as const;
    for (const l of shown) {
      pen.tag(LINK_PT[l.kind], M, y + 3, color[l.kind], 62);
      pen.text(pen.fit(linkText(l), INNER - 74, ['b', 9.5, 400]), M + 74, y + 12.6, ['b', 9.5, 400], C.text);
      y += 19;
    }
    if (shown.length < view.links.length) y = fine(pen, `E mais ${view.links.length - shown.length} relações na aba Draft da partida, no app.`, y + 10);
  }
  pen.lines(closing, M, Math.max(y + 16, floor + 12), ['b', 8, 400], C.muted, 11.5);
};

// ---------- 5. Build ----------

const buildPage: Draw = (pen, kit, counter) => {
  const { data, meta, match, catalog } = kit;
  const you = mine(data);
  const champ = match.champion ? meta.champions[match.champion] : null;
  const view = buildView(meta, catalog, data.items, match.champion, you?.lane ?? match.lane);
  const itemName = (id: string) => catalog?.[id]?.name ?? meta.items[id]?.name ?? id;
  const roleColor = { core: C.goldHi, boots: C.goldHi, 'boots-up': C.goldHi, guide: C.gold, part: C.soft, off: C.muted, unknown: C.dim } as const;

  let y = heading(pen, counter, 'Seu build', buildLead(champ, view, !!catalog), 84) + 6;
  const cell = INNER / 6;
  const icon = 36;
  /** Uma fileira de itens: ícone, nome, custo e o papel na build. Devolve onde ela termina. */
  const row = (items: { id: string | null; name: string; cost: number | null; role: string; color: string; dim: boolean }[], top: number): number => {
    let tall = top;
    items.forEach((it, i) => {
      const x = M + (i % 6) * cell;
      const at = top + Math.floor(i / 6) * 96;
      pen.ctx.globalAlpha = it.dim ? 0.55 : 1;
      pen.face(it.id ? kit.icons.get(it.id) ?? null : null, x, at, icon, it.dim ? C.line : C.lineStrong, '');
      pen.ctx.globalAlpha = 1;
      let ty = pen.para(it.name, x, at + icon + 13, cell - 10, ['b', 8.5, 600], C.text, 11, 2);
      if (it.cost !== null) {
        pen.text(`${num(it.cost)} de ouro`, x, ty, ['b', 7.5, 400], C.muted);
        ty += 10.5;
      }
      if (it.role) ty = pen.para(it.role, x, ty, cell - 10, ['b', 7.5, 400], it.color, 10, 2);
      tall = Math.max(tall, ty);
    });
    return tall;
  };
  y = row(view.lines.map((l) => ({ id: l.slug && l.img ? l.slug : null, name: l.name, cost: l.cost, role: catalog ? buildRole(l, itemName) : '', color: roleColor[l.role], dim: false })), y) + 12;

  if (view.missing.length) {
    pen.rule(M, y, INNER);
    label(pen, 'Do núcleo do guia, não apareceu', M, y + 18);
    y = row(view.missing.map((id) => ({ id: catalog?.[id]?.img ? id : null, name: itemName(id), cost: catalog?.[id]?.cost ?? null, role: '', color: C.muted, dim: true })), y + 30) + 10;
  }
  pen.rule(M, y, INNER);
  y = fine(pen, buildFine(view, catalog === null), y + 16);

  // A crítica do build que a leitura escreveu, frase por frase
  const claims = match.reading?.build ?? [];
  if (claims.length) {
    pen.rule(M, y + 8, INNER, C.lineStrong);
    label(pen, 'O que a leitura diz do build', M, y + 29);
    y += 50;
    claims.forEach((c, i) => {
      if (i) pen.rule(M, y - 17, INNER);
      pen.tag(KIND_PT[c.kind], M, y - 9, KIND_COLOR[c.kind], 58);
      y = pen.para(c.text, M, y + 20, INNER, READ_FONT, C.text, READ_LEAD) + 15;
    });
  }
};

/** O que o relatório é e de onde saiu, no pé da última folha. */
function closing(pen: Pen, kit: Kit) {
  const screens = kit.data.screens.map((s) => SCREEN_PT[s]);
  const from = screens.length ? `Este relatório saiu de ${screens.length} ${screens.length === 1 ? 'print' : 'prints'} da partida (${screens.join(', ')}). ` : '';
  const told = kit.withReport !== false && !!kit.match.reading && !!kit.match.report;
  const written = kit.match.reading ? '; a leitura, o plano e a crítica do build foram escritos por IA, que não viu o jogo' : kit.match.analysis ? '; as observações e as ações da leitura foram escritas por IA, que não viu o jogo' : '';
  const text = `${from}Os números e os gráficos são contas do app sobre esses prints${written}. ${told ? 'O app mostra só campeões e rotas, sem apelidos; o relato é o texto que você escreveu.' : 'O relatório mostra só campeões e rotas, sem apelidos.'}`;
  const lines = pen.wrap(text, INNER, ['b', 8, 400]);
  const y = FLOOR - lines.length * 11.5;
  pen.rule(M, y - 6, INNER);
  pen.lines(lines, M, y + 10, ['b', 8, 400], C.muted, 11.5);
}

// ---------- Montagem ----------

/** As folhas que esta partida rende, na ordem, com o que cada uma traz. */
interface Sheet {
  name: string;
  draw: Draw;
  /** Folha comum, com o cabeçalho. A capa tem o dela. */
  plain: boolean;
}

const COVER = 'Resumo e leitura';
const MORE = 'Leitura (continuação)';

/** As folhas que vêm depois da leitura, conforme os prints que a partida tem. */
function evidence(data: MatchData): Sheet[] {
  const out: Sheet[] = [];
  if (data.timeline?.lead.length && series(data.timeline, data.duration)) out.push({ name: 'Linha do tempo', draw: timelinePage, plain: true });
  out.push({ name: 'Você e o seu time', draw: youAndTeam, plain: true });
  out.push({ name: goldSources(data) ? 'Ouro e draft' : 'Draft', draw: goldAndDraft, plain: true });
  if (data.items.length) out.push({ name: 'Build', draw: buildPage, plain: true });
  return out;
}

/**
 * O que o relatório desta partida vai trazer, folha a folha. Vazio para partida que veio só da lista de histórico.
 * Uma leitura longa ainda pode render folhas de continuação, que só o relatório montado conhece (`Report.contents`).
 */
export const reportContents = (match: Match): string[] => (match.data ? [COVER, ...evidence(match.data).map((p) => p.name)] : []);

/** Quanto o relatório espera uma imagem. Passou disso, a folha sai sem ela: a rede ruim não segura o arquivo. */
const IMAGE_WAIT = 8000;
const image = (src: string | undefined) =>
  Promise.race([loadImage(src), new Promise<null>((resolve) => setTimeout(() => resolve(null), IMAGE_WAIT))]);

const toJpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('jpeg'))), 'image/jpeg', JPEG_QUALITY));

/**
 * Desenha o relatório da partida e devolve o PDF com as folhas.
 * `onPage` avisa a cada folha pronta, para a janela mostrar o andamento.
 */
export async function matchReport(input: ReportInput, onPage?: (done: number, total: number) => void): Promise<Report> {
  const { meta, match, catalog } = input;
  const data = match.data;
  if (!data) throw new Error('report: partida sem os prints de detalhe');
  const champ = match.champion ? meta.champions[match.champion] : null;
  const you = mine(data);
  const after = evidence(data);
  onPage?.(0, 1 + after.length);

  await Promise.all([
    document.fonts.load(`700 40px ${DISPLAY}`),
    document.fonts.load(`500 12px ${DISPLAY}`),
    document.fonts.load(`400 10px ${BODY}`),
    document.fonts.load(`600 10px ${BODY}`),
  ]).catch(() => undefined);

  const ids = [...new Set(data.players.map((p) => p.champion).filter((id): id is string => !!id && !!meta.champions[id]))];
  const view = buildView(meta, catalog, data.items, match.champion, you?.lane ?? match.lane);
  const items = [...new Set([...view.lines.filter((l) => l.slug && l.img).map((l) => l.slug!), ...view.missing.filter((id) => catalog?.[id]?.img)])];
  const [splash, logo, faceImgs, iconImgs] = await Promise.all([
    image(champ ? champSplash(champ) : undefined),
    image('./icons/logo.svg'),
    Promise.all(ids.map((id) => image(champIcon(meta, meta.champions[id])))),
    Promise.all(items.map((id) => image(assetIcon('items', id)))),
  ]);

  const title = matchTitle(champ, match.lane);
  const kit: Kit = {
    ...input,
    data,
    title,
    eyebrow: matchEyebrow(match),
    faces: new Map(ids.map((id, i) => [id, faceImgs[i]])),
    icons: new Map(items.map((id, i) => [id, iconImgs[i]])),
    splash,
    logo,
    made: new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }),
  };

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * SCALE);
  canvas.height = Math.round(H * SCALE);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  const pen = new Pen(ctx);
  const counter = { n: 0 };
  const pages: Blob[] = [];
  const parts: PdfPage[] = [];
  let sheets: Sheet[] = [];
  try {
    // O topo da capa é desenhado uma vez só para medir onde a leitura começa; cada folha é limpa antes do desenho de verdade
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    const flow = paginate(readingBlocks(pen, match, kit.withReport !== false), coverTop(pen, kit, { n: 0 }));
    sheets = [
      { name: COVER, plain: false, draw: (p, k, c) => { coverTop(p, k, c); place(p, flow[0]); } },
      ...flow.slice(1).map((placed): Sheet => ({ name: MORE, plain: true, draw: (p, _k, c) => { heading(p, c, 'Leitura · continuação', '', 84, true); place(p, placed); } })),
      ...after,
    ];
    onPage?.(0, sheets.length);
    for (const [i, sheet] of sheets.entries()) {
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.globalAlpha = 1;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, W, H);
      if (sheet.plain) header(pen, kit);
      sheet.draw(pen, kit, counter);
      if (i === sheets.length - 1) closing(pen, kit);
      footer(pen, kit, i + 1, sheets.length);
      const blob = await toJpeg(canvas);
      pages.push(blob);
      parts.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height });
      onPage?.(i + 1, sheets.length);
    }
  } finally {
    // Devolve a memória do canvas já: o Safari do iPad demora a soltar sozinho
    canvas.width = 0;
    canvas.height = 0;
  }

  const bytes = pdfFromJpegs(parts, { title: `WR Draft · ${title} · ${RESULT_PT[match.result]}`, created: new Date() });
  const day = match.playedAt ? `-${match.playedAt.slice(0, 10)}` : '';
  return {
    pdf: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
    name: `wr-draft-${slug(title) || 'partida'}${day}.pdf`,
    title,
    pages,
    contents: sheets.map((s) => s.name),
  };
}

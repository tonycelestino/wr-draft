import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { goldSources, toMatch, type MatchData, type MetaLite } from '../supabase/functions/matches/core';
import { chartFrame, phaseMarks, phases, series } from '../src/matches/insight';
import { A4, pdfFromJpegs } from '../src/matches/pdf';
import {
  diffText, goldGap, goldLead, killMarksNote, matchEyebrow, matchSub, matchTitle, phaseText, phaseTitle, phaseWhen, rivalName, youLead, youRows,
} from '../src/matches/phrases';
import { reportContents } from '../src/matches/report';
import type { Match } from '../src/matches/stats';
import { canvasSrc } from '../src/share';
import type { Meta } from '../src/types';

const meta = JSON.parse(readFileSync(new URL('./meta.fixture.json', import.meta.url), 'utf8')) as Meta;
const lite: MetaLite = { champions: Object.fromEntries(Object.values(meta.champions).map((c) => [c.id, { id: c.id, name: c.name }])) };

// Uma partida inventada, no formato curto que a leitura devolve
const LEAD = [0.3, 0.5, 0.6, 0.6, 0.4, 1.8, 3.2, 3.8, 5, 5.3, 4.5, 3.7, 1.9, 2.1, 2.9, 2.5, 1.7, 1.7, 1.8, 0.4];
const NAMES = ['Shen', 'Master Yi', 'Ahri', 'Jinx', 'Lux', 'Mordekaiser', 'Lee Sin', 'Ekko', 'Zzz', 'Teemo'];
const KDA = [[4, 3, 11], [11, 5, 9], [5, 6, 7], [3, 6, 5], [1, 5, 14], [6, 4, 8], [7, 5, 10], [8, 5, 6], [3, 5, 9], [1, 5, 15]];
const GOLD = [11800, 13900, 11200, 10900, 8100, 12600, 12900, 12400, 11700, 8600];
const FROM = [[1900, 5600, 300, 1700], [3600, 2400, 5200, 500], [2100, 5900, 200, 900], [1500, 6200, 100, 1100], [600, 900, 0, 400], [2300, 5700, 300, 2600], [2900, 2300, 4800, 1400], [3100, 5800, 200, 1900], [1600, 6400, 100, 2400], [500, 800, 0, 1200]];
const read = (): MatchData =>
  toMatch({
    sb: 0, result: 'loss', ak: 24, ek: 25, duration: '20:55', mode: 'RANKED',
    players: KDA.map(([k, d, a], i) => ({ c: NAMES[i], me: i === 0, k, d, a, g: GOLD[i], s: 100 + i, b: null, dmg: 6000 + i * 1500, dmgp: 20, tk: 9000, hl: 0, hlp: 0, tf: i === 0 ? 63 : 50, gp: 20, gf: FROM[i] })),
    items: [{ n: 'Heartsteel', c: 2800 }, { n: 'Sunfire Aegis', c: 2900 }],
    tl: { ag: 58983, eg: 60600, lead: LEAD, ak: ['0:53', '6:30'], ek: ['2:53'], ao: ['6:30', '8:15'], eo: ['12:55', '16:40', '20:40'] },
  }, lite)!;
const entry = (data: MatchData | null, over: Partial<Match> = {}): Match => ({
  id: 'm1', fingerprint: 'f1', source: 'detail', playedAt: '2026-12-30T21:14:00', result: 'loss', lane: 'top', champion: 'Shen',
  kills: 4, deaths: 3, assists: 11, gold: 11800, badge: null, data, analysis: null, reading: null, report: null, createdAt: '2026-12-31T00:00:00Z', ...over,
});

const text = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join('');

describe('arquivo PDF de páginas-imagem', () => {
  // Não precisam ser JPEGs de verdade: o arquivo leva os bytes como chegam
  const one = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
  const two = Uint8Array.from([0xff, 0xd8, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0xff, 0xd9]);
  const info = { title: 'WR Draft · Shen no Barão · Derrota', created: new Date(Date.UTC(2027, 0, 1, 2, 1, 22)) };
  const file = pdfFromJpegs([{ jpeg: one, width: 1488, height: 2105 }, { jpeg: two, width: 1488, height: 2105 }], info);
  const body = text(file);

  it('abre e fecha como um PDF, com uma folha A4 por imagem', () => {
    expect(body.startsWith('%PDF-1.4\n')).toBe(true);
    expect(body.endsWith('%%EOF\n')).toBe(true);
    expect(body).toContain('/Type /Pages /Count 2 /Kids [4 0 R 7 0 R]');
    expect(body.match(/\/Type \/Page /g)).toHaveLength(2);
    expect(body.match(/\/MediaBox \[0 0 595\.28 841\.89\]/g)).toHaveLength(2);
    expect([A4.w, A4.h]).toEqual([595.28, 841.89]);
    expect(body).toContain('q 595.28 0 0 841.89 0 0 cm /Im0 Do Q');
  });

  it('leva cada imagem inteira, com o tamanho declarado', () => {
    const at = body.indexOf(`/Width 1488 /Height 2105 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${one.length} >>\nstream\n`);
    expect(at).toBeGreaterThan(0);
    const start = body.indexOf('stream\n', at) + 7;
    expect(Array.from(file.slice(start, start + one.length))).toEqual(Array.from(one));
    expect(body.slice(start + one.length, start + one.length + 11)).toBe('\nendstream\n');
    const second = body.indexOf(`/Length ${two.length} >>\nstream\n`) + `/Length ${two.length} >>\nstream\n`.length;
    expect(Array.from(file.slice(second, second + two.length))).toEqual(Array.from(two));
  });

  it('a tabela do fim aponta o começo de cada objeto', () => {
    const xref = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(body)![1]);
    expect(body.slice(xref, xref + 5)).toBe('xref\n');
    const lines = body.slice(xref).split('\n');
    expect(lines[1]).toBe('0 10');
    expect(lines[2]).toBe('0000000000 65535 f ');
    for (let id = 1; id < 10; id++) {
      const line = lines[2 + id];
      expect(line).toMatch(/^\d{10} 00000 n $/);
      const offset = Number(line.slice(0, 10));
      expect(body.slice(offset, offset + `${id} 0 obj\n`.length)).toBe(`${id} 0 obj\n`);
    }
    expect(body).toContain('trailer\n<< /Size 10 /Root 1 0 R /Info 3 0 R >>');
  });

  it('escreve o título com acento e a data de criação', () => {
    const hex = /\/Title <([0-9A-F]+)>/.exec(body)![1];
    expect(hex.startsWith('FEFF')).toBe(true);
    const title = hex.slice(4).match(/.{4}/g)!.map((h) => String.fromCharCode(parseInt(h, 16))).join('');
    expect(title).toBe(info.title);
    expect(body).toContain('/CreationDate (D:20270101020122Z)');
    expect(body).toContain('/Lang (pt-BR)');
  });

  it('não monta arquivo sem páginas', () => {
    expect(() => pdfFromJpegs([], info)).toThrow();
  });
});

describe('frases que a página e o relatório dividem', () => {
  const data = read();

  it('topo: título, linha de cima e linha de baixo', () => {
    expect(matchTitle(meta.champions.Shen, 'top')).toBe('Shen no Barão');
    expect(matchTitle(meta.champions.Shen, null)).toBe('Shen');
    expect(matchTitle(null, 'top')).toBe('Partida');
    expect(matchEyebrow(entry(data))).toBe('Derrota · Ranqueada · 20:55');
    expect(matchEyebrow(entry(null, { result: 'win' }))).toBe('Vitória');
    expect(matchSub(entry(data))).toBe('4 / 3 / 11 · 11.800 de ouro · 30 de dez. · 21:14');
    expect(matchSub(entry(data, { badge: 'mvp' }))).toContain(' · MVP · ');
  });

  it('linha do tempo: cada trecho com o que mudou e o que o gráfico marca', () => {
    const tl = data.timeline!;
    const list = phases(tl, data.duration, 'loss');
    expect(phaseWhen(list[0], false)).toBe('de 0:00 a 5:00');
    expect(phaseWhen(list.at(-1)!, true)).toBe('de 19:00 ao fim');
    expect(phaseTitle(list[1])).toBe('De +0,4 para +5,3 mil de vantagem');
    expect(phaseTitle(list[0])).toBe('Entre 0 e +0,6 mil de vantagem');
    expect(phaseText(phaseMarks(list[0], tl, false), false, data.duration, 'loss'))
      .toBe('No gráfico, 1 marca de abate do seu time e 1 do inimigo. Nenhum objetivo neste trecho.');
    expect(phaseText(phaseMarks(list[1], tl, false), false, data.duration, 'loss'))
      .toBe('No gráfico, 1 marca de abate do seu time e nenhuma do inimigo. Objetivos: seu time aos 6:30 e 8:15.');
    expect(phaseText(phaseMarks(list.at(-1)!, tl, true), true, data.duration, 'loss'))
      .toBe('Nenhuma marca de abate neste trecho. Objetivos: inimigo aos 20:40. A partida terminou aos 20:55, em derrota.');
    expect(killMarksNote(tl, data)).toBe('O gráfico traz 2 e 1 marcas de abate; o placar, 24 e 25 abates. As marcas não contam cada abate. ');
    expect(killMarksNote({ ...tl, allyKills: Array(24).fill(1), enemyKills: Array(25).fill(1) }, data)).toBe('');
  });

  it('você contra a sua rota', () => {
    expect(rivalName(meta, data)).toBe('Mordekaiser');
    expect(youLead(meta, data)).toBe('Você contra Mordekaiser, quem jogou do outro lado da sua rota. Você ficou com 20% do ouro e fez 20% do dano do seu time.');
    const rows = youRows(data);
    expect(rows.map((r) => r.label)).toEqual(['KDA', 'Ouro total', 'Ouro de tropas', 'Ouro de torres', 'Dano causado', 'Dano recebido', 'Cura e escudos', 'Participação em lutas']);
    expect(rows[0]).toMatchObject({ a: '4 / 3 / 11', b: '6 / 4 / 8', diff: null });
    expect(rows[1]).toMatchObject({ a: '11.800', b: '12.600', diff: -800 });
    expect(youLead(meta, { ...data, players: data.players.map((p) => ({ ...p, me: false })) })).toBe('A leitura não marcou qual dos dez jogadores é você nesta partida.');
    expect([diffText(1234), diffText(-800), diffText(0), diffText(-10, ' pontos')]).toEqual(['+1.234', '−800', '0', '−10 pontos']);
  });

  it('ouro: a fonte com a maior diferença', () => {
    const sources = goldSources(data)!;
    expect(goldGap(sources)).toEqual({ key: 'turrets', label: 'Torres', diff: -4900 });
    expect(goldLead(sources)).toBe('De onde veio o ouro de cada time. A maior diferença está em torres: 4.900 a mais para o inimigo.');
  });
});

describe('folhas do relatório', () => {
  const data = read();

  it('a partida com os cinco prints rende cinco folhas', () => {
    expect(reportContents(entry(data))).toEqual(['Resumo e leitura', 'Linha do tempo', 'Você e o seu time', 'Ouro e draft', 'Build']);
  });

  it('sem um print, a folha dele não entra e a numeração acompanha', () => {
    expect(reportContents(entry({ ...data, timeline: null }))).toEqual(['Resumo e leitura', 'Você e o seu time', 'Ouro e draft', 'Build']);
    expect(reportContents(entry({ ...data, items: [] }))).toEqual(['Resumo e leitura', 'Linha do tempo', 'Você e o seu time', 'Ouro e draft']);
    expect(reportContents(entry({ ...data, players: data.players.map((p) => ({ ...p, from: null })) }))).toEqual(['Resumo e leitura', 'Linha do tempo', 'Você e o seu time', 'Draft', 'Build']);
  });

  it('partida que veio só da lista não tem relatório', () => {
    expect(reportContents(entry(null, { source: 'list' }))).toEqual([]);
  });

  it('o gráfico tem a mesma moldura na página e no relatório', () => {
    const curve = series(data.timeline!, data.duration)!;
    const frame = chartFrame(curve, data.duration);
    expect(frame.finish).toBeCloseTo(1255 / 60, 5);
    expect(frame.top).toBeGreaterThan(5.3);
    expect(frame.bottom).toBeLessThan(-1.6);
    expect(frame.ticks).toEqual([5, 10, 15]);
    expect(frame.tags).toHaveLength(2);
  });
});

describe('imagem de outro domínio no canvas', () => {
  it('pede com uma marca no endereço, para não receber a cópia sem CORS que o cache do app guarda', () => {
    expect(canvasSrc('https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/Shen.png')).toBe('https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/Shen.png?cors=1');
    expect(canvasSrc('https://exemplo.test/a.png?v=2')).toBe('https://exemplo.test/a.png?v=2&cors=1');
  });

  it('deixa como estão os endereços do próprio app', () => {
    expect(canvasSrc('./icons/logo.svg')).toBe('./icons/logo.svg');
    expect(canvasSrc('./data/img/items/heartsteel.webp')).toBe('./data/img/items/heartsteel.webp');
  });
});

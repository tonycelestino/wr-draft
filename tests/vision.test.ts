import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { checks, type MatchData } from '../supabase/functions/matches/core';
import { readFaces, readGraph, toTimeline, type Atlas, type Pixels } from '../src/matches/vision';

// Recortes de prints reais de uma partida, num iPad: só os retratos e o gráfico, sem nenhum apelido.
async function pixels(input: string | Buffer, width?: number): Promise<Pixels> {
  const { data, info } = await sharp(input).resize(width).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
}
const print = (name: string, width?: number) => pixels(`tests/prints/${name}.jpg`, width);
const TEN = ['Sett', 'Shen', 'Ekko', 'Vayne', 'Lulu', 'Poppy', 'Amumu', 'Irelia', 'Jinx', 'Rell'];
const GOLD = [12133, 10151, 13421, 14220, 9751, 11188, 7979, 11136, 11274, 7198];
const match = (change: Partial<MatchData> = {}) =>
  ({ v: 1, result: 'win', allyKills: 30, enemyKills: 15, duration: 926, mode: 'RANKED', items: [], timeline: null, screens: ['scoreboard'], players: GOLD.map((gold, i) => ({ team: i < 5 ? 'ally' : 'enemy', gold, kills: 0 })), ...change }) as MatchData;

let atlas: Atlas;
let graph: Pixels;
beforeAll(async () => {
  const file = JSON.parse(readFileSync('public/data/img/portraits.json', 'utf8'));
  atlas = { ...file, pixels: await pixels(Buffer.from(file.image.split(',')[1], 'base64')) };
  graph = await print('graph');
});

describe('retratos', () => {
  it('a folha tem um retrato para cada id, todos do meta', () => {
    const meta = JSON.parse(readFileSync('public/data/meta.json', 'utf8'));
    expect(atlas.pixels.height).toBe(Math.ceil(atlas.ids.length / atlas.cols) * atlas.size);
    expect(atlas.ids.filter((id) => !meta.champions[id])).toEqual([]);
  });
  it('reconhece os dez campeões na tela Item (coloridos) e no placar (em preto e branco)', async () => {
    expect(readFaces(await print('item'), atlas)?.ids).toEqual(TEN);
    expect(readFaces(await print('scoreboard'), atlas)?.ids).toEqual(TEN);
  });
  it('campeão sem retrato na folha volta em branco, não com um palpite', async () => {
    const less = { ...atlas, ids: atlas.ids.map((id) => id) };
    const i = less.ids.indexOf('Irelia');
    // Cobre o retrato da Irelia com o da vizinha
    const data = Uint8ClampedArray.from(atlas.pixels.data);
    const at = (k: number, x: number, y: number) => ((Math.floor(k / atlas.cols) * atlas.size + y) * atlas.pixels.width + (k % atlas.cols) * atlas.size + x) * 4;
    for (let y = 0; y < atlas.size; y++) for (let x = 0; x < atlas.size; x++) for (let c = 0; c < 3; c++) data[at(i, x, y) + c] = data[at(i + 1, x, y) + c];
    less.pixels = { ...atlas.pixels, data };
    expect(readFaces(await print('item'), less)?.ids).toEqual(TEN.map((id) => (id === 'Irelia' ? null : id)));
  });
  it('outra tela e outro formato de aparelho ficam para a IA', async () => {
    expect(readFaces(graph, atlas)).toBeNull();
    const item = await print('item');
    expect(readFaces({ ...item, height: 560 }, atlas)).toBeNull();
  });
});

describe('gráfico de ouro', () => {
  it('lê a curva, a duração e os marcadores', () => {
    const g = readGraph(graph)!;
    expect(g.points).toHaveLength(17);
    expect(Math.abs(g.seconds - 926)).toBeLessThan(5);
    expect(g.points.at(-1)!.lead).toBeCloseTo(9.9, 0);
    expect([g.allyKills, g.enemyKills, g.allyObjectives, g.enemyObjectives].map((l) => l.length)).toEqual([14, 5, 4, 1]);
  });
  it('dá a vantagem no fim de cada minuto e passa na conferência', () => {
    const timeline = toTimeline(readGraph(graph)!, match())!;
    const real = [0, -0.2, 0, -0.2, -0.1, 1, 2.5, 3.4, 5.1, 6.2, 5.9, 4.4, 4.2, 5.2, 8.1];
    expect(timeline.lead).toHaveLength(15);
    timeline.lead.forEach((v, i) => expect(Math.abs(v - real[i])).toBeLessThan(0.25));
    expect(timeline).toMatchObject({ allyGold: 59676, enemyGold: 48775 });
    expect(checks(match({ timeline })).filter((w) => /gráfico/.test(w))).toEqual([]);
  });
  it('time atrás vira vantagem negativa', () => {
    // Espelha só a área do gráfico: as etiquetas são iguais para cima e para baixo do zero
    const data = Uint8ClampedArray.from(graph.data);
    const zero = 432;
    for (let y = zero - 170; y <= zero + 170; y++) {
      for (let x = 78; x < 1126; x++) for (let c = 0; c < 3; c++) data[(y * graph.width + x) * 4 + c] = graph.data[((2 * zero - y) * graph.width + x) * 4 + c];
    }
    const g = readGraph({ ...graph, data })!;
    expect(g.points.at(-1)!.lead).toBeCloseTo(-9.9, 0);
    // E aí o ouro do placar, que diz o contrário, não combina
    expect(toTimeline(g, match())).toBeNull();
  });
  it('recusa gráfico de outra partida e tela que não é gráfico', async () => {
    const g = readGraph(graph)!;
    expect(toTimeline(g, match({ duration: 1255 }))).toBeNull();
    expect(toTimeline(g, match({ duration: null }))).toBeNull();
    expect(readGraph(await print('item'))).toBeNull();
    expect(readGraph(await print('scoreboard'))).toBeNull();
  });
  it('recusa quando falta um ponto da curva ou uma etiqueta da escala', () => {
    const without = (x0: number, y0: number, x1: number, y1: number) => {
      const data = Uint8ClampedArray.from(graph.data);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.fill(20, (y * graph.width + x) * 4, (y * graph.width + x) * 4 + 3);
      return { ...graph, data };
    };
    expect(readGraph(without(775, 312, 800, 337))).toBeNull();
    expect(readGraph(without(20, 375, 72, 397))).toBeNull();
  });
  it('a conferência avisa quando a curva para antes do fim ou termina longe do ouro final', () => {
    const t = toTimeline(readGraph(graph)!, match())!;
    const warn = (lead: number[]) => checks(match({ timeline: { ...t, lead } })).filter((w) => /gráfico/.test(w));
    expect(warn(t.lead.slice(0, 14))).toEqual(['O gráfico de ouro foi lido com 14 minutos, mas a partida durou 15:26.']);
    expect(warn(t.lead.map((v) => -v))).toEqual(['O fim do gráfico de ouro não combina com o ouro final dos times.']);
    expect(warn([])).toEqual([]);
  });
});

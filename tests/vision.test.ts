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
  it('diz qual objetivo é cada marca pelo desenho do ícone, e deixa sem tipo o que não reconhece', async () => {
    // Conferido no print: uma torre e um arauto meio coberto (sem tipo), depois dragão e barão; do inimigo, uma marca coberta
    const g = readGraph(graph)!;
    expect(g.allyObjectiveKinds).toEqual([null, null, 'dragon', 'baron']);
    expect(g.enemyObjectiveKinds).toEqual([null]);
    const t = toTimeline(g, match())!;
    expect(t.allyObjectiveKinds).toEqual(g.allyObjectiveKinds);
    expect(t.allyObjectiveKinds).toHaveLength(t.allyObjectives.length);
    // A partida longa: arauto, dragão, barão, dragão e um ícone que não é nenhum dos três; do inimigo, dragão e barão
    for (const width of [1200, 1600, 2388]) {
      const long = readGraph(await print('graph-long', width))!;
      expect(long.allyObjectiveKinds, String(width)).toEqual(['herald', 'dragon', 'baron', 'dragon', null]);
      expect(long.enemyObjectiveKinds, String(width)).toEqual(['dragon', 'baron']);
    }
  });
  it('lê o print inteiro de uma derrota, em que o último trecho da curva passa de um passo', async () => {
    // 16:44, o seu time atrás do começo ao fim. Na legenda do print: dragão, arauto, barão
    const g = readGraph(await print('graph-loss'))!;
    expect(g.points).toHaveLength(18);
    expect(Math.abs(g.seconds / 1004 - 1)).toBeLessThan(0.02);
    expect(g.points.at(-1)!.lead).toBeLessThan(-10);
    expect(g.allyObjectiveKinds).toEqual(['dragon', 'herald', 'dragon']);
    expect(g.enemyObjectiveKinds).toEqual(['baron', 'dragon']);
    const at = (x: number) => Math.round((x * 1004) / 60);
    expect(g.allyObjectives.map(at)).toEqual([7, 8, 12]);
    expect(g.enemyObjectives.map(at)).toEqual([13, 16]);
  });
  it('lê a partida longa em qualquer redução, com os pontos já apagados', async () => {

    // 24:24 e 26 pontos: antes, um só ponto apagado derrubava a leitura
    const file = 'tests/prints/graph-long.jpg';
    // A altura de cada ponto, medida à mão no print
    const real = [0, -0.1, 0, 0.7, 0.6, 0.5, 1.1, 1.3, 2.2, 4.2, 3.3, 4.7, 4.6, 6.4, 7.5, 8, 7.9, 6.3, 3.7, 3.9, 4.9, 4.1, 5, 6.2, 7.1, 9.4];
    const gold = [20852, 13450, 16675, 21566, 16437, 17109, 12951, 16750, 17428, 14358];
    const long = match({ duration: 1464, players: gold.map((g, i) => ({ team: i < 5 ? 'ally' : 'enemy', gold: g, kills: 0 })) as MatchData['players'] });
    for (const width of [1400, 1500, 1600]) {
      for (const quality of [95, 75]) {
        const g = readGraph(await pixels(await sharp(file).resize(width).jpeg({ quality }).toBuffer()))!;
        expect(g.points, `${width}/${quality}`).toHaveLength(26);
        const timeline = toTimeline(g, long)!;
        expect(timeline.lead).toHaveLength(24);
        g.points.forEach((p, i) => expect(Math.abs(p.lead - real[i]), `ponto ${i}`).toBeLessThan(0.15));
        // Contados no print: 19 espadas azuis e 3 vermelhas, 5 objetivos aliados e 2 inimigos
        expect([timeline.allyKills, timeline.enemyKills, timeline.allyObjectives, timeline.enemyObjectives].map((l) => l.length)).toEqual([19, 3, 5, 2]);
      }
    }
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

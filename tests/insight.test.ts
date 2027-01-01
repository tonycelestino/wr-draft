import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { toMatch, type MatchData, type MetaLite, type Timeline } from '../supabase/functions/matches/core';
import {
  atLane, buildView, draftView, findItem, focusPhase, hasKinds, headlines, kindCount, lanePairs, lastObjectives, leadEnds, objectives, PHASE_PT, phaseMarks, phases, series, signed, teamSum, topDamage, topSources,
  type Catalog,
} from '../src/matches/insight';
import type { Meta } from '../src/types';

const meta = JSON.parse(readFileSync(new URL('./meta.fixture.json', import.meta.url), 'utf8')) as Meta;

// A vantagem de ouro de uma partida de verdade (derrota aos 20:55), só os números do gráfico
const LEAD = [0.3, 0.5, 0.6, 0.6, 0.4, 1.8, 3.2, 3.8, 5, 5.3, 4.5, 3.7, 1.9, 2.1, 2.9, 2.5, 1.7, 1.7, 1.8, 0.4];
const tl = (over: Partial<Timeline> = {}): Timeline => ({
  allyGold: 58983, enemyGold: 60600, lead: LEAD,
  allyKills: [53, 132, 227, 321, 390, 457, 480, 520, 553, 585, 628, 838, 885, 1071, 1110],
  enemyKills: [173, 623, 710, 760, 880, 905, 925, 1120, 1200, 1220],
  allyObjectives: [390, 495, 585, 700],
  enemyObjectives: [775, 1000, 1020, 1190, 1240],
  ...over,
});
const names = (lead: number[], duration: number | null, result: 'win' | 'loss') =>
  phases(tl({ lead }), duration, result).map((p) => `${PHASE_PT[p.kind]} ${p.from}-${Number(p.to.toFixed(2))}`);

describe('objetivos com tipo', () => {
  const named = tl({ allyObjectiveKinds: ['dragon', 'herald', null, 'dragon'], enemyObjectiveKinds: ['baron', 'dragon', 'dragon', 'baron', null] });
  it('junta os dois times em ordem de tempo, cada marca com o seu tipo', () => {
    expect(objectives(named).slice(0, 5)).toEqual([
      { s: 390, side: 'ally', kind: 'dragon' }, { s: 495, side: 'ally', kind: 'herald' }, { s: 585, side: 'ally', kind: null },
      { s: 700, side: 'ally', kind: 'dragon' }, { s: 775, side: 'enemy', kind: 'baron' },
    ]);
    expect(hasKinds(named)).toBe(true);
  });
  it('partida antiga, sem o tipo guardado, segue só com horário e time', () => {
    expect(objectives(tl()).every((o) => o.kind === null)).toBe(true);
    expect(hasKinds(tl())).toBe(false);
    expect(hasKinds(null)).toBe(false);
    // Lista de tipos que não bate com a dos horários é ignorada
    expect(hasKinds(tl({ allyObjectiveKinds: ['dragon'] }))).toBe(false);
  });
  it('conta por tipo, na ordem dragão, arauto, barão', () => {
    expect(kindCount(['dragon', 'baron', 'dragon', null, 'herald'])).toBe('2 dragões, 1 arauto e 1 barão');
    expect(kindCount(['baron', 'baron'])).toBe('2 barões');
    expect(kindCount([null])).toBe('');
  });
  it('cada trecho leva o tipo dos objetivos que caem nele', () => {
    const list = phases(named, 1255, 'loss');
    const marks = list.map((p, i) => phaseMarks(p, named, i === list.length - 1));
    expect(marks[2]).toMatchObject({ allyObjectives: [700], allyKinds: ['dragon'], enemyObjectives: [775], enemyKinds: ['baron'] });
    expect(marks[4]).toMatchObject({ enemyObjectives: [1190, 1240], enemyKinds: ['baron', null] });
  });
});

describe('linha do tempo em trechos', () => {
  it('corta a partida onde a vantagem muda de rumo e dá nome a cada trecho', () => {
    expect(names(LEAD, 1255, 'loss')).toEqual(['Rotas 0-5', 'Construção 5-10', 'Queda 10-13', 'Disputa 13-19', 'Virada 19-20.92']);
    const list = phases(tl(), 1255, 'loss');
    expect(list[1]).toMatchObject({ start: 0.4, end: 5.3, trend: 'up' });
    expect(list[2]).toMatchObject({ start: 5.3, end: 1.9, low: 1.9, high: 5.3, trend: 'down' });
    expect(list[3]).toMatchObject({ low: 1.7, high: 2.9, trend: 'flat' });
    // O último ponto é o fim da partida, com o ouro final dos dois times: a vantagem trocou de lado
    expect(list[4]).toMatchObject({ start: 1.8, end: -1.6, trend: 'down' });
  });

  it('sem o ouro final, perder estando na frente ainda é virada; ganhar cedendo ouro é só queda', () => {
    const open = (result: 'win' | 'loss') => phases(tl({ allyGold: 0, enemyGold: 0 }), 1255, result).at(-1)!;
    expect(open('loss')).toMatchObject({ kind: 'turn', from: 19, end: 0.4 });
    expect(open('win')).toMatchObject({ kind: 'drop', from: 19, end: 0.4 });
    expect(open('loss').to).toBeCloseTo(20.92, 2);
  });

  it('a curva ganha o ponto final só quando a partida passou do último minuto cheio e o total faz sentido', () => {
    expect(series(tl(), 1255)).toMatchObject({ t: [0, ...LEAD.map((_, i) => i + 1), 1255 / 60], v: [0, ...LEAD, -1.6] });
    expect(series(tl(), 1200)!.t).toHaveLength(21);
    expect(series(tl(), null)!.v.at(-1)).toBe(0.4);
    // Um total lido errado daria um salto que o jogo não dá em menos de um minuto
    expect(series(tl({ enemyGold: 70600 }), 1255)!.v.at(-1)).toBe(0.4);
    expect(series(null, 1255)).toBeNull();
  });

  it('partida perdida do começo ao fim: desvantagem, e o fim já decidido não é disputa', () => {
    const lead = [-0.2, -0.9, -1.9, -2.4, -2.1, -2.5, -2.8, -2.9, -3.2, -3, -2.8, -3.2, -4.9, -8.6, -10.9, -11.5];
    expect(names(lead, 1004, 'loss')).toEqual(['Rotas 0-5', 'Disputa 5-12', 'Desvantagem 12-15', 'Sob pressão 15-16.73']);
    expect(phases(tl({ lead, allyGold: 48000, enemyGold: 60462 }), 1004, 'loss').at(-1)).toMatchObject({ kind: 'pressure', end: -12.5 });
  });

  it('a vantagem que troca de lado é virada; sair de trás sem passar da linha é reação', () => {
    const turn = [0.2, 0.5, 1, 1.4, 1.8, 2.4, 3, 3.2, 2.1, 0.4, -1.6, -3.1, -3.4, -3.6];
    // Do minuto 5 ao 8 a vantagem subiu menos do que conta como subida: o time segurou a frente
    expect(names(turn, 840, 'loss')).toEqual(['Rotas 0-5', 'Controle 5-8', 'Virada 8-12', 'Sob pressão 12-14']);
    const back = [-0.5, -1, -1.8, -2.6, -3, -3.4, -3.5, -3.4, -2.6, -1.8, -1, -0.3];
    expect(names(back, 720, 'loss')).toEqual(['Rotas 0-5', 'Sob pressão 5-8', 'Reação 8-12']);
    // Ganhar saindo de trás no último trecho também é virada
    expect(names(back, 720, 'win').at(-1)).toBe('Virada 8-12');
  });

  it('partida curta não tem o trecho das rotas; sem gráfico não há trechos', () => {
    expect(names([0.9, 1.8, 2.7, 3.6, 4.5, 5.4], 380, 'win')).toEqual(['Construção 0-6.33']);
    expect(phases(null, 600, 'win')).toEqual([]);
    expect(phases(tl({ lead: [] }), 600, 'win')).toEqual([]);
  });

  it('nunca passa de seis trechos, por mais que a vantagem oscile', () => {
    const zigzag = Array.from({ length: 30 }, (_, i) => (i % 4 < 2 ? 3 : -3) + i * 0.01);
    const list = phases(tl({ lead: zigzag }), 1800, 'win');
    expect(list.length).toBeLessThanOrEqual(6);
    expect(list[0].from).toBe(0);
    expect(list.at(-1)!.to).toBe(30);
    // Os trechos se encostam, sem buraco nem sobra
    list.slice(1).forEach((p, i) => expect(p.from).toBe(list[i].to));
  });

  it('abre na virada quando houve; sem ela, na maior queda de uma derrota e na maior subida de uma vitória', () => {
    const list = phases(tl(), 1255, 'loss');
    expect(PHASE_PT[list[focusPhase(list, 'loss')].kind]).toBe('Virada');
    expect(PHASE_PT[list[focusPhase(list, 'win')].kind]).toBe('Construção');
    const noTurn = phases(tl({ lead: LEAD.slice(0, 19), allyGold: 0, enemyGold: 0 }), 1140, 'loss');
    expect(noTurn.map((p) => PHASE_PT[p.kind])).toEqual(['Rotas', 'Construção', 'Queda', 'Disputa']);
    expect(focusPhase(noTurn, 'loss')).toBe(2);
    // Sem subida nem queda que conte, abre no trecho mais longo depois das rotas
    const still = phases(tl({ lead: [0.1, 0.2, 0.1, 0.3, 0.2, 0.4, 0.3, 0.2, 0.4, 0.3], allyGold: 0, enemyGold: 0 }), 600, 'win');
    expect(focusPhase(still, 'win')).toBe(1);
    expect(focusPhase([], 'win')).toBe(-1);
  });

  it('conta as marcas do gráfico dentro de cada trecho, sem perder nem repetir nenhuma', () => {
    const list = phases(tl(), 1255, 'loss');
    const marks = list.map((p, i) => phaseMarks(p, tl(), i === list.length - 1));
    expect(marks[2]).toMatchObject({ allyKills: 1, enemyKills: 3, allyObjectives: [700], enemyObjectives: [775], allyKinds: [null], enemyKinds: [null] });
    expect(marks[4]).toMatchObject({ allyKills: 0, enemyKills: 2, enemyObjectives: [1190, 1240] });
    expect(marks.reduce((s, m) => s + m.allyKills, 0)).toBe(15);
    expect(marks.reduce((s, m) => s + m.enemyKills, 0)).toBe(10);
    expect(marks.flatMap((m) => m.enemyObjectives)).toEqual([775, 1000, 1020, 1190, 1240]);
  });

  it('pico, fundo e últimos objetivos', () => {
    expect(leadEnds(tl(), 1255)).toEqual({ best: 5.3, bestAt: 10, worst: -1.6, worstAt: 21, last: -1.6 });
    expect(leadEnds(tl(), null)).toEqual({ best: 5.3, bestAt: 10, worst: 0.3, worstAt: 1, last: 0.4 });
    expect(lastObjectives(tl())).toEqual({ side: 'enemy', count: 5 });
    expect(lastObjectives(tl({ allyObjectives: [], enemyObjectives: [] }))).toBeNull();
    expect([signed(5.3), signed(-2.15), signed(0)]).toEqual(['+5,3', '−2,2', '0']);
  });
});

// Uma partida inventada, no formato curto que a leitura devolve
const lite: MetaLite = { champions: Object.fromEntries(Object.values(meta.champions).map((c) => [c.id, { id: c.id, name: c.name }])) };
const NAMES = ['Shen', 'Master Yi', 'Ahri', 'Jinx', 'Lux', 'Mordekaiser', 'Lee Sin', 'Ekko', 'Zzz', 'Teemo'];
const KDA = [[4, 3, 11], [11, 5, 9], [5, 6, 7], [3, 6, 5], [1, 5, 14], [6, 4, 8], [7, 5, 10], [8, 5, 6], [3, 5, 9], [1, 5, 15]];
const GOLD = [11800, 13900, 11200, 10900, 8100, 12600, 12900, 12400, 11700, 8600];
const FROM = [[1900, 5600, 300, 1700], [3600, 2400, 5200, 500], [2100, 5900, 200, 900], [1500, 6200, 100, 1100], [600, 900, 0, 400], [2300, 5700, 300, 2600], [2900, 2300, 4800, 1400], [3100, 5800, 200, 1900], [1600, 6400, 100, 2400], [500, 800, 0, 1200]];
const match = (over: Record<string, unknown> = {}): MatchData =>
  toMatch({
    sb: 0, result: 'loss', ak: 24, ek: 25, duration: '20:55', mode: 'RANKED',
    players: KDA.map(([k, d, a], i) => ({ c: NAMES[i], me: i === 0, k, d, a, g: GOLD[i], s: 100 + i, b: null, dmg: 6000 + i * 1500, dmgp: 20, tk: 9000, hl: 0, hlp: 0, tf: i === 0 ? 63 : 50, gp: 20, gf: FROM[i] })),
    items: [{ n: 'Heartsteel', c: 2800 }, { n: 'Sunfire Aegis', c: 2900 }, { n: 'Chainlaced Crushers', c: 2200 }, { n: 'Kindlegem', c: 1000 }, { n: 'Cloth Armor', c: 500 }, { n: 'Item Inventado', c: 300 }],
    tl: { ag: 58983, eg: 60600, lead: LEAD, ak: ['0:53', '6:30'], ek: ['2:53'], ao: ['6:30', '8:15'], eo: ['12:55', '16:40', '20:40'] },
    ...over,
  }, lite)!;

describe('rotas, ouro e números do topo', () => {
  it('põe os dez jogadores em cinco rotas, com a diferença de ouro de cada uma', () => {
    const pairs = lanePairs(match());
    expect(pairs.map((p) => p.lane)).toEqual(['top', 'jungle', 'mid', 'adc', 'support']);
    expect(pairs[0]).toMatchObject({ allyIndex: 0, enemyIndex: 5, goldDiff: -800 });
    expect(pairs[1].goldDiff).toBe(1000);
    expect(pairs[0].ally?.me).toBe(true);
  });

  it('soma os times e acha quem mais fez dano e quem mais ganhou com cada fonte', () => {
    const m = match();
    expect(teamSum(m, 'ally')).toEqual({ kills: 24, deaths: 25, assists: 46, gold: 55900, damage: 45000 });
    expect(topDamage(m, 'enemy')?.player.champion).toBe('Teemo');
    expect(Math.round(topDamage(m, 'ally')!.share)).toBe(27);
    const top = topSources(m)!;
    expect([top.turrets.ally.champion, top.turrets.enemy.champion]).toEqual(['Shen', 'Mordekaiser']);
    expect(top.monsters.ally.champion).toBe('MasterYi');
    expect(topSources(match({ players: KDA.map(([k, d, a], i) => ({ c: NAMES[i], me: i === 0, k, d, a, g: GOLD[i] })) }))).toBeNull();
  });

  it('monta até quatro números para o topo, cada um com o seu contexto', () => {
    expect(headlines(match())).toEqual([
      { label: 'Abates', value: '24 a 25', pair: ['24', '25'], note: 'você esteve em 63% das lutas' },
      { label: 'Ouro no fim', value: '−1,6 mil', tone: 'bad', note: 'pico de +5,3 mil aos 10 min' },
      { label: 'Objetivos', value: '2 a 3', pair: ['2', '3'], note: 'os 3 últimos foram do inimigo' },
      { label: 'Ouro de torres', value: '4.600 a 9.500', pair: ['4.600', '9.500'], note: '4.900 a mais para o inimigo' },
    ]);
    // Sem gráfico e sem a tela de ouro, sobra o placar e o ouro contra a rota
    const bare = headlines(match({ tl: null, players: KDA.map(([k, d, a], i) => ({ c: NAMES[i], me: i === 0, k, d, a, g: GOLD[i] })) }));
    expect(bare).toEqual([
      { label: 'Abates', value: '24 a 25', pair: ['24', '25'], note: 'você participou de 63%' },
      { label: 'Seu ouro', value: '11.800', note: '800 a menos que a sua rota' },
    ]);
  });
});

describe('draft contra o Meta', () => {
  it('traz a taxa de vitória e o tier de cada campeão na rota em que jogou', () => {
    const view = draftView(meta, 'diamond', match());
    const top = view.lines[0];
    expect(top.me).toBe(true);
    expect(top.ally.champion?.id).toBe('Shen');
    expect(top.ally.wr).toBe(meta.champions.Shen.stats.top!.diamond!.wr);
    expect(top.ally.tier).toBe('S');
    // Campeão não reconhecido e campeão fora da rota ficam sem número, e a média só conta quem tem
    const adc = view.lines[3];
    expect(adc.enemy).toEqual({ champion: null, wr: null, tier: null });
    expect(view.enemyKnown).toBe(view.lines.filter((l) => l.enemy.wr !== null).length);
    expect(view.allyWr).toBeCloseTo(view.lines.map((l) => l.ally.wr).filter((v): v is number => v !== null).reduce((s, v) => s + v, 0) / view.allyKnown, 6);
  });

  it('lista só as relações que o Meta registra para as rotas jogadas', () => {
    const view = draftView(meta, 'diamond', match());
    for (const l of view.links) expect(['synergy', 'edge', 'threat']).toContain(l.kind);
    const mordeCounters = meta.champions.Mordekaiser.builds[0].counters ?? [];
    const edge = view.links.some((l) => l.kind === 'edge' && l.a.id === 'Shen' && l.b.id === 'Mordekaiser');
    expect(edge).toBe(mordeCounters.some((c) => c.id === 'Shen'));
  });
});

const CAT: Catalog = {
  heartsteel: { name: 'Heartsteel', cost: 2800, tier: 3, type: 'Defence', stats: { health: 700 }, from: ['ruby-crystal', 'kindlegem'], img: true },
  'sunfire-aegis': { name: 'Sunfire Aegis', cost: 2900, tier: 3, type: 'Defence', stats: { armor: 40 }, img: true },
  thornmail: { name: 'Thornmail', cost: 2850, tier: 3, type: 'Defence', stats: { armor: 75 }, from: ['chain-vest', 'bramble-vest'], img: true },
  'plated-steelcaps': { name: 'Plated Steelcaps', cost: 1200, tier: 2, type: 'Active', stats: { moveSpeed: 45 }, into: ['armored-advance'], img: true },
  'mercurys-treads': { name: "Mercury's Treads", cost: 1200, tier: 2, type: 'Active', stats: { moveSpeed: 45 }, into: ['chainlaced-crushers'], img: true },
  'chainlaced-crushers': { name: 'Chainlaced Crushers', cost: 2200, tier: 3, type: 'Active', stats: { moveSpeed: 45 }, from: ['mercurys-treads'] },
  'armored-advance': { name: 'Armored Advance', cost: 2200, tier: 3, type: 'Active', stats: { moveSpeed: 45 }, from: ['plated-steelcaps'], img: true },
  kindlegem: { name: 'Kindlegem', cost: 1000, tier: 2, type: 'Attack', stats: { health: 175 }, into: ['heartsteel', 'unending-despair'], img: true },
  'cloth-armor': { name: 'Cloth Armor', cost: 500, tier: 1, type: 'Defence', stats: { armor: 20 }, into: ['chain-vest', 'bramble-vest'], img: true },
  'bramble-vest': { name: 'Bramble Vest', cost: 900, tier: 2, type: 'Defence', stats: { armor: 35 }, into: ['thornmail'], img: true },
  'kraken-slayer': { name: 'Kraken Slayer', cost: 2900, tier: 3, type: 'Attack', img: true },
};

describe('build contra o guia', () => {
  it('acha o item pelo nome do print, com ou sem acento, apóstrofo e caixa', () => {
    expect(findItem(CAT, "mercury's treads")).toBe('mercurys-treads');
    expect(findItem(CAT, 'MERCURYS TREADS')).toBe('mercurys-treads');
    expect(findItem(CAT, 'Item Inventado')).toBeNull();
    expect(findItem(CAT, '')).toBeNull();
  });

  it('classifica o inventário contra o guia do campeão na rota', () => {
    const m = match();
    const view = buildView(meta, CAT, m.items, 'Shen', 'top');
    expect(view.lines.map((l) => [l.name, l.role])).toEqual([
      ['Heartsteel', 'core'], ['Sunfire Aegis', 'core'], ['Chainlaced Crushers', 'guide'], ['Kindlegem', 'part'], ['Cloth Armor', 'part'], ['Item Inventado', 'unknown'],
    ]);
    expect(view).toMatchObject({ guideLane: 'top', exact: true, tier: 'S', total: 9700, coreHave: 2, coreSize: 3, missing: ['thornmail'] });
    // A Heartsteel já está pronta: a Kindlegem solta aponta para a próxima opção do guia que a leva na receita.
    // O Cloth Armor chega à Thornmail por um item intermediário
    expect(view.lines[3].towards).toBe('unending-despair');
    expect(view.lines[4].towards).toBe('thornmail');
    expect(view.lines[2].img).toBe(false);
  });

  it('reconhece a bota do guia, a bota evoluída, o item fora do guia e o componente a caminho do núcleo', () => {
    const items = [{ name: 'Plated Steelcaps', cost: 1200 }, { name: 'Armored Advance', cost: null }, { name: 'Bramble Vest', cost: 900 }, { name: 'Kraken Slayer', cost: 2900 }];
    const view = buildView(meta, CAT, items, 'Shen', 'top');
    expect(view.lines.map((l) => l.role)).toEqual(['boots', 'boots-up', 'part', 'off']);
    expect(view.lines[1].cost).toBe(2200);
    expect(view.lines[2].towards).toBe('thornmail');
    // Ter o componente não é ter o item: o que não está no inventário aparece como faltando
    expect(view.missing).toEqual(['heartsteel', 'sunfire-aegis', 'thornmail']);
  });

  it('sem guia para a rota vale o guia que houver; sem campeão ou sem catálogo, nada é classificado', () => {
    const items = [{ name: 'Heartsteel', cost: 2800 }];
    expect(buildView(meta, CAT, items, 'Shen', 'support')).toMatchObject({ guideLane: 'top', exact: false });
    expect(buildView(meta, CAT, items, null, 'top')).toMatchObject({ guideLane: null, tier: null, missing: [], coreSize: 0 });
    expect(buildView(meta, CAT, items, null, 'top').lines[0].role).toBe('off');
    const waiting = buildView(meta, null, items, 'Shen', 'top');
    expect(waiting.lines[0]).toMatchObject({ name: 'Heartsteel', role: 'unknown', slug: null });
    expect(waiting.missing).toEqual([]);
  });

  it('título da página: a rota com a preposição certa', () => {
    expect([atLane('top'), atLane('jungle'), atLane('support')]).toEqual(['no Barão', 'na Selva', 'no Suporte']);
  });
});

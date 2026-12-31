import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { standings } from '../src/data';
import { emptyDraft } from '../src/engine';
import { series, type Day } from '../src/desktop/history';
import { along, balance, bonds, defenseHint, median, mostBanned, MOVER_MIN_PICK, movers, pickAxis, profile, topOf, versus, winAxis } from '../src/desktop/insight';
import type { Champion, Meta } from '../src/types';

// O recorte congelado serve para as contas do draft; o meta vivo, para o que depende do dia anterior.
const meta = JSON.parse(readFileSync(new URL('./meta.fixture.json', import.meta.url), 'utf8')) as Meta;
const live = JSON.parse(readFileSync(new URL('../public/data/meta.json', import.meta.url), 'utf8')) as Meta;
const c = (id: string) => meta.champions[id];

describe('leitura do draft no desktop', () => {
  it('versus lê as listas de counters dos dois lados', () => {
    // Mordekaiser está na lista de counters do Shen
    expect(versus(c('Mordekaiser'), c('Shen'))).toBe('wins');
    expect(versus(c('Shen'), c('Mordekaiser'))).toBe('loses');
    expect(versus(c('Garen'), c('MasterYi'))).toBe('even');
  });

  it('quando cada um countera o outro, fica empatado', () => {
    const a = { ...c('Garen'), id: 'A', counters: ['B'] } as Champion;
    const b = { ...c('Shen'), id: 'B', counters: ['A'] } as Champion;
    expect(versus(a, b)).toBe('even');
  });

  it('a balança conta os counters entre os dois times, incluindo o seu pick', () => {
    const draft = { ...emptyDraft('top'), pick: 'Mordekaiser', enemies: ['Shen', 'Fiora', null, null, null] };
    const b = balance(meta, draft);
    expect([b.ally, b.enemy]).toEqual([1, 1]);
    expect(b.lean).toBe(0);
    expect(b.edges.map((e) => `${e.ally.id}${e.won ? '>' : '<'}${e.enemy.id}`).sort()).toEqual(['Mordekaiser<Fiora', 'Mordekaiser>Shen']);
  });

  it('poucos counters pesam pouco: um contra só não vira a balança inteira', () => {
    const draft = { ...emptyDraft('top'), allies: ['Garen', null, null, null], enemies: ['Fiora', null, null, null, null] };
    const b = balance(meta, draft);
    expect([b.ally, b.enemy]).toEqual([0, 1]);
    expect(b.lean).toBe(-0.25);
  });

  it('draft vazio ou só com bans não inclina nada', () => {
    expect(balance(meta, emptyDraft('mid'))).toMatchObject({ ally: 0, enemy: 0, lean: 0, edges: [] });
    expect(balance(meta, { ...emptyDraft('mid'), bans: ['Shen', 'Mordekaiser'] }).edges).toEqual([]);
  });

  it('ignora ids que não existem no meta', () => {
    const draft = { ...emptyDraft('top'), pick: 'Mordekaiser', enemies: ['NaoExiste', 'Shen', null, null, null] };
    expect(balance(meta, draft).ally).toBe(1);
  });

  it('bonds acha as duplas com sinergia, uma vez cada', () => {
    expect(bonds([c('Shen'), c('MasterYi'), c('Garen')]).map((b) => [b.a.id, b.b.id])).toEqual([['Shen', 'MasterYi']]);
    expect(bonds([c('Garen'), c('Fiora')])).toEqual([]);
    expect(bonds([])).toEqual([]);
  });

  it('perfil: dano misto conta metade e time vazio fica no meio', () => {
    expect(profile([])).toEqual({ count: 0, physical: 0.5, frontline: 0 });
    const team = [
      { ...c('Garen'), dmg: 'ad', tags: ['Fighter', 'Tank'] },
      { ...c('Shen'), dmg: 'mix', tags: ['Tank'] },
      { ...c('Fiora'), dmg: 'ap', tags: ['Mage'] },
      { ...c('MasterYi'), dmg: 'ap', tags: ['Mage'] },
    ] as Champion[];
    expect(profile(team)).toEqual({ count: 4, physical: 0.375, frontline: 2 });
  });

  it('a dica de defesa só aparece com três inimigos e um lado claro', () => {
    expect(defenseHint({ count: 2, physical: 1, frontline: 0 })).toBeNull();
    expect(defenseHint({ count: 3, physical: 0.5, frontline: 0 })).toBeNull();
    expect(defenseHint({ count: 3, physical: 0.8, frontline: 0 })).toMatch(/armadura/);
    expect(defenseHint({ count: 4, physical: 0.2, frontline: 0 })).toMatch(/resistência mágica/);
  });
});

describe('leituras do meta no desktop', () => {
  it('topOf devolve os mais fortes da rota, em ordem', () => {
    const top = topOf(meta, 'top', 'diamond', 3);
    expect(top).toHaveLength(3);
    expect(top.map((r) => r.standing.power)).toEqual([...top.map((r) => r.standing.power)].sort((a, b) => b - a));
    const best = Math.max(...[...standings(meta, 'top', 'diamond').values()].map((s) => s.power));
    expect(top[0].standing.power).toBe(best);
  });

  it('mostBanned lista cada campeão uma vez, do mais banido para o menos', () => {
    const list = mostBanned(live, 'diamond', 8);
    expect(new Set(list.map((r) => r.champ.id)).size).toBe(list.length);
    expect(list.map((r) => r.standing.stat.br)).toEqual([...list.map((r) => r.standing.stat.br)].sort((a, b) => b - a));
  });

  it('sem dia anterior não há pulso', () => {
    expect(movers({ ...live, deltaFrom: undefined }, 'diamond')).toEqual({ up: [], down: [] });
  });

  it('o pulso separa quem subiu de quem caiu e deixa de fora quem quase ninguém joga', () => {
    const { up, down } = movers(live, 'diamond', 4);
    expect(up.length).toBeLessThanOrEqual(4);
    expect(up.every((m) => m.delta > 0)).toBe(true);
    expect(down.every((m) => m.delta < 0)).toBe(true);
    expect(up.map((m) => m.delta)).toEqual([...up.map((m) => m.delta)].sort((a, b) => b - a));
    expect(down.map((m) => m.delta)).toEqual([...down.map((m) => m.delta)].sort((a, b) => a - b));
    for (const m of [...up, ...down]) expect(m.champ.stats[m.lane]!.diamond!.pr).toBeGreaterThanOrEqual(MOVER_MIN_PICK);
    expect(movers(live, 'diamond', 9, 'mid').up.every((m) => m.lane === 'mid')).toBe(true);
  });

  it('os eixos do mapa cobrem os dados e a posição vai de 0 a 1', () => {
    const win = winAxis([47.2, 50, 53.9]);
    expect(win.min).toBeLessThanOrEqual(47.2);
    expect(win.max).toBeGreaterThanOrEqual(53.9);
    expect(win.ticks.every((t) => t >= win.min && t <= win.max)).toBe(true);
    expect(winAxis([])).toEqual({ min: 46, max: 54, ticks: [46, 48, 50, 52, 54] });
    const pick = pickAxis([0.4, 3, 11]);
    expect(pick.max).toBeGreaterThan(11);
    expect(pick.ticks.every((t) => t < pick.max)).toBe(true);
    expect(along(win, win.min)).toBe(0);
    expect(along(win, win.max)).toBe(1);
    expect(along(pick, 4, Math.sqrt)).toBeCloseTo(Math.sqrt(4 / pick.max));
    expect(along({ min: 5, max: 5, ticks: [] }, 5)).toBe(0);
  });

  it('mediana', () => {
    expect(median([])).toBe(0);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

describe('histórico no desktop', () => {
  const days: Day[] = [
    { date: '2026-12-28', ranks: { diamond: { mid: { Ahri: [50.1, 5, 0.3, 9] } } } },
    { date: '2026-12-29', ranks: { diamond: { top: { Garen: [51, 9, 30] } } } },
    { date: '2026-12-30', ranks: { diamond: { mid: { Ahri: [50.9, 5.4, 0.3] } }, master: { mid: { Ahri: [51.5, 5, 0.2] } } } },
  ];

  it('a série de um campeão pula os dias em que ele não aparece', () => {
    expect(series(days, 'diamond', 'mid', 'Ahri')).toEqual([
      { date: '2026-12-28', wr: 50.1, pr: 5, br: 0.3 },
      { date: '2026-12-30', wr: 50.9, pr: 5.4, br: 0.3 },
    ]);
    expect(series(days, 'master', 'mid', 'Ahri')).toHaveLength(1);
    expect(series(days, 'challenger', 'mid', 'Ahri')).toEqual([]);
  });
});

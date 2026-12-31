import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { standings } from '../src/data';
import { draftScore, emptyDraft } from '../src/engine';
import { MIN_PICK } from '../src/shift';
import { series, weekOf, type Day } from '../src/desktop/history';
import { along, defenseHint, duel, lean, LEAN_SPAN, laneShift, median, mostBanned, pickAxis, profile, topOf, winAxis } from '../src/desktop/insight';
import type { Champion, Lane, Meta } from '../src/types';

// O recorte congelado serve para as contas do draft; o meta vivo, para o que depende do dia anterior.
const meta = JSON.parse(readFileSync(new URL('./meta.fixture.json', import.meta.url), 'utf8')) as Meta;
const live = JSON.parse(readFileSync(new URL('../public/data/meta.json', import.meta.url), 'utf8')) as Meta;
const c = (id: string) => meta.champions[id];

describe('leitura do draft no desktop', () => {
  it('duel lê o confronto dos dois lados, cada um na sua rota', () => {
    // Mordekaiser está na lista de counters do Shen, os dois no Barão
    expect(duel(c('Mordekaiser'), 'top', c('Shen'), 'top')).toBe('wins');
    expect(duel(c('Shen'), 'top', c('Mordekaiser'), 'top')).toBe('loses');
    expect(duel(c('Garen'), 'top', c('MasterYi'), 'jungle')).toBe('even');
  });

  it('quando cada um countera o outro no mesmo grau, fica empatado', () => {
    const a = { ...c('Garen'), id: 'A', counters: ['B'], builds: [] } as Champion;
    const b = { ...c('Shen'), id: 'B', counters: ['A'], builds: [] } as Champion;
    expect(duel(a, 'top', b, 'top')).toBe('even');
  });

  it('o confronto direto na rota vence o registro para outra rota', () => {
    // A sofre contra B só no guia do Meio; B sofre contra A no Barão, onde os dois estão
    const build = (lane: Lane, counters: { id: string; lane: Lane }[]) => ({ ...c('Garen').builds[0], lane, counters, synergies: [] });
    const a = { ...c('Garen'), id: 'A', lanes: ['top', 'mid'], counters: ['B'], builds: [build('top', []), build('mid', [{ id: 'B', lane: 'mid' }])] } as Champion;
    const b = { ...c('Shen'), id: 'B', lanes: ['top'], counters: ['A'], builds: [build('top', [{ id: 'A', lane: 'top' }])] } as Champion;
    expect(duel(a, 'top', b, 'top')).toBe('wins');
    expect(duel(b, 'top', a, 'top')).toBe('loses');
  });

  it('o ponteiro acompanha a diferença do placar e para no fim da escala', () => {
    expect(lean(null)).toBe(0);
    expect(lean({ mine: 60, theirs: 60 })).toBe(0);
    expect(lean({ mine: 60, theirs: 60 - LEAN_SPAN / 5 })).toBeCloseTo(0.2);
    expect(lean({ mine: 80, theirs: 20 })).toBe(1);
    expect(lean({ mine: 20, theirs: 80 })).toBe(-1);
  });

  it('o placar do motor move o ponteiro para o lado de quem countera', () => {
    const ahead = draftScore(meta, 'diamond', { ...emptyDraft('top'), pick: 'Mordekaiser', enemies: ['Shen', null, null, null, null] })!;
    const behind = draftScore(meta, 'diamond', { ...emptyDraft('top'), pick: 'Shen', enemies: ['Mordekaiser', null, null, null, null] })!;
    expect(lean(ahead)).toBeGreaterThan(lean(behind));
    expect(lean(draftScore(meta, 'diamond', emptyDraft('top')))).toBe(0);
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

  it('sem dia anterior não há o que mudou na rota', () => {
    expect(laneShift({ ...live, deltaFrom: undefined }, 'diamond', 'mid')).toEqual({ up: [], down: [] });
  });

  it('o recorte da rota separa quem subiu de quem caiu, só daquela rota, na ordem da variação', () => {
    const { up, down } = laneShift(live, 'diamond', 'mid', null, 4);
    expect(up.length).toBeLessThanOrEqual(4);
    expect([...up, ...down].every((m) => m.lane === 'mid')).toBe(true);
    expect(up.every((m) => m.dwr > 0)).toBe(true);
    expect(down.every((m) => m.dwr < 0)).toBe(true);
    expect(up.map((m) => m.dwr)).toEqual([...up.map((m) => m.dwr)].sort((a, b) => b - a));
    expect(down.map((m) => m.dwr)).toEqual([...down.map((m) => m.dwr)].sort((a, b) => a - b));
    for (const m of [...up, ...down]) expect(m.stat.pr).toBeGreaterThanOrEqual(MIN_PICK);
  });

  it('o recorte da rota compara com o dia do histórico que receber', () => {
    const ahri = live.champions.Ahri.stats.mid!.diamond!;
    const base: Day = { date: '2000-01-01', ranks: { diamond: { mid: { Ahri: [ahri.wr - 3, ahri.pr, ahri.br] } } } };
    const { up } = laneShift(live, 'diamond', 'mid', base, 99);
    expect(up.find((m) => m.champ.id === 'Ahri')?.dwr).toBeCloseTo(3);
  });

  it('a semana só existe quando o histórico tem um dia perto de sete dias atrás', () => {
    const d = (date: string): Day => ({ date, ranks: {} });
    expect(weekOf([d('2026-12-29'), d('2026-12-30')], '2026-12-31')).toBeNull();
    expect(weekOf([d('2026-12-20'), d('2026-12-24'), d('2026-12-30')], '2026-12-31')?.date).toBe('2026-12-24');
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

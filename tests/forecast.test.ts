import { describe, expect, it } from 'vitest';
import { BAR_VERSION } from '../src/engine';
import { accuracy, forecastOf, keep, recordOf, tidyForecast, toRow, type Forecast } from '../src/forecast';
import type { Match } from '../src/matches/stats';

const at = (min: number) => new Date(Date.UTC(2027, 0, 1, 12, min)).toISOString();
const placed = (ids: string[]) => ids.map((id) => ({ id, lane: 'mid' as const, sure: false }));
const forecast = (id: string, min: number, over: Partial<Forecast> = {}): Forecast => ({
  id, at: at(min), patch: '7.3i', rank: 'diamond', version: BAR_VERSION, points: 55, lane: 'mid', pick: 'Ahri',
  allies: placed(['Garen', 'LeeSin', 'Jinx', 'Lux']), enemies: placed(['Darius', 'Vi', 'Zed', 'Ashe', 'Nami']), ...over,
});
const match = (min: number, result: 'win' | 'loss' | 'remake' = 'win', enemies = ['Darius', 'Vi', 'Zed', 'Ashe', 'Nami']) => ({
  champion: 'Ahri', result, createdAt: at(min),
  data: { players: [...['Ahri', 'Garen', 'LeeSin', 'Jinx', 'Lux'].map((c) => ({ team: 'ally', champion: c })), ...enemies.map((c) => ({ team: 'enemy', champion: c }))] },
}) as unknown as Match;

describe('guardar a previsão', () => {
  it('o draft em andamento atualiza a mesma linha; draft novo abre outra', () => {
    const first = keep([], forecast('a', 0, { enemies: placed(['Darius', 'Vi', 'Zed']) }))!;
    const second = keep(first.list, forecast('b', 2))!;
    expect(second.list).toHaveLength(1);
    expect(second.saved).toMatchObject({ id: 'a', at: at(0) });
    expect(second.saved.enemies).toHaveLength(5);
    const other = keep(second.list, forecast('c', 5, { pick: 'Yasuo', allies: placed(['Shen']), enemies: placed(['Teemo', 'Amumu', 'Annie']) }))!;
    expect(other.list.map((f) => f.id)).toEqual(['c', 'a']);
  });

  it('o mesmo draft não reescreve o que foi previsto, nem com a barra já diferente', () => {
    expect(keep([forecast('a', 0)], forecast('b', 30, { points: 61 }))).toBeNull();
    expect(keep([forecast('a', 0)], forecast('b', 600, { points: 61 }))).toBeNull();
  });
});

describe('conferir com a partida', () => {
  it('acha a previsão pelos campeões, com folga para um, e só antes da importação', () => {
    const list = [forecast('a', 0)];
    expect(forecastOf(match(40), list)?.id).toBe('a');
    expect(forecastOf(match(40, 'win', ['Darius', 'Vi', 'Zed', 'Ashe', 'Lulu']), list)?.id).toBe('a');
    expect(forecastOf(match(40, 'win', ['Darius', 'Vi', 'Zed', 'Caitlyn', 'Lulu']), list)).toBeNull();
    expect(forecastOf(match(-5), list)).toBeNull();
    expect(forecastOf(match(40, 'remake'), list)).toBeNull();
  });

  it('conta acertos, equilibrados à parte e nunca a mesma previsão duas vezes', () => {
    expect(accuracy([match(40, 'win')], [forecast('a', 0)])).toEqual({ linked: 1, called: 1, hit: 1, even: 0 });
    expect(accuracy([match(40, 'loss')], [forecast('a', 0)])).toMatchObject({ called: 1, hit: 0 });
    expect(accuracy([match(40, 'loss')], [forecast('a', 0, { points: 45 })])).toMatchObject({ hit: 1 });
    expect(accuracy([match(40)], [forecast('a', 0, { points: 50.5 })])).toMatchObject({ called: 0, even: 1 });
    expect(accuracy([match(40), match(41)], [forecast('a', 0)]).linked).toBe(1);
    expect(accuracy([match(40)], [forecast('a', 0, { version: 99 })]).linked).toBe(0);
  });

  it('a linha do servidor volta igual, e lixo é descartado', () => {
    const f = forecast('a', 0);
    expect(tidyForecast(JSON.parse(JSON.stringify(toRow(f, 'u'))))).toEqual(f);
    expect(tidyForecast({ id: 'x' })).toBeNull();
    expect(tidyForecast(null)).toBeNull();
  });
});

it('o histórico por campeão ignora refeitas e campeão não reconhecido', () => {
  expect(recordOf([{ champion: 'Ahri', result: 'win' }, { champion: 'Ahri', result: 'loss' }, { champion: 'Ahri', result: 'remake' }, { champion: null, result: 'win' }])).toEqual({ Ahri: { games: 2, wins: 1 } });
});

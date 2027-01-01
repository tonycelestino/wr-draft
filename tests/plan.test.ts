import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mentions, planOf, planView, playedDraft, tidyPlan, type SavedPlan } from '../src/matches/plan';
import type { Match, MatchData } from '../src/matches/stats';
import type { Meta } from '../src/types';
import type { Catalog } from '../supabase/functions/matches/facts';

const meta = JSON.parse(readFileSync(new URL('../public/data/meta.json', import.meta.url), 'utf8')) as Meta;
const cat = (JSON.parse(readFileSync(new URL('../public/data/items.json', import.meta.url), 'utf8')) as { items: Catalog }).items;

const at = (min: number) => new Date(Date.UTC(2027, 0, 1, 12, min)).toISOString();
const ALLIES = ['Lulu', 'Vayne', 'Ekko', 'Sett'];
const ENEMIES = ['Poppy', 'Amumu', 'Irelia', 'Jinx', 'Rell'];
const content = `## Condição de vitória
Proteja a Vayne.

## Níveis 1 a 4
Força: média
Limpe a selva.

## Meio de jogo
Força: alta
Lute no Dragão.

## Fim de jogo
Força: baixa
Fique com o time.

## Ameaças
- Poppy: o W dela corta seu dash, e a Jinx aproveita.
- Jinx: não deixe ela bater livre.

## Seu papel nas lutas
Provoque quem pular na Vayne.

## Ajuste de item
Troque Plated Steelcaps por Mercury's Treads e feche Thornmail.`;
const plan = (min: number, over: Partial<SavedPlan['draft']> = {}): SavedPlan => ({ at: at(min), content, draft: { lane: 'jungle', pick: 'Shen', allies: ALLIES, enemies: ENEMIES, ...over } });
const data = (enemies = ENEMIES, over: Partial<MatchData> = {}): MatchData => ({
  result: 'win', allyKills: 20, enemyKills: 10, duration: 926, mode: null, screens: [],
  players: [...['Shen', ...ALLIES].map((c, i) => ({ c, team: 'ally', me: i === 0 })), ...enemies.map((c) => ({ c, team: 'enemy', me: false }))]
    .map(({ c, ...p }, i) => ({ ...p, champion: c, lane: 'mid', kills: i, deaths: 2, assists: 3, gold: 9000 + i })),
  items: [{ name: 'Chainlaced Crushers', cost: 2200 }, { name: 'Thornmail', cost: 2850 }],
  timeline: { allyGold: 50000, enemyGold: 45000, lead: [0, 0, 0, 0, 0.5, 1, 2, 4, 5, 6, 6, 4, 4, 5, 5], allyKills: [60, 400], enemyKills: [800], allyObjectives: [420], enemyObjectives: [] },
  ...over,
}) as unknown as MatchData;
const match = (d = data(), min = 40): Match => ({ champion: 'Shen', result: 'win', createdAt: at(min), data: d }) as unknown as Match;

describe('achar o plano da partida', () => {
  it('pelos campeões, com folga para um, sempre o mais novo antes da importação', () => {
    expect(planOf(match(), [plan(0), plan(10), plan(50)], null)?.at).toBe(at(10));
    expect(planOf(match(data(['Poppy', 'Amumu', 'Sivir', 'Jinx', 'Rell'])), [plan(0)], null)).not.toBeNull();
    expect(planOf(match(data(['Poppy', 'Amumu', 'Sivir', 'Jinx', 'Lux'])), [plan(0)], null)).toBeNull();
    expect(planOf({ ...match(), champion: 'Garen' }, [plan(0)], null)).toBeNull();
  });

  it('plano com poucos inimigos só vale quando a partida veio do draft', () => {
    const early = plan(0, { enemies: ['Poppy'], allies: [] });
    expect(planOf(match(), [early], null)).toBeNull();
    expect(planOf(match(), [early], plan(0).draft)).toBe(early);
    // O plano de outro draft não entra pela ligação
    expect(planOf(match(), [plan(0, { enemies: ['Teemo'], allies: [] })], plan(0).draft)).toBeNull();
  });

  it('o draft só vira partida com o pick e três inimigos, e linha estranha do servidor é descartada', () => {
    const d = { lane: 'jungle' as const, pick: 'Shen', allies: [null, 'Lulu'], enemies: ['Poppy', 'Amumu', 'Jinx', null, null], bans: [] };
    expect(playedDraft(d)).toEqual({ lane: 'jungle', pick: 'Shen', allies: ['Lulu'], enemies: ['Poppy', 'Amumu', 'Jinx'] });
    expect(playedDraft({ ...d, pick: null })).toBeNull();
    expect(playedDraft({ ...d, enemies: ['Poppy', null] })).toBeNull();
    expect(tidyPlan({ draft: {}, content: 'x', created_at: at(0) })).toBeNull();
  });
});

describe('o plano ao lado da partida', () => {
  it('cada fase traz a força e o trecho dela', () => {
    const v = planView(meta, plan(0), data(), cat);
    expect(v.stages.map((s) => [s.stage, s.level, s.plan])).toEqual([['early', 2, ['Limpe a selva.']], ['mid', 3, ['Lute no Dragão.']], ['late', 1, ['Fique com o time.']]]);
    expect(v.stages.map((s) => [s.seen!.phase.start, s.seen!.phase.end, s.seen!.phase.trend])).toEqual([[0, 0.5, 'flat'], [0.5, 4, 'up'], [4, 5, 'up']]);
    expect(v.stages.map((s) => [s.seen!.marks.allyKills, s.seen!.marks.enemyKills, s.seen!.marks.allyObjectives.length])).toEqual([[1, 0, 0], [1, 0, 1], [0, 1, 0]]);
    expect(v.stages[2].seen!.last).toBe(true);
  });

  it('partida curta não tem fim de jogo; sem gráfico, não há trecho', () => {
    const short = data(ENEMIES, { duration: 700, timeline: { ...data().timeline!, lead: [0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 6] } });
    const v = planView(meta, plan(0), short, cat);
    expect(v.stages[2]).toMatchObject({ never: true, seen: null });
    expect(v.stages[1].seen!.last).toBe(true);
    expect(planView(meta, plan(0), data(ENEMIES, { timeline: null }), cat).stages.every((s) => !s.seen && !s.never)).toBe(true);
  });

  it('a ameaça é quem abre a linha; itens contam evoluídos; o draft aponta o retrato trocado', () => {
    const v = planView(meta, plan(0), data(['Poppy', 'Amumu', 'Sivir', 'Jinx', 'Rell']), cat);
    expect(v.threats.map((t) => t.players.map((p) => p.champion))).toEqual([['Poppy'], ['Jinx']]);
    expect(v.item!.named.map((n) => [n.slug, n.had])).toEqual([['plated-steelcaps', false], ['mercurys-treads', true], ['thornmail', true]]);
    expect(v.missing).toEqual([{ id: 'Irelia', team: 'enemy' }]);
  });

  it('nome só conta como palavra inteira', () => {
    expect(mentions('Cuidado com Viktor', 'Vi')).toBe(false);
    expect(mentions('Viktor e Vi:', 'Vi')).toBe(true);
  });
});

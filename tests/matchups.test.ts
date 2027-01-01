import { describe, expect, it } from 'vitest';
import { parseGuide } from '../scripts/parse-guide.mjs';
import { draftBar } from '../supabase/functions/strategy/draft';
import { assignLanes, draftScore, draftSpots, emptyDraft, lastMove, laneShare, linksFor, moveLane, prune, recommend, strongAgainst, synergyGrade, threatGrade } from '../src/engine';
import type { Build, Champion, Lane, Link, Meta } from '../src/types';

// Meta de bolso: cada campeão com as rotas, a fatia de picks e os registros que o teste precisa.
const build = (lane: Lane, counters: Link[] = [], synergies: Link[] = []): Build => ({
  lane, tier: null, tags: [], start: [], core: ['x'], boots: [], final: [], situational: [], spells: [], runes: ['r'], abilities: [], skillOrder: [], skillPriority: [], counters, synergies,
});
const champ = (id: string, picks: Partial<Record<Lane, number>>, builds: Build[], extra: Partial<Champion> = {}): Champion => ({
  id, name: id, title: '', tags: [], dmg: 'ad', lanes: Object.keys(picks) as Lane[],
  stats: Object.fromEntries(Object.entries(picks).map(([l, pr]) => [l, { diamond: { wr: 50, pr, br: 1 } }])),
  builds,
  counters: [...new Set(builds.flatMap((b) => (b.counters ?? []).map((l) => l.id)))],
  synergies: [...new Set(builds.flatMap((b) => (b.synergies ?? []).map((l) => l.id)))],
  ...extra,
});
const world = (...list: Champion[]): Meta => ({ updatedAt: '', statsDate: '2026-12-30', patch: '7.3i', ddragon: '', champions: Object.fromEntries(list.map((c) => [c.id, c])), items: {}, runes: {}, spells: {} });

// Lux joga suporte e meio; cada rota tem os seus counters. Zed countera só a Lux do meio.
const Lux = champ('Lux', { support: 9, mid: 5 }, [
  build('support', [{ id: 'Blitz', lane: 'support' }], [{ id: 'Jhin', lane: 'adc' }]),
  build('mid', [{ id: 'Zed', lane: 'mid' }]),
], { dmg: 'ap' });
const Zed = champ('Zed', { mid: 8, jungle: 0.4 }, [build('mid')]);
const Blitz = champ('Blitz', { support: 6 }, [build('support')], { tags: ['Tank'] });
const Jhin = champ('Jhin', { adc: 10 }, [build('adc', [], [{ id: 'Lux', lane: 'support' }])]);
const Ashe = champ('Ashe', { adc: 7 }, [build('adc')]);
const meta = world(Lux, Zed, Blitz, Jhin, Ashe);

describe('counters e sinergias por rota', () => {
  it('o parser guarda os registros de cada guia, com a rota do outro campeão', () => {
    const holder = (slug: string, lane: string) => `<div class="ico-holder"><div class="lane"><img class="lane" src="/images/lanes/white-${lane}.png"></div><a href="/guide/${slug}" class="champion"><img class="champion"></a></div>`;
    const guide = (gid: number, counters: string, synergies: string) => `
      <div class="wf-champion__data__items" data-guide-id="${gid}"><div class="section core"><div class="ico-holder"><img src="/images/items/void-staff.png"></div></div></div>
      <div class="wf-champion__data__spells" data-guide-id="${gid}"><div class="section runes"><div class="ico-holder"><img class="keystone" src="/images/runes/electrocute.png"></div></div></div>
      <div class="skills-counters-block" data-guide-id="${gid}">
        <div class="counters-mod counters">${counters}</div><div class="counters-mod synergies">${synergies}</div>
      </div>`;
    const html = `<div class="wf-champion__guide-selector">
        <span data-guide-id="60"><img src="/images/lanes/white-support.png"></span><span data-guide-id="100"><img src="/images/lanes/white-mid.png"></span>
      </div>${guide(60, holder('blitzcrank', 'support'), holder('jhin', 'duo'))}${guide(100, holder('zed', 'mid'), holder('lee-sin', 'jungle'))}`;
    const g = parseGuide(html);
    expect(g.builds.map((b: { lane: string }) => b.lane)).toEqual(['support', 'mid']);
    expect(g.builds[0].counters).toEqual([{ slug: 'blitzcrank', lane: 'support' }]);
    expect(g.builds[0].synergies).toEqual([{ slug: 'jhin', lane: 'adc' }]);
    expect(g.builds[1].counters).toEqual([{ slug: 'zed', lane: 'mid' }]);
    expect(g.counters).toEqual(['blitzcrank', 'zed']);
  });

  it('cada rota tem a sua lista; rota sem guia usa as outras, marcada como incerta', () => {
    expect(linksFor(Lux, 'mid', 'counters')).toEqual({ links: [{ id: 'Zed', lane: 'mid' }], exact: true });
    expect(linksFor(Lux, 'support', 'counters').links.map((l) => l.id)).toEqual(['Blitz']);
    const off = linksFor(Lux, 'top', 'counters');
    expect(off.exact).toBe(false);
    expect(off.links.map((l) => l.id).sort()).toEqual(['Blitz', 'Zed']);
  });

  it('o grau do counter depende das rotas em que os dois estão', () => {
    expect(threatGrade(Lux, 'mid', Zed, 'mid')).toBe(3);
    expect(threatGrade(Lux, 'mid', Zed, 'jungle')).toBe(1);
    expect(threatGrade(Lux, 'support', Zed, 'mid')).toBe(0);
    expect(threatGrade(Lux, 'top', Zed, 'mid')).toBe(1);
    expect(threatGrade(Zed, 'mid', Lux, 'mid')).toBe(0);
  });

  it('dados antigos, sem rota, continuam valendo: direto na mesma rota, mais fraco de outra', () => {
    const old = { ...Lux, builds: [build('mid')].map(({ counters: _c, synergies: _s, ...b }) => b), counters: ['Zed'] } as Champion;
    expect(threatGrade(old, 'mid', Zed, 'mid')).toBe(3);
    expect(threatGrade(old, 'mid', { ...Zed, lanes: ['jungle'] }, 'jungle')).toBe(2);
  });

  it('sinergia registrada pelos dois é ideal; por um só, boa; fora da rota, leve', () => {
    expect(synergyGrade(Lux, 'support', Jhin, 'adc')).toBe(3);
    expect(synergyGrade(Jhin, 'adc', Lux, 'support')).toBe(3);
    expect(synergyGrade(Lux, 'mid', Jhin, 'adc')).toBe(1);
    expect(synergyGrade(Lux, 'support', Ashe, 'adc')).toBe(0);
    const oneWay = { ...Jhin, builds: [build('adc')] };
    expect(synergyGrade(Lux, 'support', oneWay, 'adc')).toBe(2);
  });

  it('"forte contra" segue a rota: Zed countera a Lux do meio, não a do suporte', () => {
    expect(strongAgainst(meta, 'Zed', 'mid').map((c) => c.id)).toEqual(['Lux']);
    expect(strongAgainst(meta, 'Zed', 'jungle')).toEqual([]);
    expect(strongAgainst(meta, 'Blitz', 'support').map((c) => c.id)).toEqual(['Lux']);
  });
});

describe('rotas', () => {
  it('a fatia de picks diz qual é a rota do campeão', () => {
    expect(laneShare(Lux, 'support', 'diamond')).toBeCloseTo(9 / 14);
    expect(laneShare(Zed, 'jungle', 'diamond')).toBeCloseTo(0.4 / 8.4);
    expect(laneShare(Zed, 'top', 'diamond')).toBe(0);
  });

  it('distribui um time sem repetir rota, pela fatia de picks', () => {
    // Blitz só joga suporte, então a Lux fica com a outra rota dela
    expect(Object.fromEntries(assignLanes([Lux, Blitz, Jhin], 'diamond'))).toEqual({ Lux: 'mid', Blitz: 'support', Jhin: 'adc' });
    // Com a rota do jogador já ocupada, ela sai da distribuição
    expect(assignLanes([Lux], 'diamond', ['top', 'jungle', 'mid', 'adc']).get('Lux')).toBe('mid');
    expect(assignLanes([Lux, Zed], 'diamond')).toEqual(new Map([['Lux', 'support'], ['Zed', 'mid']]));
  });

  it('rota secundária desconta da nota e explica o motivo', () => {
    const zed = recommend(meta, 'diamond', emptyDraft('jungle')).find((s) => s.champ.id === 'Zed')!;
    expect(zed.parts.lane).toBeLessThan(-4);
    expect(zed.reasons.some((r) => r.kind === 'bad' && r.text.startsWith('Rota secundária'))).toBe(true);
    const mid = recommend(meta, 'diamond', emptyDraft('mid')).find((s) => s.champ.id === 'Zed')!;
    expect(mid.parts.lane).toBe(0);
  });

  it('a nota é 50 mais a soma das partes, e o counter só pesa na rota em que vale', () => {
    const vsZed = { ...emptyDraft('mid'), enemies: ['Zed', null, null, null, null] };
    const mid = recommend(meta, 'diamond', vsZed).find((s) => s.champ.id === 'Lux')!;
    expect(mid.score).toBeCloseTo(50 + Object.values(mid.parts).reduce((a, b) => a + b, 0));
    expect(mid.parts.counters).toBe(-13);
    const sup = recommend(meta, 'diamond', { ...vsZed, lane: 'support' }).find((s) => s.champ.id === 'Lux')!;
    expect(sup.parts.counters).toBe(0);
  });
});

describe('rotas confirmadas', () => {
  const draft = { ...emptyDraft('top'), enemies: ['Lux', 'Zed', 'Blitz', null, null] };
  const at = (d: typeof draft) => Object.fromEntries([...draftSpots(meta, 'diamond', d).enemies].map(([id, s]) => [id, s.lane]));

  it('as chances de cada campeão somam 1 e a rota travada não muda', () => {
    const spots = draftSpots(meta, 'diamond', { ...draft, locks: { Zed: 'jungle' } }).enemies;
    for (const s of spots.values()) expect(Object.values(s.odds).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(spots.get('Zed')).toMatchObject({ lane: 'jungle', locked: true });
    expect(spots.get('Lux')).toMatchObject({ lane: 'mid', locked: false });
  });

  it('confirmar uma rota reorganiza só quem não foi confirmado', () => {
    expect(at(draft)).toMatchObject({ Blitz: 'support' });
    const next = moveLane(meta, 'diamond', draft, 'Zed', 'jungle');
    expect(next.locks).toEqual({ Zed: 'jungle' });
    expect(at(next as typeof draft)).toEqual({ Zed: 'jungle', Lux: 'mid', Blitz: 'support' });
  });

  it('dois confirmados na mesma rota trocam de lugar; tocar de novo desfaz', () => {
    const both = { ...draft, locks: { Zed: 'mid' as Lane, Lux: 'support' as Lane } };
    expect(moveLane(meta, 'diamond', both, 'Lux', 'mid').locks).toEqual({ Zed: 'support', Lux: 'mid' });
    expect(moveLane(meta, 'diamond', both, 'Zed', 'mid').locks).toEqual({ Lux: 'support' });
  });

  it('aliado não toma a sua rota, e mudar a sua troca com quem estava lá', () => {
    const mine = { ...emptyDraft('mid'), pick: 'Zed', allies: ['Lux', null, null, null], locks: { Lux: 'support' as Lane } };
    expect(moveLane(meta, 'diamond', mine, 'Lux', 'mid')).toBe(mine);
    expect(moveLane(meta, 'diamond', mine, 'Zed', 'support')).toMatchObject({ lane: 'support', pick: 'Zed', locks: { Lux: 'mid' } });
  });

  it('quem sai do draft leva a rota confirmada junto', () => {
    expect(prune({ ...draft, enemies: ['Lux', null, null, null, null], locks: { Zed: 'jungle' } })).not.toHaveProperty('locks');
  });
});

describe('barra do draft', () => {
  const draft = { ...emptyDraft('support'), pick: 'Lux', allies: ['Jhin', null, null, null], enemies: ['Blitz', 'Ashe', null, null, null] };
  const score = draftScore(meta, 'diamond', draft);
  const z = (s: typeof score) => s.factors.reduce((sum, f) => sum + f.points, 0);

  it('começa em 50 a 50 e o primeiro pick já move', () => {
    expect(draftScore(meta, 'diamond', emptyDraft('mid'))).toMatchObject({ mine: 50, theirs: 50, lead: 'even', seats: [] });
    const strong = world({ ...Zed, stats: { mid: { diamond: { wr: 54, pr: 8, br: 1 } } } } as Champion);
    expect(draftScore(strong, 'diamond', { ...emptyDraft('mid'), pick: 'Zed' }).mine).toBeGreaterThan(53);
    expect(draftScore(strong, 'diamond', { ...emptyDraft('top'), enemies: ['Zed', null, null, null, null] }).mine).toBeLessThan(47);
  });

  it('os lados somam 100, e fatores e campeões explicam a distância do meio', () => {
    expect(score.mine + score.theirs).toBeCloseTo(100);
    expect(z(score)).toBeCloseTo(score.mine - 50, 1);
    const seats = score.seats.reduce((sum, s) => sum + s.points, 0) + score.notes.reduce((sum, n) => sum + n.points, 0);
    expect(seats).toBeCloseTo(z(score));
    for (const s of score.seats) expect(s.why.reduce((sum, w) => sum + w.points, 0)).toBeCloseTo(s.points);
  });

  it('mostra os pares que renderam pontos, do lado de quem leva', () => {
    const pairs = score.edges.map((e) => `${e.side} ${e.kind} ${e.from.id}>${e.to.id} ${e.grade}`);
    expect(pairs).toContain('theirs counter Blitz>Lux 3');
    expect(pairs).toContain('mine synergy Lux>Jhin 3');
    expect(score.factors.find((f) => f.key === 'counters')!.points).toBeLessThan(0);
    expect(score.partial).toBe(true);
  });

  it('trocar os times de lado inverte a barra, e times espelhados empatam', () => {
    const side = (ids: [Champion, Lane][]) => ids.map(([champ, lane]) => ({ champ, lane }));
    const a = side([[Lux, 'support'], [Jhin, 'adc']]);
    const b = side([[Blitz, 'support'], [Ashe, 'adc']]);
    expect(draftBar(a, b, 'diamond').mine).toBeCloseTo(draftBar(b, a, 'diamond').theirs);
    expect(draftBar(a, a, 'diamond')).toMatchObject({ mine: 50, lead: 'even' });
  });

  it('pouca escolha puxa a taxa para 50, e popularidade não soma', () => {
    const one = (wr: number, pr: number) => draftScore(world({ ...Zed, stats: { mid: { diamond: { wr, pr, br: 60 } } } } as Champion), 'diamond', { ...emptyDraft('mid'), pick: 'Zed' }).mine;
    expect(one(50, 20)).toBe(50);
    expect(one(56, 0.1)).toBeLessThan(one(56, 10));
    expect(one(56, 0.1)).toBeGreaterThan(50);
  });

  it('o seu histórico mexe pouco com poucas partidas, e só no seu pick', () => {
    const solo = { ...emptyDraft('mid'), pick: 'Zed' };
    const few = draftScore(meta, 'diamond', solo, { Zed: { games: 3, wins: 3 } }).mine;
    const many = draftScore(meta, 'diamond', solo, { Zed: { games: 100, wins: 65 } }).mine;
    expect(few).toBeGreaterThan(50);
    expect(few).toBeLessThan(52);
    expect(many).toBeGreaterThan(few);
    expect(draftScore(meta, 'diamond', solo, { Zed: { games: 1000, wins: 1000 } }).mine).toBeLessThan(55.1);
    expect(draftScore(meta, 'diamond', solo, { Lux: { games: 50, wins: 50 } }).mine).toBe(50);
  });

  it('diz o que a última mudança fez', () => {
    const before = draftScore(meta, 'diamond', { ...draft, enemies: ['Ashe', null, null, null, null] });
    expect(lastMove(before, score)).toEqual({ text: 'Blitz no Suporte', points: Math.round((score.mine - before.mine) * 10) / 10 });
    expect(lastMove(score, score)).toBeNull();
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kitTraits } from '../scripts/kit.mjs';
import { answers, labelPt, needsOf, stylePt } from '../src/answers';
import { emptyDraft } from '../src/engine';
import { metaShift, weekBase, type Snapshot } from '../src/shift';
import { isLevelLine, parse, powerCurve } from '../src/strategy';
import type { Build, Champion, Lane, Meta } from '../src/types';
import { PHASES, SYSTEM } from '../supabase/functions/strategy/brief';

const live = JSON.parse(readFileSync(new URL('../public/data/meta.json', import.meta.url), 'utf8')) as Meta;

const build = (lane: Lane, extra: Partial<Build> = {}): Build => ({
  lane, tier: null, tags: [], start: [], core: [], boots: [], final: [], situational: [], spells: [], runes: [], abilities: [], skillOrder: [], skillPriority: [], ...extra,
});
const champ = (id: string, lane: Lane, extra: Partial<Champion> = {}): Champion => ({
  id, name: id, title: '', tags: [], dmg: 'ad', lanes: [lane], stats: { [lane]: { diamond: { wr: 50, pr: 5, br: 1 } } }, builds: [build(lane)], counters: [], synergies: [], ...extra,
});
const world = (list: Champion[], extra: Partial<Meta> = {}): Meta => ({ updatedAt: '', statsDate: '2026-12-30', patch: '7.3i', ddragon: '', champions: Object.fromEntries(list.map((c) => [c.id, c])), items: {}, runes: {}, spells: {}, ...extra });

describe('kit: cura, escudo e controle lidos das habilidades', () => {
  it('conta as habilidades que falam de cada coisa e ignora as marcas de HTML', () => {
    const kit = kitTraits({
      passive: { description: 'Basic attacks <b>heal</b> her.' },
      spells: [
        { description: 'Calls a star, healing allies.', tooltip: '' },
        { description: 'Silences enemies in an area.', tooltip: '' },
        { description: 'Grants a shield.', tooltip: 'Then <status>roots</status> the target.' },
        { description: 'Restores health to all allies.', tooltip: '' },
      ],
    });
    expect(kit).toEqual([3, 1, 2]);
  });

  it('sem habilidades não há o que dizer', () => {
    expect(kitTraits(undefined)).toBeNull();
    expect(kitTraits({ spells: [] })).toBeNull();
  });

  it('os dados publicados trazem o kit dos campeões', () => {
    expect(live.champions.Soraka.kit?.[0]).toBeGreaterThanOrEqual(2);
    expect(live.champions.Leona.kit?.[2]).toBeGreaterThanOrEqual(2);
  });
});

describe('itens de resposta', () => {
  const swap = (label: string, into: string) => ({ label, items: ['item-base', into] });
  const Jinx = champ('Jinx', 'adc', { builds: [build('adc', { situational: [swap('vs Healing', 'mortal-reminder'), swap('vs AP / CC', 'mercurys-treads'), swap('vs Tanks', 'lord-dominiks')] })] });
  const Soraka = champ('Soraka', 'support', { tags: ['Support'], dmg: 'ap', kit: [3, 0, 1] });
  const Talon = champ('Talon', 'mid', { tags: ['Assassin'], kit: [1, 0, 0] });
  const Leona = champ('Leona', 'support', { tags: ['Tank', 'Support'], dmg: 'ap', kit: [0, 2, 3] });
  const Garen = champ('Garen', 'top', { tags: ['Fighter', 'Tank'], kit: [1, 1, 1] });
  const Vayne = champ('Vayne', 'adc', { tags: ['Marksman', 'Assassin'], builds: [build('adc', { core: ['blade-of-the-ruined-king', 'infinity-edge'] })] });
  const meta = world([Jinx, Soraka, Talon, Leona, Garen, Vayne]);
  const versus = (...enemies: string[]) => answers(meta, 'diamond', { ...emptyDraft('adc'), pick: 'Jinx', enemies: [...enemies, null, null, null, null, null].slice(0, 5) });

  it('os rótulos dos guias viram necessidades', () => {
    expect(needsOf('vs Healing')).toEqual(['heal']);
    expect(needsOf('vs AP / CC')).toEqual(['cc', 'ap']);
    expect(needsOf('vs Critial Strike Damage')).toEqual(['crit']);
    expect(needsOf('vs Tanks / Healing')).toEqual(['heal', 'tanks']);
    expect(labelPt('vs Shielding')).toBe('Anti-escudo');
    expect(labelPt('For More Mobility')).toBe('Mais mobilidade');
    expect(labelPt('Algo novo')).toBe('Algo novo');
    expect(stylePt(['Burst', 'Poke', 'Split Push', 'Split Pusher'])).toEqual(['explosão', 'poke', 'split push']);
  });

  it('sem inimigos não há resposta', () => {
    expect(versus()).toEqual([]);
  });

  it('cura marcante pede anti-cura, com a troca do guia e só o nome de quem pesa', () => {
    const [first] = versus('Soraka', 'Talon');
    expect(first.need).toBe('heal');
    expect(first.from.map((c) => c.id)).toEqual(['Soraka']);
    expect(first.why).toBe('Soraka tem cura no kit.');
    expect(first.swaps).toEqual([{ out: 'item-base', in: 'mortal-reminder' }]);
  });

  it('uma cura pequena sozinha não dispara nada', () => {
    expect(versus('Talon').find((a) => a.need === 'heal')).toBeUndefined();
  });

  it('um rótulo duplo atende às duas necessidades, e quem tem troca vem antes', () => {
    const out = versus('Soraka', 'Leona', 'Garen');
    const cc = out.find((a) => a.need === 'cc')!;
    expect(cc.from.map((c) => c.id)).toEqual(['Leona']);
    expect(cc.swaps).toEqual([{ out: 'item-base', in: 'mercurys-treads' }]);
    expect(out.find((a) => a.need === 'ap')!.swaps[0].in).toBe('mercurys-treads');
    expect(out.find((a) => a.need === 'tanks')!.swaps[0].in).toBe('lord-dominiks');
    const firstBare = out.findIndex((a) => !a.swaps.length);
    expect(out.slice(firstBare === -1 ? out.length : firstBare).every((a) => !a.swaps.length)).toBe(true);
    expect(out.find((a) => a.need === 'shield')!.swaps).toEqual([]);
  });

  it('crítico e velocidade de ataque saem da build dos inimigos', () => {
    const out = versus('Vayne');
    expect(out.find((a) => a.need === 'crit')!.why).toBe('Vayne monta build de crítico.');
    expect(out.find((a) => a.need === 'aspd')).toBeUndefined();
  });

  it('funciona com os dados publicados', () => {
    const out = answers(live, 'diamond', { ...emptyDraft('adc'), pick: 'Jinx', enemies: ['Soraka', 'Aatrox', 'Leona', 'Yasuo', 'Vayne'] });
    const heal = out.find((a) => a.need === 'heal')!;
    expect(heal.from.map((c) => c.id)).toEqual(expect.arrayContaining(['Soraka', 'Aatrox']));
    for (const a of out) for (const s of a.swaps) expect(live.items[s.in]).toBeDefined();
  });
});

describe('o que mudou no meta', () => {
  const stat = (wr: number, pr: number, d?: [number, number, number]) => ({ diamond: { wr, pr, br: 1, ...(d ? { d } : {}) } });
  const A = champ('A', 'mid', { stats: { mid: stat(52, 5, [1.5, 0, 0]) } });
  const B = champ('B', 'mid', { stats: { mid: stat(48, 4, [-2, 0, 0]), top: stat(50, 3, [0.4, 0, 0]) } });
  const C = champ('C', 'adc', { stats: { adc: stat(55, 0.4, [6, 0, 0]) } });
  const D = champ('D', 'jungle', { stats: { jungle: stat(51, 2) } });
  const meta = world([A, B, C, D], { deltaFrom: '2026-12-29' });

  it('sem data de comparação não há tela', () => {
    expect(metaShift(world([A]), 'diamond')).toBeNull();
  });

  it('usa a variação gravada pelo sync: sobe, cai e quem é novo na rota', () => {
    const s = metaShift(meta, 'diamond')!;
    expect(s.from).toBe('2026-12-29');
    expect(s.up.map((m) => `${m.champ.id}:${m.lane}:${m.dwr}`)).toEqual(['A:mid:1.5', 'B:top:0.4']);
    expect(s.down.map((m) => `${m.champ.id}:${m.lane}:${m.dwr}`)).toEqual(['B:mid:-2']);
    expect(s.fresh.map((m) => m.champ.id)).toEqual(['D']);
  });

  it('pouco pick fica de fora: a taxa balança demais', () => {
    expect(metaShift(meta, 'diamond')!.up.some((m) => m.champ.id === 'C')).toBe(false);
  });

  it('com um dia do histórico, compara com ele', () => {
    const base: Snapshot = { date: '2026-12-23', ranks: { diamond: { mid: { A: [49, 5, 1], B: [49, 4, 1] }, top: { B: [50, 3, 1] } } } };
    const s = metaShift(meta, 'diamond', base)!;
    expect(s.from).toBe('2026-12-23');
    expect(s.up.map((m) => `${m.champ.id}:${m.dwr}`)).toEqual(['A:3']);
    expect(s.down.map((m) => `${m.champ.id}:${m.dwr}`)).toEqual(['B:-1']);
    expect(s.fresh.map((m) => m.champ.id).sort()).toEqual(['C', 'D']);
  });

  it('a semana só existe com um dia entre 5 e 9 dias atrás, o mais perto de 7', () => {
    expect(weekBase(['2026-12-29', '2026-12-30'], '2026-12-30')).toBeNull();
    // 8 e 6 dias empatam na distância até 7: vale o mais antigo, que cobre a semana inteira
    expect(weekBase(['2026-12-21', '2026-12-22', '2026-12-24', '2026-12-29'], '2026-12-30')).toBe('2026-12-22');
    expect(weekBase(['2026-12-23', '2026-12-25'], '2026-12-30')).toBe('2026-12-23');
    expect(weekBase(['2026-12-10'], '2026-12-30')).toBeNull();
  });

  it('funciona com os dados publicados', () => {
    const s = metaShift(live, 'diamond');
    if (!live.deltaFrom) return expect(s).toBeNull();
    expect(s!.up.every((m) => m.dwr > 0 && m.stat.pr >= 1)).toBe(true);
    expect(s!.down.every((m) => m.dwr < 0)).toBe(true);
  });
});

describe('força por fase', () => {
  const plan = (early: string, mid: string, late: string) => parse(`## Condição de vitória\nGanhe.\n\n## Níveis 1 a 4\n${early}\nTroque curto.\n\n## Meio de jogo\n${mid}\nAgrupe.\n\n## Fim de jogo\n${late}\nProteja o atirador.`);

  it('lê as três linhas de força e devolve a curva', () => {
    expect(powerCurve(plan('Força: baixa', 'Força: média', 'Força: alta'))).toEqual([
      { phase: 'early', level: 1 },
      { phase: 'mid', level: 2 },
      { phase: 'late', level: 3 },
    ]);
    expect(powerCurve(plan('força: Alta.', 'Força: media', 'Força:baixa'))?.map((p) => p.level)).toEqual([3, 2, 1]);
  });

  it('plano antigo ou pela metade não desenha curva', () => {
    expect(powerCurve(plan('Troque.', 'Força: média', 'Força: alta'))).toBeNull();
    expect(powerCurve(parse('## Níveis 1 a 4\nForça: alta\nTroque.'))).toBeNull();
  });

  it('a linha de força não é texto do plano', () => {
    expect(isLevelLine('Força: alta')).toBe(true);
    expect(isLevelLine('Força: alta depois do primeiro item.')).toBe(false);
  });

  it('o prompt pede a linha de força nas três fases', () => {
    for (const title of PHASES) expect(SYSTEM).toContain(`## ${title}`);
    expect(SYSTEM).toContain('"Força: alta", "Força: média" ou "Força: baixa"');
  });
});

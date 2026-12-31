import { describe, expect, it } from 'vitest';
import { buildCatalog, parseEquip, parseTooltip, slugify } from '../scripts/items.mjs';

// Recortes reais da biblioteca oficial (só os campos que o catálogo lê)
const equip = (equipId: string, name: string, price: string, level: string, type: string, from: string[], text: string) => ({
  equipId,
  name,
  price,
  level,
  type,
  from,
  iconPath: `https://game.gtimg.cn/x/${equipId}.png`,
  description: [text],
});
const RUBY = equip('2302', '红水晶', '500', '初级', 'Defence', [], '生命值 +150 最大生命值\n\n');
const BOOTS = equip('2601', '速度之靴', '400', '初级', 'Active', [], '移动速度 +25 移动速度\n\n');
const MERCURY = equip('2405', '水银之靴', '1200', '中级', 'Active', ['2302', '2601'], '生命值 +150 最大生命值\n魔法抗性 +25 魔法抗性\n韧性 +30% 韧性\n移动速度 +45 移动速度\n\n');
const CHAINLACED = equip(
  '2413',
  '带链碾碎者',
  '2200',
  '高级',
  'Active',
  ['2405'],
  '生命值 +150 最大生命值\n魔法抗性 +30 魔法抗性\n韧性 +30% 韧性\n移动速度 +45 移动速度\n\n诺克萨斯的不懈：受到来自英雄的魔法伤害时获得20~140+5%最大的魔法护盾，持续5秒。（12秒冷却）\n\n',
);
const HEARTSTEEL = (id: string) =>
  equip(id, '心之钢', '2800', '高级', 'Defence', ['2302'], '生命值 +700 最大生命值\n +150% 基础生命回复\n冷却 +20 技能急速\n\n庞然吞食：对700范围内的敌方英雄进行持续2.5秒的强力攻击充能。\n\n');
const SICKLE = equip('2111', '幽魂镰刀', '500', '初级', 'Support', [], '\n该装备为辅助英雄专用，携带时小兵和野怪的击败赏金会减少。\n\n适应之力：获得10攻击力或20法术强度（自适应）\n\n');

const tooltip = (slug: string, name: string, cost: number, stats: string, uniques = '') => `
<div class="tt tt--item">
  <div class="tt__image"><img src="/images/items/${slug}.png""></div>
  <div class="tt__info">
    <div class="tt__info__cost"><img src="/images/cost.png"><span>${cost}</span></div>
    <div class="tt__info__title"><span>${name}</span></div>
    <div class="tt__info__stats">${stats}</div>
    <div class="tt__info__uniques">${uniques}</div>
  </div>
</div>`;
const stat = (value: string, label: string) => `<span><span>${value}</span> ${label}</span>`;

describe('biblioteca oficial', () => {
  it('lê os atributos do texto, com % separado do valor fixo', () => {
    const item = parseEquip(CHAINLACED);
    expect(item).toMatchObject({ id: 2413, zh: '带链碾碎者', cost: 2200, tier: 3, type: 'Active', from: [2405] });
    expect(item.stats).toEqual({ health: 150, magicResist: 30, tenacityPct: 30, moveSpeed: 45 });
    expect(item.official).toEqual(['诺克萨斯的不懈：受到来自英雄的魔法伤害时获得20~140+5%最大的魔法护盾，持续5秒。（12秒冷却）']);
  });

  it('entende a linha de atributo sem rótulo na frente', () => {
    expect(parseEquip(HEARTSTEEL('2366')).stats).toEqual({ health: 700, healthRegenPct: 150, abilityHaste: 20 });
  });

  it('item que começa por texto não vira atributo', () => {
    const item = parseEquip(SICKLE);
    expect(item.stats).toEqual({});
    expect(item.official).toHaveLength(2);
    expect(item.tier).toBe(1);
  });
});

describe('ficha em inglês', () => {
  it('lê nome, custo, atributos e efeitos', () => {
    const html = tooltip(
      'sunfire-aegis',
      'Sunfire Aegis',
      2900,
      stat('+350', 'Health') + stat('+40', 'Armor'),
      'UNIQUE - IMMOLATE: Deals damage to nearby enemies.<br />\n  Limited to 1.',
    );
    expect(parseTooltip(html, 85)).toEqual({
      id: 85,
      slug: 'sunfire-aegis',
      name: 'Sunfire Aegis',
      cost: 2900,
      stats: [
        ['+350', 'Health'],
        ['+40', 'Armor'],
      ],
      effects: ['UNIQUE - IMMOLATE: Deals damage to nearby enemies.', 'Limited to 1.'],
    });
  });

  it('id sem ficha devolve null', () => {
    expect(parseTooltip('', 999)).toBeNull();
  });
});

describe('catálogo', () => {
  const sheets = [
    parseTooltip(tooltip('ruby-crystal', 'Ruby Crystal', 500, stat('+150', 'Health')), 2),
    parseTooltip(tooltip('boots-of-speed', 'Boots of Speed', 400, ''), 90),
    // Preço atrasado de propósito: a ficha diz 1100, o jogo diz 1200
    parseTooltip(tooltip('mercurys-treads', "Mercury's Treads", 1100, stat('+25', 'Magic Resist'), 'Tenacity - 30%'), 98),
    parseTooltip(tooltip('heartsteel', 'Heartsteel', 2800, stat('+700', 'Health'), 'UNIQUE - Colossal Consumption'), 170),
  ];
  const pcNames = new Map([
    ['红水晶', new Set(['Ruby Crystal'])],
    ['水银之靴', new Set(["Mercury's Treads"])],
    ['带链碾碎者', new Set(['Chainlaced Crushers'])],
    ['心之钢', new Set(['Heartsteel'])],
  ]);
  const equips = [RUBY, BOOTS, MERCURY, CHAINLACED, HEARTSTEEL('2366'), HEARTSTEEL('2952'), SICKLE].map(parseEquip);
  const { items, unpaired } = buildCatalog(equips, sheets, pcNames);

  it('usa o slug da ficha, que é o mesmo das builds do app', () => {
    expect(items['mercurys-treads']).toMatchObject({ id: 2405, name: "Mercury's Treads", wrf: 98, effects: ['Tenacity - 30%'] });
  });

  it('fica com o preço oficial quando a ficha está atrasada', () => {
    expect(items['mercurys-treads'].cost).toBe(1200);
  });

  it('item sem ficha ganha o nome em inglês do LoL de PC e mantém o texto oficial', () => {
    const boots = items['chainlaced-crushers'];
    expect(boots).toMatchObject({ id: 2413, name: 'Chainlaced Crushers', cost: 2200, from: ['mercurys-treads'] });
    expect(boots.wrf).toBeUndefined();
    expect(boots.official).toHaveLength(1);
  });

  it('monta a receita nos dois sentidos', () => {
    expect(items['mercurys-treads'].from).toEqual(['ruby-crystal', 'item-2601']);
    expect(items['mercurys-treads'].into).toEqual(['chainlaced-crushers']);
    expect(items['ruby-crystal'].into).toEqual(['heartsteel', 'mercurys-treads', 'heartsteel-2952']);
  });

  it('sem nome nas duas fontes, casa por preço e atributos', () => {
    // Boots of Speed não está no mapa de nomes; a ficha de 400 sem atributos não tem assinatura, então fica só o oficial
    expect(items['item-2601']).toMatchObject({ name: '速度之靴', cost: 400 });
    const extra = buildCatalog(
      [parseEquip(equip('2999', '某物', '900', '中级', 'Attack', [], '攻击力 +25 攻击力\n\n'))],
      [parseTooltip(tooltip('some-blade', 'Some Blade', 900, stat('+25', 'Attack Damage')), 7)!],
    );
    expect(extra.items['some-blade']).toMatchObject({ id: 2999, name: 'Some Blade' });
  });

  it('nome em inglês conhecido e sem ficha não pega a ficha de outra peça com os mesmos números', () => {
    const other = buildCatalog(
      [parseEquip(equip('2709', '亵渎九头蛇', '3000', '高级', 'Attack', [], '攻击力 +55 攻击力\n\n'))],
      [parseTooltip(tooltip('voltaic-cyclosword', 'Voltaic Cyclosword', 3000, stat('+55', 'Attack Damage')), 245)!],
      new Map([['亵渎九头蛇', new Set(['Profane Hydra'])]]),
    );
    expect(Object.keys(other.items)).toEqual(['profane-hydra']);
    expect(other.unpaired).toHaveLength(1);
  });

  it('segunda versão do mesmo item vira variante, sem tomar o slug da primeira', () => {
    expect(items.heartsteel.id).toBe(2366);
    expect(items['heartsteel-2952']).toMatchObject({ id: 2952, variantOf: 'heartsteel' });
  });

  it('sem nome em inglês em lugar nenhum, guarda o nome oficial', () => {
    expect(items['item-2111']).toMatchObject({ name: '幽魂镰刀', zh: '幽魂镰刀' });
  });

  it('diz quais fichas ficaram sem item oficial', () => {
    expect(unpaired.map((s) => s.slug)).toEqual(['boots-of-speed']);
  });

  it('slug igual ao do site de guias', () => {
    expect(slugify("Mercury's Treads")).toBe('mercurys-treads');
    expect(slugify('B. F. Sword')).toBe('b-f-sword');
  });
});

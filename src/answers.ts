// Itens de resposta: o que o time inimigo tem (cura, escudo, controle, tanques…) e a troca que o guia
// do seu campeão registra para isso. Nada aqui é inventado: sem troca registrada, só o aviso aparece.
import { assignLanes } from './engine';
import type { Build, Champion, DraftState, Lane, Meta, Rank } from './types';

export type Need = 'heal' | 'shield' | 'cc' | 'ap' | 'ad' | 'crit' | 'aspd' | 'burst' | 'tanks';

export const NEED_LABEL: Record<Need, string> = {
  heal: 'Anti-cura',
  shield: 'Anti-escudo',
  cc: 'Contra controle',
  ap: 'Resistência mágica',
  ad: 'Armadura',
  crit: 'Contra crítico',
  aspd: 'Contra velocidade de ataque',
  burst: 'Contra explosão',
  tanks: 'Contra tanques',
};

/** O que o inimigo tem, em uma palavra, para a frase "este time também tem…". */
export const NEED_THREAT: Record<Need, string> = {
  heal: 'cura',
  shield: 'escudo',
  cc: 'controle de grupo',
  ap: 'dano mágico',
  ad: 'dano físico',
  crit: 'crítico',
  aspd: 'velocidade de ataque',
  burst: 'explosão',
  tanks: 'tanques',
};

/** Rótulos dos guias ("vs Healing", "vs AP / CC") viram as necessidades que eles atendem. */
const LABEL_NEEDS: [RegExp, Need][] = [
  [/heal/i, 'heal'],
  [/shield/i, 'shield'],
  [/crowd control|\bcc\b/i, 'cc'],
  [/ability power|\bap\b/i, 'ap'],
  [/attack damage/i, 'ad'],
  [/crit/i, 'crit'],
  [/attack speed/i, 'aspd'],
  [/burst/i, 'burst'],
  [/tank/i, 'tanks'],
];
export const needsOf = (label: string): Need[] => LABEL_NEEDS.filter(([re]) => re.test(label)).map(([, need]) => need);

/** O rótulo do guia em português: "vs AP / CC" vira "Resistência mágica / Contra controle". Sem tradução, fica como veio. */
export function labelPt(label: string): string {
  if (/mobility/i.test(label)) return 'Mais mobilidade';
  const needs = needsOf(label);
  return needs.length ? needs.map((n) => NEED_LABEL[n]).join(' / ') : label;
}

/** Estilo da build, como os guias marcam. O que não está aqui aparece como veio. */
const STYLE_PT: Record<string, string> = {
  'AP Bruiser': 'bruiser de dano mágico', Aggressive: 'agressivo', 'All-In': 'all-in', Ambush: 'emboscada', 'Anti-AD': 'contra dano físico',
  'Anti-Auto Attack': 'contra ataque básico', 'Anti-Crowd Control': 'anti-controle', 'Anti-Mage': 'contra magos', 'Anti-Melee': 'contra corpo a corpo',
  'Anti-Tank': 'contra tanques', AoE: 'dano em área', 'AoE Damage': 'dano em área', Artillery: 'artilharia', Assassin: 'assassino',
  'Auto-Attack': 'ataque básico', 'Beginner-Friendly': 'bom para começar', Buff: 'fortalece aliados', Burn: 'queimadura', Burst: 'explosão',
  Catch: 'pegar alvo', Chase: 'perseguição', 'Crowd Control': 'controle de grupo', 'Damage Over Time': 'dano contínuo', Disruption: 'disrupção',
  Duelist: 'duelista', 'Early Game': 'começo de jogo', Enchanter: 'encantador', Execute: 'execução', Fear: 'medo', Fighter: 'lutador',
  Frontline: 'linha de frente', 'Global Presence': 'presença global', Heal: 'cura', Healing: 'cura', 'High Skill': 'exige mão', Hook: 'gancho',
  'Infinite Scaling': 'escala infinita', Invulnerability: 'invulnerabilidade', Isolation: 'isolar alvo', 'Long Range': 'longo alcance', Mage: 'mago',
  Marksman: 'atirador', Melee: 'corpo a corpo', Mobility: 'mobilidade', 'Pick Potential': 'pegar alvo', Playmaker: 'cria jogadas',
  Playmaking: 'cria jogadas', Protect: 'proteção', Range: 'alcance', Ranged: 'à distância', 'Ranged / Melee': 'à distância e corpo a corpo',
  Reflect: 'reflete dano', Roam: 'roaming', Roamer: 'roaming', Roaming: 'roaming', Scaling: 'escala', Shield: 'escudo', Shielding: 'escudo',
  Siege: 'cerco', 'Split Push': 'split push', 'Split Pusher': 'split push', Stacking: 'acúmulo', Stealth: 'furtividade', Support: 'suporte',
  Sustain: 'sustentação', Tank: 'tanque', 'True Damage': 'dano verdadeiro', Utility: 'utilidade',
};
export const stylePt = (tags: string[]) => [...new Set(tags.map((t) => STYLE_PT[t] ?? t.toLowerCase()))];

const CRIT_ITEMS = ['infinity-edge'];
const SPEED_ITEMS = ['guinsoos-rageblade', 'blade-of-the-ruined-king', 'kraken-slayer', 'runaans-hurricane', 'nashors-tooth', 'terminus'];

export interface Answer {
  need: Need;
  label: string;
  /** Os inimigos que geraram o aviso, do mais marcante para o menos. */
  from: Champion[];
  why: string;
  /** Trocas que o guia do seu campeão registra para isso: sai `out`, entra `in`. Vazio quando o guia não tem. */
  swaps: { out: string; in: string }[];
}

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names[0] ?? '');
const buildFor = (c: Champion, lane: Lane): Build | undefined => c.builds.find((b) => b.lane === lane) ?? c.builds[0];

/**
 * O que os inimigos escolhidos pedem de resposta, com as trocas do guia do seu pick quando existem.
 * Avisos com troca registrada vêm primeiro.
 */
export function answers(meta: Meta, rank: Rank, draft: DraftState): Answer[] {
  const me = draft.pick ? meta.champions[draft.pick] : null;
  const enemies = draft.enemies.filter((id): id is string => !!id).map((id) => meta.champions[id]).filter(Boolean);
  if (!enemies.length) return [];
  const lanes = assignLanes(enemies, rank, undefined, draft.locks);
  const items = (c: Champion) => {
    const b = buildFor(c, lanes.get(c.id) ?? c.lanes[0]);
    return b ? [...b.core, ...b.final] : [];
  };
  const support = (c: Champion) => c.tags.includes('Support');

  /** Peso de cada inimigo em uma necessidade; quem pesa zero não entra. */
  const weigh = (weight: (c: Champion) => number) =>
    enemies.map((c) => ({ c, w: weight(c) })).filter((x) => x.w > 0).sort((a, b) => b.w - a.w);
  /** Havendo alguém marcante (peso 2+), só ele é citado: um efeito menor ao lado dele seria ruído. */
  const marked = (rows: { c: Champion; w: number }[]) => (rows.some((r) => r.w >= 2) ? rows.filter((r) => r.w >= 2) : rows);
  const total = (rows: { w: number }[]) => rows.reduce((sum, r) => sum + r.w, 0);

  const found: { need: Need; from: Champion[]; why: (names: string) => string }[] = [];
  const add = (need: Need, rows: { c: Champion; w: number }[], on: boolean, why: (names: string) => string) => {
    if (on) found.push({ need, from: rows.map((r) => r.c), why });
  };

  // Cura e escudo: um campeão marcado por duas habilidades, um suporte que cura ou protege, ou a soma do time
  const healAll = weigh((c) => (c.kit?.[0] ?? 0) + (support(c) && c.kit?.[0] ? 1 : 0));
  const heal = marked(healAll);
  add('heal', heal, healAll.some((r) => r.w >= 2) || total(healAll) >= 3, (n) => `${n} ${heal.length > 1 ? 'têm' : 'tem'} cura no kit.`);
  const shieldAll = weigh((c) => (c.kit?.[1] ?? 0) + (support(c) && c.kit?.[1] ? 1 : 0));
  const shield = marked(shieldAll);
  add('shield', shield, shieldAll.some((r) => r.w >= 2) || total(shieldAll) >= 3, (n) => `${n} ${shield.length > 1 ? 'têm' : 'tem'} escudo no kit.`);

  // Controle: quase todo campeão tem algum; o aviso é para quem tem muito
  const cc = weigh((c) => ((c.kit?.[2] ?? 0) >= 2 ? c.kit![2] : 0));
  add('cc', cc, cc.some((r) => r.w >= 3) || cc.length >= 2, (n) => `${n} ${cc.length > 1 ? 'trazem' : 'traz'} muito controle de grupo.`);

  const ap = weigh((c) => (c.dmg === 'ap' ? 1 : 0));
  add('ap', ap, ap.length >= 2, (n) => `${n} causam dano mágico.`);
  const ad = weigh((c) => (c.dmg === 'ad' ? 1 : 0));
  add('ad', ad, ad.length >= 3, (n) => `${n} causam dano físico.`);

  const crit = weigh((c) => (items(c).some((i) => CRIT_ITEMS.includes(i)) ? 1 : 0));
  add('crit', crit, crit.length >= 1, (n) => `${n} ${crit.length > 1 ? 'montam' : 'monta'} build de crítico.`);
  const speed = weigh((c) => (items(c).some((i) => SPEED_ITEMS.includes(i)) ? 1 : 0));
  add('aspd', speed, speed.length >= 2, (n) => `${n} dependem de velocidade de ataque.`);

  const burst = weigh((c) => (c.tags.includes('Assassin') ? 1 : 0));
  add('burst', burst, burst.length >= 2, (n) => `${n} são assassinos: o dano vem de uma vez.`);
  const tanks = weigh((c) => (c.tags.includes('Tank') ? 1 : 0));
  add('tanks', tanks, tanks.length >= 2, (n) => `${n} são tanques.`);

  const build = me ? buildFor(me, draft.lane) : undefined;
  const out = found.map(({ need, from, why }): Answer => ({
    need,
    label: NEED_LABEL[need],
    from,
    why: why(list(from.slice(0, 3).map((c) => c.name))),
    swaps: (build?.situational ?? [])
      .filter((s) => s.items.length === 2 && needsOf(s.label).includes(need))
      .map((s) => ({ out: s.items[0], in: s.items[1] })),
  }));
  return out.sort((a, b) => Number(b.swaps.length > 0) - Number(a.swaps.length > 0));
}

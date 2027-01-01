// A folha de fatos de uma partida: as contas que o modelo recebe prontas, em frases curtas, e o registro de todo número
// que ela e os dados trazem. A leitura só pode citar número que esteja nesse registro (`reading.ts` confere).
// Sem dependências: roda igual no Deno (função), no navegador e no Node (testes).
import { fmtClock, goldSources, LANE_PT, me, OBJECTIVE_PT, rival, type GoldFrom, type Lane, type MatchData, type ObjectiveKind, type Player } from './core.ts';
import {
  BUILD_PT, buildView, findItem, focusPhase, hasKinds, kindCount, lanePairs, lastObjectives, leadEnds, objectives, PHASE_PT, phaseMarks, phases, topDamage, topSources,
  type Catalog, type CatalogItem, type Guide,
} from './facts.ts';

export type Rank = 'diamond' | 'master' | 'challenger' | 'peak';
export const RANK_IDS: Rank[] = ['diamond', 'master', 'challenger', 'peak'];
const RANK_PT: Record<Rank, string> = { diamond: 'Diamante+', master: 'Mestre+', challenger: 'Desafiante', peak: 'Lendária' };

/** As abas de evidência da página da partida: é para onde uma frase da leitura aponta. */
export type Evidence = 'tempo' | 'voce' | 'time' | 'ouro' | 'draft' | 'build';
export const EVIDENCE: Evidence[] = ['tempo', 'voce', 'time', 'ouro', 'draft', 'build'];

/** O que a folha precisa do Meta: nome, tipo de dano, vitória por rota e elo, e o guia de itens. */
export interface CoachMeta {
  champions: Record<string, {
    id: string;
    name: string;
    dmg?: string;
    stats?: Partial<Record<Lane, Partial<Record<Rank, { wr: number }>>>>;
    builds?: Guide[];
  } | undefined>;
}

const SOURCE_PT: Record<keyof GoldFrom, string> = { kills: 'abates', minions: 'tropas', monsters: 'monstros', turrets: 'torres' };
const STAT_PT: Record<string, string> = {
  health: 'vida', armor: 'armadura', magicResist: 'resistência mágica', attackDamage: 'dano de ataque', abilityPower: 'poder de habilidade',
  abilityHaste: 'aceleração de habilidade', attackSpeedPct: 'velocidade de ataque %', moveSpeed: 'velocidade de movimento',
  moveSpeedPct: 'velocidade de movimento %', critChancePct: 'chance de crítico %', mana: 'mana', manaRegenPct: 'regeneração de mana %',
  armorPen: 'penetração de armadura', armorPenPct: 'penetração de armadura %', magicPen: 'penetração mágica', magicPenPct: 'penetração mágica %',
  tenacityPct: 'tenacidade %', healthRegenPct: 'regeneração de vida %', attackDamagePct: 'dano de ataque %', physicalVampPct: 'vampirismo físico %',
};

/** 9496 -> "9.496", sem depender do idioma do servidor. */
const group = (v: number) => String(Math.round(Math.abs(v))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const round1 = (v: number) => Math.round(Math.abs(v) * 10) / 10;
/** 5.3 -> "5,3"; 5 -> "5". */
const decimal = (v: number) => String(round1(v)).replace('.', ',');

/**
 * Os números escritos num texto em português: "9.496" é 9496, "5,3" é 5.3 e "12:55" é um horário, devolvido à parte
 * em segundos. Sinal não conta: "1.617 a menos" e "−1.617" citam o mesmo número.
 */
export function numbersIn(text: string): { values: number[]; times: number[] } {
  const times: number[] = [];
  const rest = text.replace(/(?<!\d)(\d{1,2}):([0-5]\d)(?!\d)/g, (_, a: string, b: string) => {
    times.push(Number(a) * 60 + Number(b));
    return ' ';
  });
  const values: number[] = [];
  for (const m of rest.matchAll(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+[.,]\d+|\d+/g)) {
    const t = m[0];
    const v = /^\d{1,3}(\.\d{3})+/.test(t) ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t.replace(',', '.'));
    if (Number.isFinite(v)) values.push(v);
  }
  return { values, times };
}

/** Até quanto um número inteiro é contagem que qualquer frase pode fazer ("os 5 últimos", "2 dos 3 itens"). */
const FREE_UP_TO = 10;

/** Todo número que o modelo recebeu. O que a leitura citar fora daqui foi inventado ou é conta nova. */
export class Ledger {
  private numbers = new Set<number>();
  private times = new Set<number>();
  /** Minutos de jogo: "aos 12 minutos" vale para qualquer minuto da partida. */
  private minutes = 0;

  add(v: unknown): void {
    if (typeof v === 'number' && Number.isFinite(v)) this.numbers.add(round1(v));
  }
  time(seconds: number): void {
    this.times.add(Math.round(seconds));
  }
  setMinutes(n: number): void {
    this.minutes = Math.max(this.minutes, Math.ceil(n));
  }
  /** Registra tudo o que um valor qualquer traz: números soltos e os escritos dentro de textos. */
  walk(v: unknown): void {
    if (typeof v === 'number') this.add(v);
    else if (typeof v === 'string') this.text(v);
    else if (Array.isArray(v)) v.forEach((x) => this.walk(x));
    else if (v && typeof v === 'object') Object.values(v).forEach((x) => this.walk(x));
  }
  text(s: string): void {
    const found = numbersIn(s);
    found.values.forEach((v) => this.add(v));
    found.times.forEach((t) => this.time(t));
  }

  /** "9.496", e o número fica registrado. */
  int(v: number): string {
    this.add(Math.round(v));
    return group(v);
  }
  /** "53,7" */
  dec(v: number): string {
    this.add(round1(v));
    return decimal(v);
  }
  /** Vantagem em milhares com sinal: "+5,3", "−1,6", "0". Vale também por extenso: 5,3 mil é 5.300. */
  lead(v: number): string {
    this.add(round1(v));
    this.add(Math.round(round1(v) * 1000));
    return `${v > 0 ? '+' : v < 0 ? '−' : ''}${decimal(v)}`;
  }
  clock(seconds: number): string {
    this.time(seconds);
    return fmtClock(Math.round(seconds));
  }

  has(v: number): boolean {
    const n = round1(v);
    if (Number.isInteger(n) && n <= Math.max(FREE_UP_TO, this.minutes)) return true;
    if (this.numbers.has(n)) return true;
    // "14,3 mil" para 14.293: o mesmo número, dito em milhares
    if (n < 1000) for (const big of this.numbers) if (big >= 1000 && Math.round(big / 100) / 10 === n) return true;
    return false;
  }
  hasTime(seconds: number): boolean {
    // Horário cheio ("aos 10:00") vale como minuto da partida
    return this.times.has(seconds) || (seconds % 60 === 0 && seconds / 60 <= this.minutes);
  }
  /** Os números e horários de um texto que não estão no registro. */
  strangers(text: string): string[] {
    const found = numbersIn(text);
    return [...found.values.filter((v) => !this.has(v)).map((v) => decimal(v)), ...found.times.filter((t) => !this.hasTime(t)).map((t) => fmtClock(t))];
  }
}

export interface Swing {
  /** Minutos de jogo em que a janela começa e termina. */
  from: number;
  to: number;
  /** Vantagem em milhares nas duas pontas. */
  before: number;
  after: number;
}

/**
 * A maior subida e a maior queda da vantagem de ouro em até três minutos. Cada uma é null quando não chega a 2 mil.
 * Entre duas janelas de mesmo tamanho, vale a mais curta e a que veio antes.
 */
export function swings(lead: number[]): { rise: Swing | null; drop: Swing | null } {
  let rise: Swing | null = null;
  let drop: Swing | null = null;
  for (let i = 0; i < lead.length; i++) {
    for (let j = i + 1; j <= Math.min(i + 3, lead.length - 1); j++) {
      const change = lead[j] - lead[i];
      const window = { from: i + 1, to: j + 1, before: lead[i], after: lead[j] };
      if (change >= 2 && (!rise || change > rise.after - rise.before)) rise = window;
      if (change <= -2 && (!drop || change < drop.after - drop.before)) drop = window;
    }
  }
  return { rise, drop };
}

export interface Sheet {
  /** As linhas de fatos, por aba de evidência. */
  text: string;
  /** As abas que esta partida tem: a frase só pode apontar para uma delas. */
  tabs: Evidence[];
  ledger: Ledger;
}

/** O item do catálogo em uma linha: preço, atributos, receita e os dois primeiros efeitos. */
function itemLine(L: Ledger, cat: Catalog, slug: string): string | null {
  const it: (CatalogItem & { effects?: string[] }) | undefined = cat[slug];
  if (!it) return null;
  const parts: string[] = [];
  if (it.cost !== null) parts.push(`${L.int(it.cost)} de ouro`);
  const stats = Object.entries(it.stats ?? {}).map(([k, v]) => `${STAT_PT[k] ?? k} ${L.dec(v)}`);
  if (stats.length) parts.push(stats.join(', '));
  const from = (it.from ?? []).map((f) => cat[f]?.name).filter(Boolean);
  if (from.length) parts.push(`feito de ${from.join(' + ')}`);
  const effects = (it.effects ?? []).slice(0, 2).map((e) => e.replace(/\s+/g, ' ').trim().slice(0, 170));
  effects.forEach((e) => L.text(e));
  if (effects.length) parts.push(`efeitos (em inglês, como no jogo): ${effects.join(' | ')}`);
  return `${it.name}: ${parts.join('; ')}.`;
}

/**
 * A folha de fatos da partida. Só entram dados já conferidos (`toMatch`), o Meta e o catálogo de itens.
 * Cada bloco começa com a aba de evidência entre colchetes.
 */
export function sheet(m: MatchData, meta: CoachMeta, cat: Catalog | null, rank: Rank): Sheet {
  const L = new Ledger();
  const out: string[] = [];
  const tabs: Evidence[] = [];
  const champ = (p: Player | null) => (p?.champion && meta.champions[p.champion]) || null;
  const who = (p: Player) => champ(p)?.name ?? `${LANE_PT[p.lane]} ${p.team === 'ally' ? 'aliado' : 'inimigo'}`;
  const side = (s: 'ally' | 'enemy') => (s === 'ally' ? 'seu time' : 'inimigo');
  const gap = (diff: number) => (diff === 0 ? 'igual' : `${L.int(diff)} ${diff > 0 ? 'a mais' : 'a menos'}`);
  const you = me(m);
  const foe = rival(m);
  const allies = m.players.filter((p) => p.team === 'ally');
  const enemies = m.players.filter((p) => p.team === 'enemy');
  const sum = (list: Player[], pick: (p: Player) => number) => list.reduce((s, p) => s + pick(p), 0);
  L.setMinutes(Math.max(m.timeline?.lead.length ?? 0, m.duration ? m.duration / 60 : 0));

  // ---- Linha do tempo ----
  const tl = m.timeline;
  const ends = leadEnds(tl, m.duration);
  if (tl && ends) {
    tabs.push('tempo');
    out.push('[tempo] Linha do tempo: vantagem de ouro do seu time em milhares (negativo = atrás).');
    // O último ponto do gráfico é o fim da partida, não um minuto cheio
    const when = (at: number, value: number) => (m.duration && value === ends.last && at >= Math.round(m.duration / 60) ? 'no fim da partida' : `no minuto ${at}`);
    out.push(`- Pico: ${L.lead(ends.best)} mil ${when(ends.bestAt, ends.best)}. Ponto mais baixo: ${L.lead(ends.worst)} mil ${when(ends.worstAt, ends.worst)}. Fim da partida: ${L.lead(ends.last)} mil.`);
    const { rise, drop } = swings(tl.lead);
    const window = (w: Swing) => `de ${L.lead(w.before)} para ${L.lead(w.after)} mil, do minuto ${w.from} ao ${w.to}`;
    // O que decide vem primeiro: a queda numa derrota, a subida numa vitória
    const order = m.result === 'loss' ? [['Maior queda', drop], ['Maior subida', rise]] as const : [['Maior subida', rise], ['Maior queda', drop]] as const;
    for (const [label, w] of order) out.push(`- ${label} em até 3 minutos: ${w ? window(w) : 'nenhuma de 2 mil ou mais'}.`);
    const parts = phases(tl, m.duration, m.result);
    parts.forEach((p, i) => {
      const marks = phaseMarks(p, tl, i === parts.length - 1);
      const at = (list: number[], kinds: (ObjectiveKind | null)[]) => (list.length ? list.map((s, k) => `${kinds[k] ? `${OBJECTIVE_PT[kinds[k]!]} ` : ''}${L.clock(s)}`).join(', ') : 'nenhum');
      out.push(
        `- Trecho "${PHASE_PT[p.kind]}", de ${L.clock(p.from * 60)} a ${L.clock(p.to * 60)}: vantagem de ${L.lead(p.start)} para ${L.lead(p.end)} mil; ` +
          `marcas de abate ${marks.allyKills} do seu time e ${marks.enemyKills} do inimigo; objetivos do seu time: ${at(marks.allyObjectives, marks.allyKinds)}; objetivos do inimigo: ${at(marks.enemyObjectives, marks.enemyKinds)}.`,
      );
    });
    const focus = parts[focusPhase(parts, m.result)];
    if (focus && m.result !== 'remake') {
      out.push(`- Trecho que mais pesou nesta ${m.result === 'win' ? 'vitória' : 'derrota'}: "${PHASE_PT[focus.kind]}", de ${L.clock(focus.from * 60)} a ${L.clock(focus.to * 60)}.`);
    }
    // A virada: depois do pico numa derrota (ou do ponto mais baixo numa vitória), quem fez os objetivos e as lutas
    const turn = m.result === 'loss' && ends.best >= 2 ? { at: ends.bestAt, label: 'pico' } : m.result === 'win' && ends.worst <= -2 ? { at: ends.worstAt, label: 'ponto mais baixo' } : null;
    if (turn) {
      const after = (list: number[]) => L.int(list.filter((s) => s >= turn.at * 60).length);
      // Com o tipo guardado, o que cada time fez depois da virada vai pelo nome
      const named = (team: 'ally' | 'enemy') => {
        const text = kindCount(objectives(tl).filter((o) => o.side === team && o.s >= turn.at * 60).map((o) => o.kind));
        return text ? ` (${text})` : '';
      };
      out.push(`- Depois do ${turn.label} (minuto ${turn.at}), objetivos: ${after(tl.allyObjectives)} do seu time${named('ally')} e ${after(tl.enemyObjectives)} do inimigo${named('enemy')}; marcas de abate: ${after(tl.allyKills)} do seu time e ${after(tl.enemyKills)} do inimigo.`);
    }
    const run = lastObjectives(tl);
    if (tl.allyObjectives.length + tl.enemyObjectives.length > 0) {
      out.push(
        `- Objetivos no total: ${tl.allyObjectives.length} do seu time e ${tl.enemyObjectives.length} do inimigo.` +
          (run ? ` ${run.count === 1 ? 'O último foi' : `Os ${run.count} últimos foram`} do ${side(run.side)}.` : '') +
          (hasKinds(tl) ? '' : ' O gráfico não diz qual objetivo é cada marca nem quem o fez.'),
      );
      if (hasKinds(tl)) {
        const all = objectives(tl);
        const count = (team: 'ally' | 'enemy') => kindCount(all.filter((o) => o.side === team).map((o) => o.kind)) || 'nenhum com tipo reconhecido';
        const unknown = all.filter((o) => !o.kind).length;
        out.push(
          `- Objetivos por tipo, pelo ícone do gráfico: seu time, ${count('ally')}; inimigo, ${count('enemy')}.` +
            (unknown ? ` ${unknown === 1 ? 'Uma marca ficou' : `${unknown} marcas ficaram`} sem tipo reconhecido.` : '') +
            ' O gráfico não diz o elemento do dragão nem qual jogador fez cada objetivo.',
        );
      }
    }
    L.add(tl.allyKills.length);
    L.add(tl.enemyKills.length);
    out.push(`- O gráfico tem ${tl.allyKills.length} e ${tl.enemyKills.length} marcas de abate para ${m.allyKills} e ${m.enemyKills} abates: as marcas indicam lutas, não cada abate.`);
  }

  // ---- Você contra o rival de rota ----
  if (you) {
    tabs.push('voce');
    out.push('', `[voce] Você: ${who(you)}, ${LANE_PT[you.lane]}.${foe ? ` Rival de rota: ${who(foe)}.` : ''}`);
    const byGold = [...m.players].sort((a, b) => b.gold - a.gold);
    out.push(`- Seu ouro: ${L.int(you.gold)}, o ${byGold.indexOf(you) + 1}º dos dez jogadores e o ${[...allies].sort((a, b) => b.gold - a.gold).indexOf(you) + 1}º do seu time.`);
    if (foe) {
      const row = (label: string, a: number | null | undefined, b: number | null | undefined, unit = '') => {
        if (a === null || a === undefined || b === null || b === undefined) return;
        out.push(`- ${label}: ${L.int(a)}${unit} contra ${L.int(b)}${unit} (${a === b ? 'igual' : `${L.int(a - b)}${unit ? ' pontos' : ''} ${a > b ? 'a mais' : 'a menos'}`}).`);
      };
      out.push(`- Abates/mortes/assistências: ${you.kills}/${you.deaths}/${you.assists} contra ${foe.kills}/${foe.deaths}/${foe.assists}.`);
      [you.kills, you.deaths, you.assists, foe.kills, foe.deaths, foe.assists].forEach((v) => L.add(v));
      row('Ouro total', you.gold, foe.gold);
      row('Ouro de tropas', you.from?.minions, foe.from?.minions);
      row('Ouro de monstros', you.from?.monsters, foe.from?.monsters);
      row('Ouro de torres', you.from?.turrets, foe.from?.turrets);
      row('Ouro de abates', you.from?.kills, foe.from?.kills);
      row('Dano causado', you.damage, foe.damage);
      row('Dano recebido', you.taken, foe.taken);
      row('Cura e escudos', you.heal, foe.heal);
      row('Participação em lutas', you.fight, foe.fight, '%');
    }
    if (you.healPct !== null && you.damagePct !== null) {
      // "A maior" só sem empate e acima de zero
      const most = (pick: (p: Player) => number | null) => (pick(you) ?? 0) > 0 && allies.every((p) => p === you || (pick(p) ?? 0) < (pick(you) ?? 0));
      out.push(`- Suas fatias no time: ${L.int(you.damagePct)}% do dano${most((p) => p.damagePct) ? ' (a maior)' : ''}, ${L.int(you.healPct)}% da cura e dos escudos${most((p) => p.healPct) ? ' (a maior)' : ''}${you.goldPct !== null ? `, ${L.int(you.goldPct)}% do ouro` : ''}.`);
    }
  }

  // ---- O time, rota a rota ----
  tabs.push('time');
  out.push('', '[time] As rotas lado a lado (seu time contra o inimigo).');
  for (const pair of lanePairs(m)) {
    const one = (p: Player | null) => {
      if (!p) return 'sem jogador';
      [p.kills, p.deaths, p.assists].forEach((v) => L.add(v));
      const extra = [p.damagePct !== null ? `${L.int(p.damagePct)}% do dano` : '', p.fight !== null ? `${L.int(p.fight)}% das lutas` : '', p.badge ? p.badge.toUpperCase() : ''].filter(Boolean);
      return `${who(p)}${p.me ? ' (você)' : ''} ${p.kills}/${p.deaths}/${p.assists}, ${L.int(p.gold)} de ouro${extra.length ? `, ${extra.join(', ')}` : ''}`;
    };
    out.push(`- ${LANE_PT[pair.lane]}: ${one(pair.ally)} contra ${one(pair.enemy)}${pair.goldDiff !== null ? `. Ouro: ${gap(pair.goldDiff)}` : ''}.`);
  }
  const allyGold = sum(allies, (p) => p.gold);
  const enemyGold = sum(enemies, (p) => p.gold);
  out.push(`- Times: ${m.allyKills} abates e ${L.int(allyGold)} de ouro contra ${m.enemyKills} abates e ${L.int(enemyGold)} de ouro (${gap(allyGold - enemyGold)} em ouro, ${gap(m.allyKills - m.enemyKills)} em abates).`);
  L.add(m.allyKills);
  L.add(m.enemyKills);
  const killDiff = m.allyKills - m.enemyKills;
  const more = (d: number) => (d > 0 ? 'mais' : 'menos');
  if (killDiff !== 0 && Math.sign(killDiff) !== Math.sign(allyGold - enemyGold) && Math.abs(allyGold - enemyGold) >= 1000) {
    out.push(`- Contraste: o seu time fez ${more(killDiff)} abates e terminou com ${more(allyGold - enemyGold)} ouro.`);
  }
  for (const t of ['ally', 'enemy'] as const) {
    const total = t === 'ally' ? m.allyKills : m.enemyKills;
    const killer = [...(t === 'ally' ? allies : enemies)].sort((a, b) => b.kills - a.kills)[0];
    // Quatro em cada dez abates do time na mão de um jogador só
    if (killer && total > 0 && killer.kills * 10 >= total * 4) out.push(`- ${who(killer)} fez ${L.int(killer.kills)} dos ${L.int(total)} abates do ${side(t)}.`);
  }
  // Com três ou mais empatados no topo, ninguém se destaca e a frase não entra
  const dead = (list: Player[]) => {
    const most = Math.max(...list.map((p) => p.deaths));
    const top = list.filter((p) => p.deaths === most);
    return top.length <= 2 && most > 0 ? `${top.map(who).join(' e ')} (${L.int(most)})` : null;
  };
  const fallen = [[dead(allies), 'no seu time'], [dead(enemies), 'no inimigo']].filter(([names]) => names).map(([names, side]) => `${names} ${side}`);
  if (fallen.length) out.push(`- Quem mais morreu: ${fallen.join('; ')}.`);
  for (const t of ['ally', 'enemy'] as const) {
    const top = topDamage(m, t);
    if (!top) continue;
    const p = top.player;
    out.push(`- Quem mais fez dano no ${side(t)}: ${who(p)}, ${LANE_PT[p.lane]}, com ${L.int(top.share)}% do dano${p.goldPct !== null ? ` e ${L.int(p.goldPct)}% do ouro do time` : ''} (${p.kills}/${p.deaths}/${p.assists}).`);
  }
  const widest = lanePairs(m).filter((p) => p.goldDiff !== null).sort((a, b) => Math.abs(b.goldDiff!) - Math.abs(a.goldDiff!))[0];
  if (widest?.goldDiff) out.push(`- Maior diferença de ouro numa rota: ${LANE_PT[widest.lane]}, ${L.int(widest.goldDiff)} a favor do ${side(widest.goldDiff > 0 ? 'ally' : 'enemy')}.`);

  // ---- Ouro por origem ----
  const sources = goldSources(m);
  const tops = topSources(m);
  if (sources && tops) {
    tabs.push('ouro');
    out.push('', '[ouro] De onde veio o ouro (seu time contra o inimigo).');
    for (const key of ['kills', 'minions', 'monsters', 'turrets'] as const) {
      const s = sources[key];
      out.push(`- Ouro de ${SOURCE_PT[key]}: ${L.int(s.ally)} contra ${L.int(s.enemy)} (${gap(s.diff)}). Quem mais fez: ${who(tops[key].ally)} com ${L.int(tops[key].ally.from![key])} e ${who(tops[key].enemy)} com ${L.int(tops[key].enemy.from![key])}.`);
    }
    if (killDiff !== 0 && Math.sign(killDiff) !== Math.sign(sources.turrets.diff) && Math.abs(sources.turrets.diff) >= 1000) {
      out.push(`- Contraste: o seu time fez ${more(killDiff)} abates (${m.allyKills} a ${m.enemyKills}) e ${more(sources.turrets.diff)} ouro de torres (${L.int(sources.turrets.ally)} a ${L.int(sources.turrets.enemy)}).`);
    }
    if (m.allyKills > 0 && m.enemyKills > 0) {
      out.push(`- Ouro por abate: ${L.int(sources.kills.ally / m.allyKills)} para o seu time e ${L.int(sources.kills.enemy / m.enemyKills)} para o inimigo.`);
    }
  }

  // ---- Draft contra o Meta ----
  const wrOf = (p: Player | null) => (p && champ(p)?.stats?.[p.lane]?.[rank]?.wr) ?? null;
  const tierOf = (p: Player | null) => (p && champ(p)?.builds?.find((b) => b.lane === p.lane)?.tier) || null;
  const draft = lanePairs(m).map((pair) => ({ pair, ally: wrOf(pair.ally), enemy: wrOf(pair.enemy) }));
  if (draft.some((d) => d.ally !== null || d.enemy !== null)) {
    tabs.push('draft');
    out.push('', `[draft] O draft no Meta do elo ${RANK_PT[rank]}: taxa de vitória de cada campeão na rota em que jogou.`);
    for (const d of draft) {
      const one = (p: Player | null, wr: number | null) => (p ? `${who(p)}${wr !== null ? ` ${L.dec(wr)}%` : ' sem número nesta rota'}${tierOf(p) ? `, tier ${tierOf(p)}` : ''}` : 'sem jogador');
      out.push(`- ${LANE_PT[d.pair.lane]}: ${one(d.pair.ally, d.ally)} contra ${one(d.pair.enemy, d.enemy)}.`);
    }
    const mean = (list: (number | null)[]) => {
      const known = list.filter((v): v is number => v !== null);
      return known.length ? known.reduce((s, v) => s + v, 0) / known.length : null;
    };
    const [a, e] = [mean(draft.map((d) => d.ally)), mean(draft.map((d) => d.enemy))];
    if (a !== null && e !== null) out.push(`- Média da taxa de vitória: ${L.dec(a)}% do seu time contra ${L.dec(e)}% do inimigo. O Meta é uma média de muitas partidas, não desta.`);
  }

  // ---- Build contra o guia ----
  if (you && m.items.length) {
    tabs.push('build');
    const view = buildView(meta, cat, m.items, you.champion, you.lane);
    out.push('', `[build] O inventário do fim da partida de ${who(you)}${view.guideLane ? `, contra o guia do Meta para ${LANE_PT[view.guideLane]}${view.exact ? '' : ' (não há guia para a rota jogada)'}` : ''}. O print não mostra a ordem de compra.`);
    out.push(`- Itens: ${view.lines.map((l) => `${l.name}${l.cost !== null ? ` ${L.int(l.cost)}` : ''} (${BUILD_PT[l.role]}${l.towards && cat?.[l.towards] ? `, entra em ${cat[l.towards].name}` : ''})`).join('; ')}.`);
    out.push(`- Gasto em itens: ${L.int(view.total)} de ${L.int(you.gold)} de ouro ganhos.`);
    const guide = (view.guideLane && champ(you)?.builds?.find((b) => b.lane === view.guideLane)) || null;
    const nameOf = (slug: string) => cat?.[slug]?.name ?? slug;
    if (guide && cat) {
      L.add(view.coreHave);
      L.add(view.coreSize);
      out.push(`- Núcleo do guia: ${guide.core.map(nameOf).join(', ')}. Saíram ${view.coreHave} de ${view.coreSize}.${view.missing.length ? ` Faltou: ${view.missing.map(nameOf).join(', ')}.` : ''}`);
      if (guide.boots.length) out.push(`- Bota do guia: ${guide.boots.map(nameOf).join(' ou ')}.`);
    }
    // Quem bate no jogador: os campeões inimigos pelo tipo de dano que o Meta registra
    const kinds: Record<string, string> = { ad: 'físico', ap: 'mágico', mix: 'misto' };
    const byKind = new Map<string, Player[]>();
    for (const p of enemies) {
      const kind = kinds[champ(p)?.dmg ?? ''];
      if (kind && p.damagePct !== null) byKind.set(kind, [...(byKind.get(kind) ?? []), p]);
    }
    if (byKind.size) {
      const groups = [...byKind].map(([kind, list]) => `${kind} ${L.int(sum(list, (p) => p.damagePct ?? 0))}% (${list.map((p) => `${who(p)} ${p.damagePct}%`).join(', ')})`);
      out.push(`- Dano do time inimigo por tipo de campeão, segundo o Meta: ${groups.join('; ')}. É o tipo do campeão, não a medida do dano de cada golpe.`);
    }
    if (cat) {
      const shown = new Set<string>();
      const add = (slug: string | null) => {
        if (!slug || shown.has(slug) || shown.size >= 9) return;
        shown.add(slug);
      };
      m.items.forEach((it) => add(findItem(cat, it.name)));
      view.missing.forEach(add);
      (guide?.boots ?? []).forEach(add);
      const lines = [...shown].map((slug) => itemLine(L, cat, slug)).filter(Boolean);
      if (lines.length) out.push('- Catálogo de itens do jogo:', ...lines.map((l) => `  · ${l}`));
    }
  }

  return { text: out.join('\n'), tabs, ledger: L };
}

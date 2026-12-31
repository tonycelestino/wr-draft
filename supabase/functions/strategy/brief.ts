// Monta o pedido para o modelo a partir do draft e do meta.json público.
// Sem dependências: roda igual no Deno (função) e no Node (testes).

export type Lane = 'top' | 'jungle' | 'mid' | 'adc' | 'support';
export type Rank = 'diamond' | 'master' | 'challenger' | 'peak';

interface Stat { wr: number; pr: number; br: number }
interface Build {
  lane: Lane;
  core: string[];
  boots: string[];
  spells: string[];
  runes: string[];
  situational: { label: string; items: string[] }[];
}
export interface Champ {
  id: string;
  name: string;
  title: string;
  tags: string[];
  dmg: 'ad' | 'ap' | 'mix';
  lanes: Lane[];
  stats: Partial<Record<Lane, Partial<Record<Rank, Stat>>>>;
  builds: Build[];
  counters: string[];
  synergies: string[];
}
export interface Meta {
  patch: string | null;
  champions: Record<string, Champ>;
  items: Record<string, { name: string }>;
  runes: Record<string, { name: string }>;
  spells: Record<string, { name: string }>;
}
export interface DraftInput {
  lane: Lane;
  rank: Rank;
  pick: string;
  allies: string[];
  enemies: string[];
}

const LANES: Lane[] = ['top', 'jungle', 'mid', 'adc', 'support'];
const RANKS: Rank[] = ['diamond', 'master', 'challenger', 'peak'];
const LANE_PT: Record<Lane, string> = { top: 'Barão', jungle: 'Selva', mid: 'Meio', adc: 'Dragão', support: 'Suporte' };
const RANK_PT: Record<Rank, string> = { diamond: 'Diamante+', master: 'Mestre+', challenger: 'Desafiante', peak: 'Lendária' };
const TAG_PT: Record<string, string> = { Fighter: 'lutador', Tank: 'tanque', Mage: 'mago', Assassin: 'assassino', Marksman: 'atirador', Support: 'suporte' };
const DMG_PT = { ad: 'dano físico', ap: 'dano mágico', mix: 'dano misto' };

/** Só aceita rota, elo e campeões que existem no meta; nenhum texto livre do cliente chega ao modelo. */
export function parseInput(body: unknown, meta: Meta): DraftInput | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const ids = (v: unknown, max: number): string[] | null => {
    if (!Array.isArray(v) || v.length > max) return null;
    const out = v.filter((x): x is string => typeof x === 'string' && Object.hasOwn(meta.champions, x));
    return out.length === v.length ? out : null;
  };
  const lane = LANES.find((l) => l === b.lane);
  const rank = RANKS.find((r) => r === b.rank);
  const pick = typeof b.pick === 'string' && Object.hasOwn(meta.champions, b.pick) ? b.pick : null;
  const allies = ids(b.allies, 4);
  const enemies = ids(b.enemies, 5);
  if (!lane || !rank || !pick || !allies || !enemies) return null;
  if (new Set([pick, ...allies, ...enemies]).size !== 1 + allies.length + enemies.length) return null;
  return { lane, rank, pick, allies, enemies };
}

/** O mesmo draft gera a mesma chave, seja qual for a ordem em que os times foram preenchidos. */
export function draftKey(input: DraftInput, patch: string | null): string {
  return [patch ?? '?', input.rank, input.lane, input.pick, [...input.allies].sort().join(','), [...input.enemies].sort().join(',')].join('|');
}

/** Rota mais provável de cada campeão de um time: a combinação que menos tira alguém da rota principal. */
export function assignLanes(champs: Champ[], free: Lane[]): Map<string, Lane> {
  const cost = (c: Champ, lane: Lane) => (c.lanes[0] === lane ? 0 : c.lanes.includes(lane) ? 1 : c.stats[lane] ? 2 : 5);
  let best: { total: number; lanes: Lane[] } | null = null;
  const walk = (i: number, left: Lane[], picked: Lane[], total: number) => {
    if (best && total >= best.total) return;
    if (i === champs.length) {
      best = { total, lanes: picked };
      return;
    }
    for (const lane of left) walk(i + 1, left.filter((l) => l !== lane), [...picked, lane], total + cost(champs[i], lane));
  };
  walk(0, free, [], 0);
  const found = best as { total: number; lanes: Lane[] } | null;
  return new Map(champs.map((c, i) => [c.id, found?.lanes[i] ?? c.lanes[0] ?? free[0]]));
}

const names = (slugs: string[], table: Record<string, { name: string }>) => slugs.map((s) => table[s]?.name ?? s).join(', ');
const kind = (c: Champ) => `${c.tags.map((t) => TAG_PT[t] ?? t.toLowerCase()).join('/') || 'sem classe'}, ${DMG_PT[c.dmg]}`;

/** Os fatos do draft, em texto, que o modelo recebe como mensagem do usuário. */
export function buildBrief(meta: Meta, input: DraftInput): string {
  const me = meta.champions[input.pick];
  const allies = input.allies.map((id) => meta.champions[id]);
  const enemies = input.enemies.map((id) => meta.champions[id]);
  const allyLanes = assignLanes(allies, LANES.filter((l) => l !== input.lane));
  const enemyLanes = assignLanes(enemies, LANES);
  const strongVs = Object.values(meta.champions).filter((c) => c.counters.includes(me.id)).map((c) => c.name);
  const stat = me.stats[input.lane]?.[input.rank];
  const build = me.builds.find((b) => b.lane === input.lane) ?? me.builds[0];

  const out: string[] = [];
  out.push(`Wild Rift, patch ${meta.patch ?? 'desconhecido'}, elo ${RANK_PT[input.rank]}.`);
  out.push('');
  out.push(`MEU CAMPEÃO: ${me.name} (${me.title}) na rota ${LANE_PT[input.lane]}. ${kind(me)}.${stat ? ` Taxa de vitória nesta rota: ${stat.wr.toFixed(1)}%.` : ' Sem estatística nesta rota (pick fora do meta).'}`);
  if (build) {
    out.push(`Build base: ${names(build.core, meta.items)}. Botas: ${names(build.boots, meta.items) || 'livre'}.`);
    out.push(`Runas: ${names(build.runes, meta.runes)}. Feitiços: ${names(build.spells, meta.spells)}.`);
    for (const s of build.situational.slice(0, 4)) out.push(`Situacional (${s.label}): ${names(s.items, meta.items)}.`);
  }
  out.push(`Sofre contra, segundo os dados: ${me.counters.map((id) => meta.champions[id]?.name ?? id).join(', ') || 'ninguém registrado'}.`);
  out.push(`Leva vantagem sobre, segundo os dados: ${strongVs.join(', ') || 'ninguém registrado'}.`);

  out.push('');
  out.push(allies.length ? 'MEU TIME (rota provável):' : 'MEU TIME: ainda não informado.');
  for (const a of allies) {
    const syn = a.synergies.includes(me.id) || me.synergies.includes(a.id);
    out.push(`- ${a.name}, ${LANE_PT[allyLanes.get(a.id)!]}: ${kind(a)}.${syn ? ' Sinergia registrada com meu campeão.' : ''}`);
  }

  out.push('');
  out.push(enemies.length ? 'TIME INIMIGO (rota provável):' : 'TIME INIMIGO: ainda não informado.');
  for (const e of enemies) {
    const lane = enemyLanes.get(e.id)!;
    const notes = [
      lane === input.lane ? 'Provável oponente direto na minha rota.' : '',
      me.counters.includes(e.id) ? 'Countera meu campeão.' : '',
      e.counters.includes(me.id) ? 'Meu campeão leva vantagem sobre ele.' : '',
    ].filter(Boolean);
    out.push(`- ${e.name}, ${LANE_PT[lane]}: ${kind(e)}.${notes.length ? ` ${notes.join(' ')}` : ''}`);
  }

  const mix = (team: Champ[]) => `${team.filter((c) => c.dmg === 'ad').length} de dano físico, ${team.filter((c) => c.dmg === 'ap').length} de dano mágico, ${team.filter((c) => c.dmg === 'mix').length} misto; linha de frente: ${team.some((c) => c.tags.includes('Tank')) ? 'sim' : 'não'}`;
  out.push('');
  out.push(`Composição do meu time (comigo): ${mix([me, ...allies])}.`);
  if (enemies.length) out.push(`Composição inimiga: ${mix(enemies)}.`);
  return out.join('\n');
}

/** As três fases do plano. Cada uma abre com uma linha "Força: alta|média|baixa", que a tela vira em curva. */
export const PHASES = ['Níveis 1 a 4', 'Meio de jogo', 'Fim de jogo'];

export const SECTIONS = ['Condição de vitória', 'Níveis 1 a 4', 'Meio de jogo', 'Fim de jogo', 'Ameaças', 'Seu papel nas lutas', 'Ajuste de item'];

export const SYSTEM = `Você é um treinador de Wild Rift (o League of Legends para celular). O jogador acabou de fechar o draft de uma partida ranqueada e vai ler o seu plano na tela de carregamento, no celular, em cerca de 40 segundos. Depois disso a partida começa e ele não volta ao texto. Por isso o plano precisa ser curto, concreto e fácil de lembrar: o que fazer, não teoria.

A mensagem do jogador traz os fatos do draft: o campeão e a rota dele, a build recomendada, os dois times com a rota provável de cada um e o que os dados registram de counters e sinergias. Use o que você sabe dos campeões (habilidades, picos de poder, alcance, controle de grupo) para transformar esses fatos num plano. As rotas dos outros jogadores são estimativas; se uma delas não fizer sentido para a composição, corrija no seu raciocínio sem comentar.

Escreva em português do Brasil, falando direto com o jogador ("você"), com os termos que a comunidade usa (gank, farm, wave, split push, peel, engage, Barão, Dragão, Arauto). Use os nomes dos campeões e itens exatamente como vieram na mensagem.

O aplicativo divide a resposta por títulos, então devolva exatamente estas sete seções, nesta ordem, cada uma começando numa linha "## " com o título abaixo e mais nada na linha:

## Condição de vitória
Uma frase: como este time ganha a partida e qual é a sua parte nisso.

## Níveis 1 a 4
O começo da rota contra o oponente direto: como trocar, quando recuar, o que respeitar. Para caçador, a rota inicial e onde pressionar primeiro.

## Meio de jogo
O que fazer depois da primeira torre: onde estar, com quem agrupar, quais objetivos priorizar.

## Fim de jogo
Como jogar as lutas decisivas e fechar a partida.

## Ameaças
Duas linhas começando com "- ": os dois inimigos mais perigosos para você e como jogar contra cada um.

## Seu papel nas lutas
Quem você foca ou protege e quando entra.

## Ajuste de item
Um ajuste na build para esta partida, escolhido entre os itens situacionais da mensagem quando houver um que sirva, e o motivo.

As seções Níveis 1 a 4, Meio de jogo e Fim de jogo começam com uma linha que traz só "Força: alta", "Força: média" ou "Força: baixa": o quanto o campeão do jogador pesa naquela fase desta partida, contra este time (pico de poder do kit, da build e do confronto direto). O aplicativo desenha a curva de força com essas três linhas, então escreva exatamente uma dessas três formas; elas não contam no total de palavras e o texto da seção vem na linha seguinte.

Cada seção tem uma ou duas frases curtas (a de ameaças, duas linhas de uma frase). O total fica perto de 170 palavras. Sem introdução, sem despedida, sem negrito, sem outros títulos.

Wild Rift não é igual ao League de PC: mapa, tempos, itens e alguns números mudam, e mudam de patch para patch. Não cite valores exatos de dano, tempos de recarga, minutos de objetivos ou porcentagens; fale de momentos ("quando tiver a ultimate", "depois do primeiro item"). Só recomende itens que apareceram na mensagem. Se o time inimigo não foi informado, dê o plano geral do campeão nessa rota e diga na seção de ameaças o que ele costuma temer.`;

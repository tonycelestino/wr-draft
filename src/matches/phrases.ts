import { fmtClock, goldSources, me as mine, OBJECTIVE_PT, rival as rivalOf, type GoldFrom, type ObjectiveKind, type Player, type Result, type Timeline } from '../../supabase/functions/matches/core';
import type { Claim, Reading } from '../../supabase/functions/matches/reading';
import { fmtDate, laneLabel, RANKS, wrTone } from '../data';
import type { Champion, Lane, Meta, Rank } from '../types';
import { atLane, BUILD_PT, hasKinds, lanePairs, objectives, PHASE_PT, signed, topDamage, type BuildLine, type BuildView, type DraftLink, type DraftView, type Phase, type PhaseMarks } from './insight';
import { dec, num, RESULT_PT, when } from './parts';
import type { ChampLine, Match, MatchData } from './stats';

// As frases que a página de uma partida e o relatório em PDF escrevem com os mesmos números.
// Ficam aqui para os dois dizerem sempre a mesma coisa.

/** Um pedaço de frase; com `tone`, o número sai na cor de bom ou ruim. */
export type Run = string | { t: string; tone: 'good' | 'bad' | '' };

export const round = (v: number) => num(Math.round(v));
export const minute = (t: number) => fmtClock(Math.round(t * 60));
/** Porcentagem do Meta com vírgula, como os outros números da página. */
export const pct = (n: number) => `${dec(n, 1)}%`;
const list = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}` : (parts[0] ?? ''));
const marks = (n: number) => (n === 0 ? 'nenhuma marca' : n === 1 ? '1 marca' : `${n} marcas`);
export const wrClass = (wr: number): 'good' | 'bad' | '' => (wrTone(wr) === 'up' ? 'good' : wrTone(wr) === 'down' ? 'bad' : '');

/** O nome do campeão de um jogador; sem campeão reconhecido, a rota dele. */
export const nameOf = (meta: Meta, p: Player | null): string => (p?.champion && meta.champions[p.champion]?.name) || (p ? laneLabel(p.lane) : '');
export const eloLabel = (rank: Rank): string => RANKS.find((r) => r.id === rank)?.label ?? '';

/** "+1.234", "−1.234" ou "0": a diferença de um número com o sinal escrito. */
export const diffText = (value: number, unit = ''): string => `${value > 0 ? '+' : value < 0 ? '−' : ''}${round(Math.abs(value))}${unit}`;

// ---------- Topo ----------

export const matchTitle = (champ: Champion | null, lane: Lane | null): string => (champ ? (lane ? `${champ.name} ${atLane(lane)}` : champ.name) : 'Partida');

export function matchEyebrow(match: Match): string {
  const data = match.data;
  return `${RESULT_PT[match.result]}${data?.mode && /rank/i.test(data.mode) ? ' · Ranqueada' : ''}${data?.duration ? ` · ${fmtClock(data.duration)}` : ''}`;
}

export const matchSub = (match: Match): string =>
  `${match.kills} / ${match.deaths} / ${match.assists} · ${num(match.gold)} de ouro${match.badge ? ` · ${match.badge.toUpperCase()}` : ''} · ${when(match)}`;

// ---------- Linha do tempo ----------

export const phaseWhen = (phase: Phase, last: boolean): string => `de ${minute(phase.from)} ${last ? 'ao fim' : `a ${minute(phase.to)}`}`;

export const phaseTitle = (phase: Phase): string =>
  phase.trend === 'flat' ? `Entre ${signed(phase.low)} e ${signed(phase.high)} mil de vantagem` : `De ${signed(phase.start)} para ${signed(phase.end)} mil de vantagem`;

/** O que o gráfico marca dentro do trecho. No último, também como a partida acabou. */
export function phaseText(inside: PhaseMarks, last: boolean, duration: number | null, result: Result): string {
  const kills = inside.allyKills + inside.enemyKills
    ? `No gráfico, ${marks(inside.allyKills)} de abate do seu time e ${marks(inside.enemyKills).replace(/ marcas?$/, '')} do inimigo. `
    : 'Nenhuma marca de abate neste trecho. ';
  // Com o tipo guardado: "seu time, dragão aos 6:57 e arauto aos 7:39". Sem ele, só os horários
  const team = (name: string, at: number[], kinds: (ObjectiveKind | null)[]) => {
    if (!at.length) return '';
    if (!kinds.some(Boolean)) return `${name} aos ${list(at.map(fmtClock))}`;
    return `${name}, ${list(at.map((s, i) => `${kinds[i] ? OBJECTIVE_PT[kinds[i]!] : 'um objetivo sem tipo'} aos ${fmtClock(s)}`))}`;
  };
  const objectives = inside.allyObjectives.length + inside.enemyObjectives.length
    ? `Objetivos: ${[team('seu time', inside.allyObjectives, inside.allyKinds), team('inimigo', inside.enemyObjectives, inside.enemyKinds)].filter(Boolean).join('; ')}.`
    : 'Nenhum objetivo neste trecho.';
  const end = last && duration ? ` A partida terminou aos ${fmtClock(duration)}, em ${RESULT_PT[result].toLowerCase()}.` : '';
  return `${kills}${objectives}${end}`;
}

/** Quando as marcas de abate do gráfico não batem com o placar, o aviso de que elas não contam cada abate. */
export function killMarksNote(tl: Timeline, data: MatchData): string {
  if (tl.allyKills.length === data.allyKills && tl.enemyKills.length === data.enemyKills) return '';
  return `O gráfico traz ${tl.allyKills.length} e ${tl.enemyKills.length} marcas de abate; o placar, ${data.allyKills} e ${data.enemyKills} abates. As marcas não contam cada abate. `;
}

/** O que a tela sabe sobre o tipo dos objetivos desta partida. */
export function objectivesNote(tl: Timeline): string {
  if (!hasKinds(tl)) return 'Os objetivos desta partida foram guardados sem o tipo (dragão, arauto ou barão).';
  const unknown = objectives(tl).filter((o) => !o.kind).length;
  const missed = unknown === 1 ? '; 1 marca ficou sem tipo (ícone coberto ou fora dos três)' : unknown ? `; ${unknown} marcas ficaram sem tipo (ícone coberto ou fora dos três)` : '';
  return `O tipo de cada objetivo vem do ícone do gráfico${missed}.`;
}

// ---------- Você ----------

export interface YouRow {
  label: string;
  a: string;
  b: string;
  /** null na linha do KDA, que não tem diferença para mostrar. */
  diff: number | null;
  /** 'none' quando mais não é melhor nem pior (dano recebido). */
  tone: 'more' | 'none';
  unit: string;
}

/** Você e quem jogou do outro lado da sua rota, métrica a métrica. Vazio sem alguém do outro lado. */
export function youRows(data: MatchData): YouRow[] {
  const you = mine(data);
  const foe = rivalOf(data);
  if (!you || !foe) return [];
  const rows: YouRow[] = [{ label: 'KDA', a: `${you.kills} / ${you.deaths} / ${you.assists}`, b: `${foe.kills} / ${foe.deaths} / ${foe.assists}`, diff: null, tone: 'more', unit: '' }];
  const add = (label: string, a: number | null | undefined, b: number | null | undefined, opt: { unit?: string; tone?: 'more' | 'none'; points?: boolean } = {}) => {
    if (a === null || a === undefined || b === null || b === undefined) return;
    rows.push({ label, a: `${round(a)}${opt.unit ?? ''}`, b: `${round(b)}${opt.unit ?? ''}`, diff: a - b, tone: opt.tone ?? 'more', unit: opt.points ? ' pontos' : '' });
  };
  add('Ouro total', you.gold, foe.gold);
  const source: [keyof GoldFrom, string][] = you.lane === 'jungle' ? [['monsters', 'Ouro de monstros'], ['turrets', 'Ouro de torres']] : [['minions', 'Ouro de tropas'], ['turrets', 'Ouro de torres']];
  for (const [key, label] of source) add(label, you.from?.[key], foe.from?.[key]);
  add('Dano causado', you.damage, foe.damage);
  add('Dano recebido', you.taken, foe.taken, { tone: 'none' });
  add('Cura e escudos', you.heal, foe.heal);
  add('Participação em lutas', you.fight, foe.fight, { unit: '%', points: true });
  return rows;
}

/** O nome de quem jogou do outro lado da sua rota, como entra nas frases. */
export function rivalName(meta: Meta, data: MatchData): string {
  const foe = rivalOf(data);
  return (foe?.champion && meta.champions[foe.champion]?.name) || 'a sua rota';
}

export function youLead(meta: Meta, data: MatchData): string {
  const you = mine(data);
  if (!you) return 'A leitura não marcou qual dos dez jogadores é você nesta partida.';
  const versus = rivalOf(data) ? `Você contra ${rivalName(meta, data)}, quem jogou do outro lado da sua rota.` : 'Sem um jogador do outro lado na sua rota para comparar.';
  const share = you.goldPct !== null && you.damagePct !== null ? ` Você ficou com ${round(you.goldPct)}% do ouro e fez ${round(you.damagePct)}% do dano do seu time.` : '';
  return `${versus}${share}`;
}

export const historyTitle = (champ: Champion | null): string => `Seu histórico${champ ? ` com ${champ.name}` : ''}`;

/** Esta partida contra as outras do mesmo campeão no arquivo. */
export function historyText(champ: Champion | null, past: ChampLine | null, you: Player): string {
  if (past && past.games > 1) {
    const kda = (you.kills + you.assists) / Math.max(1, you.deaths);
    return `${past.games} partidas no arquivo: ${past.wins} ${past.wins === 1 ? 'vitória' : 'vitórias'} e KDA médio de ${dec(past.kda, 2)}. Nesta partida o seu KDA foi ${dec(kda, 2)} e o ouro, ${num(you.gold)} (média de ${num(past.gold)}).`;
  }
  return champ ? `Esta é a única partida com ${champ.name} no seu arquivo. Com mais partidas, a comparação aparece aqui.` : 'Escolha o campeão desta partida para comparar com as outras do arquivo.';
}

export const metaTitle = (rank: Rank): string => `No Meta · ${eloLabel(rank)}`;

/** O campeão na rota em que você jogou, pelos números do Meta do elo. */
export function metaRuns(champ: Champion | null, lane: Lane, rank: Rank): Run[] {
  const stat = champ && champ.stats[lane]?.[rank];
  if (!champ) return ['Sem campeão reconhecido, não há o que buscar no Meta.'];
  if (!stat) return [`O Meta de hoje não traz números de ${champ.name} ${atLane(lane)}.`];
  const tier = champ.builds.find((b) => b.lane === lane)?.tier;
  return [`${champ.name} ${atLane(lane)}: `, { t: pct(stat.wr), tone: wrClass(stat.wr) }, ` de vitória, ${pct(stat.pr)} de escolha e ${pct(stat.br)} de ban${tier ? `. Tier ${tier} no guia.` : '.'}`];
}

// ---------- Time ----------

export interface Card {
  title: string;
  text: string;
}

/** As três leituras do placar dos dois times: a rota que mais rendeu, a que mais cedeu e quem fez o dano. */
export function teamCards(meta: Meta, data: MatchData): Card[] {
  const known = lanePairs(data).filter((p) => p.goldDiff !== null);
  const best = known.length ? known.reduce((a, b) => (b.goldDiff! > a.goldDiff! ? b : a)) : null;
  const worst = known.length ? known.reduce((a, b) => (b.goldDiff! < a.goldDiff! ? b : a)) : null;
  const mostA = topDamage(data, 'ally');
  const mostE = topDamage(data, 'enemy');
  const out: Card[] = [];
  if (best && best.goldDiff! > 0) out.push({ title: 'Rota que mais rendeu', text: `${laneLabel(best.lane)}: ${nameOf(meta, best.ally)} terminou com ${num(best.goldDiff!)} de ouro a mais que ${nameOf(meta, best.enemy)}.` });
  if (worst && worst.goldDiff! < 0) out.push({ title: 'Rota que mais cedeu', text: `${laneLabel(worst.lane)}: ${nameOf(meta, worst.ally)} terminou com ${num(-worst.goldDiff!)} de ouro a menos que ${nameOf(meta, worst.enemy)}.` });
  if (mostA && mostE) out.push({ title: 'Quem fez o dano', text: `${nameOf(meta, mostA.player)} fez ${Math.round(mostA.share)}% do dano do seu time. Do outro lado, ${nameOf(meta, mostE.player)} fez ${Math.round(mostE.share)}%.` });
  return out;
}

// ---------- Ouro ----------

export const SOURCES: [keyof GoldFrom, string][] = [['kills', 'Abates'], ['minions', 'Tropas'], ['monsters', 'Monstros'], ['turrets', 'Torres']];

/** A fonte de ouro com a maior diferença entre os times. */
export function goldGap(sources: NonNullable<ReturnType<typeof goldSources>>): { key: keyof GoldFrom; label: string; diff: number } {
  const [key, label] = SOURCES.reduce((a, b) => (Math.abs(sources[b[0]].diff) > Math.abs(sources[a[0]].diff) ? b : a));
  return { key, label, diff: sources[key].diff };
}

export function goldLead(sources: NonNullable<ReturnType<typeof goldSources>>): string {
  const gap = goldGap(sources);
  return `De onde veio o ouro de cada time.${gap.diff !== 0 ? ` A maior diferença está em ${gap.label.toLowerCase()}: ${num(Math.abs(gap.diff))} a mais para o ${gap.diff > 0 ? 'seu time' : 'inimigo'}.` : ''}`;
}

export const goldFine = (data: MatchData): string =>
  `Junto de cada fonte, o jogador de cada time que mais tirou ouro dela.${data.timeline ? ` Ouro final: ${num(data.timeline.allyGold)} do seu time e ${num(data.timeline.enemyGold)} do inimigo.` : ''}`;

// ---------- Draft ----------

export const LINK_PT: Record<DraftLink['kind'], string> = { synergy: 'sinergia', edge: 'vantagem', threat: 'risco' };

export function draftLead(view: DraftView, rank: Rank): string {
  const average = view.allyWr !== null && view.enemyWr !== null
    ? ` Média de quem tem número: ${pct(view.allyWr)} no seu time (${view.allyKnown} de 5) e ${pct(view.enemyWr)} no inimigo (${view.enemyKnown} de 5).`
    : '';
  return `A taxa de vitória de cada campeão na rota em que jogou, no elo ${eloLabel(rank)}.${average}`;
}

export function linkText(l: DraftLink): string {
  return l.kind === 'synergy'
    ? `${l.a.name} e ${l.b.name} combinam (${laneLabel(l.aLane)} e ${laneLabel(l.bLane)}).`
    : l.kind === 'edge'
      ? `${l.a.name}, do seu time, é counter de ${l.b.name} (${laneLabel(l.bLane)}).`
      : `${l.a.name}, do inimigo, é counter de ${l.b.name} (${laneLabel(l.bLane)}).`;
}

export const NO_LINKS = 'Nenhuma sinergia e nenhum counter registrado entre estes dez campeões nas rotas em que jogaram.';
export const draftFine = (meta: Meta): string => `Os números são do Meta de hoje (${fmtDate(meta.statsDate)}), não do dia da partida.`;

// ---------- Build ----------

/** `ready`: o catálogo de itens abriu, então dá para dizer quantos itens do núcleo fecharam. */
export function buildLead(champ: Champion | null, view: BuildView, ready: boolean): string {
  const against = champ && view.guideLane
    ? `Seu inventário no fim da partida contra o guia de ${champ.name} ${atLane(view.guideLane)}${view.tier ? `, tier ${view.tier} no Meta` : ''}.${view.exact ? '' : ` O Meta não tem guia de ${champ.name} para a rota em que você jogou.`}`
    : 'Seu inventário no fim da partida. Sem guia do Meta para comparar.';
  return `${against}${view.coreSize > 0 && ready ? ` Você fechou ${view.coreHave} de ${view.coreSize} itens do núcleo.` : ''}`;
}

/** O papel do item na build: "núcleo", "componente de Thornmail"… `label` dá o nome de um item pelo slug. */
export const buildRole = (line: BuildLine, label: (slug: string) => string): string => `${BUILD_PT[line.role]}${line.towards ? ` de ${label(line.towards)}` : ''}`;

/** `failed`: o catálogo de itens não abriu. */
export function buildFine(view: BuildView, failed: boolean): string {
  return `${failed ? 'Não deu para abrir o catálogo de itens agora: os itens ficam sem ícone e sem comparação. ' : ''}${view.total > 0 ? `${num(view.total)} de ouro em itens no fim. ` : ''}O print mostra o inventário do fim da partida, não a ordem de compra. O guia é o do Meta de hoje.`;
}

export const AI_NOTE = 'Análise escrita por IA a partir dos números desta partida. Ela não viu o jogo: confira com o que você lembra.';

// ---------- A leitura rica ----------

/** O nome de cada aba de evidência, na página e no PDF. */
export const EVIDENCE_PT: Record<NonNullable<Claim['at']>, string> = { tempo: 'Linha do tempo', voce: 'Você', time: 'Time', ouro: 'Ouro', draft: 'Draft', build: 'Build' };

/** Com o que a leitura foi escrita. */
export function readingMode(r: Reading): string {
  const extra = [r.used.report ? 'o seu relato' : '', r.used.answer ? 'a sua resposta ao treinador' : ''].filter(Boolean);
  if (!extra.length) return 'Escrita só com os prints.';
  return `Escrita com os prints${extra.length > 1 ? `, ${extra[0]} e ${extra[1]}` : ` e ${extra[0]}`}.`;
}
/** A nota ao pé da leitura: o que é cada etiqueta e que a IA não viu o jogo. `told`: as frases do relato aparecem. */
export const readingNote = (r: Reading, told = r.used.report || !!r.used.answer): string =>
  `Cada frase diz de onde veio: dos números dos prints${told ? ', do que você contou' : ''} ou de uma hipótese que ainda falta confirmar. A leitura é escrita por IA e ela não viu o jogo: confira com o que você lembra.`;
/** No PDF sem o relato: o que ficou de fora. */
export const REPORT_LEFT_OUT = 'A leitura foi escrita com o seu relato. O relato e as frases que partem dele ficaram fora deste PDF.';
export const EVIDENCE_HINT = { wide: 'Toque numa frase para ver a evidência ao lado.', narrow: 'Toque numa frase para ir até a evidência.' };
/** Para onde a frase aponta: "Linha do tempo · minuto 19". */
export const evidenceLabel = (c: Claim, tab: string): string => `${tab}${c.minute !== null ? ` · minuto ${c.minute}` : ''}`;
export const TOLD_CTA = 'Os prints não mostram posição no mapa nem quem fez cada objetivo.';
export const TOLD_HINT = 'Conte em poucas frases; a leitura cruza com os números. Chame os jogadores pelo campeão ou pela rota, sem apelidos. O texto vai para a IA junto com os números da partida.';
export const OLD_NOTE = 'Esta análise é do formato anterior. A leitura nova diz de onde vem cada frase, aceita o seu relato e traz a crítica do build e um plano de três metas.';
export const STALE_NOTE = 'Os campeões desta partida foram corrigidos depois desta leitura.';
export const ASK_LEAD = 'Uma leitura com os números desta partida, a crítica do build e três metas para o próximo jogo.';
export const READING_WAIT = 'Lendo a partida… leva de 10 a 30 segundos.';
export const phaseLabel = (phase: Phase): string => PHASE_PT[phase.kind];

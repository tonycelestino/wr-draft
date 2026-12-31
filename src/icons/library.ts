/*
 * Biblioteca de ícones do WR Draft.
 *
 * Regras do desenho:
 * - grade de 24 × 24, com 2 de margem (o desenho vive em 20 × 20);
 * - traço de 1,75, pontas retas e cantos vivos, como o hexágono da marca;
 * - a luz do ícone é o "acento": a faísca da marca, uma gema ou o lado iluminado de uma peça.
 *   Sem cor de acento ele sai na cor do traço; com ela, o ícone fica em dois tons
 *   (Hextec para aliados, Cintila para inimigos, Ouro velho para destaque).
 *
 * Este arquivo só tem dados: serve ao componente <Icon> e a quem quiser exportar SVG.
 */

/** line: traço · fill: preenchido · accent: preenchido na cor de acento · accent-line: traço na cor de acento · dim: traço apagado */
export type LayerKind = 'line' | 'fill' | 'accent' | 'accent-line' | 'dim';
/** [tipo, caminho SVG, espessura do traço (quando foge do padrão)] */
export type Layer = readonly [kind: LayerKind, d: string, width?: number];

export type IconGroup = 'draft' | 'estrategia' | 'mapa' | 'classes' | 'meta' | 'interface';

export interface IconDef {
  /** Nome para pessoas, em português. */
  label: string;
  group: IconGroup;
  /** O que o ícone representa no app. */
  use: string;
  layers: readonly Layer[];
}

export const GROUPS: { id: IconGroup; label: string }[] = [
  { id: 'draft', label: 'Draft' },
  { id: 'estrategia', label: 'Estratégia e fases' },
  { id: 'mapa', label: 'Mapa e objetivos' },
  { id: 'classes', label: 'Classes e dano' },
  { id: 'meta', label: 'Meta e build' },
  { id: 'interface', label: 'Interface' },
];

export const GRID = 24;
export const STROKE = 1.75;

const n = (v: number) => +v.toFixed(2);
/** A faísca de quatro pontas da marca. */
const spark = (cx: number, cy: number, R: number, r = R * 0.27) =>
  `M${n(cx)} ${n(cy - R)}L${n(cx + r)} ${n(cy - r)}L${n(cx + R)} ${n(cy)}L${n(cx + r)} ${n(cy + r)}L${n(cx)} ${n(cy + R)}L${n(cx - r)} ${n(cy + r)}L${n(cx - R)} ${n(cy)}L${n(cx - r)} ${n(cy - r)}Z`;
/** Losango (gema). */
const gem = (cx: number, cy: number, rx: number, ry = rx) =>
  `M${n(cx)} ${n(cy - ry)}L${n(cx + rx)} ${n(cy)}L${n(cx)} ${n(cy + ry)}L${n(cx - rx)} ${n(cy)}Z`;
const ring = (cx: number, cy: number, r: number) =>
  `M${n(cx - r)} ${n(cy)}a${r} ${r} 0 1 0 ${n(2 * r)} 0a${r} ${r} 0 1 0 ${n(-2 * r)} 0Z`;

const HEX = 'M12 3l8 4.5v9L12 21l-8-4.5v-9Z';
/** O arco da partida: o sol nasce à esquerda (early), fica a pino (mid) e desce à direita (late). */
const ARC = 'M3.5 19.5a8.5 8.5 0 0 1 17 0';
const HORIZON = 'M2.5 19.5h19';

export const ICONS = {
  // ---------- Draft ----------
  draft: {
    label: 'Draft', group: 'draft', use: 'A fase de escolha; aba Draft.',
    layers: [['line', HEX], ['accent-line', gem(12, 12, 3.5)]],
  },
  pick: {
    label: 'Pick', group: 'draft', use: 'Um campeão escolhido para o time.',
    layers: [['line', 'M8 3h11v15l-3 3H5V6Z'], ['accent', spark(12, 12, 4.2)]],
  },
  escolha: {
    label: 'Sua escolha', group: 'draft', use: 'O campeão que você travou neste draft.',
    layers: [['line', 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5'], ['accent', gem(12, 12, 4)]],
  },
  ban: {
    label: 'Ban', group: 'draft', use: 'Campeão banido. É o único ícone redondo do draft.',
    layers: [['line', ring(12, 12, 8.5)], ['line', 'M6 18 18 6']],
  },
  aliados: {
    label: 'Aliados', group: 'draft', use: 'Seu time. Acento em Hextec.',
    layers: [
      ['accent', gem(8.5, 7.5, 3, 3.5)],
      ['line', 'M2.5 20.5v-3l3-3h6l3 3v3'],
      ['line', gem(17.3, 8.6, 2.3, 2.8)],
      ['line', 'M16 14.5h2.5l3 3v3'],
    ],
  },
  inimigos: {
    label: 'Inimigos', group: 'draft', use: 'Time rival e ameaças. Acento em Cintila.',
    layers: [
      ['line', 'M12 3l7 4v7.5L12 21l-7-6.5V7Z'],
      ['accent', 'M7 9.8l4.2 2.7-3.7 1.1Z'],
      ['accent', 'M17 9.8l-4.2 2.7 3.7 1.1Z'],
      ['line', 'M10.5 16.6h3'],
    ],
  },
  confronto: {
    label: 'Confronto', group: 'draft', use: 'Matchup direto na rota.',
    layers: [
      ['line', 'M20 4 4.5 19.5M5.5 13.5l5 5'],
      ['line', 'M4 4l15.5 15.5M18.5 13.5l-5 5'],
      ['accent', spark(12, 5, 2.6)],
    ],
  },
  counter: {
    label: 'Counter', group: 'draft', use: 'Um pick que quebra o outro.',
    layers: [['line', 'M12 3l7 2.5V12l-7 9-7-9V5.5Z'], ['accent-line', 'M13.5 5l-3 5 3.5 2-2.5 5.5']],
  },
  sinergia: {
    label: 'Sinergia', group: 'draft', use: 'Dois picks que jogam melhor juntos.',
    layers: [['line', gem(9, 12, 6)], ['line', gem(15, 12, 6)], ['accent', gem(12, 12, 3)]],
  },
  pool: {
    label: 'Pool', group: 'draft', use: 'Seus favoritos de uma rota (até três).',
    layers: [
      ['line', 'M4 9.5h10.5V21H4Z'],
      ['line', 'M7.2 9.5V6.2h10.5v11.5h-3.2M10.5 6.2V3H21v11.5h-3.3'],
      ['accent', spark(9.25, 15.25, 3)],
    ],
  },
  favorito: {
    label: 'Favorito', group: 'draft', use: 'Campeão marcado como favorito.',
    layers: [['line', 'M6 3h12v18l-6-5-6 5Z'], ['accent', spark(12, 9.5, 3.4)]],
  },
  sugestao: {
    label: 'Sugestão', group: 'draft', use: 'Pick recomendado pelo motor.',
    layers: [['line', spark(10, 14, 7.5)], ['accent', spark(18.5, 5.5, 3.3)]],
  },
  composicao: {
    label: 'Composição', group: 'draft', use: 'O time como um todo: cinco papéis.',
    layers: [
      ['dim', 'M12 5l7.1 5.2-2.7 8.4H7.6L4.9 10.2Z'],
      ['accent', gem(12, 5, 2.6)],
      ['fill', gem(19.1, 10.2, 2.3)],
      ['fill', gem(16.4, 18.6, 2.3)],
      ['fill', gem(7.6, 18.6, 2.3)],
      ['fill', gem(4.9, 10.2, 2.3)],
    ],
  },
  'rota-barao': {
    label: 'Rota do Barão', group: 'draft', use: 'Rota superior (top).',
    layers: [['dim', 'M20 9v11H9', 2.2], ['line', 'M4 20V4h16', 2.2]],
  },
  'rota-selva': {
    label: 'Selva', group: 'draft', use: 'Caçador.',
    layers: [['dim', 'M4 4h16v16H4Z', 2.2], ['line', 'M12 18c0-5-1.5-7-4-9M12 18c0-4 1.5-6 4-8M12 18V8', 2.2]],
  },
  'rota-meio': {
    label: 'Rota do Meio', group: 'draft', use: 'Rota central (mid).',
    layers: [['dim', 'M4 13V4h9M20 11v9h-9', 2.2], ['line', 'M6 18 18 6', 3]],
  },
  'rota-dragao': {
    label: 'Rota do Dragão', group: 'draft', use: 'Rota inferior (atirador).',
    layers: [['dim', 'M4 15V4h11', 2.2], ['line', 'M20 4v16H4', 2.2]],
  },
  'rota-suporte': {
    label: 'Suporte', group: 'draft', use: 'Suporte, na rota do Dragão.',
    layers: [['dim', 'M4 4h16v16H4Z', 2.2], ['line', 'M12 8v8M8 12h8', 2.6]],
  },

  // ---------- Estratégia e fases ----------
  estrategia: {
    label: 'Estratégia', group: 'estrategia', use: 'O plano de jogo depois do draft.',
    layers: [
      ['line', 'M4.5 4.5l5 5M9.5 4.5l-5 5'],
      ['line', ring(5.5, 18.5, 2)],
      ['accent-line', 'M7.5 18.5H11l6-6V6M13.5 9.5 17 6l3.5 3.5'],
    ],
  },
  vitoria: {
    label: 'Condição de vitória', group: 'estrategia', use: 'Como este time ganha a partida.',
    layers: [['line', 'M4 7.5l4 5 4-7.5 4 7.5 4-5v10H4Z'], ['line', 'M4 20.5h16'], ['accent', gem(12, 14, 2, 2.3)]],
  },
  early: {
    label: 'Early game', group: 'estrategia', use: 'Começo: a fase de rotas (níveis 1 a 4).',
    layers: [['dim', ARC], ['line', HORIZON], ['line', 'M3.5 19.5A8.5 8.5 0 0 1 5.5 14'], ['accent', spark(5.5, 14, 3.3)]],
  },
  mid: {
    label: 'Mid game', group: 'estrategia', use: 'Meio de jogo: depois da primeira torre.',
    layers: [['dim', ARC], ['line', HORIZON], ['line', 'M3.5 19.5A8.5 8.5 0 0 1 12 11'], ['accent', spark(12, 11, 3.3)]],
  },
  late: {
    label: 'Late game', group: 'estrategia', use: 'Fim de jogo: as lutas decisivas.',
    layers: [['dim', ARC], ['line', HORIZON], ['line', 'M3.5 19.5A8.5 8.5 0 0 1 18.5 14'], ['accent', spark(18.5, 14, 3.3)]],
  },
  pico: {
    label: 'Pico de poder', group: 'estrategia', use: 'O momento em que o campeão fica forte.',
    layers: [['line', 'M3 19l5-4.5 3 3 5-8'], ['accent', spark(17.5, 6.5, 3.6)]],
  },
  objetivo: {
    label: 'Objetivo', group: 'estrategia', use: 'O que priorizar no mapa.',
    layers: [['line', ring(12, 12, 6.5)], ['line', 'M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22'], ['accent', gem(12, 12, 2.6)]],
  },
  rotacao: {
    label: 'Rotação', group: 'estrategia', use: 'Trocar de rota para ajudar ou pressionar.',
    layers: [
      ['line', 'M4.5 12a7.5 7.5 0 0 1 12.8-5.3M17.5 2.9V7h-4.1'],
      ['line', 'M19.5 12a7.5 7.5 0 0 1-12.8 5.3M6.5 21.1V17h4.1'],
      ['accent', gem(12, 12, 2.4)],
    ],
  },
  luta: {
    label: 'Luta em equipe', group: 'estrategia', use: 'Teamfight: seu papel nas lutas.',
    layers: [['line', 'M3 6.5 8.5 12 3 17.5M21 6.5 15.5 12l5.5 5.5'], ['line', 'M12 2.5v3M12 18.5v3'], ['accent', spark(12, 12, 4.2)]],
  },
  split: {
    label: 'Split push', group: 'estrategia', use: 'Pressionar uma rota longe do time.',
    layers: [['line', 'M12 21v-8l7-7M14.5 6H19v4.5'], ['accent-line', 'M12 13 5 6M5 10.5V6h4.5']],
  },
  gank: {
    label: 'Gank', group: 'estrategia', use: 'Emboscada vinda da selva.',
    layers: [['dim', 'M6 3v18'], ['line', 'M20 20.5V15l-5-5h-4.5M13.5 6.5 10 10l3.5 3.5'], ['accent', spark(6, 10, 3.2)]],
  },
  wave: {
    label: 'Wave', group: 'estrategia', use: 'A onda de tropas: empurrar, congelar ou segurar.',
    layers: [['line', gem(5.5, 9, 2.6)], ['line', gem(12, 9, 2.6)], ['accent', gem(18.5, 9, 2.9)], ['line', 'M3 17.5h16M16 14.5l3 3-3 3']],
  },
  iniciacao: {
    label: 'Iniciação', group: 'estrategia', use: 'Engage: quem começa a luta.',
    layers: [['line', 'M4 5l7 7-7 7'], ['accent-line', 'M12 5l7 7-7 7']],
  },
  protecao: {
    label: 'Proteção', group: 'estrategia', use: 'Peel: proteger quem causa o dano.',
    layers: [['line', 'M3.5 20v-3.5a8.5 8.5 0 0 1 17 0V20'], ['accent', gem(12, 15.5, 3, 3.6)]],
  },
  recuar: {
    label: 'Recuar', group: 'estrategia', use: 'Sair da troca, resetar e voltar à base.',
    layers: [['line', 'M8 19.5h7l4-4v-4l-4-4H5.5'], ['accent-line', 'M9 4 5.5 7.5 9 11']],
  },
  visao: {
    label: 'Visão', group: 'estrategia', use: 'Sentinelas e controle de mapa; "fique de olho".',
    layers: [['line', 'M2.5 12 12 5.5l9.5 6.5-9.5 6.5Z'], ['accent', gem(12, 12, 2.8)]],
  },
  ouro: {
    label: 'Ouro', group: 'estrategia', use: 'Farm e vantagem de ouro.',
    layers: [['line', 'M9 3h6l-1.5 4 5 6v5l-3 3h-7l-3-3v-5l5-6Z'], ['line', 'M10.5 7h3'], ['accent', gem(12, 14.3, 2.5)]],
  },
  tempo: {
    label: 'Tempo', group: 'estrategia', use: 'Duração e momentos da partida.',
    layers: [
      ['line', 'M5.5 3h13M5.5 21h13'],
      ['line', 'M7.5 3v3.5L12 12l-4.5 5.5V21M16.5 3v3.5L12 12l4.5 5.5V21'],
      ['accent', 'M9.6 6.6h4.8L12 9.6Z'],
      ['accent', 'M12 15.6l2.5 3.1h-5Z'],
    ],
  },

  // ---------- Mapa e objetivos ----------
  mapa: {
    label: 'Mapa', group: 'mapa', use: 'O Rift: três rotas e duas bases.',
    layers: [['line', 'M4 4h16v16H4Z'], ['line', 'M8.5 15.5l7-7'], ['accent', 'M4 16h4v4H4Z'], ['fill', 'M16 4h4v4h-4Z']],
  },
  torre: {
    label: 'Torre', group: 'mapa', use: 'Torres e pressão de rota.',
    layers: [
      ['line', 'M8.5 21V10.5l-2-2V4H9v2h2V4h2v2h2V4h2.5v4.5l-2 2V21'],
      ['line', 'M5 21h14'],
      ['accent', gem(12, 14, 1.8, 2.4)],
    ],
  },
  nexus: {
    label: 'Nexus', group: 'mapa', use: 'Fechar a partida.',
    layers: [
      ['line', 'M12 2l5 7-5 9.5L7 9Z'],
      ['line', 'M7 9h10'],
      ['accent', 'M12 2l5 7h-5Z'],
      ['line', 'M5.5 21.5h13M9 21.5l1-2.5M15 21.5l-1-2.5'],
    ],
  },
  dragao: {
    label: 'Dragão', group: 'mapa', use: 'Dragões elementais.',
    layers: [
      ['line', 'M12 21.5l-3-4-2-7L3 3l6 4 3-1.5L15 7l6-4-4 7.5-2 7Z'],
      ['accent', 'M8.8 10.6l2.7 1.9-2.3.7Z'],
      ['accent', 'M15.2 10.6l-2.7 1.9 2.3.7Z'],
      ['line', 'M10.8 16.8l1.2 1.2 1.2-1.2'],
    ],
  },
  barao: {
    label: 'Barão', group: 'mapa', use: "Barão Na'Shor.",
    layers: [
      ['line', 'M12 22l-3.5-3.5v-8L5 4l4 2.5 3-4 3 4L19 4l-3.5 6.5v8Z'],
      ['accent', gem(12, 10, 1.5)],
      ['accent', gem(10.2, 13.4, 1.3)],
      ['accent', gem(13.8, 13.4, 1.3)],
      ['line', 'M10 16.8h4'],
    ],
  },
  arauto: {
    label: 'Arauto', group: 'mapa', use: 'Arauto do Vale: um olho só.',
    layers: [['line', 'M3 9l4-4 5 2 5-2 4 4-2 8-7 4.5-7-4.5Z'], ['accent', gem(12, 12.5, 2.4, 3.2)]],
  },

  // ---------- Classes e dano ----------
  lutador: {
    label: 'Lutador', group: 'classes', use: 'Classe: lutador.',
    layers: [['line', 'M12 2.5v19'], ['line', 'M12 6.5H8.5l-4-2.5v9.5l4-2.5H12'], ['line', 'M12 6.5h3.5l4-2.5v9.5l-4-2.5H12'], ['accent', 'M15.5 6.5l4-2.5v9.5l-4-2.5Z']],
  },
  tanque: {
    label: 'Tanque', group: 'classes', use: 'Classe: tanque; linha de frente.',
    layers: [['line', 'M5 4h14v8.5l-7 8.5-7-8.5Z'], ['line', 'M5 8.5h14'], ['accent', gem(12, 13.5, 2.2, 2.7)]],
  },
  mago: {
    label: 'Mago', group: 'classes', use: 'Classe: mago.',
    layers: [['line', 'M7 15l3.5-9.5-2-3 5 1.5L17 15l4 4.5H3Z'], ['line', 'M7 15h10'], ['accent', spark(12.3, 10.8, 2.3)]],
  },
  assassino: {
    label: 'Assassino', group: 'classes', use: 'Classe: assassino.',
    layers: [
      ['line', 'M20 4l-.5 3.7-8.9 8.9-3.2-3.2 8.9-8.9Z'],
      ['accent', 'M20 4l-.5 3.7-8.9 8.9L9 15Z'],
      ['line', 'M5.5 12.5l6 6M8 16l-3.5 3.5'],
    ],
  },
  atirador: {
    label: 'Atirador', group: 'classes', use: 'Classe: atirador.',
    layers: [['line', 'M7 2.5c8 2 8 17 0 19'], ['dim', 'M7 2.5v19'], ['accent-line', 'M2.5 12h18M17 8.5l3.5 3.5-3.5 3.5']],
  },
  suporte: {
    label: 'Suporte (classe)', group: 'classes', use: 'Classe: suporte.',
    layers: [['line', 'M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5Z'], ['accent', gem(12, 12, 2.2)]],
  },
  'dano-fisico': {
    label: 'Dano físico', group: 'classes', use: 'AD.',
    layers: [['line', 'M12 2l3 3.5V15H9V5.5Z'], ['accent', 'M12 2l3 3.5V15h-3Z'], ['line', 'M6.5 15h11M12 15v6.5']],
  },
  'dano-magico': {
    label: 'Dano mágico', group: 'classes', use: 'AP.',
    layers: [
      ['line', 'M12 2.5c1 3.5 6 6 6 11.5a6 6 0 0 1-12 0c0-2.5 1.2-4 2.5-5.5.3 1.5 1 2.5 2 3-.5-3.5-.5-6.5 1.5-9Z'],
      ['accent', gem(12, 16, 2.2, 3)],
    ],
  },
  'dano-misto': {
    label: 'Dano misto', group: 'classes', use: 'Físico e mágico.',
    layers: [['line', gem(12, 12, 8, 9)], ['accent', 'M12 3l8 9-8 9Z']],
  },

  // ---------- Meta e build ----------
  meta: {
    label: 'Meta', group: 'meta', use: 'A força dos campeões no patch; aba Meta.',
    layers: [['line', 'M5 20v-9M19 20v-6'], ['accent-line', 'M12 20V4']],
  },
  tier: {
    label: 'Tier', group: 'meta', use: 'Classificação no meta (S+ a C).',
    layers: [['line', 'M5 14.5l7-6 7 6M5 20.5l7-6 7 6'], ['accent', spark(12, 4.3, 2.5)]],
  },
  elo: {
    label: 'Elo', group: 'meta', use: 'Faixa de elo das estatísticas.',
    layers: [
      ['line', 'M7 4h10l4.5 5.5L12 21 2.5 9.5Z'],
      ['line', 'M2.5 9.5h19M8.5 9.5 12 21l3.5-11.5'],
      ['accent', 'M8.5 9.5 12 4l3.5 5.5Z'],
    ],
  },
  'taxa-vitoria': {
    label: 'Taxa de vitória', group: 'meta', use: 'Percentual de vitórias.',
    layers: [
      ['line', 'M7 3.5h10V9l-2.5 4h-5L7 9Z'],
      ['line', 'M7 5.5H4V8l3 2.5M17 5.5h3V8l-3 2.5'],
      ['line', 'M12 13v4.5M9.5 17.5h5M8 20.5h8'],
      ['accent', spark(12, 7.8, 2.5)],
    ],
  },
  build: {
    label: 'Build', group: 'meta', use: 'A montagem de itens do campeão.',
    layers: [['line', 'M3.3 11.1l3.6 3.6 7.8-7.8-3.6-3.6Z'], ['line', 'M10.8 10.8l9.7 9.7'], ['accent', spark(5.5, 19.3, 2.6)]],
  },
  itens: {
    label: 'Itens', group: 'meta', use: 'Itens e ajustes situacionais.',
    layers: [['line', 'M4 10l2.5-5.5h11L20 10v9.5H4Z'], ['line', 'M4 10h16'], ['accent', gem(12, 12.6, 2, 2.5)]],
  },
  runa: {
    label: 'Runas', group: 'meta', use: 'Runas (redondas, como no app).',
    layers: [['line', ring(12, 12, 8.5)], ['accent-line', 'M12 6.5v11M12 12 8.5 8M12 12l3.5-4']],
  },
  feitico: {
    label: 'Feitiços', group: 'meta', use: 'Feitiços de invocador.',
    layers: [['line', 'M13.5 2.5l-8 11H11l-1 8L18.5 10H13Z'], ['accent', spark(19.5, 4.5, 2.2)]],
  },
  habilidade: {
    label: 'Habilidades', group: 'meta', use: 'Ordem de evolução das habilidades.',
    layers: [['line', 'M7 4h13v13l-3 3H4V7Z'], ['accent-line', 'M8.5 14 12 10.5l3.5 3.5']],
  },

  // ---------- Interface ----------
  inicio: {
    label: 'Início', group: 'interface', use: 'A faísca da marca; aba Início.',
    layers: [['line', 'M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4Z']],
  },
  cinema: {
    label: 'Cinema', group: 'interface', use: 'Efeitos visuais completos (claquete).',
    layers: [['line', 'M4 10h16v10H4Z'], ['line', 'M4 10 3 6.3 18.5 3l1 3.7Z'], ['line', 'M7.6 5.3l2.6 3M12.6 4.3l2.6 3'], ['accent', spark(12, 15, 3.2)]],
  },
  tela: {
    label: 'Tela', group: 'interface', use: 'Efeitos visuais leves (monitor).',
    layers: [['line', 'M3 4h18v13H3Z'], ['line', 'M12 17v3.5M7.5 20.5h9'], ['accent', spark(12, 10.5, 3.2)]],
  },
  'tela-sem-efeitos': {
    label: 'Sem efeitos', group: 'interface', use: 'Efeitos visuais desligados ou indisponíveis.',
    layers: [['line', 'M3 4h18v13H3Z'], ['line', 'M12 17v3.5M7.5 20.5h9'], ['accent-line', 'M9 13.5l6-6']],
  },
  buscar: { label: 'Buscar', group: 'interface', use: 'Busca de campeão.', layers: [['line', ring(11, 11, 6.5)], ['line', 'M16 16l4.5 4.5']] },
  filtro: { label: 'Filtro', group: 'interface', use: 'Filtrar por rota, classe ou tier.', layers: [['line', 'M4 5h16l-6 7v7l-4 2v-9Z']] },
  adicionar: { label: 'Adicionar', group: 'interface', use: 'Vaga livre no draft ou no pool.', layers: [['line', 'M12 5v14M5 12h14']] },
  confirmar: { label: 'Confirmar', group: 'interface', use: 'Feito, selecionado.', layers: [['line', 'M5 12.5l4.5 4.5L19 7']] },
  fechar: { label: 'Fechar', group: 'interface', use: 'Fechar folha ou remover.', layers: [['line', 'M6 6l12 12M18 6 6 18']] },
  voltar: { label: 'Voltar', group: 'interface', use: 'Passo anterior.', layers: [['line', 'M14 6l-6 6 6 6']] },
  avancar: { label: 'Avançar', group: 'interface', use: 'Próximo passo.', layers: [['line', 'M10 6l6 6-6 6']] },
  editar: { label: 'Editar', group: 'interface', use: 'Editar favoritos.', layers: [['line', 'M4 20l1-4.5L16.5 4 20 7.5 8.5 19Z'], ['line', 'M14 6.5l3.5 3.5']] },
  atualizar: { label: 'Atualizar', group: 'interface', use: 'Sincronizar dados; tentar de novo.', layers: [['line', 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M17.5 2.9V7h-4.1']] },
  alerta: {
    label: 'Alerta', group: 'interface', use: 'Aviso; acento em Brasa.',
    layers: [['line', 'M12 3.5 21.5 20h-19Z'], ['accent-line', 'M12 9.5v5M12 16.2v1.8']],
  },
  info: {
    label: 'Informação', group: 'interface', use: 'Explicação ou fonte dos dados.',
    layers: [['line', HEX], ['accent-line', 'M12 11v5.5M12 7.5v1.8']],
  },
  patch: {
    label: 'Patch', group: 'interface', use: 'Versão do jogo e data dos dados.',
    layers: [['line', 'M6 3h9l4 4v14H6Z'], ['line', 'M15 3v4h4'], ['accent-line', 'M9 12h6M9 16h4']],
  },
  conta: {
    label: 'Conta', group: 'interface', use: 'Sua conta.',
    layers: [['line', gem(12, 7.8, 3.3, 3.8)], ['line', 'M4.5 20.5V18L8 14.5h8l3.5 3.5v2.5']],
  },
  sair: { label: 'Sair', group: 'interface', use: 'Sair da conta.', layers: [['line', 'M10 4H5v16h5'], ['line', 'M10 12h10M16.5 8.5 20 12l-3.5 3.5']] },
} as const satisfies Record<string, IconDef>;

export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

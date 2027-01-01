// Reel "5 erros de draft que custam a partida" (9:16, 39 s): textos, tempos da narração e efeitos.
// A página (src/reel.js) e a mixagem (tools/reel-mix.mjs) leem tudo daqui.
//
// A narração é um take só (audio/voz-erros.mp3). Ela foi cortada nos silêncios entre os itens e cada
// trecho entra logo depois de um corte; os cortes caem na batida da trilha (120 BPM, uma batida = 0,5 s).

export const TOTAL = 39;
export const SITE = 'wrdraft.tonycelestino.com';
export const VOICE = 'audio/voz-erros.mp3';

/** Trechos da narração: [início no arquivo, fim no arquivo, instante em que o trecho entra no vídeo]. */
export const SPEECH = [
  [0.0, 2.9, 0.7], //    Cinco erros de draft que custam a partida.
  [3.78, 9.68, 4.04], //  Um: pegar o seu campeão favorito contra o counter. Maestria não apaga confronto ruim.
  [10.28, 15.12, 10.54], // Dois: banir o campeão da moda. Bana quem ameaça o que você joga.
  [15.68, 20.6, 16.04], // Três: um time inteiro de um dano só. O inimigo fecha armadura e pronto.
  [21.14, 25.4, 21.54], // Quatro: ninguém na linha de frente. Alguém precisa começar a luta.
  [25.76, 30.62, 26.54], // Cinco: revelar o pick cedo demais. Quem escolhe primeiro mostra o jogo.
  [31.06, 33.72, 32.54], // O WR Draft faz essa conta por você.
];

export const COVER = {
  id: 'Jinx',
  kicker: 'Dicas de draft',
  title: ['5 erros', 'de draft que', '*custam a partida*'],
  sub: 'Todos acontecem antes de o jogo começar.',
};

/**
 * Os cinco erros. `at` é o corte; `title` e `line` são os instantes em que a narração chega ao título e à frase.
 * `tone` escolhe a tinta da arte (inimigo = Cintila, aliado = Hextec) e `x` é onde o rosto fica na faixa.
 * `note` é o instante em que entra o recado com o número real do campeão: cedo, para dar tempo de ler.
 */
export const ERRORS = [
  { at: 4, title: 4.82, line: 7.65, id: 'Yasuo', tone: 'enemy', x: 700, head: ['Pegar o main', '*contra o counter*'], text: 'Maestria não apaga confronto ruim.' },
  { at: 10.5, title: 11.44, line: 13.21, id: 'MasterYi', tone: 'enemy', x: 740, head: ['Banir o campeão', '*da moda*'], text: 'Bana quem ameaça o que você joga.', note: 11.9 },
  { at: 16, title: 16.89, line: 18.93, id: 'Syndra', tone: 'enemy', x: 520, head: ['Um time inteiro', 'de *um dano só*'], text: 'O inimigo fecha armadura e pronto.' },
  { at: 21.5, title: 22.32, line: 23.98, id: 'Braum', tone: 'ally', x: 760, head: ['Ninguém na', '*linha de frente*'], text: 'Alguém precisa começar a luta.' },
  { at: 26.5, title: 27.4, line: 29.56, id: 'Ezreal', tone: 'ally', x: 620, head: ['Revelar o pick', '*cedo demais*'], text: 'Quem escolhe primeiro mostra o jogo.' },
];

export const END = {
  at: 32,
  said: ['Faz essa conta', '*por você.*'], // o que a narração diz
  swap: 35.5, // a frase dá lugar à assinatura e à chamada
  tag: ['Vença *antes*', 'da partida começar.'],
  legal: 'Projeto de fã, sem fins comerciais. WR Draft não é endossado pela Riot Games.',
};

export const CAST = [COVER.id, ...ERRORS.map((e) => e.id), 'Vi'];

/**
 * Trilha: a música do vídeo a partir do segundo 16. Ela tem um acento a cada 4 s, que assim cai nos cortes
 * 4, 16 e 32, e o golpe final dela (48 s) cai no cartão da marca. `level` é o volume ao longo do Reel,
 * em pontos [instante, volume]: cheia na abertura e no fim, baixa enquanto a narração fala.
 */
export const MUSIC = {
  from: 16,
  level: [[0, 0.9], [0.25, 0.9], [0.65, 0.32], [31.3, 0.32], [31.85, 0.7], [32.15, 0.7], [32.5, 0.3], [35.3, 0.3], [35.8, 0.9], [TOTAL, 0.9]],
};

/** Efeitos sonoros: [arquivo em promo/audio, instante, volume]. Mais baixos que no vídeo, porque há voz por cima. */
export const CUES = [
  ['impact', 0, 0.6], ['brush', 0.02, 0.6],
  ...ERRORS.flatMap((e) => [['brush', e.at - 0.2, 0.55], ['whoosh', e.at - 0.18, 0.32], ['stamp', e.at + 0.04, 0.42]]),
  ['tick', ERRORS[1].note, 0.35],
  ['riser', END.at - 2.22, 0.45],
  ['brush', END.at - 0.2, 0.7], ['impact', END.at, 0.8], ['zap', END.at, 0.45],
  ['stamp', END.swap, 0.5], ['brush', END.swap + 0.48, 0.55],
];

/** Legenda para publicar com o Reel. */
export const CAPTION = `5 erros de draft que custam a partida, e todos acontecem antes de o jogo começar:

1. Pegar o main contra o counter
2. Banir o campeão da moda
3. Um time inteiro de um dano só
4. Ninguém na linha de frente
5. Revelar o pick cedo demais

Qual deles você mais vê na sua fila? Conta nos comentários.

O WR Draft faz essa conta por você, a cada pick: ${SITE}

Projeto de fã, sem fins comerciais. Não é endossado pela Riot Games.
Números do Master Yi: estatísticas oficiais do Wild Rift (servidor CN), Diamante+, patch 7.3i.

#WildRift #WRDraft #LoLWildRift #LeagueOfLegendsWildRift #ranqueada`;

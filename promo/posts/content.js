// O conteúdo das imagens para o Instagram: um post por entrada, um ou mais quadros por post.
// Para mudar um texto, edite aqui e rode `node promo/tools/posts.mjs`. Nos títulos, *asteriscos* marcam o destaque.
// Os números dos posts de meta vêm de data.json (dados reais do app; `node promo/tools/posts-data.mjs` atualiza).

import data from './data.json';

export const SITE = 'wrdraft.tonycelestino.com';

const TAGS = '#WildRift #WRDraft #LoLWildRift #LeagueOfLegendsWildRift #ranqueada';
const day = data.dateLabel.replace(/\.$/, '');
const SOURCE = `Estatísticas oficiais do Wild Rift (servidor CN) · ${data.rank} · patch ${data.patch} · ${day}`;
const META = `Meta ${data.patch}`;
const LANES = ['top', 'jungle', 'mid', 'adc', 'support'];
const pct = (n) => `${n.toFixed(1).replace('.', ',')}%`;

/** O quadro que fecha os carrosséis. */
const fecho = (title = ['Vença *antes*', 'da partida começar.']) => ({ tpl: 'brand', y: 540, title, size: 92 });

const FEATURE = (num, rest) => ({ tpl: 'feature', num, ...rest });

// ─────────────────────────────────────────────────────────── Promocionais e institucionais
const promo = [
  {
    id: '01-venca-antes', serie: '', uso: 'Feed ou Stories',
    frames: [{
      tpl: 'cover', art: { kind: 'duel', seam: 740 }, kicker: 'Draft de Wild Rift',
      title: ['Vença *antes* da', 'partida começar.'],
      sub: 'Bans, melhor pick e plano de jogo para a sua ranqueada.',
    }],
    caption: `O draft decide mais partida do que parece. O WR Draft te ajuda a acertar os bans, escolher o melhor pick do seu pool e entrar no jogo já com um plano.\n\nAcesse: ${SITE}`,
  },
  {
    id: '02-trinta-segundos', serie: '', uso: 'Feed ou Stories',
    frames: [{
      tpl: 'cover', art: { kind: 'rows', ids: ['Vi', 'Jayce', 'Caitlyn', 'Mel'], y0: 60, rh: 212, first: true }, kicker: 'Seleção de campeões',
      title: ['30 segundos.', '*Um pick.*'],
      sub: 'O WR Draft aponta o melhor pick do seu pool antes de o relógio zerar.',
    }],
    caption: `30 segundos para escolher e o time inteiro esperando. Você não precisa decidir no susto: registre os picks e veja a recomendação mudar a cada escolha.\n\nAcesse: ${SITE}`,
  },
  {
    id: '03-o-que-e', serie: 'Conheça', uso: 'Feed ou Stories',
    frames: [{
      tpl: 'brand', y: 480, logo: 240, wordSize: 130, claim: 'Seu copiloto de draft\nno Wild Rift',
      chips: ['Bans', 'Picks', 'Plano de jogo', 'Meta', 'Partidas'],
      text: 'Você registra os bans e os picks. O app cruza meta, confrontos, sinergia e composição e aponta <b>o melhor pick do seu pool</b>.',
      cta: false,
    }],
    caption: `O que é o WR Draft? Um copiloto para a seleção de campeões do Wild Rift.\n\n• Bans que protegem o seu pool\n• O melhor pick, recalculado a cada escolha\n• Plano de jogo escrito por IA para o seu draft\n• Observatório do Meta por rota e por elo\n• Análise das suas partidas\n\nAcesse: ${SITE}`,
  },
  {
    id: '10-projeto-de-fa', serie: 'Sobre', uso: 'Feed ou Stories',
    frames: [{
      tpl: 'cover', art: { kind: 'full', id: 'Jayce', at: [560, 760], tone: 'gold' }, kicker: 'Sobre o projeto',
      title: ['Feito por fã,', 'para quem joga', '*ranqueada.*'], size: 132,
      sub: 'Sem fins comerciais e sem vínculo com a Riot Games. Os números vêm das estatísticas oficiais do jogo.',
    }],
    caption: `O WR Draft é um projeto de fã, sem fins comerciais e sem vínculo com a Riot Games. Nasceu de uma pergunta simples: dá para escolher melhor no draft com os dados que o próprio jogo publica?\n\nAcesse: ${SITE}`,
  },
];

// ─────────────────────────────────────────────────────────── Funções do app
const features = [
  {
    id: '04-bans', serie: 'Funções', uso: 'Feed ou Stories',
    frames: [FEATURE('01', {
      kicker: 'Bans', tone: 'ally', title: ['Bans que protegem', 'o *seu pool*'],
      sub: 'O app aponta quem mais ameaça os campeões que você joga.',
      shot: 'draft-ban3', cam: { fx: 745, fy: 340, s: 1.44 }, marks: [{ rect: [628, 197, 499, 64], tone: 'ally' }],
      note: { text: 'quem mais ameaça o SEU pool', x: 250, y: 672, tone: 'ally', rot: -3, size: 46 },
    })],
    caption: `Ban não é para o campeão da moda. É para quem countera o que VOCÊ vai jogar. O WR Draft olha o seu pool e sugere os bans que mais te protegem.\n\nAcesse: ${SITE}`,
  },
  {
    id: '05-melhor-pick', serie: 'Funções', uso: 'Feed ou Stories',
    frames: [FEATURE('02', {
      kicker: 'Melhor pick', tone: 'gold', title: ['O melhor pick,', '*recalculado* a cada escolha'],
      sub: 'Meta, confrontos, sinergia e composição, pesados a cada pick dos dois times.',
      shot: 'draft-05', bg: 'Ekko', cam: { fx: 560, fy: 500, s: 1.7, ry: 4 }, marks: [{ rect: [333, 426, 314, 126], tone: 'gold' }],
      note: { text: 'a Orianna entrou: virou Ekko!', x: 250, y: 818, tone: 'gold', rot: -3, size: 50 },
    })],
    caption: `A cada pick dos dois times, a conta muda. O WR Draft recalcula a recomendação na hora: quem era o melhor pick pode deixar de ser quando o inimigo mostra um counter.\n\nAcesse: ${SITE}`,
  },
  {
    id: '06-plano-de-jogo', serie: 'Funções', uso: 'Feed ou Stories',
    frames: [FEATURE('03', {
      kicker: 'Plano de jogo', tone: 'enemy', title: ['Um plano escrito por *IA*', 'para este draft'],
      sub: 'Condição de vitória, fases do jogo, ameaças e itens.',
      shot: 'plan', bg: 'Ekko', cam: { fx: 949, fy: 330, s: 1.2, ry: 4 },
      note: { text: 'escrito para ESTES dez campeões', x: 200, y: 900, tone: 'enemy', rot: -3, size: 48 },
    })],
    caption: `Draft fechado, e agora? A IA lê os dez campeões e escreve o plano: como o seu time ganha, o que fazer em cada fase, quem são as ameaças e quais itens ajustar.\n\nAcesse: ${SITE}`,
  },
  {
    id: '07-observatorio-do-meta', serie: 'Funções', uso: 'Feed ou Stories',
    frames: [FEATURE('04', {
      kicker: 'Observatório do Meta', tone: 'good', title: ['Quem sobe, quem cai,', 'quem *domina* cada rota'],
      sub: 'Estatísticas oficiais, por elo e por rota.',
      shot: 'meta', bg: 'Viktor', cam: { fx: 1106, fy: 410, s: 1.5, ry: 3 },
      note: { text: 'ache as joias escondidas', x: 150, y: 450, tone: 'good', rot: -4, size: 52 },
    })],
    caption: `Taxa de vitória, pick e ban de cada campeão, por rota e por elo. O Observatório do Meta mostra quem está forte de verdade e quem só parece.\n\nAcesse: ${SITE}`,
  },
  {
    id: '08-analise-de-partidas', serie: 'Funções', uso: 'Feed ou Stories',
    frames: [FEATURE('05', {
      kicker: 'Análise de partidas', tone: 'gold', title: ['Do print da partida ao', 'que *mudar* no próximo jogo'],
      sub: 'A IA lê os números e mostra onde o jogo virou.',
      shot: 'partida', bg: 'Ekko', cam: { fx: 1020, fy: 400, s: 1.36, ry: -3 },
      note: { text: 'a virada!', x: 690, y: 500, tone: 'good', rot: -6, size: 66 },
    })],
    caption: `Acabou a partida? Tire os prints das telas de resultado. O WR Draft lê os números, guarda no seu histórico e aponta o que mudar no próximo jogo.\n\nAcesse: ${SITE}`,
  },
  {
    id: '09-no-seu-bolso', serie: 'Funções', uso: 'Feed ou Stories',
    frames: [{ tpl: 'phones', shots: ['phone-inicio', 'phone-draft', 'phone-meta', 'phone-partidas'], title: ['O draft', 'no seu *bolso.*'], sub: 'Celular, tablet ou computador: abre no navegador.' }],
    caption: `Funciona no celular, no tablet e no computador, direto no navegador. Deixe aberto do lado enquanto a seleção de campeões acontece.\n\nAcesse: ${SITE}`,
  },
];

// ─────────────────────────────────────────────────────────── Guia de uso
const STEP = (n, rest) => ({ tpl: 'feature', num: `0${n}`, kicker: `Passo ${n} de 4`, tone: 'gold', ...rest });
const guia = [
  {
    id: '11-primeiro-draft', serie: 'Guia', uso: 'Carrossel no Feed',
    frames: [
      { tpl: 'cover', art: { kind: 'full', id: 'Caitlyn', at: [520, 800], tone: 'ally' }, kicker: 'Guia rápido', title: ['Seu primeiro', 'draft no', '*WR Draft*'], size: 140, sub: 'Da escolha da rota ao plano de jogo, em quatro passos.' },
      STEP(1, {
        title: ['Diga a rota', 'e os seus *favoritos*'], sub: 'Na Sala de Comando, escolha a rota da partida. Seus favoritos de cada rota formam o seu pool.',
        shot: 'command', bg: 'Caitlyn', cam: { fx: 486, fy: 258, s: 1.1, ry: 4 }, marks: [{ rect: [388, 225, 154, 110], tone: 'gold' }],
        note: { text: 'sua rota', x: 560, y: 905, tone: 'gold', rot: -5, size: 52 },
      }),
      STEP(2, {
        title: ['Registre', 'os *bans*'], sub: 'O app já sugere os bans que mais protegem o seu pool. Marque os campeões banidos pelos dois times.',
        shot: 'draft-ban3', bg: 'Caitlyn', cam: { fx: 745, fy: 340, s: 1.44 }, marks: [{ rect: [628, 197, 499, 64], tone: 'ally' }],
      }),
      STEP(3, {
        title: ['Marque cada', '*pick* dos dois times'], sub: 'A recomendação muda a cada escolha, e o placar compara os dois times fator por fator.',
        shot: 'draft-05', bg: 'Caitlyn', cam: { fx: 720, fy: 380, s: 0.742, rx: 4, ry: -4 }, marks: [{ rect: [314, 341, 352, 423], tone: 'gold' }, { rect: [314, 80, 813, 173], tone: 'ally' }],
      }),
      STEP(4, {
        title: ['Gere o', '*plano de jogo*'], sub: 'Com o draft fechado, a IA escreve a condição de vitória, as fases, as ameaças e os itens.',
        shot: 'plan', bg: 'Caitlyn', cam: { fx: 949, fy: 330, s: 1.2, ry: 4 },
      }),
      fecho(['Pronto para o', '*próximo draft?*']),
    ],
    caption: `Seu primeiro draft no WR Draft, em quatro passos:\n\n1. Diga a rota e os seus favoritos\n2. Registre os bans\n3. Marque cada pick dos dois times\n4. Gere o plano de jogo\n\nSalve para a próxima ranqueada.\n\nAcesse: ${SITE}`,
  },
];

// ─────────────────────────────────────────────────────────── Dicas de draft
const TIP = (num, art, title, body, rest = {}) => ({ tpl: 'tip', num, art, title, body, ...rest });
const dicas = [
  {
    id: '12-cinco-erros', serie: 'Dicas', uso: 'Carrossel no Feed',
    frames: [
      { tpl: 'cover', art: { kind: 'full', id: 'Jinx', at: [520, 810], tone: 'enemy', expo: 1.2 }, kicker: 'Dicas de draft', tone: 'bad', title: ['5 erros', 'de draft que', '*custam a partida*'], size: 140, sub: 'Todos acontecem antes de o jogo começar.' },
      TIP('01', { id: 'Yasuo', tone: 'enemy', x: 700 }, ['Pegar o main', '*contra o counter*'], 'Maestria não apaga confronto ruim. Se o inimigo já mostrou quem te pune, troque de campeão ou peça para escolher depois.', { tone: 'bad' }),
      TIP('02', { id: 'MasterYi', tone: 'enemy', x: 740 }, ['Banir o campeão', '*da moda*'], 'O ban existe para proteger o que você vai jogar. Bana quem countera o seu pool, mesmo que ninguém esteja falando dele.', { tone: 'bad', note: { text: `Master Yi: ${pct(data.lanes.jungle.traps[0].br)} de ban, ${pct(data.lanes.jungle.traps[0].wr)} de vitória`, x: 96, y: 770, tone: 'bad', rot: -3, size: 38 } }),
      TIP('03', { id: 'Syndra', tone: 'enemy', x: 520 }, ['Um time inteiro', 'de *um dano só*'], 'Com cinco campeões de dano físico, o inimigo fecha armadura e resolve todos de uma vez. Misture dano físico e mágico.', { tone: 'bad' }),
      TIP('04', { id: 'Braum', tone: 'ally', x: 760 }, ['Ninguém na', '*linha de frente*'], 'Sem tanque nem iniciador, os seus carregadores lutam sozinhos. Alguém precisa começar a luta e segurar a frente.', { tone: 'bad' }),
      TIP('05', { id: 'Ezreal', tone: 'ally', x: 620 }, ['Revelar o pick', '*cedo demais*'], 'Quem escolhe primeiro mostra o jogo. Abra com campeões que servem em qualquer time e guarde os fáceis de counterar para o fim.', { tone: 'bad' }),
      fecho(),
    ],
    caption: `5 erros de draft que custam a partida antes de ela começar:\n\n1. Pegar o main contra o counter\n2. Banir o campeão da moda\n3. Um time inteiro de um dano só\n4. Ninguém na linha de frente\n5. Revelar o pick cedo demais\n\nQual deles você mais vê na sua fila? Conta nos comentários.\n\nAcesse: ${SITE}`,
  },
  {
    id: '13-cinco-perguntas', serie: 'Dicas', uso: 'Carrossel no Feed',
    frames: [
      { tpl: 'cover', art: { kind: 'full', id: 'Ekko', at: [600, 810], tone: 'ally' }, kicker: 'Dicas de draft', title: ['O pick certo', 'responde', '*5 perguntas*'], size: 140, sub: 'São os cinco fatores que o WR Draft pesa a cada escolha.' },
      TIP('01', { id: 'Hwei', tone: 'ally', x: 600 }, ['Ele está *forte*', 'no patch?'], 'Comece pelo que está ganhando na sua rota e no seu elo. Vitória alta com pick e ban altos é força de verdade, não sorte.'),
      TIP('02', { id: 'Shen', tone: 'ally', x: 760 }, ['Essa é a', '*rota dele?*'], 'Campeão fora da rota principal perde força. Se quase ninguém joga ele ali no seu elo, existe um motivo.'),
      TIP('03', { id: 'Vi', tone: 'ally', x: 440 }, ['Quem pune quem', '*no confronto?*'], 'Olhe os dois lados: quem o inimigo já mostrou que te pune e quem você pune nele. Counter direto na rota pesa mais.'),
      TIP('04', { id: 'Lulu', tone: 'ally', x: 700 }, ['Ele *combina*', 'com o time?'], 'Um pick forte sozinho pode ser fraco no seu time. Procure quem joga junto com o que os aliados já escolheram.'),
      TIP('05', { id: 'KSante', tone: 'ally', x: 400 }, ['O que o time', '*ainda não tem?*'], 'Falta dano mágico? Falta linha de frente? O último pick fecha o buraco da composição.'),
      fecho(['O WR Draft faz', 'essa conta *a cada pick.*']),
    ],
    caption: `O pick certo responde 5 perguntas:\n\n1. Ele está forte no patch?\n2. Essa é a rota dele?\n3. Quem pune quem no confronto?\n4. Ele combina com o time?\n5. O que o time ainda não tem?\n\nSão os cinco fatores que o WR Draft pesa a cada escolha, para você não precisar fazer a conta em 30 segundos.\n\nAcesse: ${SITE}`,
  },
];

// ─────────────────────────────────────────────────────────── Análises do meta (números reais do app)
const row = (r, extra = {}) => ({ id: r.id, name: r.name, tier: r.tier, wr: r.wr, pr: r.pr, br: r.br, ...extra });
const leaders = LANES.map((l) => data.lanes[l].top[0]);
const gems = LANES.map((l) => row(data.lanes[l].gems[0], { lane: data.lanes[l].label, tag: '' }));
const traps = LANES.map((l) => row(data.lanes[l].traps[0], { lane: data.lanes[l].label, tag: '' }));
const xray = (lane, rest) => ({ tpl: 'xray', kicker: `Raio-X · ${data.lanes[lane].label} · ${data.rank}`, source: SOURCE, ...data.xray[lane], ...rest });

const meta = [
  {
    id: '14-quem-domina', serie: META, uso: 'Carrossel no Feed',
    frames: [
      { tpl: 'cover', art: { kind: 'rows', ids: leaders.map((r) => r.id), y0: 40, rh: 196, first: true }, kicker: `Meta · patch ${data.patch} · ${data.rank}`, title: ['Quem domina', '*cada rota*'], sub: `Os três campeões mais fortes de cada rota, com os números de ${day}.` },
      ...LANES.map((l) => ({ tpl: 'rank', kicker: `${data.rank} · patch ${data.patch}`, title: [`*${data.lanes[l].label}*`], size: 124, rows: data.lanes[l].top.slice(0, 3).map((r) => row(r)), source: `${SOURCE}. Ordem do app: vitória ponderada por pick e ban.` })),
      fecho(['O meta inteiro,', '*por rota e por elo.*']),
    ],
    caption: `Quem domina cada rota no ${data.rank}, patch ${data.patch} (números de ${day}):\n\n${LANES.map((l) => `${data.lanes[l].label}: ${data.lanes[l].top.slice(0, 3).map((r) => r.name).join(', ')}`).join('\n')}\n\nA ordem considera a taxa de vitória ponderada por pick e ban, a mesma conta do Observatório do Meta. Fonte: estatísticas oficiais do Wild Rift (servidor CN).\n\nAcesse: ${SITE}`,
  },
  {
    id: '15-joias-escondidas', serie: META, uso: 'Feed ou Stories',
    frames: [{ tpl: 'rank', kicker: `${data.rank} · patch ${data.patch}`, title: ['5 joias', '*escondidas*'], max: 420, tone: 'good', rows: gems, source: `${SOURCE}. Vitória a partir de 52% com até 5% de pick e de ban.`, note: { text: 'ganham muito, quase ninguém pega', x: 486, y: 540, tone: 'good', rot: -10, size: 30 } }],
    caption: `5 joias escondidas do patch ${data.patch}: ganham muito e quase ninguém pega nem bane.\n\n${gems.map((r) => `${r.lane}: ${r.name} (${pct(r.wr)} de vitória, ${pct(r.pr)} de pick)`).join('\n')}\n\n${data.rank}, números de ${day}. Fonte: estatísticas oficiais do Wild Rift (servidor CN).\n\nAcesse: ${SITE}`,
  },
  {
    id: '16-populares-perdendo', serie: META, uso: 'Feed ou Stories',
    frames: [{ tpl: 'rank', kicker: `${data.rank} · patch ${data.patch}`, title: ['Populares,', 'mas *perdendo*'], max: 420, tone: 'bad', rows: traps, source: `${SOURCE}. Pick a partir de 8% com vitória abaixo de 49%.`, note: { text: 'muito pick, pouca vitória', x: 560, y: 528, tone: 'bad', rot: -10, size: 34 } }],
    caption: `Populares, mas perdendo: muito escolhidos no patch ${data.patch} e com taxa de vitória abaixo de 49%.\n\n${traps.map((r) => `${r.lane}: ${r.name} (${pct(r.wr)} de vitória, ${pct(r.pr)} de pick)`).join('\n')}\n\nNão quer dizer que você não possa jogar com eles. Quer dizer que vale olhar o confronto antes de travar.\n\n${data.rank}, números de ${day}. Fonte: estatísticas oficiais do Wild Rift (servidor CN).\n\nAcesse: ${SITE}`,
  },
  {
    id: '17-raio-x-skarner', serie: 'Raio-X', uso: 'Feed ou Stories',
    frames: [xray('jungle', { note: { text: `${pct(data.xray.jungle.wr)} e quase ninguém pega`, x: 500, y: 868, tone: 'good', rot: -10, size: 36 } })],
    caption: `Raio-X: Skarner na selva (${data.rank}, patch ${data.patch}).\n\n${pct(data.xray.jungle.wr)} de vitória com só ${pct(data.xray.jungle.pr)} de pick: o mais forte da rota e quase ninguém escolhe.\n\nSofre contra: ${data.xray.jungle.counters.map((x) => x.name).join(', ')}\nCombina com: ${data.xray.jungle.synergies.map((x) => x.name).join(', ')}\n\nNúmeros de ${day}. Fonte: estatísticas oficiais do Wild Rift (servidor CN); confrontos e sinergias dos guias da comunidade.\n\nAcesse: ${SITE}`,
  },
  {
    id: '18-raio-x-hwei', serie: 'Raio-X', uso: 'Feed ou Stories',
    frames: [xray('mid', { note: { text: `${pct(data.xray.mid.br)} de ban: o meio já percebeu`, x: 450, y: 872, tone: 'gold', rot: -10, size: 36 } })],
    caption: `Raio-X: Hwei no meio (${data.rank}, patch ${data.patch}).\n\n${pct(data.xray.mid.wr)} de vitória e ${pct(data.xray.mid.br)} de ban: o topo da rota neste patch.\n\nSofre contra: ${data.xray.mid.counters.map((x) => x.name).join(', ')}\nCombina com: ${data.xray.mid.synergies.map((x) => x.name).join(', ')}\n\nNúmeros de ${day}. Fonte: estatísticas oficiais do Wild Rift (servidor CN); confrontos e sinergias dos guias da comunidade.\n\nAcesse: ${SITE}`,
  },
];

export const POSTS = [...promo, ...features, ...guia, ...dicas, ...meta]
  .sort((a, b) => a.id.localeCompare(b.id))
  .map((p) => ({ ...p, caption: `${p.caption}\n\n${TAGS}` }));

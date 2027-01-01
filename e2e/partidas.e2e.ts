import { readFileSync } from 'node:fs';
import { expect, test, type Page, type Route } from '@playwright/test';
import { toMatch, type MatchData, type MetaLite } from '../supabase/functions/matches/core';
import { inputKey, type Reading } from '../supabase/functions/matches/reading';

// A área Partidas de ponta a ponta, com o servidor simulado: importar, conferir, salvar, analisar e ver o retrospecto.
// As respostas da função são as de uma partida inventada; nenhum print de verdade e nenhuma chamada de IA.

const env = readFileSync(new URL('../.env', import.meta.url), 'utf8');
const ref = new URL(/VITE_SUPABASE_URL=(\S+)/.exec(env)![1]).hostname.split('.')[0];
const meta = JSON.parse(readFileSync(new URL('../public/data/meta.json', import.meta.url), 'utf8')) as MetaLite;

const NAMES = ['Vayne', 'Master Yi', 'Vex', 'Miss Fortune', 'Lux', 'Teemo', 'Amumu', "Vel'Koz", "Kog'Maw", 'Blitzcrank'];
const KDA = [[1, 4, 2], [3, 5, 1], [1, 3, 3], [2, 3, 2], [0, 4, 5], [5, 1, 6], [4, 2, 9], [6, 1, 5], [3, 2, 7], [1, 1, 12]];
const GOLD = [9000, 11000, 9500, 10000, 8500, 13000, 12000, 13500, 12500, 9462];
const FROM = [[500, 6000, 200, 300], [900, 2500, 3900, 400], [400, 5500, 100, 500], [700, 5600, 0, 700], [300, 900, 0, 200], [1800, 5800, 300, 2500], [1500, 2200, 4300, 2300], [2100, 6100, 100, 2600], [1900, 5700, 0, 2400], [700, 300, 0, 1900]];
/** O que a leitura devolve: os números, sem os campeões (eles vêm da chamada de nomes). */
const READ = toMatch({
  result: 'loss', ak: 7, ek: 19, duration: '16:44', mode: 'RANKED',
  players: KDA.map(([k, d, a], i) => ({ me: i === 1, k, d, a, g: GOLD[i], s: 100 + i, b: i === 7 ? 'mvp' : null, dmg: 5000 + i * 1000, dmgp: 20, tk: 8000 + i * 500, hl: 300 * i, hlp: 20, tf: 40 + i, gp: 20, gf: FROM[i] })),
  items: [{ n: 'Kraken Slayer', c: 2900 }, { n: "Guinsoo's Rageblade", c: 3000 }],
  tl: { ag: 48000, eg: 60462, lead: [-0.2, -0.9, -1.9, -2.4, -2.1, -2.5, -2.8, -2.9, -3.2, -3, -2.8, -3.2, -4.9, -8.6, -10.9, -11.5], ak: ['2:10', '5:31'], ek: ['1:50', '13:05', '13:40'], ao: ['6:00'], eo: ['12:58', '14:20'] },
}, meta)!;
const IDS = NAMES.map((n) => Object.values(meta.champions).find((c) => c.name === n)?.id ?? null);
const ANALYSIS = 'Observações:\n1. Você morreu 5 vezes e Amumu terminou com 9 assistências.\n2. A vantagem caiu de -3,2 para -10,9 mil entre os minutos 12 e 15.\n3. O inimigo fez 11700 de ouro em torres contra 2100 do seu time.\n\nAções para a próxima partida:\n1. Defenda a torre do meio antes do minuto 12.\n2. Termine o terceiro item antes de lutar.';
/** A leitura rica que a função devolve para a partida inventada: muda com o relato e com a resposta ao treinador. */
const QUESTION = { text: 'Onde você estava no objetivo do minuto 13?', options: [{ label: 'Na selva inimiga', note: 'Vale trocar o acampamento pelo objetivo.' }, { label: 'Com o time', note: 'A luta foi perdida de outro jeito.' }] };
const reading = (data: unknown, report: string | null = null, answer: string | null = null): Reading => ({
  v: 2,
  headline: 'o inimigo abriu a partida entre os minutos 12 e 15',
  claims: [
    { kind: 'n', text: 'Você morreu 5 vezes e Amumu terminou com 9 assistências.', at: 'voce', minute: null },
    { kind: 'n', text: 'A vantagem caiu de −3,2 para −10,9 mil entre os minutos 12 e 15.', at: 'tempo', minute: 13 },
    { kind: 'n', text: 'O inimigo fez 11.700 de ouro de torres contra 2.100 do seu time.', at: 'ouro', minute: null },
    report
      ? { kind: 'r', text: 'Pelo seu relato, o time lutou sem você no segundo objetivo.', at: 'tempo', minute: 14 }
      : { kind: 'h', text: 'As lutas do minuto 13 podem ter sido sem o time inteiro.', at: 'tempo', minute: 13 },
  ],
  build: [{ kind: 'n', text: "Kraken Slayer e Guinsoo's Rageblade fecharam dois itens de dano.", at: 'build', minute: null }],
  question: answer ? null : QUESTION,
  plan: [
    { title: 'Defenda a torre do meio antes do minuto 12', evidence: 'O inimigo fez 11.700 de ouro de torres.', check: 'Menos de 11.700 de ouro de torres para o inimigo.' },
    { title: 'Morra menos antes dos objetivos', evidence: 'Você morreu 5 vezes.', check: 'Menos de 5 mortes.' },
    { title: 'Chegue antes ao objetivo', evidence: 'O inimigo fez os objetivos de 12:58 e 14:20.', check: 'Um objetivo do seu time depois do minuto 12.' },
  ],
  used: { report: !!report, answer },
  key: inputKey(data as MatchData, report, answer ? { question: QUESTION.text, label: answer } : null),
});
const LIST = [
  { champion: 'MasterYi', result: 'loss', kills: 3, deaths: 5, assists: 1, gold: 11000, badge: null, date: '12/28/2026', time: '21:14' },
  { champion: 'MasterYi', unsure: true, result: 'win', kills: 9, deaths: 2, assists: 4, gold: 12800, badge: 'mvp', date: '12/28/2026', time: '20:40' },
  { champion: null, result: 'win', kills: 4, deaths: 3, assists: 10, gold: 9900, badge: null, date: '12/27/2026', time: '19:02' },
];
// Um PNG de 1x1: a leitura é simulada, a imagem só precisa abrir no navegador
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const prints = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `print-${i + 1}.png`, mimeType: 'image/png', buffer: PNG }));

type Row = Record<string, unknown>;

/** Um Supabase de mentira: a sessão já está no aparelho, as tabelas vivem na memória do teste. */
async function server(page: Page, rows: Row[], calls: string[], read: (images: number) => unknown = () => ({ match: READ, scoreboard: 0, checks: [] })) {
  const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(/supabase\.co/, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (url.pathname.endsWith('/rest/v1/lane_pools')) return json(route, req.method() === 'GET' ? [{ lane: 'jungle', champions: ['MasterYi', 'Amumu'] }] : []);
    if (url.pathname.endsWith('/rest/v1/matches')) {
      const id = url.searchParams.get('id')?.replace('eq.', '');
      if (req.method() === 'GET') return json(route, rows);
      if (req.method() === 'POST') {
        for (const row of req.postDataJSON() as Row[]) if (!rows.some((r) => r.fingerprint === row.fingerprint)) rows.push({ analysis: null, created_at: new Date().toISOString(), ...row });
        return json(route, [], 201);
      }
      if (req.method() === 'PATCH') Object.assign(rows.find((r) => r.id === id) ?? {}, req.postDataJSON());
      if (req.method() === 'DELETE') rows.splice(rows.findIndex((r) => r.id === id), 1);
      return route.fulfill({ status: 204 });
    }
    if (url.pathname.endsWith('/functions/v1/matches')) {
      const body = req.postDataJSON();
      calls.push(body.action);
      if (body.action === 'read') return json(route, read(body.images.length));
      if (body.action === 'names') return json(route, { champions: [...IDS.slice(0, 8), null, IDS[9]] });
      if (body.action === 'list') return json(route, { rows: LIST });
      const row = rows.find((r) => r.id === body.id);
      if (!row) return json(route, { error: 'not_found' }, 404);
      // Como a função: sem pedir de novo, volta o que está salvo; a análise antiga só vira leitura a pedido
      if (row.analysis && !body.redo) return json(route, { analysis: row.analysis, reading: row.reading ?? null, report: row.report ?? null, cached: true });
      const report = body.redo && body.report !== undefined ? String(body.report).trim() || null : ((row.report as string | undefined) ?? null);
      const answer = body.redo && typeof body.answer === 'number' ? ((row.reading as Reading | undefined)?.question?.options[body.answer]?.label ?? null) : null;
      const next = reading(row.data, report, answer);
      Object.assign(row, { analysis: ANALYSIS, reading: next, report });
      return json(route, { analysis: ANALYSIS, reading: next, report, cached: false });
    }
    if (url.pathname.includes('/rest/v1/')) return json(route, []);
    return route.abort();
  });
  await page.addInitScript((key) => {
    const user = { id: 'e2e', email: 'e2e@example.com', user_metadata: { name: 'Teste' }, aud: 'authenticated', role: 'authenticated' };
    localStorage.setItem(key, JSON.stringify({ access_token: 'e2e', refresh_token: 'e2e', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user }));
    localStorage.setItem('wr-draft:account', JSON.stringify({ id: 'e2e', email: 'e2e@example.com', name: 'Teste' }));
    localStorage.setItem('wr-draft:pool:e2e', JSON.stringify({ pool: { jungle: ['MasterYi', 'Amumu'] }, dirty: false }));
    localStorage.setItem('wr-draft:fx', 'off');
  }, `sb-${ref}-auth-token`);
}

test.describe('no celular', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('importa uma partida, confere, salva e recebe a análise', async ({ page }) => {
    const rows: Row[] = [];
    const calls: string[] = [];
    await server(page, rows, calls);
    await page.goto('/');
    await page.getByRole('button', { name: 'Partidas' }).click();
    await expect(page.getByRole('heading', { name: 'Como funciona' })).toBeVisible();

    await page.getByRole('button', { name: 'Importar prints' }).click();
    await page.getByRole('button', { name: /Uma partida, com análise/ }).click();
    const read = page.getByRole('button', { name: 'Ler a partida' });
    await page.locator('input[type=file]').setInputFiles(prints(3));
    // Com três prints ainda falta um dos obrigatórios
    await expect(read).toBeDisabled();
    await expect(page.getByText('Faltam 1 dos 4 prints obrigatórios.')).toBeVisible();
    await page.locator('input[type=file]').setInputFiles(prints(1));
    await read.click();

    // Revisão: os números da leitura, os nomes chegando em seguida, e um retrato sem reconhecer
    const dialog = page.getByRole('dialog', { name: 'Uma partida' });
    await expect(dialog.getByRole('radio', { name: 'Derrota' })).toBeChecked();
    await expect(dialog.getByText('Master Yi')).toBeVisible();
    await expect(dialog.getByText('3/5/1 · 11.000 de ouro')).toBeVisible();
    await expect(dialog.getByText('Um campeão não foi reconhecido')).toBeVisible();
    // Os nomes que vieram da IA, e não dos retratos, são palpites: ficam marcados até a pessoa conferir
    await expect(dialog.getByText('9 campeões são palpites da leitura')).toBeVisible();
    await expect(dialog.locator('.mt-review__face--guess')).toHaveCount(9);
    await expect(dialog.getByRole('button', { name: 'Selva: Master Yi (palpite da leitura). Trocar' })).toBeVisible();
    await dialog.getByRole('button', { name: /Dragão: campeão não reconhecido/ }).click();
    await page.getByPlaceholder('Buscar campeão').fill('kog');
    await page.keyboard.press('Enter');
    await expect(dialog.getByText("Kog'Maw")).toBeVisible();
    // O campeão escolhido à mão não é palpite; trocar um palpite tira a marca dele
    await expect(dialog.locator('.mt-review__face--guess')).toHaveCount(9);
    await dialog.getByRole('button', { name: 'Suporte: Lux (palpite da leitura). Trocar' }).click();
    await page.getByPlaceholder('Buscar campeão').fill('thresh');
    await page.keyboard.press('Enter');
    await expect(dialog.getByText('8 campeões são palpites da leitura')).toBeVisible();
    await dialog.getByRole('button', { name: 'Estão certos' }).click();
    await expect(dialog.locator('.mt-review__face--guess')).toHaveCount(0);
    await expect(dialog.getByText(/palpites da leitura/)).toHaveCount(0);

    await dialog.getByRole('button', { name: 'Salvar e analisar' }).click();

    // A partida abre como página, no lugar da lista: a leitura, os números do topo e as evidências uma embaixo da outra
    const match = page.getByRole('article', { name: 'Partida: Master Yi, Derrota' });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(match.getByRole('heading', { name: 'Master Yi na Selva' })).toBeVisible();
    // A leitura: o título, as frases com a etiqueta de onde vieram, o relato, a pergunta do treinador e o plano
    await expect(match.getByText('o inimigo abriu a partida entre os minutos 12 e 15')).toBeVisible();
    await expect(match.getByText('Escrita só com os prints.')).toBeVisible();
    await expect(match.getByRole('button', { name: /Números.*Você morreu 5 vezes e Amumu terminou com 9 assistências\./ })).toBeVisible();
    await expect(match.getByRole('button', { name: /Hipótese.*As lutas do minuto 13/ })).toBeVisible();
    await expect(match.getByRole('heading', { name: 'O que você viu' })).toBeVisible();
    await expect(match.getByRole('heading', { name: 'O treinador pergunta' })).toBeVisible();
    await expect(match.getByText('Defenda a torre do meio antes do minuto 12')).toBeVisible();
    await expect(match.getByText('Menos de 11.700 de ouro de torres para o inimigo.')).toBeVisible();
    await expect(match.locator('.mp-stats')).toContainText('Abates7 a 19');
    await expect(match.getByRole('img', { name: /Vantagem de ouro/ })).toBeVisible();
    // O trecho aberto é o da maior queda, e trocar de trecho troca o texto
    await expect(match.getByRole('button', { name: /Desvantagem/, pressed: true })).toBeVisible();
    await match.getByRole('button', { name: /Rotas/ }).click();
    await expect(match.getByRole('button', { name: /Rotas/, pressed: true })).toBeVisible();
    await expect(match.locator('.mp-phase')).toContainText('Rotas');
    await expect(match.getByRole('region', { name: 'Ouro', exact: true })).toContainText('A maior diferença está em torres: 9.600 a mais para o inimigo.');
    await expect(match.getByRole('region', { name: 'Ouro', exact: true }).getByText('11.700')).toBeVisible();
    await expect(match.getByRole('region', { name: 'Build' })).toContainText('Kraken Slayer');
    // A crítica do build fica junto dos itens
    await expect(match.getByRole('region', { name: 'Build' })).toContainText("Kraken Slayer e Guinsoo's Rageblade fecharam dois itens de dano.");
    // Nesta tela estreita não há abas: tudo fica na mesma coluna, e tocar numa frase leva até a evidência dela
    await expect(match.getByRole('tab')).toHaveCount(0);
    await match.getByRole('button', { name: /O inimigo fez 11\.700 de ouro de torres/ }).click();
    await expect(match.getByRole('region', { name: 'Ouro', exact: true })).toBeInViewport();
    expect(calls).toEqual(['read', 'names', 'analyze']);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: 'detail', result: 'loss', lane: 'jungle', champion: 'MasterYi', kills: 3, deaths: 5, assists: 1, gold: 11000 });
    // De cada jogador vão só os números, a rota e o id do campeão: não existe campo para apelido
    const sent = rows[0].data as { players: Row[] };
    expect(Object.keys(sent.players[0]).sort()).toEqual(['assists', 'badge', 'champion', 'damage', 'damagePct', 'deaths', 'fight', 'from', 'gold', 'goldPct', 'heal', 'healPct', 'kills', 'lane', 'me', 'score', 'taken', 'team']);

    await match.getByRole('button', { name: 'Voltar para a Central de Partidas' }).click();
    await expect(page.getByRole('heading', { name: 'Seu retrospecto' })).toBeVisible();
    await expect(page.locator('.mt-row')).toHaveCount(1);
    await expect(page.locator('.mt-row .mt-tag--on')).toHaveText('análise');
  });

  test('reconhece os campeões e o gráfico no aparelho, sem gastar IA com eles', async ({ page }) => {
    const rows: Row[] = [];
    const calls: string[] = [];
    const sent: number[] = [];
    // Os números da partida dos prints de teste; o gráfico não foi enviado, então a leitura volta sem ele
    const gold = [12133, 10151, 13421, 14220, 9751, 11188, 7979, 11136, 11274, 7198];
    const match = { ...READ, result: 'win', duration: 926, timeline: null, screens: ['scoreboard', 'general', 'item', 'gold'], players: READ.players.map((p, i) => ({ ...p, gold: gold[i], from: null })) };
    await server(page, rows, calls, (images) => (sent.push(images), { match, scoreboard: 0, checks: [] }));
    await page.goto('/');
    await page.getByRole('button', { name: 'Partidas' }).click();
    await page.getByRole('button', { name: 'Importar prints' }).click();
    await page.getByRole('button', { name: /Uma partida, com análise/ }).click();
    const real = (name: string) => ({ name: `${name}.jpg`, mimeType: 'image/jpeg', buffer: readFileSync(new URL(`../tests/prints/${name}.jpg`, import.meta.url)) });
    await page.locator('input[type=file]').setInputFiles([...prints(1), real('graph'), ...prints(1), real('item')]);
    await page.getByRole('button', { name: 'Ler a partida' }).click();

    const dialog = page.getByRole('dialog', { name: 'Uma partida' });
    for (const name of ['Sett', 'Shen', 'Ekko', 'Vayne', 'Lulu', 'Poppy', 'Amumu', 'Irelia', 'Jinx', 'Rell']) await expect(dialog.getByText(name, { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Salvar e analisar' }).click();
    await expect(page.getByRole('article', { name: 'Partida: Shen, Vitória' }).getByText('Você morreu 5 vezes e Amumu terminou com 9 assistências.')).toBeVisible();
    // Uma leitura só, com três dos quatro prints, e nenhuma chamada de nomes
    expect(calls).toEqual(['read', 'analyze']);
    expect(sent).toEqual([3]);
    const { timeline } = rows[0].data as { timeline: { lead: number[]; allyGold: number } };
    expect(timeline.lead).toHaveLength(15);
    expect(timeline.lead[14]).toBeGreaterThan(7.5);
    expect(timeline.allyGold).toBe(59676);
  });

  test('gráfico que não combina com as outras telas volta para a leitura por IA', async ({ page }) => {
    const calls: string[] = [];
    const sent: number[] = [];
    await server(page, [], calls, (images) => (sent.push(images), { match: READ, scoreboard: 0, checks: [] }));
    await page.goto('/');
    await page.getByRole('button', { name: 'Partidas' }).click();
    await page.getByRole('button', { name: 'Importar prints' }).click();
    await page.getByRole('button', { name: /Uma partida, com análise/ }).click();
    const graph = { name: 'graph.jpg', mimeType: 'image/jpeg', buffer: readFileSync(new URL('../tests/prints/graph.jpg', import.meta.url)) };
    await page.locator('input[type=file]').setInputFiles([graph, ...prints(3)]);
    await page.getByRole('button', { name: 'Ler a partida' }).click();
    await expect(page.getByRole('dialog', { name: 'Uma partida' }).getByText('Master Yi')).toBeVisible();
    expect(sent).toEqual([3, 4]);
    expect(calls).toEqual(['read', 'read', 'names']);
  });

  test('importa o histórico, junta com a partida detalhada e não duplica', async ({ page }) => {
    const rows: Row[] = [];
    const calls: string[] = [];
    await server(page, rows, calls);
    await page.goto('/');
    await page.getByRole('button', { name: 'Partidas' }).click();

    // Primeiro a partida detalhada, sem data
    await page.getByRole('button', { name: 'Importar prints' }).click();
    await page.getByRole('button', { name: /Uma partida, com análise/ }).click();
    await page.locator('input[type=file]').setInputFiles(prints(4));
    await page.getByRole('button', { name: 'Ler a partida' }).click();
    await page.getByRole('button', { name: 'Salvar e analisar' }).click();
    await page.getByRole('button', { name: 'Voltar para a Central de Partidas' }).click();

    // Depois o histórico: uma linha é a mesma partida (ganha a data), duas são novas
    await page.getByRole('button', { name: 'Importar prints' }).click();
    await page.getByRole('button', { name: /Histórico de partidas/ }).click();
    await page.locator('input[type=file]').setInputFiles(prints(2));
    await page.getByRole('button', { name: 'Ler os 2 prints' }).click();
    const dialog = page.getByRole('dialog', { name: 'Histórico de partidas' });
    await expect(dialog.getByText('3 partidas lidas: 2 novas, 1 completa partida já detalhada')).toBeVisible();
    // Um nome veio como palpite: a revisão marca a linha até a pessoa conferir
    await expect(dialog.getByText('Em uma partida o campeão é um palpite da leitura')).toBeVisible();
    await expect(dialog.locator('.mt-review__face--guess')).toHaveCount(1);
    await dialog.getByRole('button', { name: 'Estão certos' }).click();
    await expect(dialog.locator('.mt-review__face--guess')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Salvar 3 partidas' }).click();

    await expect(page.locator('.mt-row')).toHaveCount(3);
    expect(rows).toHaveLength(3);
    expect(rows.find((r) => r.source === 'detail')).toMatchObject({ played_at: '2026-12-28T21:14:00', analysis: ANALYSIS });
    // Retrospecto: 2 vitórias em 3, e uma partida sem campeão reconhecido
    await expect(page.locator('.mt-tile').first()).toContainText('67%');
    await expect(page.getByText('1 partida está sem campeão reconhecido')).toBeVisible();

    // Importar o mesmo histórico de novo não acrescenta nada
    await page.getByRole('button', { name: 'Importar prints' }).click();
    await page.getByRole('button', { name: /Histórico de partidas/ }).click();
    await page.locator('input[type=file]').setInputFiles(prints(1));
    await page.getByRole('button', { name: 'Ler o print' }).click();
    await expect(page.getByRole('button', { name: 'Nada novo para salvar' })).toBeDisabled();
  });
});

test('no painel: a tecla 4 abre a sala e os atalhos se calam com a janela aberta', async ({ page }) => {
  const rows: Row[] = [];
  await server(page, rows, []);
  await page.goto('/');
  await expect(page.locator('.dk-command')).toBeVisible();
  // Os atalhos passam a valer um instante depois de a sala aparecer
  await expect(async () => {
    await page.keyboard.press('4');
    await expect(page.getByRole('heading', { name: 'Suas partidas' })).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.getByRole('button', { name: 'Importar prints' }).click();
  await expect(page.getByRole('dialog', { name: 'Importar prints' })).toBeVisible();
  await page.keyboard.press('1');
  await expect(page.getByRole('heading', { name: 'Suas partidas' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Os atalhos voltam um instante depois de a janela sumir da tela
  await expect(async () => {
    await page.keyboard.press('1');
    await expect(page.locator('.dk-command')).toBeVisible({ timeout: 500 });
  }).toPass();
});

test('no painel: a partida abre como página, com as evidências em abas, e Esc volta para a lista', async ({ page }) => {
  const data = { ...READ, players: READ.players.map((p, i) => ({ ...p, champion: IDS[i] })) };
  const rows: Row[] = [{
    id: 'm1', user_id: 'e2e', fingerprint: 'f1', source: 'detail', played_at: '2026-12-28T21:14:00', result: 'loss', lane: 'jungle', champion: 'MasterYi',
    kills: 3, deaths: 5, assists: 1, gold: 11000, badge: null, data, analysis: ANALYSIS, created_at: '2026-12-28T22:00:00Z',
  }];
  await server(page, rows, []);
  await page.goto('/');
  await expect(page.locator('.dk-command')).toBeVisible();
  await expect(async () => {
    await page.keyboard.press('4');
    await expect(page.getByRole('heading', { name: 'Suas partidas' })).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.locator('.mt-row').click();

  const match = page.getByRole('article', { name: 'Partida: Master Yi, Derrota' });
  await expect(match.getByRole('heading', { name: 'Master Yi na Selva' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Suas partidas' })).toHaveCount(0);
  await expect(match.getByText('Você morreu 5 vezes e Amumu terminou com 9 assistências.')).toBeVisible();
  // A análise do formato anterior continua aparecendo, com o convite para a leitura nova
  await expect(match.getByText(/Esta análise é do formato anterior/)).toBeVisible();
  await expect(match.getByRole('button', { name: 'Atualizar leitura' })).toBeVisible();
  await expect(match.getByRole('tab')).toHaveText(['Linha do tempo', 'Você', 'Time', 'Ouro', 'Draft', 'Build']);
  await expect(match.getByRole('tab', { name: 'Linha do tempo' })).toHaveAttribute('aria-selected', 'true');
  await expect(match.getByRole('img', { name: /Vantagem de ouro/ })).toBeVisible();

  await match.getByRole('tab', { name: 'Ouro' }).click();
  await expect(match.getByRole('tabpanel')).toContainText('A maior diferença está em torres: 9.600 a mais para o inimigo.');
  // As setas andam pelas abas
  await page.keyboard.press('ArrowRight');
  await expect(match.getByRole('tab', { name: 'Draft' })).toHaveAttribute('aria-selected', 'true');
  await expect(match.getByRole('tabpanel')).toContainText('não do dia da partida');
  await page.keyboard.press('ArrowRight');
  await expect(match.getByRole('tabpanel')).toContainText('Kraken Slayer');
  // A página cabe na tela: quem rola são as colunas, não a sala
  expect(await page.locator('.dk-main').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);

  // Com uma janela por cima, Esc fecha só a janela
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Atalhos do teclado' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(match).toBeVisible();

  // Um retrato da aba Time troca o campeão daquele jogador, e a troca vai para o servidor
  await match.getByRole('tab', { name: 'Time' }).click();
  await match.getByRole('button', { name: 'Trocar o campeão: Teemo' }).click();
  await page.getByPlaceholder('Buscar campeão').fill('garen');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(match.getByRole('tabpanel')).toContainText('Garen');
  await expect(match.getByRole('tabpanel')).not.toContainText('Teemo');
  await expect.poll(() => (rows[0].data as { players: Row[] }).players[5].champion).toBe('Garen');

  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Suas partidas' })).toBeVisible();
  await expect(page.locator('.mt-row')).toHaveCount(1);
});

// A partida com os prints de detalhe, como o servidor a guarda
const detail = (): Row => ({
  id: 'm1', user_id: 'e2e', fingerprint: 'f1', source: 'detail', played_at: '2026-12-28T21:14:00', result: 'loss', lane: 'jungle', champion: 'MasterYi',
  kills: 3, deaths: 5, assists: 1, gold: 11000, badge: null, data: { ...READ, players: READ.players.map((p, i) => ({ ...p, champion: IDS[i] })) }, analysis: ANALYSIS, created_at: '2026-12-28T22:00:00Z',
});

/** Os retratos e a arte vêm de outro domínio: aqui, uma imagem de 1x1 com CORS, e a lista do que o relatório pediu. */
async function art(page: Page): Promise<string[]> {
  const asked: string[] = [];
  await page.route(/ddragon\.leagueoflegends\.com|game\.gtimg\.cn/, (route) => {
    asked.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PNG });
  });
  return asked;
}

test('no painel: a partida sai em PDF pela janela de exportar, e Esc devolve o foco ao botão', async ({ page }) => {
  await server(page, [detail()], []);
  const asked = await art(page);
  await page.goto('/');
  await expect(page.locator('.dk-command')).toBeVisible();
  await expect(async () => {
    await page.keyboard.press('4');
    await expect(page.getByRole('heading', { name: 'Suas partidas' })).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.locator('.mt-row').click();

  const match = page.getByRole('article', { name: 'Partida: Master Yi, Derrota' });
  const open = match.getByRole('button', { name: 'Exportar a análise como relatório em PDF' });
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Exportar relatório' });
  await expect(dialog.getByRole('listitem')).toHaveText([/Resumo e leitura/, /Linha do tempo/, /Você e o seu time/, /Ouro e draft/, /Build/]);
  await expect(dialog).toContainText('Sem apelidos');
  // Sem relato nesta partida, não há o que escolher
  await expect(dialog.getByRole('radiogroup')).toHaveCount(0);
  await expect(dialog.getByRole('status')).toHaveText('PDF pronto: wr-draft-master-yi-na-selva-2026-12-28.pdf');
  await expect(dialog).toContainText(/PDF em A4 · 5 folhas · \d/);
  await expect(dialog.getByRole('img', { name: /Primeira folha do relatório/ })).toBeVisible();
  // O canvas pede as imagens de fora com a marca, para não receber a cópia sem CORS do cache do app
  expect(asked.some((url) => /\/champion\/MasterYi\.png\?cors=1$/.test(url))).toBe(true);

  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Baixar PDF' }).click()]);
  expect(download.suggestedFilename()).toBe('wr-draft-master-yi-na-selva-2026-12-28.pdf');
  const file = readFileSync(await download.path()).toString('latin1');
  expect(file.startsWith('%PDF-1.4')).toBe(true);
  expect(file).toContain('/Type /Pages /Count 5 ');
  expect(file.match(/\/Filter \/DCTDecode/g)).toHaveLength(5);
  expect(file.trimEnd().endsWith('%%EOF')).toBe(true);
  await expect(dialog.getByRole('status')).toHaveText('PDF salvo nos downloads: wr-draft-master-yi-na-selva-2026-12-28.pdf');

  // Esc fecha só a janela: a partida continua aberta e o foco volta para o botão que a abriu
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(match).toBeVisible();
  await expect(open).toBeFocused();
});

test('no painel: uma leitura longa continua em outra folha do relatório, sem corte', async ({ page }) => {
  const long = (n: number, text: string) => Array.from({ length: n }, (_, i) => `${i + 1}. ${text} `.repeat(3).trim()).join('\n');
  const analysis = `Observações:\n${long(6, 'O inimigo fez 11700 de ouro em torres contra 2100 do seu time entre os minutos 12 e 15.')}\n\nAções para a próxima partida:\n${long(5, 'Defenda a torre do meio antes do minuto 12 e volte para a selva só depois da onda.')}`;
  await server(page, [{ ...detail(), analysis }], []);
  await art(page);
  await page.goto('/');
  await expect(page.locator('.dk-command')).toBeVisible();
  await expect(async () => {
    await page.keyboard.press('4');
    await expect(page.getByRole('heading', { name: 'Suas partidas' })).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.locator('.mt-row').click();
  await page.getByRole('button', { name: 'Exportar a análise como relatório em PDF' }).click();

  const dialog = page.getByRole('dialog', { name: 'Exportar relatório' });
  await expect(dialog.getByRole('status')).toHaveText(/^PDF pronto/);
  await expect(dialog.getByRole('listitem')).toHaveText([/Resumo e leitura/, /Leitura \(continuação\)/, /Linha do tempo/, /Você e o seu time/, /Ouro e draft/, /Build/]);
  await expect(dialog).toContainText('PDF em A4 · 6 folhas');
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Baixar PDF' }).click()]);
  expect(readFileSync(await download.path()).toString('latin1')).toContain('/Type /Pages /Count 6 ');
});

/** Abre a partida no painel. */
async function openMatch(page: Page) {
  await page.goto('/');
  await expect(page.locator('.dk-command')).toBeVisible();
  await expect(async () => {
    await page.keyboard.press('4');
    await expect(page.getByRole('heading', { name: 'Suas partidas' })).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.locator('.mt-row').click();
  return page.getByRole('article', { name: 'Partida: Master Yi, Derrota' });
}
/** O pedido de leitura que o clique dispara. */
const redo = (page: Page, click: () => Promise<void>) =>
  Promise.all([page.waitForRequest((r) => r.url().includes('/functions/v1/matches') && r.postDataJSON()?.redo === true), click()]).then(([r]) => r.postDataJSON() as Row);

test('no painel: a leitura aponta a evidência de cada frase e se divide em Leitura, Plano e Seu relato', async ({ page }) => {
  const row = detail();
  await server(page, [{ ...row, reading: reading(row.data) }], []);
  const match = await openMatch(page);
  const parts = match.getByRole('tablist', { name: 'Leitura da partida' });
  const proof = match.getByRole('tablist', { name: 'Evidências' });
  await expect(parts.getByRole('tab')).toHaveText(['Leitura', 'Plano', 'Seu relato']);
  await expect(match.getByText('o inimigo abriu a partida entre os minutos 12 e 15')).toBeVisible();

  // Tocar numa frase abre a aba da evidência; na linha do tempo, o trecho do minuto citado
  const drop = match.getByRole('button', { name: /A vantagem caiu de −3,2 para −10,9 mil/ });
  await expect(drop).toContainText('Linha do tempo · minuto 13');
  await match.getByRole('button', { name: /O inimigo fez 11\.700 de ouro de torres/ }).click();
  await expect(proof.getByRole('tab', { name: 'Ouro' })).toHaveAttribute('aria-selected', 'true');
  await expect(match.getByRole('button', { name: /O inimigo fez 11\.700 de ouro de torres/ })).toHaveAttribute('aria-pressed', 'true');
  await drop.click();
  await expect(proof.getByRole('tab', { name: 'Linha do tempo' })).toHaveAttribute('aria-selected', 'true');
  await expect(match.getByRole('button', { name: /Desvantagem/, pressed: true })).toBeVisible();
  await expect(drop).toHaveAttribute('aria-pressed', 'true');

  // A crítica do build fica na aba Build
  await match.getByRole('button', { name: 'A crítica dos seus itens está em Build' }).click();
  await expect(proof.getByRole('tab', { name: 'Build' })).toHaveAttribute('aria-selected', 'true');
  await expect(match.locator('.mp-proof').getByRole('tabpanel')).toContainText("Kraken Slayer e Guinsoo's Rageblade fecharam dois itens de dano.");

  // As setas andam pelas partes da leitura; o plano tem a evidência e como conferir cada meta
  await parts.getByRole('tab', { name: 'Leitura' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(parts.getByRole('tab', { name: 'Plano' })).toHaveAttribute('aria-selected', 'true');
  await expect(match.locator('.mp-goals > li')).toHaveCount(3);
  await expect(match.locator('.mp-goals > li').first()).toContainText('Defenda a torre do meio antes do minuto 12');
  await expect(match.locator('.mp-goals > li').first()).toContainText('Como conferir Menos de 11.700 de ouro de torres para o inimigo.');
  await expect(match.getByText('o inimigo abriu a partida entre os minutos 12 e 15')).toHaveCount(0);
  // A página continua cabendo na tela
  expect(await page.locator('.dk-main').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
});

test('no painel: o relato e a resposta ao treinador entram na leitura, e trocar um campeão pede atualização', async ({ page }) => {
  const row = detail();
  const rows: Row[] = [{ ...row, reading: reading(row.data) }];
  await server(page, rows, []);
  const match = await openMatch(page);
  const parts = match.getByRole('tablist', { name: 'Leitura da partida' });

  // O convite na Leitura leva para a aba do relato, já com o campo aberto
  await match.getByRole('button', { name: /Conte o que você viu/ }).click();
  await expect(parts.getByRole('tab', { name: 'Seu relato' })).toHaveAttribute('aria-selected', 'true');
  const field = match.getByRole('textbox', { name: 'O que você viu' });
  await expect(match.getByText(/Chame os jogadores pelo campeão ou pela rota, sem apelidos/)).toBeVisible();
  const send = match.getByRole('button', { name: 'Reanalisar com o relato' });
  await expect(send).toBeDisabled();
  const typed = '  O time lutou o segundo objetivo sem mim, eu estava na selva inimiga.  ';
  await field.fill(typed);
  await expect(match.getByText(`${typed.length}/1200`)).toBeVisible();
  expect(await redo(page, () => send.click())).toEqual({ action: 'analyze', id: 'm1', rank: 'diamond', redo: true, report: 'O time lutou o segundo objetivo sem mim, eu estava na selva inimiga.' });

  // A leitura nova volta na aba Leitura, com a frase do relato marcada
  await expect(parts.getByRole('tab', { name: 'Leitura' })).toHaveAttribute('aria-selected', 'true');
  await expect(match.getByText('Escrita com os prints e o seu relato.')).toBeVisible();
  await expect(match.getByRole('button', { name: /Seu relato.*Pelo seu relato, o time lutou sem você no segundo objetivo\./ })).toBeVisible();
  expect(rows[0].report).toBe('O time lutou o segundo objetivo sem mim, eu estava na selva inimiga.');
  await parts.getByRole('tab', { name: 'Seu relato' }).click();
  await expect(match.locator('.mp-report')).toHaveText('O time lutou o segundo objetivo sem mim, eu estava na selva inimiga.');
  await expect(match.getByRole('button', { name: 'Editar relato' })).toBeVisible();

  // O treinador pergunta: a resposta mostra o que ela muda e pode entrar na leitura
  await expect(match.getByText('Onde você estava no objetivo do minuto 13?')).toBeVisible();
  await match.getByRole('button', { name: 'Na selva inimiga' }).click();
  await expect(match.getByText('Vale trocar o acampamento pelo objetivo.')).toBeVisible();
  expect(await redo(page, () => match.getByRole('button', { name: 'Reanalisar com a resposta' }).click())).toMatchObject({ redo: true, answer: 0 });
  await expect(match.getByText('Escrita com os prints, o seu relato e a sua resposta ao treinador.')).toBeVisible();

  // Corrigir um campeão deixa a leitura para trás, até ela ser atualizada
  await match.getByRole('tablist', { name: 'Evidências' }).getByRole('tab', { name: 'Time' }).click();
  await match.getByRole('button', { name: 'Trocar o campeão: Teemo' }).click();
  await page.getByPlaceholder('Buscar campeão').fill('garen');
  await page.keyboard.press('Enter');
  await expect(match.getByText('Os campeões desta partida foram corrigidos depois desta leitura.')).toBeVisible();
  await expect.poll(() => (rows[0].data as { players: Row[] }).players[5].champion).toBe('Garen');
  expect(await redo(page, () => match.getByRole('button', { name: 'Atualizar leitura' }).click())).toEqual({ action: 'analyze', id: 'm1', rank: 'diamond', redo: true });
  await expect(match.getByText('Os campeões desta partida foram corrigidos depois desta leitura.')).toHaveCount(0);
});

test('no painel: a análise do formato anterior vira leitura nova a pedido', async ({ page }) => {
  const rows: Row[] = [detail()];
  const calls: string[] = [];
  await server(page, rows, calls);
  const match = await openMatch(page);
  await expect(match.getByText(/Esta análise é do formato anterior/)).toBeVisible();
  // Abrir a partida não gasta leitura: só o pedido faz a chamada
  expect(calls).toEqual([]);
  expect(await redo(page, () => match.getByRole('button', { name: 'Atualizar leitura' }).click())).toEqual({ action: 'analyze', id: 'm1', rank: 'diamond', redo: true });
  await expect(match.getByText('o inimigo abriu a partida entre os minutos 12 e 15')).toBeVisible();
  await expect(match.getByText(/Esta análise é do formato anterior/)).toHaveCount(0);
  await expect(match.getByRole('tablist', { name: 'Leitura da partida' })).toBeVisible();
});

test('no painel: o PDF da leitura escrita com relato sai com ou sem ele', async ({ page }) => {
  const row = detail();
  const report = 'O time lutou o segundo objetivo sem mim.';
  await server(page, [{ ...row, reading: reading(row.data, report), report }], []);
  await art(page);
  const match = await openMatch(page);
  await match.getByRole('button', { name: 'Exportar a análise como relatório em PDF' }).click();
  const dialog = page.getByRole('dialog', { name: 'Exportar relatório' });
  await expect(dialog.getByRole('status')).toHaveText(/^PDF pronto/);
  const choice = dialog.getByRole('radiogroup', { name: 'O que entra na leitura' });
  await expect(choice.getByRole('radio', { name: 'Com o seu relato' })).toBeChecked();
  await expect(dialog).toContainText('O relato vai como você escreveu: confira antes de enviar.');
  const save = async () => {
    const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Baixar PDF' }).click()]);
    return readFileSync(await download.path());
  };
  const withReport = await save();
  expect(withReport.toString('latin1').startsWith('%PDF-1.4')).toBe(true);

  // Sem o relato o arquivo é montado de novo, sem o texto do jogador
  await choice.getByRole('radio', { name: 'Só os prints' }).click();
  await expect(choice.getByRole('radio', { name: 'Só os prints' })).toBeChecked();
  await expect(dialog).toContainText('O seu relato e as frases que partem dele ficam fora do PDF.');
  await expect(dialog.getByRole('status')).toHaveText(/^PDF pronto/);
  await expect(dialog).not.toContainText('confira antes de enviar');
  const without = await save();
  expect(without.toString('latin1').startsWith('%PDF-1.4')).toBe(true);
  // As folhas são imagens: sem o relato e a frase dele, o arquivo é outro
  expect(without.equals(withReport)).toBe(false);
});

test.describe('no celular, com a folha de compartilhar', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('o relatório fica pronto antes do toque e vai como arquivo PDF', async ({ page }) => {
    await server(page, [detail()], []);
    await art(page);
    // Uma folha de compartilhar de mentira, que anota o arquivo que recebeu
    await page.addInitScript(() => {
      const shared: { name: string; type: string; size: number; title: string }[] = [];
      Object.assign(window, { __shared: shared });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d?: ShareData) => !!d?.files?.length });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async (d: ShareData) => {
          const f = d.files![0];
          shared.push({ name: f.name, type: f.type, size: f.size, title: d.title ?? '' });
        },
      });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Partidas' }).click();
    await page.locator('.mt-row').click();
    await page.getByRole('button', { name: 'Exportar a análise como relatório em PDF' }).click();

    const dialog = page.getByRole('dialog', { name: 'Exportar relatório' });
    const send = dialog.getByRole('button', { name: 'Compartilhar ou salvar' });
    await expect(dialog.getByRole('status')).toHaveText(/^PDF pronto/);
    await expect(send).toBeEnabled();
    await send.click();
    await expect(dialog.getByRole('status')).toHaveText('PDF entregue.');
    const shared = await page.evaluate(() => (window as unknown as { __shared: { name: string; type: string; size: number; title: string }[] }).__shared);
    expect(shared).toHaveLength(1);
    expect(shared[0]).toMatchObject({ name: 'wr-draft-master-yi-na-selva-2026-12-28.pdf', type: 'application/pdf', title: 'Análise de partida · Master Yi na Selva' });
    expect(shared[0].size).toBeGreaterThan(10_000);

    await dialog.getByRole('button', { name: 'Fechar' }).last().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Master Yi na Selva' })).toBeVisible();
  });
});

// ---------- Do draft para a partida ----------

const PLAN = `## Condição de vitória
Segure o jogo até o Master Yi fechar dois itens.

## Níveis 1 a 4
Força: baixa
Limpe a selva e evite trocar com o Amumu cedo.

## Meio de jogo
Força: média
Entre depois do primeiro controle do Amumu e dispute o Dragão com o time.

## Fim de jogo
Força: alta
Espere o engage e termine quem ficar com pouca vida.

## Ameaças
- Amumu: guarde o Q para sair da ultimate dele.
- Blitzcrank: fique atrás da wave.

## Seu papel nas lutas
Entre por último e foque o Vel'Koz.

## Ajuste de item
Feche Guinsoo's Rageblade antes de Thornmail.`;
const DRAFT = { lane: 'jungle', allies: ['Vayne', 'Vex', null, null], enemies: ['Teemo', 'Amumu', 'Blitzcrank', null, null], bans: [], pick: 'MasterYi' };

async function fromDraft(page: Page, rows: Row[]) {
  await server(page, rows, []);
  await page.route(/\/rest\/v1\/strategies/, (route) =>
    route.fulfill({
      status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '0-0/1' },
      body: JSON.stringify([{ draft: { lane: 'jungle', rank: 'diamond', pick: 'MasterYi', allies: ['Vayne'], enemies: ['Teemo'] }, content: PLAN, created_at: new Date(Date.now() - 1_800_000).toISOString() }]),
    }));
  await page.addInitScript((d) => localStorage.setItem('wr-draft:draft', JSON.stringify(d)), DRAFT);
  await page.goto('/');
}

for (const [name, size] of [['celular', { width: 390, height: 844 }], ['painel', { width: 1194, height: 834 }]] as const) {
  test(`do draft para a partida, no ${name}: importa, liga e mostra o plano ao lado dos números`, async ({ page }) => {
    await page.setViewportSize(size);
    const rows: Row[] = [];
    await fromDraft(page, rows);
    await page.getByRole('navigation').getByRole('button', { name: 'Draft' }).click();
    await page.getByRole('button', { name: 'Importar esta partida' }).click();
    // A importação já abre na partida detalhada, com o nome do campeão do draft
    const dialog = page.getByRole('dialog', { name: 'Uma partida' });
    await expect(dialog.getByText(/Partida do seu draft com Master Yi/)).toBeVisible();
    await dialog.locator('input[type=file]').setInputFiles(prints(4));
    await dialog.getByRole('button', { name: 'Ler a partida' }).click();
    await expect(dialog.getByText('Master Yi')).toBeVisible();
    await expect(dialog.getByText(/draft não bate|não parecem ser/)).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Salvar e analisar' }).click();

    const match = page.getByRole('article', { name: 'Partida: Master Yi, Derrota' });
    if (name === 'painel') await match.getByRole('tab', { name: 'Draft' }).click();
    // O plano só tinha um inimigo: quem o trouxe foi a ligação com o draft
    const mid = match.getByRole('region', { name: 'Meio de jogo' });
    await expect(mid).toContainText('força média');
    await expect(mid).toContainText('dispute o Dragão com o time');
    await expect(mid).toContainText('−2,1 → −3,2 mil de vantagem do seu time, de 5:00 a 12:00.');
    await expect(match.getByRole('region', { name: 'Ameaças' })).toContainText('Amumu (Selva) terminou 4/2/9');
    await expect(match.getByRole('region', { name: 'Ajuste de item' })).toContainText("Guinsoo's Rageblade estava no seu inventário no fim.");
    await expect(match.getByRole('region', { name: 'Ajuste de item' })).toContainText('Thornmail não estava');
    if (process.env.SHOTS) {
      if (name === 'celular') await match.getByRole('heading', { name: 'O plano e a partida' }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: name === 'celular' });
    }

    // Fechar e voltar à Central não reabre a importação
    await match.getByRole('button', { name: 'Voltar para a Central de Partidas' }).click();
    await expect(page.getByRole('heading', { name: 'Seu retrospecto' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}

test('prints de outra partida: a revisão avisa que o draft não bate', async ({ page }) => {
  await fromDraft(page, []);
  await page.evaluate((d) => localStorage.setItem('wr-draft:draft', JSON.stringify(d)), { ...DRAFT, pick: 'Shen' });
  await page.addInitScript((d) => localStorage.setItem('wr-draft:draft', JSON.stringify(d)), { ...DRAFT, pick: 'Shen' });
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Draft' }).click();
  await page.getByRole('button', { name: 'Importar esta partida' }).click();
  const dialog = page.getByRole('dialog', { name: 'Uma partida' });
  await dialog.locator('input[type=file]').setInputFiles(prints(4));
  await dialog.getByRole('button', { name: 'Ler a partida' }).click();
  await expect(dialog.getByText(/não parecem ser da partida deste draft: falta Shen \(seu time\)/)).toBeVisible();
});

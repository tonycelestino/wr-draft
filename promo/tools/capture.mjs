// Captura as telas reais do app para o vídeo, com a conta, o draft e a partida de demonstração.
// Roda sobre o dist/ servido em localhost:4173 (`npm run build && npx vite preview --port 4173`).
//   node promo/tools/capture.mjs        → promo/shots/*.webp e promo/shots/shots.json
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { DRAFT, POOL } from './draft.mjs';
import { rows as matchRows } from './match.mjs';

const ROOT = new URL('../../', import.meta.url);
const OUT = new URL('../shots/', import.meta.url).pathname;
const URL_APP = process.env.APP ?? 'http://localhost:4173/';
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const meta = JSON.parse(read('public/data/meta.json'));
const ref = new URL(/VITE_SUPABASE_URL=(\S+)/.exec(read('.env'))[1]).hostname.split('.')[0];
const plan = read('promo/shots/plan.txt');
const rows = matchRows(read('promo/shots/analysis.txt'));
const W = 1440, H = 810;
mkdirSync(OUT, { recursive: true });

const sorted = (l) => [...l].sort().join(',');
const planKey = [meta.patch ?? '?', 'diamond', DRAFT.lane, DRAFT.pick, sorted(DRAFT.allies), sorted(DRAFT.enemies)].join('|');

/** Um Supabase de mentira, como nos testes e2e: a sessão já está no aparelho e as tabelas vivem na memória. */
async function seed(page) {
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(/supabase\.co/, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (url.pathname.endsWith('/rest/v1/lane_pools')) return json(route, req.method() === 'GET' ? Object.entries(POOL).map(([lane, champions]) => ({ lane, champions })) : []);
    if (url.pathname.endsWith('/rest/v1/matches')) return req.method() === 'GET' ? json(route, rows) : route.fulfill({ status: 204 });
    if (url.pathname.includes('/rest/v1/')) return json(route, []);
    return route.abort();
  });
  await page.addInitScript(([key, pool, planKey, plan]) => {
    const user = { id: 'promo', email: 'promo@example.com', user_metadata: { name: 'Powder' }, aud: 'authenticated', role: 'authenticated' };
    localStorage.setItem(key, JSON.stringify({ access_token: 'promo', refresh_token: 'promo', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user }));
    localStorage.setItem('wr-draft:account', JSON.stringify({ id: 'promo', email: 'promo@example.com', name: 'Powder' }));
    localStorage.setItem('wr-draft:pool:promo', JSON.stringify({ pool, dirty: false }));
    localStorage.setItem('wr-draft:strategies', JSON.stringify([[planKey, plan]]));
    localStorage.setItem('wr-draft:fx', 'off');
    sessionStorage.setItem('wr-draft:intro', '1');
  }, [`sb-${ref}-auth-token`, POOL, planKey, plan]);
}

const shots = {};
/** Guarda a tela e a posição, em px da tela, de cada parte que o vídeo aponta. */
async function shot(page, name, parts = {}, opts = {}) {
  await page.waitForTimeout(opts.wait ?? 350);
  const png = await page.screenshot({ type: 'png' });
  await sharp(png).webp({ quality: 88 }).toFile(`${OUT}${name}.webp`);
  const rects = await page.evaluate((parts) => Object.fromEntries(Object.entries(parts).map(([k, sel]) => {
    const all = [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).map((r) => [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]);
    return [k, all.length === 1 ? all[0] : all];
  })), parts);
  const vp = page.viewportSize();
  shots[name] = { w: vp.width, h: vp.height, ...rects };
  console.log(name, JSON.stringify(rects).slice(0, 140));
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });

// ---------- painel largo ----------
{
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, serviceWorkers: 'block', locale: 'pt-BR' });
  const page = await ctx.newPage();
  await seed(page);
  await page.goto(URL_APP);
  await page.waitForSelector('.dk-command');
  const k = page.keyboard;
  const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem('wr-draft:draft') ?? 'null'));
  const best = () => page.evaluate(() => document.querySelector('.dk-rec')?.innerText.replace(/\s+/g, ' ').slice(0, 40));
  const DRAFT_PARTS = { scale: '.dk-scale', bans: '.dk-banbar', recs: '.dk-recs', rec: '.dk-rec', grid: '.dk-grid', ally: '.dk-team--ally', enemy: '.dk-team--enemy', slots: '.dk-slot' };

  await shot(page, 'command', { hero: '.dk-command > :first-child', panels: '.dk-panel' }, { wait: 1500 });

  await k.press('n');
  await page.waitForSelector('.dk-draft');
  await shot(page, 'draft-00', DRAFT_PARTS, { wait: 900 });
  // os três bans que o app sugere para proteger o pool
  // (a Orianna, segunda da lista, fica de fora: é ela que o inimigo escolhe)
  for (const [i, key] of ['Shift+Digit1', 'Shift+Digit2', 'Shift+Digit2'].entries()) {
    await k.press(key);
    await shot(page, `draft-ban${i + 1}`, DRAFT_PARTS);
  }
  console.log('bans', (await draft()).bans);

  const put = async (key, name) => { await k.press(key); await k.type(name); await k.press('Enter'); await k.press('Escape'); };
  const order = [['i', 'Ambessa'], ['a', 'Vi'], ['i', 'Warwick'], ['a', 'Jayce'], ['i', 'Orianna'], ['a', 'Caitlyn'], ['i', 'Jinx'], ['a', 'Lulu'], ['i', 'Leona']];
  let n = 0;
  for (const [key, name] of order) {
    await put(key, name);
    await shot(page, `draft-${String(++n).padStart(2, '0')}`, DRAFT_PARTS);
    console.log('   melhor:', await best());
  }
  await k.press('p');
  await k.press('Escape');
  await k.press('Shift+Digit1');
  await shot(page, 'draft-pick', DRAFT_PARTS, { wait: 700 });
  const d = await draft();
  if (d.pick !== DRAFT.pick || sorted(d.allies) !== sorted(DRAFT.allies) || sorted(d.enemies) !== sorted(DRAFT.enemies)) throw new Error('o draft não bateu com draft.mjs: ' + JSON.stringify(d));

  // o plano de jogo
  await k.press('g');
  await page.waitForTimeout(1500);
  await shot(page, 'plan', { win: '[class*=win], [class*=cond]', phases: '[class*=phase]', dialog: '[role=dialog]' }, { wait: 800 });
  console.log(await page.evaluate(() => [...new Set([...document.querySelectorAll('[role=dialog] [class]')].flatMap((e) => [...e.classList]))].join(' ')));
  await k.press('Escape');

  // a ficha do campeão
  await k.press('/');
  await k.type('ekko');
  await k.press('Shift+Enter');
  await page.waitForTimeout(1200);
  await shot(page, 'ficha', { dialog: '[role=dialog]' }, { wait: 800 });
  await k.press('Escape');
  await k.press('Escape');

  // o meta
  await k.press('3');
  await shot(page, 'meta', { panels: '.dk-panel' }, { wait: 1500 });
  await k.press('v');
  await shot(page, 'meta-panorama', { panels: '.dk-panel' }, { wait: 1200 });

  // as partidas
  await k.press('4');
  await page.waitForSelector('.mt-row');
  await shot(page, 'partidas', { rows: '.mt-row', tiles: '.mt-tile' }, { wait: 1200 });
  await page.locator('.mt-row').first().click();
  await page.waitForSelector('article');
  await shot(page, 'partida', { chart: '[role=img]', tabs: '[role=tab]', stats: '.mp-stats' }, { wait: 1500 });
  for (const tab of await page.getByRole('tab').all()) {
    const name = (await tab.innerText()).trim().split('\n')[0];
    await tab.click();
    await shot(page, `partida-${name.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '-')}`, { panel: '[role=tabpanel]' }, { wait: 700 });
  }
  await ctx.close();
}

// ---------- celular ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, serviceWorkers: 'block', locale: 'pt-BR', isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await seed(page);
  await page.addInitScript((d) => localStorage.setItem('wr-draft:draft', JSON.stringify(d)), { lane: DRAFT.lane, allies: DRAFT.allies, enemies: DRAFT.enemies, bans: [], pick: null });
  await page.goto(URL_APP);
  await page.waitForTimeout(2500);
  await shot(page, 'phone-inicio', {});
  for (const tab of ['Draft', 'Meta', 'Partidas']) {
    const btn = page.getByRole('button', { name: tab, exact: true });
    if (!(await btn.count())) { console.log('sem aba', tab); continue; }
    await btn.first().click();
    await shot(page, `phone-${tab.toLowerCase()}`, {}, { wait: 1300 });
  }
  await ctx.close();
}

await browser.close();
writeFileSync(`${OUT}shots.json`, JSON.stringify(shots));

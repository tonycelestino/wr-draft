import { readFileSync } from 'node:fs';
import { expect, test, type Page, type Route } from '@playwright/test';

// Excluir a conta e baixar os dados de ponta a ponta, com o servidor simulado: nenhuma conta de verdade é tocada.

const env = readFileSync(new URL('../.env', import.meta.url), 'utf8');
const ref = new URL(/VITE_SUPABASE_URL=(\S+)/.exec(env)![1]).hostname.split('.')[0];

async function server(page: Page, calls: { url: string; body: unknown }[], deleteStatus = 200) {
  const json = (route: Route, body: unknown, status = 200, headers: Record<string, string> = {}) =>
    route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', ...headers }, body: JSON.stringify(body) });
  const user = { id: 'e2e', email: 'e2e@example.com', user_metadata: { name: 'Teste Conta' }, app_metadata: { providers: ['email'] }, aud: 'authenticated', role: 'authenticated', created_at: '2026-01-02T00:00:00Z' };
  await page.route(/supabase\.co/, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (url.pathname.endsWith('/functions/v1/account')) {
      calls.push({ url: url.pathname, body: req.postDataJSON() });
      return json(route, deleteStatus === 200 ? { deleted: true } : { error: 'storage' }, deleteStatus);
    }
    if (url.pathname.endsWith('/auth/v1/user')) return json(route, user);
    if (url.pathname.endsWith('/auth/v1/logout')) return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    if (url.pathname.includes('/rest/v1/')) {
      if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-range': '*/2' } });
      const first = Number(url.searchParams.get('offset') ?? 0) === 0;
      if (url.pathname.endsWith('/lane_pools')) return json(route, first ? [{ lane: 'mid', champions: ['Ahri'] }] : []);
      return json(route, []);
    }
    return route.abort();
  });
  await page.addInitScript(([key, account]) => {
    // Semeia só na primeira carga: depois de excluir, o aparelho tem de continuar limpo
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(key as string, JSON.stringify({ access_token: 'e2e', refresh_token: 'e2e', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: account }));
    localStorage.setItem('wr-draft:account', JSON.stringify({ id: 'e2e', email: 'e2e@example.com', name: 'Teste Conta' }));
    localStorage.setItem('wr-draft:pool:e2e', JSON.stringify({ pool: { mid: ['Ahri'] }, dirty: false }));
    localStorage.setItem('wr-draft:fx', 'off');
  }, [`sb-${ref}-auth-token`, user] as const);
}

async function openProfile(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sua conta' }).click();
  await page.getByRole('button', { name: 'Meu perfil' }).click();
}
const stored = (page: Page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('wr-draft:')).sort());

test('baixa os dados num arquivo', async ({ page }) => {
  await server(page, []);
  await openProfile(page);
  await page.getByRole('button', { name: 'Baixar' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Salvar arquivo' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^wr-draft-meus-dados-\d{4}-\d{2}-\d{2}\.json$/);
  const data = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(data.conta.email).toBe('e2e@example.com');
  expect(data.favoritos).toEqual([{ lane: 'mid', champions: ['Ahri'] }]);
});

for (const [where, viewport] of [['no computador', { width: 1440, height: 860 }], ['no celular', { width: 390, height: 844 }]] as const) {
  test(`exclui a conta ${where} só depois da palavra digitada`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const calls: { url: string; body: unknown }[] = [];
    await server(page, calls);
    await openProfile(page);
    await page.getByRole('button', { name: 'Excluir conta' }).click();
    const dialog = page.getByRole('dialog', { name: 'Excluir conta' });
    await expect(dialog.getByText('2 estratégias geradas')).toBeVisible();
    const go = dialog.getByRole('button', { name: 'Excluir minha conta' });
    await expect(go).toBeDisabled();
    // As letras digitadas aqui não podem virar atalho do painel
    await dialog.getByRole('textbox').pressSequentially('excluir');
    await go.click();
    await expect(page.getByText('Sua conta foi excluída.')).toBeVisible();
    expect(calls).toEqual([{ url: '/functions/v1/account', body: { confirm: 'EXCLUIR' } }]);
    expect(await stored(page)).toEqual(['wr-draft:fx', 'wr-draft:meta']);
  });
}

test('se o servidor falha, a conta e os dados ficam', async ({ page }) => {
  await server(page, [], 503);
  await openProfile(page);
  await page.getByRole('button', { name: 'Excluir conta' }).click();
  const dialog = page.getByRole('dialog', { name: 'Excluir conta' });
  await dialog.getByRole('textbox').fill('EXCLUIR');
  await dialog.getByRole('button', { name: 'Excluir minha conta' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Não deu para excluir a conta');
  expect(await stored(page)).toContain('wr-draft:pool:e2e');
});

test('a página de privacidade abre sem conta, a partir do login', async ({ page }) => {
  await page.route(/supabase\.co/, (r) => r.abort());
  await page.goto('/#entrar');
  const [privacy] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: 'Privacidade' }).click()]);
  await expect(privacy.getByRole('heading', { level: 1, name: 'Privacidade' })).toBeVisible();
  await expect(privacy.getByRole('link', { name: 'wrdraft@tonycelestino.com' }).first()).toBeVisible();
});

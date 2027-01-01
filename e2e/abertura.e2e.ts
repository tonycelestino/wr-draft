import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route(/supabase/, (r) => r.abort());
  await page.addInitScript(() => {
    localStorage.setItem('wr-draft:account', JSON.stringify({ id: 'e2e', email: 'e2e@example.com', name: 'Teste' }));
    localStorage.setItem('wr-draft:pool:e2e', JSON.stringify({ pool: { mid: ['Ahri', 'Lux', 'Yasuo'] }, dirty: false }));
    localStorage.setItem('wr-draft:fx', 'off');
  });
});

test('toca ao abrir, sai sozinha e não repete ao recarregar', async ({ page }) => {
  await page.goto('/');
  const intro = page.locator('#intro');
  await expect(intro).toBeVisible();
  await expect(intro).toHaveCount(0, { timeout: 5000 });
  await expect(page.locator('.dk-command')).toBeVisible();
  await page.reload();
  await expect(page.locator('.dk-command')).toBeVisible();
  await expect(intro).toHaveCount(0);
});

test('espera os dados chegarem antes de revelar o app', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/data/meta.json', async (r) => { await held; await r.continue(); });
  await page.goto('/');
  await expect(page.locator('#intro')).toHaveClass(/in-wait/, { timeout: 5000 });
  release();
  await expect(page.locator('.dk-command')).toBeVisible();
  await expect(page.locator('#intro')).toHaveCount(0);
});

test('sem rede e sem dados, sai da frente do aviso', async ({ page }) => {
  await page.route('**/data/meta.json', (r) => r.abort());
  await page.goto('/');
  await expect(page.locator('#intro')).toHaveCount(0, { timeout: 5000 });
  await expect(page.getByText('Sem conexão e sem dados salvos')).toBeVisible();
});

test('com menos movimento, só mostra a marca e some', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('#intro')).toHaveCount(0, { timeout: 5000 });
  await expect(page.locator('.dk-command')).toBeVisible();
});

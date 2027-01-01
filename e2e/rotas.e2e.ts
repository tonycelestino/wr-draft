import { expect, test, type Page } from '@playwright/test';

const draft = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('wr-draft:draft') ?? 'null'));
const start = { lane: 'mid', allies: ['Garen', null, null, null], enemies: ['Volibear', null, null, null, null], bans: [], pick: null };

test.beforeEach(async ({ page }) => {
  await page.route(/supabase/, (r) => r.abort());
  await page.addInitScript((d) => {
    localStorage.setItem('wr-draft:account', JSON.stringify({ id: 'e2e', email: 'e2e@example.com', name: 'Teste' }));
    localStorage.setItem('wr-draft:pool:e2e', JSON.stringify({ pool: { mid: ['Ahri', 'Lux', 'Yasuo'] }, dirty: false }));
    localStorage.setItem('wr-draft:fx', 'off');
    if (!localStorage.getItem('wr-draft:draft')) localStorage.setItem('wr-draft:draft', JSON.stringify(d));
  }, start);
});

test('na mesa: a rota se confirma no card, e a barra começa em 50', async ({ page }) => {
  await page.setViewportSize({ width: 1194, height: 834 });
  await page.goto('/');
  await expect(page.locator('.dk-command')).toBeVisible();
  await page.keyboard.press('2');
  const voli = page.getByRole('group', { name: 'Rota de Volibear' });
  await expect(voli.getByRole('button', { name: /^Barão/ })).toBeVisible();
  await voli.getByRole('button', { name: /^Selva/ }).click();
  await expect.poll(async () => (await draft(page)).locks).toEqual({ Volibear: 'jungle' });
  await expect(voli.getByRole('button', { name: 'Selva, confirmada' })).toHaveAttribute('aria-pressed', 'true');

  // A sua rota não pode ser dada a um aliado; as outras aparecem nas reticências
  const garen = page.getByRole('group', { name: 'Rota de Garen' });
  await garen.getByRole('button', { name: 'Outra rota' }).click();
  await expect(garen.getByRole('button', { name: /^Meio/ })).toBeDisabled();
  await garen.getByRole('button', { name: /^Suporte/ }).click();
  await expect.poll(async () => (await draft(page)).locks).toEqual({ Volibear: 'jungle', Garen: 'support' });

  // Tirar do draft esquece a rota
  await page.getByRole('button', { name: 'Remover Volibear' }).click();
  await expect.poll(async () => (await draft(page)).locks).toEqual({ Garen: 'support' });
  await page.getByRole('button', { name: 'Novo draft' }).first().click();
  await expect(page.getByRole('img', { name: 'Previsão do draft: seu time 50, inimigos 50' })).toBeVisible();
});

test.describe('no celular', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('tocar no campeão abre as rotas dele', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Draft', exact: true }).click();
    await page.getByRole('button', { name: /^Volibear, / }).click();
    await page.getByRole('radiogroup', { name: 'Rota de Volibear' }).getByRole('radio', { name: /^Selva/ }).click();
    await expect.poll(async () => (await draft(page)).locks).toEqual({ Volibear: 'jungle' });
    await page.getByRole('button', { name: 'Volibear, Selva. Trocar a rota ou remover' }).click();
    await page.getByRole('button', { name: 'Remover do draft' }).click();
    await expect.poll(async () => (await draft(page)).enemies[0]).toBeNull();
    expect(await draft(page)).not.toHaveProperty('locks');
  });
});

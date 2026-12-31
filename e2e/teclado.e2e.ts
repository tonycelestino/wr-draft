import { expect, test, type Page } from '@playwright/test';

const draft = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('wr-draft:draft') ?? 'null'));
/** O draft guardado precisa chegar a este estado. */
const expectDraft = (p: Page, want: object) => expect.poll(() => draft(p)).toMatchObject(want);
const search = (p: Page) => p.getByPlaceholder('Buscar campeão');

test.beforeEach(async ({ page }) => {
  // Sem servidor de login: o app abre com a conta e os favoritos lembrados no aparelho
  await page.route(/supabase/, (r) => r.abort());
  await page.addInitScript(() => {
    localStorage.setItem('wr-draft:account', JSON.stringify({ id: 'e2e', email: 'e2e@example.com', name: 'Teste' }));
    localStorage.setItem('wr-draft:pool:e2e', JSON.stringify({ pool: { mid: ['Ahri', 'Lux', 'Yasuo'] }, dirty: false }));
    localStorage.setItem('wr-draft:fx', 'off');
  });
  await page.goto('/');
  await expect(page.locator('.dk-command')).toBeVisible();
});

test('registra ban, aliado, inimigo e pick sem mouse, e desfaz', async ({ page }) => {
  const k = page.keyboard;
  await k.press('n');
  await expect(page.locator('.dk-draft')).toBeVisible();

  await k.press('b');
  await expect(search(page)).toBeFocused();
  await k.type('zed');
  await k.press('Enter');
  await expectDraft(page, { bans: ['Zed'] });
  // Enter solto, com a busca vazia, não registra nada
  await k.press('Enter');
  await expectDraft(page, { bans: ['Zed'] });

  await k.press('Space');
  await k.type('leo');
  await k.press('Enter');
  await expectDraft(page, { allies: ['Leona', null, null, null] });
  await k.press('Space');
  await k.type('gar');
  await k.press('Enter');
  await expectDraft(page, { enemies: ['Garen', null, null, null, null] });

  await k.press('Shift+Digit1');
  await expect.poll(async () => (await draft(page)).pick).toBeTruthy();
  await k.press('Backspace');
  await expectDraft(page, { pick: null });
  await k.press('Control+z');
  await expectDraft(page, { enemies: [null, null, null, null, null], bans: ['Zed'] });
});

test('com o destino em Ban, Shift+número marca a recomendação como banida', async ({ page }) => {
  const k = page.keyboard;
  await k.press('n');
  await k.press('i');
  await k.type('gar');
  await k.press('Enter');
  await k.press('Escape');
  await k.press('b');
  const first = await page.locator('.dk-rec__main .pick__name').first().innerText();
  await k.press('Shift+Digit1');
  await expect.poll(async () => (await draft(page)).bans.length).toBe(1);
  expect((await draft(page)).pick).toBeNull();
  expect(first).toContain((await draft(page)).bans[0]);
  // P volta a escolher
  await k.press('Escape');
  await k.press('p');
  await k.press('Shift+Digit1');
  await expect.poll(async () => (await draft(page)).pick).toBeTruthy();
});

test('Novo draft pode ser desfeito', async ({ page }) => {
  const k = page.keyboard;
  await k.press('2');
  await k.press('b');
  await k.type('zed');
  await k.press('Enter');
  await k.press('Escape');
  await k.press('n');
  await expectDraft(page, { bans: [] });
  await k.press('Backspace');
  await expectDraft(page, { bans: ['Zed'] });
});

test('Meta: setas andam na tabela e fechar a ficha volta para a linha', async ({ page }) => {
  const k = page.keyboard;
  await k.press('3');
  await expect(page.locator('.dk-row').first()).toBeVisible();
  await k.press('ArrowDown');
  await k.press('ArrowDown');
  await expect(page.locator('.dk-row').nth(1)).toBeFocused();
  await k.press('Enter');
  await expect(page.locator('.dk-dos')).toBeVisible();
  await k.press('Escape');
  await expect(page.locator('.dk-row').nth(1)).toBeFocused();
});

test('? abre a lista de atalhos, que segura os outros', async ({ page }) => {
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Atalhos do teclado' })).toBeVisible();
  await page.keyboard.press('3');
  await expect(page.locator('.dk-command')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

for (const [width, height] of [[1024, 700], [1080, 740], [1180, 740], [1220, 740], [1300, 760], [1440, 860]]) {
  test(`tela ${width}×${height}: painel grande, sem sobrar para o lado`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const [key, view] of [['1', '.dk-command'], ['2', '.dk-draft'], ['3', '.dk-meta'], ['4', '.mt']]) {
      await page.keyboard.press(key);
      await expect(page.locator(view)).toBeVisible();
      // com a letra provisória, antes de as fontes chegarem, os textos são mais largos
      await page.evaluate(() => document.fonts.ready);
      const over = await page.evaluate(() =>
        [...document.querySelectorAll('.dk-top *, .dk-view > *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => e.className || e.tagName));
      expect(over).toEqual([]);
      // as salas não encostam nos botões da direita
      const gap = await page.evaluate(() => document.querySelector('.dk-tools')!.getBoundingClientRect().left - document.querySelector('.dk-nav')!.getBoundingClientRect().right);
      expect(gap).toBeGreaterThanOrEqual(8);
      // nenhuma lista rolável corta o conteúdo na lateral
      const cut = await page.evaluate(() => [...document.querySelectorAll('.dk-view .dk-scroll')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className));
      expect(cut).toEqual([]);
    }
  });
}

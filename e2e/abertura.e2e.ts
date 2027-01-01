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
  await expect(intro).toHaveCount(0, { timeout: 6000 });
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
  await expect(page.locator('#intro')).toHaveClass(/in-wait/, { timeout: 6000 });
  release();
  await expect(page.locator('.dk-command')).toBeVisible();
  await expect(page.locator('#intro')).toHaveCount(0);
});

test('sem rede e sem dados, sai da frente do aviso', async ({ page }) => {
  await page.route('**/data/meta.json', (r) => r.abort());
  await page.goto('/');
  await expect(page.locator('#intro')).toHaveCount(0, { timeout: 6000 });
  await expect(page.getByText('Sem conexão e sem dados salvos')).toBeVisible();
});

test('com menos movimento, só mostra a marca e some', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('#intro')).toHaveCount(0, { timeout: 6000 });
  await expect(page.locator('.dk-command')).toBeVisible();
});

test('sem permissão para tocar som, a abertura segue muda e sem erro', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    AudioContext.prototype.resume = () => Promise.reject(new DOMException('bloqueado', 'NotAllowedError'));
    Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'suspended' });
  });
  await page.goto('/');
  await expect(page.locator('#intro')).toHaveCount(0, { timeout: 6000 });
  await expect(page.locator('.dk-command')).toBeVisible();
  expect(errors).toEqual([]);
});

test('com o som preso até um gesto, o toque libera o som da saída', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { played: number; gesture: boolean };
    w.played = 0;
    w.gesture = false;
    addEventListener('pointerup', () => (w.gesture = true), true);
    const Real = AudioContext;
    const resume = Real.prototype.resume;
    Real.prototype.resume = function () { return w.gesture ? resume.call(this) : new Promise(() => {}); };
    window.AudioContext = class extends Real {
      constructor() { super(); this.suspend(); }
    };
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (t) { w.played++; start.call(this, t); };
  });
  const played = () => page.evaluate(() => (window as unknown as { played: number }).played);
  await page.goto('/');
  await expect(page.locator('.dk-command')).toBeVisible();
  expect(await played()).toBe(0);
  await page.locator('#intro').click();
  await expect.poll(played).toBeGreaterThan(0);
  await expect(page.locator('#intro')).toHaveCount(0);
});

test('com o app já pronto, a formação do logo toca inteira antes de ele ser montado', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { mountedAt: number | null };
    w.mountedAt = null;
    new MutationObserver(() => {
      if (w.mountedAt !== null || !document.getElementById('root')?.firstElementChild) return;
      const gone = !document.getElementById('intro');
      w.mountedAt = gone ? -1 : Number(document.querySelector('.in-frame')!.getAnimations()[0]?.currentTime ?? 9999);
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/');
  await expect(page.locator('.dk-command')).toBeVisible();
  // O choque é em 800 ms
  expect(await page.evaluate(() => (window as unknown as { mountedAt: number }).mountedAt)).toBeGreaterThan(1200);
  await expect(page.locator('#intro')).toHaveCount(0);
});

test('versão nova no meio da abertura espera a marca ficar pronta e só então recarrega', async ({ page }) => {
  await page.goto('/');
  const left = await page.evaluate(() => new Promise<number>((done) => {
    const from = performance.now();
    window.wrIntro!.reload(() => done(performance.now() - from));
  }));
  expect(left).toBeGreaterThan(1000);
  // A página recarregada mostra a marca parada e sai pelo corte
  await page.reload({ waitUntil: 'commit' });
  await expect(page.locator('#intro')).toHaveClass(/in-still|in-out/);
  await expect(page.locator('#intro')).toHaveCount(0, { timeout: 6000 });
  await expect(page.locator('.dk-command')).toBeVisible();
});

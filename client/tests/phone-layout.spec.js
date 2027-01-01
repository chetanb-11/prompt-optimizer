import { expect, test } from '@playwright/test';

const optimized = Array.from({ length: 80 }, (_, i) => `Line ${i + 1} of a long prompt`).join('\n');

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.route('**/api/health', route => route.fulfill({ json: { status: 'ok' } }));
  await page.route('https://fonts.**', route => route.abort());
});

const returning = page => page.addInitScript(() => localStorage.setItem('promptforge_history', JSON.stringify([{
  id: '1', original: 'a', optimized: 'b', mode: 'clarity', tags: [], timestamp: new Date().toISOString(),
}])));

test('the main choices fit on the first phone screen for a returning user', async ({ page }) => {
  await returning(page);
  await page.goto('/');
  for (const id of ['prompt-input', 'mode-tone', 'strength-max', 'allow-questions', 'optimize-btn']) {
    await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 1 });
  }
  const bar = await page.locator('#optimize-btn').locator('..').boundingBox();
  const choice = await page.locator('#allow-questions').boundingBox();
  expect(choice.y + choice.height).toBeLessThanOrEqual(bar.y);
  // The only visible description belongs to the chosen mode.
  await expect(page.getByText('Minimize tokens, maximize info').filter({ visible: true })).toHaveCount(0);
  await page.locator('#mode-concise').tap();
  await expect(page.getByText('Minimize tokens, maximize info').filter({ visible: true })).toHaveCount(1);
});

test('the prompt box grows with the text but never fills the screen', async ({ page }) => {
  await page.goto('/');
  const input = page.locator('#prompt-input');
  const height = async () => (await input.boundingBox()).height;
  const empty = await height();
  await input.fill('line\n'.repeat(9));
  expect(await height()).toBeGreaterThan(empty);
  await input.fill('line\n'.repeat(200));
  expect(await height()).toBeLessThanOrEqual(844 * 0.45 + 1);
});

test('Copy and Share stay in reach in the middle of a long result', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.share = async data => { window.shared = data; };
  });
  await page.route('**/api/optimize', route => route.fulfill({
    contentType: 'text/event-stream',
    body: `event: done\ndata: ${JSON.stringify({ original: 'x', optimized, explanation: 'e', mode: 'clarity' })}\n\n`,
  }));
  await page.goto('/');
  await page.locator('#prompt-input').fill('x');
  await page.locator('#optimize-btn').tap();
  const copy = page.getByTitle('Copy', { exact: true }).first();
  await expect(copy).toBeVisible();
  await page.waitForTimeout(700); // Let the scroll to Results finish.
  await page.evaluate(() => window.scrollBy({ top: 900, behavior: 'instant' }));
  await expect(copy).toBeInViewport({ ratio: 1 });
  const nav = await page.locator('header').boundingBox();
  expect((await copy.boundingBox()).y).toBeGreaterThanOrEqual(nav.y + nav.height);
  await page.getByRole('button', { name: 'Share' }).tap();
  expect(await page.evaluate(() => window.shared)).toEqual({ text: optimized });
});

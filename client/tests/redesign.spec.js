import { expect, test } from '@playwright/test';

const done = {
  original: 'x', optimized: 'Better prompt', mode: 'clarity',
  explanation: 'Added: a role. Added: a schedule. Improved: the order.',
};

test.beforeEach(async ({ page }) => {
  await page.route('**/api/health', route => route.fulfill({ json: { status: 'ok' } }));
  await page.route('**/healthz', route => route.fulfill({ json: { ok: true } }));
  await page.route('https://fonts.**', route => route.abort());
  await page.route('**/api/optimize', route => route.fulfill({
    contentType: 'text/event-stream', body: `event: done\ndata: ${JSON.stringify(done)}\n\n`,
  }));
});

for (const width of [360, 375, 390, 768, 1024, 1440]) {
  test(`both pages fit ${width}px with one main heading`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/welcome', '/']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
}

test('an idea typed on the landing page opens in the tool without running', async ({ page }) => {
  let calls = 0;
  page.on('request', request => { if (request.url().includes('/api/optimize')) calls++; });
  await page.goto('/welcome');
  await expect(page).toHaveTitle(/turn a rough idea/);
  const submit = page.getByRole('button', { name: 'Improve my prompt' });
  await submit.tap();
  await expect(page).toHaveURL(/welcome/);
  await expect(page.locator('#welcome-idea')).toBeFocused();
  await page.locator('#welcome-idea').fill('  plan a trip  ');
  await submit.tap();
  await expect(page.locator('#prompt-input')).toHaveValue('plan a trip');
  await expect(page).toHaveTitle('PromptForge — AI Prompt Optimizer');
  expect(calls).toBe(0);
});

test('a first visit gets an intro and examples, a returning user goes straight to the tool', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Study plan' }).tap();
  await expect(page.locator('#prompt-input')).toHaveValue(/15 days left/);
  await page.locator('#optimize-btn').tap();
  await expect(page.getByText('Better prompt', { exact: true })).toBeVisible();
  // The intro stays until the next visit, so the page does not jump.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Turn a rough idea into a powerful prompt');
  await page.reload();
  await expect(page.getByRole('group', { name: 'Example prompts' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Prompt Optimizer');
});

test('extra choices stay folded and a chosen preset stays visible', async ({ page }) => {
  await page.goto('/');
  const toggle = page.locator('#more-options');
  await expect(page.locator('#preset-claude')).toBeHidden();
  await toggle.tap();
  await page.locator('#preset-claude').tap();
  await toggle.tap();
  await expect(toggle).toContainText('Preset: Claude');

  await page.locator('#prompt-input').fill('x');
  await page.locator('#optimize-btn').tap();
  await expect(page.getByRole('listitem').filter({ hasText: /^(Added|Improved): / })).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Convert' })).toHaveCount(0);
  await page.locator('#more-actions').tap();
  await page.getByRole('button', { name: 'Convert' }).tap();
  await expect(page).toHaveURL(/testing/);
});

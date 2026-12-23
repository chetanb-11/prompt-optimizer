import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/health', route => route.fulfill({ json: { status: 'ok' } }));
});

test('an unknown route offers a link back to the Optimizer', async ({ page }) => {
  await page.goto('/missing/nested-page');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  const link = page.getByRole('link', { name: 'Go to Optimizer' });
  await expect(link).toHaveAttribute('href', '/');
  await link.click();
  await expect(page).toHaveURL('/');
  await expect(page.locator('#prompt-input')).toBeVisible();
});

test('a failed or oversized PDF keeps existing context', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Context', exact: true }).click();
  const context = page.getByPlaceholder(/Paste additional context/);
  await context.fill('Keep this context');
  const upload = page.locator('input[type=file]');
  await upload.setInputFiles({ name: 'empty.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) });
  await expect(page.getByRole('status').filter({ hasText: /PDF|file/i })).toBeVisible();
  await expect(context).toHaveValue('Keep this context');
  await upload.setInputFiles({ name: 'large.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await expect(page.getByText('Choose a file of 5 MB or less.')).toBeVisible();
  await expect(context).toHaveValue('Keep this context');
});

test('history actions are visible and usable on a touch screen', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('promptforge_history', JSON.stringify([{
      id: 'sample', original: 'Original', optimized: 'Refined', mode: 'clarity',
      favorite: false, tags: [], timestamp: '2026-01-01T00:00:00Z',
    }]));
  });
  await page.goto('/history');
  const favorite = page.getByTitle('Favorite', { exact: true });
  await expect(favorite.locator('..')).toHaveCSS('opacity', '1');
  await favorite.tap();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('promptforge_history'))[0].favorite)).toBe(true);
  await page.getByTitle('Delete', { exact: true }).tap();
  await expect(favorite).toHaveCount(0);
});

test('history tag removal stays tappable on narrow screens with long tags', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const tags = ['keep', 'remove', 'long-tag-'.repeat(12)];
  await page.addInitScript(tags => {
    localStorage.setItem('promptforge_history', JSON.stringify([{
      id: 'tagged', original: 'Original', optimized: 'Refined', mode: 'clarity',
      tags, timestamp: '2026-01-01T00:00:00Z',
    }]));
  }, tags);
  await page.goto('/history');
  const buttons = page.getByRole('button', { name: /^Remove tag / });
  await expect(buttons).toHaveCount(tags.length);
  for (const button of await buttons.all()) {
    const box = await button.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(40);
    expect(box.height).toBeGreaterThanOrEqual(40);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  const main = page.getByRole('main');
  expect(await main.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole('button', { name: 'Remove tag remove' }).tap();
  await expect(buttons).toHaveCount(2);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('promptforge_history'))[0].tags))
    .toEqual([tags[0], tags[2]]);
});

test('history favorites filter, inline expand, and two-step clear confirmation work', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('promptforge_history', JSON.stringify([
      {
        id: 'fav-1', original: 'Original favorite prompt', optimized: 'Full optimized favorite body',
        explanation: 'Added clarity', mode: 'clarity', favorite: true, tags: [], timestamp: '2026-01-01T00:00:00Z',
      },
      {
        id: 'reg-2', original: 'Regular prompt', optimized: 'Regular optimized',
        mode: 'concise', favorite: false, tags: [], timestamp: '2026-01-01T00:00:00Z',
      },
    ]));
  });
  await page.goto('/history');
  await page.locator('#favorites-filter-btn').click();
  await expect(page.getByText('Original favorite prompt')).toBeVisible();
  await expect(page.getByText('Regular prompt')).toHaveCount(0);

  await page.getByTitle('Expand', { exact: true }).click();
  await expect(page.getByText('Added clarity')).toBeVisible();

  await page.getByTitle('Clear all history').click();
  await expect(page.getByRole('button', { name: 'Clear All' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear All' }).click();
  await expect(page.getByText('No prompt history yet')).toBeVisible();
});

test('templates search/expand, chain step reordering, and optimizer reset work', async ({ page }) => {
  await page.goto('/templates');
  await page.locator('#template-search').fill('REST API');
  await expect(page.getByText('REST API Designer')).toBeVisible();
  await expect(page.getByText('Code Review Assistant')).toHaveCount(0);

  await page.goto('/chain');
  const selects = page.locator('select');
  await expect(selects.nth(0)).toHaveValue('clarity');
  await expect(selects.nth(1)).toHaveValue('concise');
  await page.getByTitle('Move step down').first().click();
  await expect(selects.nth(0)).toHaveValue('concise');
  await expect(selects.nth(1)).toHaveValue('clarity');

  await page.goto('/');
  const input = page.locator('#prompt-input');
  await input.fill('Draft prompt');
  await expect(page.locator('#reset-btn')).toBeVisible();
  await page.locator('#reset-btn').click();
  await expect(input).toHaveValue('');
});

test('the new goals label selects the existing reasoning mode', async ({ page }) => {
  await page.goto('/');
  const mode = page.getByRole('button', { name: /Clear goals, final check/ });
  await mode.tap();
  await expect(page.locator('#mode-reasoning')).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/chain');
  await expect(page.locator('select').first().locator('option[value="reasoning"]'))
    .toHaveText('Clear goals, final check');
});

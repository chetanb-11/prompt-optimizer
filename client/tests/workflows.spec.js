import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/health', route => route.fulfill({ json: { status: 'ok' } }));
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

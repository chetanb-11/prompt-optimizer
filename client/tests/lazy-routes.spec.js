import { expect, test } from '@playwright/test';

const LAZY_PAGES = [
  { nav: 'History', path: '/history', heading: 'Prompt History', selector: '#history-search' },
  { nav: 'Templates', path: '/templates', heading: 'Prompt Templates', selector: '#template-search' },
  { nav: 'Chain Builder', path: '/chain', heading: 'Prompt Chain Builder', selector: '#chain-prompt-input' },
  { nav: 'A/B Testing', path: '/testing', heading: 'A/B Testing & Tools', selector: '#ab-prompt-input' },
  { nav: 'Analytics', path: '/analytics', heading: 'Analytics Dashboard', selector: null },
];

async function openNavAndGo(page, linkName) {
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.getByRole('link', { name: linkName, exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/health', (route) => route.fulfill({ json: { status: 'ok' } }));
  await page.route('**/healthz', (route) => route.fulfill({ status: 200, body: 'ok' }));
});

test('opening each page works and Analytics loads on demand', async ({ page }) => {
  const initialScripts = [];
  const analyticsScripts = [];
  let navigatingToAnalytics = false;

  page.on('request', (req) => {
    const url = req.url();
    if (req.resourceType() === 'script' || /\.js(\?|$)/.test(url)) {
      if (navigatingToAnalytics) analyticsScripts.push(url);
      else initialScripts.push(url);
    }
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Turn a rough idea into a powerful prompt' })).toBeVisible();
  await expect(page.locator('#prompt-input')).toBeVisible();
  expect(initialScripts.some((url) => /Analytics|recharts/i.test(url))).toBe(false);

  for (const item of LAZY_PAGES) {
    if (item.path === '/analytics') navigatingToAnalytics = true;
    await openNavAndGo(page, item.nav);
    await expect(page).toHaveURL(item.path);
    await expect(page.getByRole('heading', { name: item.heading })).toBeVisible();
    if (item.selector) await expect(page.locator(item.selector)).toBeVisible();

    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflows).toBe(false);
  }

  expect(analyticsScripts.some((url) => /\/assets\/.*\.js(\?|$)/.test(url))).toBe(true);

  await page.goto('/does-not-exist');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('failed page load shows an error message with Reload and recovers', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#prompt-input')).toBeVisible();

  await page.route('**/assets/*.js', (route) =>
    route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not Found' })
  );

  await openNavAndGo(page, 'History');

  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Could not load this page' })).toBeVisible();

  const reloadBtn = page.getByRole('button', { name: 'Reload' });
  await expect(reloadBtn).toBeVisible();
  const reloadBox = await reloadBtn.boundingBox();
  expect(reloadBox.height).toBeGreaterThanOrEqual(44);

  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflows).toBe(false);

  // Navigating back to the eagerly loaded Optimizer clears the boundary.
  await openNavAndGo(page, 'Optimizer');
  await expect(page.locator('#prompt-input')).toBeVisible();

  // Clicking Reload after assets become available loads the target route cleanly.
  await openNavAndGo(page, 'History');
  await expect(page.getByRole('heading', { name: 'Could not load this page' })).toBeVisible();
  await page.unroute('**/assets/*.js');
  await page.getByRole('button', { name: 'Reload' }).click();
  await expect(page).toHaveURL('/history');
  await expect(page.getByRole('heading', { name: 'Prompt History' })).toBeVisible();
});

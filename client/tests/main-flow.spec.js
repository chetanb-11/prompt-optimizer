import { expect, test } from '@playwright/test';

const result = {
  original: 'Draft prompt', optimized: 'Improved prompt', explanation: 'More detail', mode: 'clarity',
};

async function mockResults(page) {
  await page.route('**/api/optimize**', route => route.fulfill({
    contentType: 'text/event-stream',
    body: `event: done\ndata: ${JSON.stringify({
      ...result, optimized: route.request().url().endsWith('/iterate') ? 'Second version' : result.optimized,
    })}\n\n`,
  }));
  await page.route('**/api/score', route => route.fulfill({ json: { overall: 8, scores: {} } }));
}

for (const [width, height] of [[390, 844], [360, 640], [1280, 900]]) {
  test.describe(`${width}x${height}`, () => {
    test.describe.configure({ mode: 'parallel' });
    test.use({ viewport: { width, height } });

    test.beforeEach(async ({ page }) => {
      await page.route('**/api/health', route => route.fulfill({ json: { status: 'ok' } }));
      await page.route('https://fonts.**', route => route.abort());
    });

    test('all three actions reveal the heading below navigation and announce completion', async ({ page }) => {
      await mockResults(page);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await page.locator('#prompt-input').fill(result.original);
      for (const [action, message] of [
        ['optimize', 'Prompt optimized!'], ['reoptimize', 'Iteration 2 complete'], ['score', 'Scoring complete'],
      ]) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.locator(`#${action}-btn`).tap();
        await expect(page.locator('main [role=status]').filter({ hasText: message })).toHaveCount(1);
        const heading = page.locator('#results-heading');
        await expect(heading).toBeInViewport({ ratio: 1 });
        const header = await page.locator('header').boundingBox();
        expect((await heading.boundingBox()).y).toBeGreaterThanOrEqual(header?.height ?? 0);
      }
    });

    test('the phone action bar unpins for the keyboard and for results', async ({ page }) => {
      await mockResults(page);
      await page.goto('/');
      const optimize = page.locator('#optimize-btn');
      const bar = optimize.locator('..');
      if (width >= 640) {
        await expect(bar).toHaveCSS('position', 'static');
        return;
      }
      await expect(optimize).toBeInViewport({ ratio: 1 });
      await expect(bar).toHaveCSS('position', 'sticky');
      await page.locator('#prompt-input').fill(result.original);
      await page.evaluate(() => {
        Object.defineProperty(visualViewport, 'height', { configurable: true, value: innerHeight - 260 });
        visualViewport.dispatchEvent(new Event('resize'));
      });
      await expect(bar).toHaveCSS('position', 'static');
      await page.evaluate(() => {
        delete visualViewport.height;
        visualViewport.dispatchEvent(new Event('resize'));
      });
      await expect(bar).toHaveCSS('position', 'sticky');
      await page.locator('#preset-beginner').tap();
      await optimize.tap();
      await expect(page.locator('#results-heading')).toBeInViewport();
      await expect.poll(async () => {
        const box = await bar.boundingBox();
        return box.y + box.height;
      }).toBeLessThan(height - 100);
    });

    test('stream chunks and completion leave the reader where they scrolled', async ({ page }) => {
      await page.addInitScript(() => {
        const fetch = window.fetch;
        window.fetch = (url, options) => {
          if (!String(url).endsWith('/api/optimize')) return fetch(url, options);
          return Promise.resolve(new Response(new ReadableStream({
            start(controller) {
              window.sendFrame = (event, data) => controller.enqueue(
                new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
              );
            },
          })));
        };
      });
      await page.goto('/');
      await page.locator('#prompt-input').fill(result.original);
      await page.evaluate(() => {
        window.scrolled = new Promise(resolve => document.addEventListener('scrollend', resolve, { once: true }));
      });
      await page.locator('#optimize-btn').tap();
      await page.evaluate(() => window.scrolled);
      await expect.poll(() => page.locator('#results-heading').evaluate(el => el.getBoundingClientRect().top))
        .toBeLessThan(80);
      await page.evaluate(() => {
        window.scrollTo({ top: 0, behavior: 'instant' });
        window.sendFrame('chunk', { text: 'Streaming text' });
      });
      await expect(page.getByText('Streaming text')).toBeVisible();
      expect(await page.evaluate(() => scrollY)).toBe(0);
      await page.evaluate(data => window.sendFrame('done', data), result);
      await expect(page.getByText(result.optimized, { exact: true })).toBeVisible();
      expect(await page.evaluate(() => scrollY)).toBe(0);
    });
  });
}

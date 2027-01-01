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

async function openOptions(page) {
  const toggle = page.locator('#more-options');
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.tap();
}

async function fillDraft(page) {
  await page.locator('#prompt-input').fill(result.original);
  await page.getByRole('button', { name: 'Context', exact: true }).tap();
  await page.locator('#context-input').fill('Include examples');
  await page.locator('#mode-tone').tap();
  await page.getByRole('button', { name: 'Technical', exact: true }).tap();
  await openOptions(page);
  await page.locator('#preset-claude').tap();
}

async function expectDraft(page) {
  await expect(page.locator('#prompt-input')).toHaveValue(result.original);
  await expect(page.locator('#context-input')).toHaveValue('Include examples');
  await expect(page.locator('#mode-tone')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Technical', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const selected = page.locator('#preset-claude');
  await expect(selected).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#preset-description')).toHaveText(await selected.getAttribute('title'));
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

    test('visible output needs no success toast and notices stay clear of controls', async ({ page }) => {
      await mockResults(page);
      await page.goto('/');
      await page.locator('#prompt-input').fill(result.original);
      await page.locator('#optimize-btn').tap();
      await expect(page.locator('#tabpanel-output')).toBeInViewport();
      await page.waitForTimeout(750); // Include the end of the smooth scroll.
      await expect(page.getByText('Prompt optimized!', { exact: true })).toHaveCount(1);
      await page.getByTitle('Copy', { exact: true }).first().tap();
      const toast = page.getByRole('status').filter({ hasText: /cop(y|ied)/i });
      await expect(toast).toBeInViewport();
      const overlaps = await toast.evaluate(node => {
        const box = node.getBoundingClientRect();
        return Array.from(document.querySelectorAll('button')).some(button => {
          const rect = button.getBoundingClientRect();
          return rect.right > box.left && rect.left < box.right && rect.bottom > box.top && rect.top < box.bottom;
        });
      });
      expect(overlaps).toBe(false);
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
      await openOptions(page);
      await page.locator('#preset-beginner').tap();
      await optimize.tap();
      await expect(page.locator('#results-heading')).toBeInViewport();
      await expect.poll(async () => {
        const box = await bar.boundingBox();
        return box.y + box.height;
      }).toBeLessThan(height - 100);
    });

    test('refresh restores only draft fields and Reset removes the saved draft', async ({ page }) => {
      await mockResults(page);
      await page.goto('/');
      await fillDraft(page);
      await page.locator('#optimize-btn').tap();
      await expect(page.locator('#tabpanel-output')).toContainText(result.optimized);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('promptforge_draft')))).toEqual({
        prompt: result.original, context: 'Include examples', mode: 'tone', toneStyle: 'technical', preset: 'claude',
      });
      await page.reload();
      await expectDraft(page);
      await expect(page.locator('#results-heading')).toHaveCount(0);
      await page.locator('#reset-btn').tap();
      expect(await page.evaluate(() => localStorage.getItem('promptforge_draft'))).toBeNull();
      await page.reload();
      await expect(page.locator('#prompt-input')).toHaveValue('');
      await expect(page.locator('#mode-clarity')).toHaveAttribute('aria-pressed', 'true');
    });

    test('corrupt and unavailable storage allow editing and reset', async ({ page }) => {
      await page.goto('/');
      for (const raw of ['{', '{"prompt":{},"mode":"bogus","preset":42,"result":{"optimized":"bad"}}']) {
        await page.evaluate(value => localStorage.setItem('promptforge_draft', value), raw);
        await page.reload();
        await expect(page.locator('#prompt-input')).toHaveValue('');
        await expect(page.locator('#mode-clarity')).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#results-heading')).toHaveCount(0);
      }
      await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
      });
      await page.reload();
      await fillDraft(page);
      await expectDraft(page);
      await page.locator('#reset-btn').tap();
      await expect(page.locator('#prompt-input')).toHaveValue('');
    });

    test('Undo restores the draft, selected tab, score and refined output', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mockResults(page);
      await page.goto('/');
      await fillDraft(page);
      await page.locator('#optimize-btn').tap();
      await page.locator('#reoptimize-btn').tap();
      await expect(page.locator('#tabpanel-output')).toContainText('Second version');
      await page.locator('#score-btn').tap();
      await expect(page.getByText('Overall Score', { exact: true })).toBeVisible();
      await page.locator('#reset-btn').tap();
      await expect(page.getByText('Cleared', { exact: true })).toBeInViewport();
      await expect(page.locator('#results-heading')).toHaveCount(0);
      await page.getByRole('button', { name: 'Undo' }).tap();
      await expectDraft(page);
      await expect(page.locator('#tab-score')).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByText('Overall Score', { exact: true })).toBeVisible();
      await page.locator('#tab-output').tap();
      await expect(page.locator('#tabpanel-output')).toContainText('Second version');
      await expect(page.locator('#tabpanel-output')).toContainText('v2');
      await page.reload();
      await expectDraft(page);
    });

    test('Undo expires after eight seconds', async ({ page }) => {
      await page.clock.install();
      await page.goto('/');
      await page.locator('#prompt-input').fill(result.original);
      await page.locator('#reset-btn').tap();
      const undo = page.getByRole('button', { name: 'Undo' });
      await expect(undo).toBeVisible();
      await page.clock.fastForward(7000);
      await expect(undo).toBeVisible();
      await page.clock.fastForward(1100);
      await expect(undo).toHaveCount(0);
      await expect(page.locator('#prompt-input')).toHaveValue('');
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
      await page.getByRole('button', { name: 'Context', exact: true }).tap();
      await page.locator('#context-input').fill('Details');
      await page.locator('#mode-tone').tap();
      await page.evaluate(() => {
        // Wait for the initial native animation before simulating a reader scrolling away.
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
      expect(await page.evaluate(() => scrollY)).toBeLessThanOrEqual(10);
      await page.evaluate(data => window.sendFrame('done', data), result);
      await expect(page.getByText(result.optimized, { exact: true })).toBeVisible();
      expect(await page.evaluate(() => scrollY)).toBeLessThanOrEqual(10);
      await expect(page.locator('#tabpanel-output')).not.toBeInViewport();
      await expect(page.locator('#root > div > [role=status]').filter({ hasText: 'Prompt optimized!' }))
        .toBeInViewport();
    });
  });
}

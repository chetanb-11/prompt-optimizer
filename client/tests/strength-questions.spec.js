import { expect, test } from '@playwright/test';

const done = {
  original: 'make a quiz', optimized: 'Final quiz prompt', explanation: '- Added: scoring',
  mode: 'clarity', strength: 'strong', review: 'improved',
};
const questions = [
  { question: 'Who is it for?', why: 'Sets the level of the questions', options: ['Kids', 'College students'] },
  { question: 'What matters most?', options: ['Speed', 'Looks'] },
];
const sse = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

async function setup(page, { ask, optimize } = {}) {
  const sent = [];
  await page.route('**/api/health', route => route.fulfill({ json: { status: 'ok' } }));
  await page.route('https://fonts.**', route => route.abort());
  await page.route('**/api/optimize**', async route => {
    sent.push({ path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() });
    if (route.request().url().endsWith('/questions')) {
      return ask ? ask(route) : route.fulfill({ json: { questions } });
    }
    return optimize ? optimize(route, sent) : route.fulfill({ contentType: 'text/event-stream', body: sse('done', done) });
  });
  await page.goto('/');
  return sent;
}

const pressed = (page, id) => expect(page.locator(`#strength-${id}`)).toHaveAttribute('aria-pressed', 'true');

for (const [width, height] of [[360, 640], [1280, 900]]) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height } });

    test('strength has the right defaults, is remembered per mode and survives Reset and refresh', async ({ page }) => {
      const sent = await setup(page);
      await pressed(page, 'strong');
      await page.locator('#mode-concise').tap();
      await pressed(page, 'light');
      await page.locator('#strength-max').tap();
      await page.locator('#mode-clarity').tap();
      await pressed(page, 'strong');
      await page.locator('#prompt-input').fill('make a quiz');
      await page.locator('#optimize-btn').tap();
      await expect(page.locator('#review-note')).toHaveText('Reviewed once and improved.');
      expect(sent).toHaveLength(1);
      expect(sent[0].body).toMatchObject({ strength: 'strong', mode: 'clarity' });
      expect(sent[0].body.answers).toBeUndefined();
      await page.locator('#reset-btn').tap();
      await page.reload();
      await page.locator('#mode-concise').tap();
      await pressed(page, 'max');
      await expect(page.locator('#allow-questions')).toHaveAttribute('aria-checked', 'false');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });

    test('questions come first, take tapped and typed answers, and reach the optimizer', async ({ page }) => {
      const sent = await setup(page);
      await page.locator('#allow-questions').tap();
      await page.locator('#prompt-input').fill('make a quiz');
      await page.locator('#optimize-btn').tap();
      const card = page.locator('#questions-card');
      await expect(card).toBeInViewport();
      await expect(page.locator('#answer-questions')).toBeDisabled();
      await expect(card.getByText('Sets the level of the questions')).toBeVisible();
      await card.getByRole('button', { name: 'Speed' }).tap();
      // Typing text that starts like an option must not clear the box.
      const own = card.getByLabel('Your own answer: Who is it for?');
      await own.pressSequentially('Kids and parents');
      await expect(own).toHaveValue('Kids and parents');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.locator('#answer-questions').tap();
      await expect(page.getByText(done.optimized, { exact: true })).toBeVisible();
      await expect(card).toHaveCount(0);
      expect(sent.map(({ path }) => path)).toEqual(['/api/optimize/questions', '/api/optimize']);
      expect(sent[1].body.answers).toEqual([
        { question: 'Who is it for?', answer: 'Kids and parents' }, { question: 'What matters most?', answer: 'Speed' },
      ]);
      await page.locator('#reoptimize-btn').tap();
      await expect(page.locator('#reoptimize-btn')).toContainText('v3');
      expect(sent.map(({ path }) => path).slice(2)).toEqual(['/api/optimize/iterate']);
      expect(sent[2].body.answers).toBeUndefined();
    });
  });
}

test('Skip all, a clear prompt and a failed check all go straight on', async ({ page }) => {
  let reply = route => route.fulfill({ json: { questions } });
  const sent = await setup(page, { ask: route => reply(route) });
  await page.locator('#allow-questions').tap();
  await page.locator('#prompt-input').fill('make a quiz');
  await page.locator('#optimize-btn').tap();
  await page.locator('#skip-questions').tap();
  await expect(page.getByText(done.optimized, { exact: true })).toBeVisible();

  reply = route => route.fulfill({ json: { questions: [] } });
  await page.locator('#optimize-btn').tap();
  await expect.poll(() => sent.length).toBe(4);

  await expect(page.locator('#optimize-btn')).toBeEnabled();
  reply = route => route.fulfill({ status: 503, json: { message: 'busy' } });
  await page.locator('#optimize-btn').tap();
  await expect(page.getByText('Could not prepare questions, so I went ahead without them.')).toBeVisible();
  await expect.poll(() => sent.length).toBe(6);
  expect(sent.filter(({ path }) => path === '/api/optimize').every(({ body }) => !body.answers)).toBe(true);
});

test('the check can be skipped while it is still running', async ({ page }) => {
  const sent = await setup(page, { ask: () => {} });
  await page.locator('#allow-questions').tap();
  await page.locator('#prompt-input').fill('make a quiz');
  await page.locator('#optimize-btn').tap();
  await page.locator('#skip-asking').tap();
  await expect(page.getByText(done.optimized, { exact: true })).toBeVisible();
  expect(sent).toHaveLength(2);
  await expect(page.getByText('Could not prepare questions')).toHaveCount(0);
});

test('editing the prompt discards old questions, and Retry keeps the answers', async ({ page }) => {
  let fail = true;
  const sent = await setup(page, {
    optimize: route => route.fulfill({
      contentType: 'text/event-stream',
      body: fail ? sse('error', { message: 'Try again', code: 'X', status: 500 }) : sse('done', done),
    }),
  });
  await page.locator('#allow-questions').tap();
  await page.locator('#prompt-input').fill('make a quiz');
  await page.locator('#optimize-btn').tap();
  await expect(page.locator('#questions-card')).toBeVisible();
  await page.locator('#prompt-input').fill('make a quiz app');
  await expect(page.locator('#questions-card')).toHaveCount(0);
  await page.locator('#optimize-btn').tap();
  await page.locator('#questions-card').getByRole('button', { name: 'Kids' }).tap();
  await page.locator('#answer-questions').tap();
  await expect(page.getByRole('alert')).toContainText('Try again');
  fail = false;
  await page.getByRole('button', { name: 'Retry' }).tap();
  await expect(page.getByText(done.optimized, { exact: true })).toBeVisible();
  expect(sent.at(-1).body.answers).toEqual([{ question: 'Who is it for?', answer: 'Kids' }]);
  expect(sent.filter(({ path }) => path.endsWith('/questions'))).toHaveLength(2);
});

test('the first version stays readable while it is reviewed', async ({ page }) => {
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
  await setup(page);
  await page.locator('#prompt-input').fill('make a quiz');
  await page.locator('#optimize-btn').tap();
  await page.evaluate(() => window.sendFrame('chunk', { text: 'First version text' }));
  await page.evaluate(() => window.sendFrame('review', {}));
  await expect(page.getByText('First version ready. Reviewing it once...')).toBeVisible();
  await expect(page.getByText('First version text')).toBeVisible();
  await expect(page.locator('#optimize-btn')).toContainText('Reviewing...');
  await page.evaluate(data => window.sendFrame('done', data), { ...done, review: 'kept' });
  await expect(page.locator('#review-note')).toContainText('The first version was better');
  await expect(page.getByText('First version text')).toHaveCount(0);
});

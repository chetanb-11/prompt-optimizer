import { expect, test } from '@playwright/test';

/**
 * Build a minimal valid PDF 1.4 buffer containing multiple pages of ASCII text.
 * Uses exact byte offsets for xref so pdfjs-dist parses it reliably without fixtures.
 */
function buildPdfBuffer(lineCount = 260, lineText = 'Sample prompt optimization context line for truncation test.') {
  const linesPerPage = 52;
  const pages = [];
  for (let i = 0; i < lineCount; i += linesPerPage) {
    pages.push(
      Array.from({ length: Math.min(linesPerPage, lineCount - i) }, () => lineText)
    );
  }

  const objects = [];
  const addObject = (body) => {
    objects.push(body);
    return objects.length; // 1-indexed PDF object ID
  };

  const catalogId = addObject(''); // placeholder 1
  const pagesId = addObject('');   // placeholder 2
  const fontId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  const pageIds = pages.map((pageLines) => {
    const escapedLines = pageLines.map((line) => line.replace(/[()\\]/g, '\\$&'));
    const streamBody = [
      'BT',
      '/F1 10 Tf',
      '12 TL',
      '36 760 Td',
      ...escapedLines.map((line, idx) => (idx === 0 ? `(${line}) Tj` : `T* (${line}) Tj`)),
      'ET',
    ].join('\n');
    const contentId = addObject(
      `<< /Length ${Buffer.byteLength(streamBody, 'utf8')} >>\nstream\n${streamBody}\nendstream`
    );
    return addObject(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] ` +
      `/Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
  });

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  const chunks = ['%PDF-1.4\n'];
  const offsets = [0];
  let bytePos = Buffer.byteLength(chunks[0], 'utf8');

  objects.forEach((body, idx) => {
    offsets.push(bytePos);
    const entry = `${idx + 1} 0 obj\n${body}\nendobj\n`;
    chunks.push(entry);
    bytePos += Buffer.byteLength(entry, 'utf8');
  });

  const xrefOffset = bytePos;
  const xrefLines = [
    `xref\n0 ${objects.length + 1}\n`,
    '0000000000 65535 f \n',
    ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`),
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  ];
  chunks.push(...xrefLines);

  return Buffer.from(chunks.join(''), 'utf8');
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/health', (route) => route.fulfill({ json: { status: 'ok' } }));
  await page.route('**/healthz', (route) => route.fulfill({ status: 200, body: 'ok' }));
});

test('prompt truncation shows removed count, fits 390px, and clears on edit or clear', async ({ page }) => {
  await page.goto('/');
  const input = page.locator('#prompt-input');

  await input.fill('a'.repeat(12500));
  await expect(input).toHaveValue('a'.repeat(12000));

  const warning = page.getByRole('alert').filter({ hasText: /500 characters were removed/i });
  await expect(warning).toBeVisible();
  await expect(input).toHaveAttribute('aria-describedby', 'prompt-truncation-warning');

  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflows).toBe(false);

  // Editing the prompt clears the warning.
  await input.fill('a'.repeat(11999));
  await expect(warning).toHaveCount(0);

  // Truncating again then clicking Clear also removes the warning.
  await input.fill('b'.repeat(12001));
  await expect(page.getByRole('alert').filter({ hasText: /1 character was removed/i })).toBeVisible();
  await page.getByTitle('Clear prompt').click();
  await expect(input).toHaveValue('');
  await expect(page.locator('#prompt-truncation-warning')).toHaveCount(0);
});

test('uploaded text file and PDF show truncation warnings and clear on edit', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Context', exact: true }).click();
  const context = page.locator('#context-input');
  const upload = page.locator('input[type=file]');

  // Text file of exactly 48,300 characters.
  await upload.setInputFiles({
    name: 'long-notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('x'.repeat(48300), 'utf8'),
  });

  const textWarning = page.getByRole('alert').filter({
    hasText: 'Used the first 12,000 of 48,300 characters.',
  });
  await expect(textWarning).toBeVisible();
  await expect(context).toHaveAttribute('aria-describedby', 'context-truncation-warning');
  await expect.poll(() => context.inputValue().then((v) => v.length)).toBe(12000);

  const overflowsAfterTxt = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflowsAfterTxt).toBe(false);

  // Editing context clears the warning.
  await context.fill('Short edited context');
  await expect(textWarning).toHaveCount(0);

  // Valid PDF with >12,000 characters triggers dynamic import and truncation warning.
  const pdfBuffer = buildPdfBuffer(260);
  await upload.setInputFiles({
    name: 'long-document.pdf',
    mimeType: 'application/pdf',
    buffer: pdfBuffer,
  });

  const pdfWarning = page.locator('#context-truncation-warning');
  await expect(pdfWarning).toBeVisible();
  await expect(pdfWarning).toHaveAttribute('role', 'alert');
  await expect(pdfWarning).toContainText(/Used the first 12,000 of [\d,]+ characters\./);
  await expect.poll(() => context.inputValue().then((v) => v.length)).toBe(12000);

  // Clearing context removes the warning.
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(context).toHaveValue('');
  await expect(pdfWarning).toHaveCount(0);
});

test('What Changed keeps line breaks and lists readable as plain text only', async ({ page }) => {
  const explanation = [
    'Summary line one',
    'Summary line two',
    '',
    '- Added clear role',
    '- Defined output format',
    '',
    '1. First check',
    '2. Second check',
    '',
    '<b>literal</b> <img src=x onerror="window.__xss=true">',
  ].join('\n');

  await page.route('**/api/optimize', async (route) => {
    const payload = {
      original: 'Draft prompt',
      mode: 'clarity',
      preset: null,
      optimized: 'Improved prompt text',
      explanation,
      tokenCount: { original: 2, optimized: 3 },
      estimatedCost: { inputCost: '$0.000001', outputCost: '$0.000008', totalCost: '$0.000009' },
    };
    await route.fulfill({
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
      body: `event: done\ndata: ${JSON.stringify(payload)}\n\n`,
    });
  });

  await page.goto('/');
  await page.locator('#prompt-input').fill('Draft prompt');
  await page.locator('#optimize-btn').click();

  const card = page.locator('div.glass-card').filter({ has: page.getByRole('heading', { name: 'What Changed' }) });
  await expect(card).toBeVisible();

  await expect(card.locator('p').first()).toHaveText('Summary line one\nSummary line two');
  await expect(card.locator('ul li')).toHaveText(['Added clear role', 'Defined output format']);
  await expect(card.locator('ol li')).toHaveText(['First check', 'Second check']);
  await expect(card).toContainText('<b>literal</b> <img src=x onerror="window.__xss=true">');
  await expect(card.locator('b, img')).toHaveCount(0);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();

  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflows).toBe(false);
});

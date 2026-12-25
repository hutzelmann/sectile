/* Sections files on the web page. */
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { asFile, card, covered, fixture, open, openOnly, status, test } from './web-helpers.js';

const TEXT = readFileSync(new URL('../fixtures/static/talk.sections.txt', import.meta.url), 'utf8');
const file = (text = TEXT, name = 'talk.sections.txt') => asFile(name, text, 'text/plain');
const pdf = (name: string) => ({ name, mimeType: 'application/pdf', buffer: readFileSync(fixture(name)) });

const headings = (page: Page) => page.evaluate(() => document.querySelector<Element & { model: { headings: unknown[] } | null }>('sectile-viewer')?.model?.headings.length ?? -1);

async function show(page: Page, name: string): Promise<void> {
  await card(page, name).click();
  await expect(page.locator('sectile-viewer [data-frame]').first()).toBeVisible();
}

test.describe('a sections file on the web page', () => {
  test.beforeEach(async ({ page }) => { await open(page); });

  test('gives each PDF it names its sections (scenario: Together)', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles([pdf('talk_part1.pdf'), pdf('talk_part2.pdf'), file()]);
    await expect(status(page)).toContainText('2 PDFs added. Sections for 2 PDFs added.');
    // The two are one lecture; each is also a card of its own.
    await expect(page.getByTestId('card')).toHaveCount(2);
    await expect(page.locator('#refused')).toBeHidden();
    await covered(page, 2);
    for (const name of ['talk_part1.pdf', 'talk_part2.pdf']) {
      await show(page, name);
      await expect.poll(() => headings(page)).toBeGreaterThan(1);
      await page.getByTestId('all-pdfs').click();
    }
  });

  test('is kept for a PDF that comes later, and reaches the one that is open', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles([file()]);
    await expect(status(page)).toContainText('those PDFs are not here yet');
    await page.getByTestId('picker').setInputFiles([pdf('talk_part1.pdf')]);
    await openOnly(page);
    await expect.poll(() => headings(page)).toBeGreaterThan(1);
    await page.getByTestId('toc-toggle').click();
    await expect(page.getByTestId('toc').locator('.toc-entry.rank-1')).toHaveCount(2);
  });

  test('leaves a PDF it does not name as it is (scenario: Another chapter)', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles([pdf('plain.pdf'), pdf('talk_part1.pdf'), file()]);
    await covered(page, 2);
    await show(page, 'plain.pdf');
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await expect(page.locator('sectile-viewer').getByTestId('note')).toBeHidden();
  });

  test('is not used for another number of pages, and that is said', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles([pdf('talk_part1.pdf'), file(TEXT.replace('pages: 12', 'pages: 11'))]);
    await openOnly(page);
    await expect(page.locator('sectile-viewer').getByTestId('note')).toContainText('These sections were made for 11 pages; this PDF has 12.');
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
  });

  test('brings back what was saved from the panel (scenario: Saved and added again)', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles([pdf('talk_part1.pdf')]);
    await openOnly(page);
    await page.getByTestId('toc-toggle').click();
    await page.getByTestId('sections-text').fill(TEXT);
    await page.getByTestId('sections-show').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('sections-save').click()]);
    const saved = readFileSync(await download.path(), 'utf8');
    await page.reload();
    await page.getByTestId('picker').setInputFiles([pdf('talk_part1.pdf'), file(saved, 'talk_part1.sections.txt')]);
    await openOnly(page);
    await expect.poll(() => headings(page)).toBeGreaterThan(1);
  });
});

test('copies one prompt for all PDFs of the list (scenario: Three PDFs)', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await page.getByTestId('picker').setInputFiles([pdf('talk_part1.pdf'), pdf('talk_part2.pdf'), pdf('plain.pdf')]);
  await covered(page, 3);
  await page.getByTestId('sections-prompt').click();
  await expect(status(page)).toHaveText('Prompt for 3 PDFs copied. It holds their file names and no text of the slides. ' +
    'Give it to your assistant, then paste its answer here, or save it as a text file and add that.');
  if (browserName === 'chromium') {
    const text = await page.evaluate(() => navigator.clipboard.readText());
    for (const lines of ['file: talk_part1.pdf\npages: 12', 'file: talk_part2.pdf\npages: 9', 'file: plain.pdf\npages: 5']) expect(text).toContain(lines);
  }
});

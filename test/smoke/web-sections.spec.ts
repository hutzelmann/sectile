/* Sections files on the web page. */
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { asFile, card, covered, fixture, open, openOnly, status, test } from './web-helpers.js';

const TEXT = readFileSync(new URL('../fixtures/static/talk.sections.txt', import.meta.url), 'utf8');
const file = (text = TEXT, name = 'talk.sections.txt') => asFile(name, text, 'text/plain');
const pdf = (name: string) => ({ name, mimeType: 'application/pdf', buffer: readFileSync(fixture(name)) });

const headings = (page: Page) => page.evaluate(() => document.querySelector<Element & { model: { headings: unknown[] } | null }>('sectile-viewer:not([hidden])')?.model?.headings.length ?? -1);

async function show(page: Page, name: string): Promise<void> {
  await card(page, name).click();
  await expect(page.locator('sectile-viewer:not([hidden]) [data-frame]').first()).toBeVisible();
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
    // That they went in is said: little else shows it.
    await expect(status(page)).toContainText('The sections kept for talk_part1.pdf are added to it.');
    await openOnly(page);
    await expect.poll(() => headings(page)).toBeGreaterThan(1);
    await page.getByTestId('toc-toggle').click();
    await expect(page.getByTestId('toc').locator('.toc-entry.rank-1')).toHaveCount(2);
  });

  test('says that its PDFs are not here yet until the note is closed: nothing else on the page remembers it', async ({ page }) => {
    await page.clock.install();
    await page.getByTestId('picker').setInputFiles([pdf('plain.pdf'), file()]);
    await expect(status(page)).toContainText('those PDFs are not here yet');
    await page.mouse.move(0, 0);
    await page.clock.fastForward(60000);
    await expect(status(page)).toContainText('those PDFs are not here yet');
    // Its cross closes it, and the focus goes to where the PDFs are added.
    await page.getByTestId('status-close').click();
    await expect(status(page)).toBeEmpty();
    await expect(page.getByTestId('add')).toBeFocused();
  });

  test('leaves a PDF it does not name as it is (scenario: Another chapter)', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles([pdf('plain.pdf'), pdf('talk_part1.pdf'), file()]);
    await covered(page, 2);
    await show(page, 'plain.pdf');
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await expect(page.locator('sectile-viewer:not([hidden])').getByTestId('note')).toBeHidden();
  });

  test('is not used for another number of pages, and that is said', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles([pdf('talk_part1.pdf'), file(TEXT.replace('pages: 12', 'pages: 11'))]);
    await openOnly(page);
    await expect(page.locator('sectile-viewer:not([hidden])').getByTestId('note')).toContainText('These sections were made for 11 pages; this PDF has 12.');
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
  });

  test('brings back what was saved with the one "Save" of the list; the dialog has no "Save as file" (scenario: Saved and added again)', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles([pdf('talk_part1.pdf')]);
    await openOnly(page);
    const viewer = page.locator('sectile-viewer:not([hidden])');
    await page.getByTestId('toc-toggle').click();
    await viewer.getByTestId('way-ai').click();
    await page.getByTestId('sections-text').fill(TEXT);
    await page.getByTestId('sections-show').click();
    // The dialog says where the sections are kept: the page saves them, not the viewer.
    await expect(page.getByTestId('sections-add')).toHaveCount(0);
    await viewer.getByTestId('edit-tool').click();
    await viewer.getByTestId('edit-ask').click();
    await viewer.getByTestId('edit-ai-sections').click();
    await expect(page.getByTestId('sections-kept')).toContainText('They are not in the PDF. “Save” in the list of your PDFs keeps them as a file.');
    await expect(page.getByTestId('sections-save')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.getByTestId('all-pdfs').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('save-all').click()]);
    const saved = readFileSync(await download.path(), 'utf8');
    await page.reload();
    await page.getByTestId('picker').setInputFiles([pdf('talk_part1.pdf'), file(saved, 'sectile.sections.txt')]);
    await openOnly(page);
    await expect.poll(() => headings(page)).toBeGreaterThan(1);
  });
});

import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { asFile, fixture, open, pick, status, test } from './web-helpers.js';

// Small things a visitor met on the web page.

const paste = (page: Page, text: string) => page.evaluate((words) => {
  const data = new DataTransfer();
  data.setData('text/plain', words);
  // Firefox empties the data of a `ClipboardEvent` made by a script: a plain event carries it.
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: data });
  document.body.dispatchEvent(event);
}, text);

test.describe('what a visitor met', () => {
  test.beforeEach(({ page }) => open(page));

  test('takes a pasted answer as a sections file', async ({ page }) => {
    await pick(page, 'flat-deck.pdf', 'plain.pdf');
    await expect(page.locator('[data-testid="card"] canvas')).toHaveCount(2);
    await paste(page, 'Some words that are no sections file.');
    await expect(status(page)).toHaveText('2 PDFs added.');
    await paste(page, readFileSync(new URL('../fixtures/static/flat-deck.sections.txt', import.meta.url), 'utf8'));
    await expect(status(page)).toContainText(/sections/i);
  });

  test('says which open PDF a file repeats', async ({ page }) => {
    await pick(page, 'talk_part1.pdf', 'plain.pdf');
    await page.getByTestId('picker').setInputFiles([asFile('copy.pdf', readFileSync(fixture('plain.pdf')))]);
    await expect(status(page)).toContainText('copy.pdf (already open as plain.pdf)');
  });

  test('shows the list from its top after files were added', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 360 });
    await pick(page, 'Exam-2025-Winter.pdf', 'Exam-2026-Summer.pdf',
      'Offshore-Sailings-1-Networks.pdf', 'Offshore-Sailings-2-Storage.pdf');
    await expect(page.locator('[data-testid="card"] canvas')).toHaveCount(4);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});

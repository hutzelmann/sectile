import { expect, type Page } from '@playwright/test';
import { card, cards, open, pick, removeCard, status, test } from './web-helpers.js';

// Adding and removing while first pages are still being read.

/** Holds PDF.js's worker back, so that no first page is read until the returned call. */
async function holdWorker(page: Page): Promise<() => void> {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.context().route('**/pdf.worker.js', async (route) => {
    await gate;
    await route.continue();
  });
  return release;
}

/**
 * With the worker held back, what was removed gives up its address before the worker asks for
 * it, which the browser logs. No reader's worker is that late.
 */
const forgive = (errors: string[]) => errors.splice(0, errors.length, ...errors.filter((text) => !text.includes('ERR_FILE_NOT_FOUND')));

test.describe('removing while a first page is being read', () => {
  test('leaves adding as it was after one PDF is removed', async ({ page, errors }) => {
    await open(page);
    const release = await holdWorker(page);
    await pick(page, 'talk_part1.pdf', 'plain.pdf');
    await expect(cards(page)).toHaveCount(2);
    await removeCard(page, 'plain.pdf');
    await expect(cards(page)).toHaveCount(1);
    await pick(page, 'article.pdf');
    await expect(card(page, 'article.pdf')).toBeVisible();
    // The list shows what came: no note repeats it, and the removal can still be taken back.
    await expect(status(page)).toHaveText(/^Removed plain\.pdf\.Undo/);
    release();
    await expect(page.locator('[data-testid="card"] canvas')).toHaveCount(2);
    forgive(errors);
  });

  test('leaves adding as it was after all are removed', async ({ page, errors }) => {
    await open(page);
    const release = await holdWorker(page);
    await pick(page, 'talk_part1.pdf', 'plain.pdf');
    await expect(cards(page)).toHaveCount(2);
    await page.getByTestId('remove-all').click();
    await pick(page, 'talk_part1.pdf', 'plain.pdf');
    await expect(cards(page)).toHaveCount(2);
    release();
    await expect(page.locator('[data-testid="card"] canvas')).toHaveCount(2);
    forgive(errors);
  });
});

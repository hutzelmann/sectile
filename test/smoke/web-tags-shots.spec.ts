/* Pictures of tagging to look at: written only where SHOT_DIR is set. */
import { expect, type Page } from '@playwright/test';
import { card, covered, open, pick, test } from './web-helpers.js';

const SHOT = process.env.SHOT_DIR;
/** The viewer shown: the page may keep others beside it, hidden, with the same controls. */
const shown = (page: Page) => page.locator('sectile-viewer:not([hidden])');
const thumbs = (page: Page) => shown(page).locator('.thumb');

async function tagged(page: Page): Promise<void> {
  await open(page);
  await pick(page, 'tags.pdf');
  await covered(page, 1);
  await card(page, 'tags.pdf').click();
  await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model?.tags.length)).toBe(5);
  await page.evaluate(() => { document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.selection = '0:02-0:04'; });
  await shown(page).getByTestId('tags-toggle').click();
  await shown(page).getByTestId('tags-hand').click();
  await shown(page).getByTestId('tag-typed').fill('Recap');
  await page.keyboard.press('Enter');
  await expect(shown(page).getByTestId('edit-said')).toContainText('Recap');
}

for (const [name, width, scheme] of [['1280', 1280, 'light'], ['1280-dark', 1280, 'dark'], ['390', 390, 'light']] as const) {
  test.describe(`pictures ${name}`, () => {
    test.skip(!SHOT, 'pictures are taken on request');
    test.use({ viewport: { width, height: 800 }, colorScheme: scheme, hasTouch: width < 500 });

    test(`the field, the panel and the dialog at ${name}`, async ({ page }) => {
      await tagged(page);
      await page.screenshot({ path: `${SHOT}/field-${name}.png` });
      await shown(page).getByTestId('tag-more').click();
      await page.screenshot({ path: `${SHOT}/more-${name}.png` });
      await shown(page).getByTestId('edit-ask').click();
      await shown(page).getByTestId('edit-ai-tags').click();
      await shown(page).getByTestId('tag-wanted').fill('example, exercise');
      await shown(page).getByTestId('tag-answer').fill('sectile: 1\nfile: tags.pdf\npages: 90\ntag example: 3, 9-11\ntag exercise: 20-22\n');
      await page.screenshot({ path: `${SHOT}/ask-${name}.png` });
      await page.keyboard.press('Escape');
      await shown(page).getByTestId('edit-done').click();
      await shown(page).getByTestId('tags-toggle').click();
      await expect(shown(page).getByTestId('tags-add')).toBeVisible();
      await page.screenshot({ path: `${SHOT}/panel-${name}.png` });
      await page.getByTestId('all-pdfs').click();
      await pick(page, 'plain.pdf');
      await covered(page, 2);
      await card(page, 'plain.pdf').click();
      await expect(thumbs(page)).toHaveCount(5);
      await shown(page).getByTestId('tags-toggle').click();
      await page.screenshot({ path: `${SHOT}/empty-${name}.png` });
    });
  });
}

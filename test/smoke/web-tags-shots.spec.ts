/* Pictures of tagging to look at: written only where SHOT_DIR is set. */
import { expect, type Page } from '@playwright/test';
import { card, covered, open, pick, test } from './web-helpers.js';

const SHOT = process.env.SHOT_DIR;
const thumbs = (page: Page) => page.locator('sectile-viewer .thumb');

async function tagged(page: Page): Promise<void> {
  await open(page);
  await pick(page, 'tags.pdf');
  await covered(page, 1);
  await card(page, 'tags.pdf').click();
  await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer')?.model?.tags.length)).toBe(5);
  await page.evaluate(() => { document.querySelector('sectile-viewer')!.selection = '0:02-0:04'; });
  await page.getByTestId('tags-toggle').click();
  await page.getByTestId('tags-edit').click();
  await page.getByTestId('tag-typed').fill('Recap');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('edit-said')).toContainText('Recap');
}

for (const [name, width, scheme] of [['1280', 1280, 'light'], ['1280-dark', 1280, 'dark'], ['390', 390, 'light']] as const) {
  test.describe(`pictures ${name}`, () => {
    test.skip(!SHOT, 'pictures are taken on request');
    test.use({ viewport: { width, height: 800 }, colorScheme: scheme, hasTouch: width < 500 });

    test(`the field, the panel and the dialog at ${name}`, async ({ page }) => {
      await tagged(page);
      await page.screenshot({ path: `${SHOT}/field-${name}.png` });
      await page.getByTestId('tag-more').click();
      await page.screenshot({ path: `${SHOT}/more-${name}.png` });
      await page.getByTestId('tag-ask-open').click();
      await page.getByTestId('tag-wanted').fill('example, exercise');
      await page.getByTestId('tag-answer').fill('sectile: 1\nfile: tags.pdf\npages: 90\ntag example: 3, 9-11\ntag exercise: 20-22\n');
      await page.screenshot({ path: `${SHOT}/ask-${name}.png` });
      await page.keyboard.press('Escape');
      await page.getByTestId('edit-done').click();
      await page.getByTestId('tags-toggle').click();
      await expect(page.getByTestId('tags-edit')).toBeVisible();
      await page.screenshot({ path: `${SHOT}/panel-${name}.png` });
      await page.getByTestId('all-pdfs').click();
      await pick(page, 'plain.pdf');
      await covered(page, 2);
      await card(page, 'plain.pdf').click();
      await expect(thumbs(page)).toHaveCount(5);
      await page.getByTestId('tags-toggle').click();
      await page.screenshot({ path: `${SHOT}/empty-${name}.png` });
    });
  });
}

/* The one choice in the panel of the search: what becomes of the pages that do not match. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseUnmatched, lightboxLabel, openDeck, textRead, tile } from './viewer-helpers.js';

const search = (page: Page): Locator => page.getByTestId('search');
const status = (page: Page): Locator => page.getByTestId('search-status');
const choices = (page: Page): Locator => page.getByRole('group', { name: 'Pages that do not match' }).getByRole('radio');
const choice = (page: Page, value: 'hide' | 'headings' | 'grey'): Locator => page.getByTestId(`unmatched-${value}`);
const kept = (page: Page): Promise<string | null> => page.evaluate(() => window.localStorage.getItem('sectile.unmatched'));
const full = (page: Page): Promise<boolean> => page.locator('sectile-lightbox .stage').evaluate((element) => element.matches(':fullscreen'));
/** Two PDFs as one overview. */
const TWO = 'lecture.html?pdf=Offshore-Sailings-1-Networks.pdf&pdf=Offshore-Sailings-2-Storage.pdf';

test.describe('pages that do not match', () => {
  for (const [name, path, query] of [['a PDF with sections', './', 'keelboat'], ['several PDFs as one overview', TWO, 'journals']] as const) {
    test(`each choice in ${name} (scenarios: Filtering, Headings stay, Greyed instead of hidden)`, async ({ page }) => {
      await openDeck(page, path);
      await textRead(page);
      await search(page).fill(query);
      await expect(status(page)).toHaveText(/^[1-9]\d* of \d+$/);
      const found = await status(page).textContent();
      await expect(page.locator('.ghost')).toHaveCount(0);
      await expect(page.locator('.tile.dim')).toHaveCount(0);

      await page.getByTestId('search-options').click();
      await expect(choices(page)).toHaveCount(3);
      await expect(choice(page, 'hide')).toBeChecked();
      // By their words, and none disabled.
      for (const [words, value] of [['Hidden', 'hide'], ['Hidden, headings stay', 'headings'], ['Greyed, in their places', 'grey']] as const) {
        await expect(page.getByRole('radio', { name: words, exact: true })).toHaveAttribute('data-testid', `unmatched-${value}`);
        await expect(choice(page, value)).toBeEnabled();
      }

      await choice(page, 'headings').check();
      await expect(page.getByTestId('search-panel')).toBeVisible();
      await expect(page.locator('.tile.dim')).toHaveCount(0);
      await page.locator('.scroller').evaluate((element) => { element.scrollTop = 0; });
      await expect(page.locator('.ghost').first()).toBeVisible();

      await choice(page, 'grey').check();
      await expect(page.locator('.ghost')).toHaveCount(0);
      await expect(page.locator('.tile.dim').first()).toBeAttached();

      await choice(page, 'hide').check();
      await expect(page.locator('.tile.dim')).toHaveCount(0);
      await expect(page.locator('.ghost')).toHaveCount(0);
      await expect(status(page)).toHaveText(found!);
    });
  }

  test('is offered without "headings stay" where a PDF has none; that choice, remembered, acts as hidden there and is not forgotten (scenario: No headings)', async ({ page }) => {
    await openDeck(page);
    await chooseUnmatched(page, 'headings');
    await openDeck(page, './?file=plain.pdf');
    await search(page).fill('2');
    await expect(status(page)).toHaveText(/^\d+ of 5$/);
    await page.getByTestId('search-options').click();
    await expect(choices(page)).toHaveCount(2);
    await expect(choice(page, 'headings')).toHaveCount(0);
    await expect(choice(page, 'hide')).toBeChecked();
    await expect(page.locator('.tile.dim, .ghost')).toHaveCount(0);
    expect(await kept(page)).toBe('headings');
    // Chosen there, another is the reader's choice as anywhere.
    await choice(page, 'grey').check();
    await expect(page.locator('.tile.dim').first()).toBeVisible();
    await choice(page, 'hide').check();
    expect(await kept(page)).toBe('hide');
    await page.evaluate(() => window.localStorage.setItem('sectile.unmatched', 'headings'));
    await openDeck(page);
    await page.getByTestId('search-options').click();
    await expect(choice(page, 'headings')).toBeChecked();
  });

  test('is made with the keys, with nothing typed yet, and holds for the search that follows (scenario: By keyboard)', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('search-options').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('search-panel')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(choice(page, 'hide')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(choice(page, 'headings')).toBeChecked();
    await page.keyboard.press('ArrowDown');
    await expect(choice(page, 'grey')).toBeChecked();
    await expect(choice(page, 'grey')).toBeFocused();
    await expect(page.getByTestId('search-panel')).toBeVisible();
    await expect(page.locator('.tile.dim')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('search-options')).toBeFocused();
    await search(page).fill('anchor');
    await expect(tile(page, '0:05')).toHaveClass(/\bdim\b/);
  });

  test('with headings kept and nothing found, the search box says so aloud, as the grid cannot (scenario: Nothing found, headings stay)', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await chooseUnmatched(page, 'headings');
    await search(page).fill('zzzzqqqq');
    await expect(status(page)).toHaveText('0 of 54');
    await expect(page.getByTestId('search-said')).toHaveText('No page matches “zzzzqqqq”.');
    await expect(page.getByTestId('empty')).toHaveCount(0);
  });

  for (const value of ['hide', 'grey'] as const) {
    test(`a page found, opened by a double click, presents the pages found, with "${value}" (scenario: Presenting from a page)`, async ({ page }) => {
      await openDeck(page);
      await textRead(page);
      await chooseUnmatched(page, value);
      await search(page).fill('anchor');
      await expect(status(page)).toHaveText('7 of 54');
      await tile(page, '0:08').locator('.thumb').dblclick();
      await page.keyboard.press('f');
      await expect.poll(() => full(page)).toBe(true);
      await expect(lightboxLabel(page)).toHaveText('0:08');
      await page.keyboard.press('Shift+ArrowRight');
      await expect(lightboxLabel(page)).toHaveText('1:02');
      await page.keyboard.press('Shift+ArrowLeft');
      await page.keyboard.press('Shift+ArrowLeft');
      await expect(lightboxLabel(page)).toHaveText('0:03');
    });
  }

  test('a greyed page, opened by a double click, is what is presented, and stepping leads on to the pages found (scenario: Presenting from a greyed page)', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await chooseUnmatched(page, 'grey');
    await search(page).fill('anchor');
    await tile(page, '0:05').locator('.thumb').dblclick();
    await expect(page.getByTestId('lightbox-among')).toHaveText('not among the 7 found');
    await page.keyboard.press('f');
    await expect.poll(() => full(page)).toBe(true);
    await expect(lightboxLabel(page)).toHaveText('0:05');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('0:08');
  });
});

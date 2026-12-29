/* The title of the tab on the web page: the list, an overview and the page shown enlarged. */
import { expect } from '@playwright/test';
import { card, covered, group, open, pick, test } from './web-helpers.js';

const OS = [1, 2, 3, 4].map((n) => `Offshore-Sailings-${n}-${['Networks', 'Storage', 'Passages', 'Backups'][n - 1]}.pdf`);

test.beforeEach(async ({ page }) => {
  await open(page);
});

test('the empty page is plain, the list says what there is', async ({ page }) => {
  await expect(page).toHaveTitle('sectile');
  await pick(page, 'plain.pdf', 'thesis.pdf');
  await expect(page).toHaveTitle('2 PDFs - sectile');
  await covered(page, 2);
  // One group of all PDFs: its name.
  await page.getByTestId('remove-all').click();
  await expect(page).toHaveTitle('sectile');
  await pick(page, ...OS);
  await covered(page, 4);
  await expect(page).toHaveTitle('4 PDFs - sectile');
  await group(page);
  await expect(page).toHaveTitle('Offshore Sailings - sectile');
  // A group and other PDFs: how many of each.
  await pick(page, 'plain.pdf');
  await expect(page).toHaveTitle('1 group, 5 PDFs - sectile');
  // What the visitor calls the group is what the tab is called, once it is the whole list again.
  await page.getByTestId('lecture-rename').click();
  await page.getByTestId('lecture-name').fill('A name that is so long that no tab could ever show all of its many words');
  await page.keyboard.press('Enter');
  await card(page, 'plain.pdf').locator('..').getByTestId('move').click();
  await page.getByTestId('remove').click();
  await expect(page).toHaveTitle('A name that is so long that no tab could ever… - sectile');
});

test('an overview is called by what is open and how large it is; the address names nothing', async ({ page }) => {
  await pick(page, ...OS);
  await covered(page, 4);
  await group(page);
  await page.getByTestId('lecture-open').click();
  await expect(page).toHaveTitle('Offshore Sailings - 4 PDFs - sectile');
  await page.goBack();
  await expect(page).toHaveTitle('Offshore Sailings - sectile');
  await card(page, OS[0]).click();
  await expect(page).toHaveTitle('Networks - 16 pages - sectile');
  expect(new URL(page.url()).search + new URL(page.url()).hash).toBe('');
  expect(JSON.stringify(await page.evaluate(() => history.state))).not.toMatch(/Networks|Offshore/);
  // Scrolling does not change it.
  await page.mouse.wheel(0, 2000);
  await expect(page).toHaveTitle('Networks - 16 pages - sectile');
});

test('a page shown enlarged is the title, with its number as on its card, and the overview again once closed', async ({ page }) => {
  await pick(page, ...OS, 'plain.pdf');
  await covered(page, 5);
  await group(page);
  await card(page, OS[0]).click();
  await expect(page).toHaveTitle('Networks - 16 pages - sectile');
  const shown = () => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.current);
  await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.model !== null)).toBe(true);
  await page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.open('3', 0));
  await expect.poll(shown).not.toBeNull();
  // The title of a page may be read from it a moment after it is shown.
  const named = async () => {
    const now = (await shown())!;
    return [await page.title(), `${now.number} ${now.title ?? now.readTitle} - Networks - sectile`];
  };
  await expect.poll(async () => { const [is, should] = await named(); return is === should && !should.includes('null'); }).toBe(true);
  const first = (await shown())!;
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await shown())?.frameIndex).toBe(first.frameIndex + 1);
  await expect.poll(async () => { const [is, should] = await named(); return is === should && !should.includes('null'); }).toBe(true);
  expect(await page.title()).not.toBe(`${first.number} ${first.title ?? first.readTitle} - Networks - sectile`);
  await page.keyboard.press('Escape');
  await expect(page).toHaveTitle('Networks - 16 pages - sectile');
  // A page without a title is called by its number.
  await page.getByTestId('all-pdfs').click();
  await card(page, 'plain.pdf').click();
  await expect(page).toHaveTitle('plain - 5 pages - sectile');
});

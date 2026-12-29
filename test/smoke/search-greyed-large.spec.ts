/* Greyed pages in a large overview of several PDFs, where the pages found lie far apart. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { dialog, lightboxLabel, openDeck, textRead } from './viewer-helpers.js';

/** Five PDFs, 104 pages; "anchor" finds 7, all in the last PDF, behind 50 pages of the others. */
const FIVE = `lecture.html?${['Offshore-Sailings-1-Networks', 'Offshore-Sailings-2-Storage', 'Offshore-Sailings-3-Passages', 'Offshore-Sailings-4-Backups', 'deck'].map((name) => `pdf=${name}.pdf`).join('&')}`;
const search = (page: Page): Locator => page.getByTestId('search');
const status = (page: Page): Locator => page.getByTestId('search-status');
const scroller = (page: Page): Locator => page.locator('.scroller');
const scrollTop = (page: Page): Promise<number> => scroller(page).evaluate((element) => element.scrollTop);
const full = (page: Page): Promise<boolean> => page.locator('sectile-lightbox .stage').evaluate((element) => element.matches(':fullscreen'));
/** A page by its place among all, from 0: the labels repeat from PDF to PDF. */
const at = (page: Page, frame: number): Locator => page.locator(`.tile[data-frame="${frame}"]`);
const top = async (target: Locator): Promise<number> => Math.round((await target.boundingBox())!.y);
const prev = (page: Page): Locator => page.locator('sectile-lightbox .nav.prev');
const next = (page: Page): Locator => page.locator('sectile-lightbox .nav.next');

async function openFive(page: Page, query = ''): Promise<void> {
  await openDeck(page, FIVE);
  await textRead(page);
  if (query === '') return;
  await search(page).fill(query);
  await expect(status(page)).toHaveText(/^\d+( of |\/)104$/);
}
/** Scrolls from the head of the overview until a page is in the middle of the view, as a reader does. */
async function scrollTo(page: Page, frame: number): Promise<void> {
  // The grid draws what is near the view only, and may still settle after the large view closed: tried again then.
  await expect(async () => {
    await scroller(page).evaluate((element) => { element.scrollTop = 0; });
    for (let i = 0; i < 80 && (await at(page, frame).count()) === 0; i++) {
      await scroller(page).evaluate((element) => { element.scrollTop += element.clientHeight * 0.5; });
      await page.waitForTimeout(60);
    }
    const box = (await at(page, frame).boundingBox({ timeout: 2000 }))!;
    const view = (await scroller(page).boundingBox())!;
    const by = Math.round(box.y + box.height / 2 - (view.y + view.height / 2));
    await scroller(page).evaluate((element, distance) => { element.scrollTop += distance; }, by);
    await expect(at(page, frame)).toBeInViewport({ timeout: 2000 });
  }).toPass();
}

for (const [name, size] of [['wide', { width: 1280, height: 800 }], ['at 390', { width: 390, height: 844 }]] as const) {
  test.describe(`several PDFs, pages found far apart, ${name}`, () => {
    test.use({ viewport: size });
    // Several presentations in a row, each after scrolling through 104 pages: in Firefox beside seven other workers one such test took 34 s.
    test.describe.configure({ timeout: 90000 });

    test('the switch keeps the first page found in view where it stood, to "Greyed" and back (scenarios: To greyed among several PDFs, Back to hidden)', async ({ page }) => {
      await openFive(page, 'anchor');
      await expect(status(page)).toHaveText(/^7/);
      // Hidden, the first page found stands near the top: page `0:03` of the fifth PDF.
      await expect(at(page, 54)).toBeInViewport();
      const before = await top(at(page, 54));
      await page.getByTestId('others-grey').click();
      await expect(at(page, 53)).toHaveClass(/\bdim\b/);
      // Fifty greyed pages came before it: it is still in view, where it stood.
      await expect(at(page, 54)).toBeInViewport();
      // Near it: the toolbar may gain the line of the place once the view is scrolled.
      expect(Math.abs(await top(at(page, 54)) - before)).toBeLessThanOrEqual(24);
      expect(await scrollTop(page)).toBeGreaterThan(1000);
      // Further on, at a page found far behind; back to "Hidden" it stays in view too.
      await scrollTo(page, 88);
      const later = await top(at(page, 88));
      await page.getByTestId('others-hide').click();
      await expect(at(page, 87)).toHaveCount(0);
      await expect(at(page, 88)).toBeInViewport();
      // Hidden, the pages before it are fewer than a view: it stands as near as the top allows.
      expect(await top(at(page, 88))).toBeLessThanOrEqual(later + 40);
      // And to "Greyed" once more: the first page found that is in view is the one that stays.
      const first = await page.locator('.tile').evaluateAll((tiles, edge) => Number(tiles.find((tile) => tile.getBoundingClientRect().bottom > edge)!.getAttribute('data-frame')), (await scroller(page).boundingBox())!.y);
      await page.getByTestId('others-grey').click();
      await expect(at(page, first - 1)).toHaveClass(/\bdim\b/);
      await expect(at(page, first)).toBeInViewport();
    });

    test('from greyed pages only, the switch to "Hidden" goes to the next page found, and none in view is not a reason to stay (scenario: No page found in view)', async ({ page }) => {
      await openFive(page, 'anchor');
      await page.getByTestId('others-grey').click();
      await scroller(page).evaluate((element) => { element.scrollTop = 0; });
      await expect(at(page, 0)).toBeInViewport();
      await page.getByTestId('others-hide').click();
      await expect(at(page, 54)).toBeInViewport();
      // And from the head of the overview to "Greyed": the next page found comes into view.
      await page.getByTestId('others-grey').click();
      await expect(at(page, 54)).toBeInViewport();
    });

    test('a query typed among greyed pages brings the next page found into view, else the last before, and moves nothing where one is in view (scenarios: Typed among several PDFs, None after the place, One in view)', async ({ page }) => {
      await openFive(page, 'backups');
      await page.getByTestId('others-grey').click();
      await scroller(page).evaluate((element) => { element.scrollTop = 0; });
      // Nothing found in view at the head: the first page found comes, in the fifth PDF.
      await search(page).fill('anchor');
      await expect(status(page)).toHaveText(/^7/);
      await expect(at(page, 54)).toBeInViewport();
      // The only page found now lies before the place: it comes into view.
      await scrollTo(page, 99);
      await search(page).fill('restore');
      await expect(status(page)).toHaveText(/^1/);
      await expect(at(page, 45)).toBeInViewport();
      await expect(at(page, 45)).not.toHaveClass(/\bdim\b/);
      // A query that finds a page in view moves nothing.
      const stood = await scrollTop(page);
      await search(page).fill('backups');
      await expect(status(page)).toHaveText(/^10/);
      await expect(at(page, 44)).not.toHaveClass(/\bdim\b/);
      expect(await scrollTop(page)).toBe(stood);
    });

    test('"Present these" begins at the first page found, goes on where a talk stopped, and begins at a page selected (scenarios: From the first, On where it stopped, A page selected)', async ({ page }) => {
      await openFive(page, 'anchor');
      await page.getByTestId('others-grey').click();
      // Scrolled to the last pages found: the button still begins at the first.
      await scrollTo(page, 99);
      await page.getByTestId('results-present').click();
      await expect.poll(() => full(page)).toBe(true);
      await expect(lightboxLabel(page)).toHaveText('0:03');
      await page.keyboard.press('Shift+ArrowRight');
      await page.keyboard.press('Shift+ArrowRight');
      await expect(lightboxLabel(page)).toHaveText('1:02');
      await page.keyboard.press('Escape');
      await expect(dialog(page)).not.toHaveAttribute('open', '');
      // Stopped at `1:02`, and scrolled away: the talk goes on there.
      await scroller(page).evaluate((element) => { element.scrollTop = 0; });
      await page.getByTestId('results-present').click();
      await expect.poll(() => full(page)).toBe(true);
      await expect(lightboxLabel(page)).toHaveText('1:02');
      await page.keyboard.press('Escape');
      await expect(dialog(page)).not.toHaveAttribute('open', '');
      // One page found that is selected is where it begins.
      await scrollTo(page, 94);
      await at(page, 94).locator('.thumb').click();
      await expect(at(page, 94)).toHaveClass(/\bselected\b/);
      await page.getByTestId('results-present').click();
      await expect.poll(() => full(page)).toBe(true);
      await expect(lightboxLabel(page)).toHaveText('3:04');
    });

    test('"Present these" does not begin at a greyed page that is selected, and begins anew after a talk that ran to its end (scenarios: A greyed page selected, After the end)', async ({ page }) => {
      await openFive(page, 'anchor');
      await page.getByTestId('others-grey').click();
      // A greyed page selected, nothing presented yet: the button begins at the first page found.
      await scrollTo(page, 95);
      await at(page, 95).locator('.thumb').click();
      await expect(at(page, 95)).toHaveClass(/\bselected\b/);
      await page.getByTestId('results-present').click();
      await expect.poll(() => full(page)).toBe(true);
      await expect(lightboxLabel(page)).toHaveText('0:03');
      await page.keyboard.press('Shift+ArrowRight');
      await expect(lightboxLabel(page)).toHaveText('0:08');
      await page.keyboard.press('Escape');
      await expect(dialog(page)).not.toHaveAttribute('open', '');
      // The talk stopped at `0:08`; a greyed page is selected again: it goes on at `0:08`.
      await scrollTo(page, 95);
      await at(page, 95).locator('.thumb').click();
      await expect(at(page, 95)).toHaveClass(/\bselected\b/);
      await page.getByTestId('results-present').click();
      await expect.poll(() => full(page)).toBe(true);
      await expect(lightboxLabel(page)).toHaveText('0:08');
      // F on that greyed page still presents it: the detour stays possible.
      await page.keyboard.press('Escape');
      await expect(dialog(page)).not.toHaveAttribute('open', '');
      await scrollTo(page, 95);
      await at(page, 95).locator('.thumb').focus();
      await page.keyboard.press('f');
      await expect.poll(() => full(page)).toBe(true);
      await expect(lightboxLabel(page)).toHaveText('3:05');
      // On to the end of the talk, the last page found, and out: the button begins at the first again.
      for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowRight');
      await expect(lightboxLabel(page)).toHaveText('3:10');
      await page.keyboard.press('Escape');
      await expect(dialog(page)).not.toHaveAttribute('open', '');
      await page.getByTestId('results-present').click();
      await expect.poll(() => full(page)).toBe(true);
      await expect(lightboxLabel(page)).toHaveText('0:03');
    });
  });
}

test('the buttons of the large view name the PDF they lead into when it is another one (scenarios: Into another PDF, Within the PDF)', async ({ page }) => {
  await openFive(page, 'restore');
  await page.getByTestId('others-grey').click();
  // The only page found is page 6 of "Backups". From a greyed slide of the PDF after it:
  await scrollTo(page, 55);
  await at(page, 55).locator('.thumb').dblclick();
  await expect(lightboxLabel(page)).toHaveText('0:04');
  await expect(prev(page)).toHaveAccessibleName('Previous: Backups, page 6');
  await expect(prev(page)).toHaveAttribute('title', 'Previous: Backups, page 6');
  await expect(next(page)).toHaveAccessibleName('Next');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).not.toHaveAttribute('open', '');
  // From a greyed page of the same PDF only the number is said; from one of a PDF before, the name again.
  await scrollTo(page, 41);
  await at(page, 41).locator('.thumb').dblclick();
  await expect(next(page)).toHaveAccessibleName('Next: 6');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).not.toHaveAttribute('open', '');
  await scrollTo(page, 20);
  await at(page, 20).locator('.thumb').dblclick();
  await expect(next(page)).toHaveAccessibleName('Next: Backups, page 6');
  await expect(prev(page)).toHaveAccessibleName('Previous');
});

test('a query typed before the text of the pages is read goes to a page found once it is found (scenario: Found only later)', async ({ page }) => {
  await openDeck(page, FIVE);
  await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as { unmatched: string }).unmatched = 'grey'; });
  // "restore" stands in the text of one page of the fourth PDF, far below the head of the overview.
  await search(page).fill('restore');
  await expect(status(page)).toHaveText(/^1/);
  await expect(at(page, 45)).toBeInViewport();
  await expect(at(page, 45)).not.toHaveClass(/\bdim\b/);
});

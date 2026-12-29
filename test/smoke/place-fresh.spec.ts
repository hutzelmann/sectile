/* A viewer just made and given a place stands where that place was read, at every width, again and again. */
import { expect, type Page } from '@playwright/test';
import { card, covered, group, open, pick, test, viewer } from './web-helpers.js';
import { OS } from './keep-helpers.js';

interface Stand { top: number; place: unknown }

/** Where the grid of the viewer shown stands: its scroll position and the place it says. */
const stand = (page: Page): Promise<Stand> => viewer(page).evaluate((el: HTMLElement) => ({
  top: Math.round(el.shadowRoot!.querySelector('.scroller')!.scrollTop),
  place: (el as unknown as { place: unknown }).place,
}));

/**
 * Puts a viewer just made in the place of the one shown: the same PDFs, the same buttons of
 * the page in its toolbar, the place the old one says, and its selection where it has one.
 */
async function again(page: Page): Promise<void> {
  await viewer(page).evaluate((old: HTMLElement) => {
    const from = old as unknown as Record<string, unknown>;
    const fresh = document.createElement('sectile-viewer') as unknown as Record<string, unknown> & HTMLElement;
    for (const name of ['workerSrc', 'noDownload', 'hostSaves', 'hostSections', 'deckTitle', 'outline', 'pageTags', 'fileName', 'src', 'sources']) {
      if (from[name] !== null && from[name] !== undefined) fresh[name] = from[name];
    }
    fresh.place = from.place;
    const selection = from.selection as string;
    if (selection) fresh.addEventListener('loaded', () => { fresh.selection = selection; }, { once: true });
    fresh.append(...old.children);
    old.replaceWith(fresh);
  });
  await expect(viewer(page).locator('canvas.preview[data-ready]').first()).toBeVisible({ timeout: 20000 });
}

/** Reads where the grid stands, makes the viewer anew with that place and reads again: five times. */
async function fiveTimes(page: Page, top: number): Promise<void> {
  await viewer(page).evaluate((el: HTMLElement, top) => { el.shadowRoot!.querySelector('.scroller')!.scrollTop = top; }, top);
  await expect.poll(async () => (await stand(page)).top).toBe(top);
  const left = await stand(page);
  expect(left.place).not.toBeNull();
  for (let round = 1; round <= 5; round++) {
    await again(page);
    await expect.poll(() => stand(page), { message: `round ${round}` }).toEqual(left);
    // Nothing that comes late moves it: the toolbar has its lines, the place holds no longer.
    await page.waitForTimeout(900);
    expect(await stand(page), `round ${round}, settled`).toEqual(left);
  }
}

for (const width of [390, 600, 700, 900, 1280]) {
  test.describe(`${width} px wide`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('one PDF: a viewer made anew with the place stands where it was read, five times', async ({ page }) => {
      await open(page);
      await pick(page, 'sections.pdf');
      await covered(page, 1);
      await card(page, 'sections.pdf').click();
      await expect(viewer(page).locator('canvas.preview[data-ready]').first()).toBeVisible();
      await fiveTimes(page, 333);
    });

    test('an overview of four PDFs: the same, and with pages selected', async ({ page }) => {
      // Ten viewers of four PDFs, each left alone for 900 ms: 13 s alone, and 30 s is too short beside other tests.
      test.slow();
      await open(page);
      await pick(page, ...OS);
      await covered(page, 4);
      await group(page);
      await page.getByTestId('lecture-open').click();
      await expect(viewer(page).locator('canvas.preview[data-ready]').first()).toBeVisible({ timeout: 20000 });
      await fiveTimes(page, 777);
      // With pages selected the viewer shows its strip or its panel for them: the place is the same.
      await viewer(page).evaluate((el: HTMLElement) => { (el as unknown as { selection: string }).selection = '2/1-2/2'; });
      await expect.poll(() => viewer(page).evaluate((el: HTMLElement) => (el as unknown as { selection: string }).selection)).not.toBe('');
      await fiveTimes(page, 1234);
    });
  });
}

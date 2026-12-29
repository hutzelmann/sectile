/* Shared by the viewer tests. */
import { expect, type Locator, type Page } from '@playwright/test';

/** Opens the standalone page and waits until the grid shows previews. */
export async function openDeck(page: Page, path = './'): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('ready', (event) => {
      const { title, frames, pages } = (event as CustomEvent).detail;
      (window as unknown as Record<string, unknown>).__ready = { title, frames, pages };
    });
    document.addEventListener('filter', (event) => {
      const w = window as unknown as { __filters?: unknown[] };
      (w.__filters ??= []).push((event as CustomEvent).detail);
    });
  });
  await page.goto(path);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  // The headings follow the slides; wait until the whole structure is there.
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
}

/**
 * A browser in which the reader opened the selection panel before: it is closed until then.
 * A choice stored since (a test hides the panel) is left alone.
 */
export async function withSelectionPanel(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (window.localStorage.getItem('sectile.selection') === null) window.localStorage.setItem('sectile.selection', '1');
  });
}

/** Switches the map on or off as the reader does: in the settings, which are closed again. */
export async function switchMap(page: Page): Promise<void> {
  await page.getByTestId('settings-toggle').click();
  await page.getByTestId('set-map').click();
  await page.getByTestId('settings-toggle').click();
  await expect(page.getByTestId('settings')).toHaveCount(0);
}

export const tile = (page: Page, label: string): Locator => page.locator(`.tile[data-label="${label}"]`);

export const dialog = (page: Page): Locator => page.locator('sectile-lightbox dialog');

export const lightboxLabel = (page: Page): Locator => page.getByTestId('lightbox-label');

export const heading = (page: Page, name: string): Locator => page.getByRole('heading', { name, exact: true });

/**
 * Whether a presentation is on: the browser shows the full screen, and the viewer was told, which is an
 * event later. Null in between, where a key still goes to the large view (`Escape` would close it).
 */
export const full = (page: Page): Promise<boolean | null> => page.locator('sectile-lightbox').evaluate((element) => {
  const shown = !!element.shadowRoot!.querySelector('.stage:fullscreen');
  return (element as unknown as { presenting: boolean }).presenting === shown ? shown : null;
});

/** Waits until the slide text has been read for the search. */
export async function textRead(page: Page): Promise<void> {
  await expect(page.getByTestId('search-status')).toHaveText('');
}

/** Chooses, in the panel of the search, what becomes of the pages that do not match, and closes the panel again. */
export async function chooseUnmatched(within: Page | Locator, value: 'hide' | 'headings' | 'grey'): Promise<void> {
  await within.getByTestId('search-options').click();
  await within.getByTestId(`unmatched-${value}`).check();
  await within.getByTestId(`unmatched-${value}`).press('Escape');
}

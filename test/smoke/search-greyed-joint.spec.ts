/* Greyed pages together with the keys of the grid, a finger held on a page, the strip of the selection, and editing. */
import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import { lightboxLabel, openDeck, textRead, tile } from './viewer-helpers.js';
import { card, covered, open as openPage, pick } from './web-helpers.js';
import { headings, name, startEditing } from './edit-helpers.js';

const FOUND = '0:03, 0:08, 1:02, 2:11, 3:04, 3:09, 3:10';
const shown = (page: Page): Locator => page.locator('sectile-viewer:not([hidden])');
const among = (page: Page): Locator => page.getByTestId('lightbox-among');
const selection = (page: Page): Promise<string> => page.evaluate(() => (document.querySelector('sectile-viewer:not([hidden])') as unknown as { selection: string }).selection);
const full = (page: Page): Promise<boolean> => page.locator('sectile-lightbox .stage').evaluate((element) => element.matches(':fullscreen'));
/** What has the focus: the label of its page with its class. */
const focused = (page: Page): Promise<string> => page.evaluate(() => {
  const active = document.querySelector('sectile-viewer')!.shadowRoot!.activeElement;
  const label = active?.closest('.tile')?.getAttribute('data-label');
  return `${label ? `${label} ` : ''}${active?.className ?? ''}`.trim();
});
async function go(page: Page, key: string, what: string): Promise<void> {
  await page.keyboard.press(key);
  await expect.poll(() => focused(page)).toBe(what);
}

/** Searches the fixture deck for "anchor" (7 of 54) and keeps the others greyed. */
async function greyedAttack(page: Page): Promise<void> {
  await openDeck(page);
  await textRead(page);
  await page.getByTestId('search').fill('anchor');
  // Narrow, the count is said short.
  await expect(page.getByTestId('search-status')).toHaveText(/^7( of |\/)54$/);
  await page.getByTestId('others-grey').click();
  await expect(tile(page, '0:05')).toHaveClass(/\bdim\b/);
}

test.describe('greyed pages and the keys of the grid', () => {
  test('the arrows, Home and End go through greyed pages like through any other', async ({ page }) => {
    await greyedAttack(page);
    await tile(page, '0:03').locator('.thumb').focus();
    await go(page, 'ArrowRight', '0:04 thumb');
    await go(page, 'ArrowDown', '0:08 thumb');
    await go(page, 'Home', '0:06 thumb');
    await go(page, 'End', '0:09 thumb');
    // The last and the first page of all, both not found.
    await go(page, 'Control+End', '3:13 thumb');
    await expect(tile(page, '3:13')).toHaveClass(/\bdim\b/);
    await go(page, 'Control+Home', '1 thumb');
    await expect(tile(page, '1')).toHaveClass(/\bdim\b/);
    expect(await selection(page)).toBe('');
  });

  test('Space and Shift with an arrow select greyed pages too; Ctrl+A takes the pages found only', async ({ page }) => {
    await greyedAttack(page);
    await tile(page, '0:01').locator('.thumb').focus();
    await page.keyboard.press('Space');
    await expect.poll(() => selection(page)).toBe('0:01');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    // The range goes over what lies between, found or not: `0:02` is greyed, `0:03` found.
    await expect.poll(() => selection(page)).toBe('0:01-0:03');
    await page.keyboard.press('Shift+ArrowDown');
    await expect.poll(() => selection(page)).toBe('0:01-0:07');
    await page.keyboard.press('Escape');
    await expect.poll(() => selection(page)).toBe('');
    await page.keyboard.press('Control+a');
    await expect.poll(() => selection(page)).toBe(FOUND);
    // The focus stays where the keys stood.
    expect(await focused(page)).toBe('0:07 thumb');
  });

  test('Enter enlarges a greyed page and a page found, and says which it is; F presents from either and Escape leads back to it', async ({ page }) => {
    await greyedAttack(page);
    await tile(page, '0:04').locator('.thumb').focus();
    await page.keyboard.press('Enter');
    await expect(among(page)).toHaveText('not among the 7 found');
    await expect(lightboxLabel(page)).toHaveText('0:04');
    await page.keyboard.press('Escape');
    await expect.poll(() => focused(page)).toBe('0:04 thumb');
    await go(page, 'ArrowLeft', '0:03 thumb');
    await page.keyboard.press('Enter');
    await expect(among(page)).toHaveText('1 of the 7 found');
    await page.keyboard.press('Escape');
    await expect.poll(() => focused(page)).toBe('0:03 thumb');
    // F on the greyed page presents that page; Right then leads to the next page found after it.
    await go(page, 'ArrowRight', '0:04 thumb');
    await page.keyboard.press('f');
    await expect.poll(() => full(page)).toBe(true);
    await expect(lightboxLabel(page)).toHaveText('0:04');
    await page.keyboard.press('ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('0:08');
    await page.keyboard.press('Escape');
    await expect(page.locator('sectile-lightbox dialog')).not.toHaveAttribute('open', '');
    await expect.poll(() => focused(page)).toBe('0:08 thumb');
    // F on a page found presents from it.
    await page.keyboard.press('f');
    await expect.poll(() => full(page)).toBe(true);
    await expect(lightboxLabel(page)).toHaveText('0:08');
  });

  test('a greyed cell of the grid is named with ", not found", a page found is not', async ({ page }) => {
    await greyedAttack(page);
    await expect(page.locator('.sheet')).toHaveAttribute('role', 'grid');
    await expect(tile(page, '0:04')).toHaveAttribute('role', 'gridcell');
    await expect(tile(page, '0:04').getByRole('button', { name: 'Slide 0:04: Seafaring Principles 0.1.3, not found', exact: true })).toBeVisible();
    await expect(page.getByRole('gridcell', { name: /^Slide 0:04: Seafaring Principles 0\.1\.3, not found/ })).toHaveCount(1);
    await expect(tile(page, '0:03').getByRole('button', { name: 'Slide 0:03: Anchorage Models 0.1.2', exact: true })).toBeVisible();
    // Selected, the greyed cell says so as any other.
    await tile(page, '0:04').locator('.thumb').click();
    await expect(tile(page, '0:04')).toHaveAttribute('aria-selected', 'true');
  });
});

test.describe('greyed pages while editing', () => {
  test.beforeEach(async ({ page }) => {
    await openPage(page);
    await pick(page, 'sections.pdf');
    await covered(page, 1);
    await card(page, 'sections.pdf').click();
    await expect(shown(page).locator('canvas.preview[data-ready]').first()).toBeVisible();
    await shown(page).getByTestId('search').fill('anchor');
    await expect(shown(page).getByTestId('search-status')).toHaveText('3 of 20');
    await shown(page).getByTestId('others-grey').click();
    await expect(shown(page).locator('.tile.dim').first()).toBeVisible();
  });

  test('"+ Section" starts a section at a greyed page; the search and the greyed pages stay', async ({ page }) => {
    await startEditing(page);
    const before = (await headings(page)).length;
    const start = shown(page).locator('.tile.dim .edit-start-here').first();
    const label = (await start.getAttribute('aria-label'))!;
    expect(label).toMatch(/^Start a section at page /);
    await start.click();
    await expect(name(page)).toBeFocused();
    await name(page).fill('Between');
    await page.keyboard.press('Enter');
    await expect.poll(() => headings(page).then((all) => all.length)).toBe(before + 1);
    expect((await headings(page)).some((heading) => heading.endsWith(' Between'))).toBe(true);
    await expect(shown(page).getByTestId('search-status')).toHaveText('3 of 20');
    // The grid draws what is near the view only: the greyed pages there stay greyed.
    await expect(shown(page).locator('.tile.dim').first()).toBeVisible();
    await expect(shown(page).getByTestId('results')).toBeVisible();
    // The new heading counts what was found below it.
    await expect(shown(page).locator('.heading-button[data-count]', { hasText: 'Between' })).toHaveAttribute('data-count', /^\d+ of \d+$/);
  });

  test('a tag is put on a greyed page and on a page found alike, and neither changes what was found', async ({ page }) => {
    await shown(page).getByTestId('tags-toggle').click();
    await shown(page).getByTestId('tags-edit').click();
    const dim = shown(page).locator('.tile.dim').first();
    const found = shown(page).locator('.tile:not(.dim)').first();
    const frames = [Number(await dim.getAttribute('data-frame')), Number(await found.getAttribute('data-frame'))];
    await dim.locator('.thumb').click();
    await found.locator('.thumb').click({ modifiers: ['ControlOrMeta'] });
    await shown(page).getByTestId('tag-typed').fill('Example');
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate((indices) => {
      const model = (document.querySelector('sectile-viewer:not([hidden])') as unknown as { model: { frames: { tags: string[] }[] } }).model;
      return indices.map((index) => model.frames[index].tags.length);
    }, frames)).toEqual([1, 1]);
    await expect(shown(page).getByTestId('search-status')).toHaveText('3 of 20');
    await expect(dim).toHaveClass(/\bdim\b/);
  });
});

test.describe('greyed pages under a finger, in a narrow viewer', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test.skip(({ browserName }) => browserName !== 'chromium', 'real touches are sent through Chromium');

  const touch = (cdp: CDPSession, type: 'touchStart' | 'touchEnd', points: { x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((point, id) => ({ ...point, id })) });
  /** Holds a finger on the target, lifts it, and waits for what the lift brings. */
  async function hold(page: Page, cdp: CDPSession, target: Locator): Promise<void> {
    const box = (await target.boundingBox())!;
    await touch(cdp, 'touchStart', [{ x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }]);
    await page.waitForTimeout(700);
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(100);
  }
  /** The height between the line of the search and the strip of the selection, where the pages are. */
  async function room(page: Page): Promise<{ left: number; lineBottom: number; stripTop: number }> {
    const line = (await page.getByTestId('results').boundingBox())!;
    const strip = (await page.getByTestId('selection').boundingBox())!;
    return { left: Math.round(strip.y - (line.y + line.height)), lineBottom: Math.round(line.y + line.height), stripTop: Math.round(strip.y) };
  }

  for (const width of [390, 360]) {
    test(`at ${width}: held, a greyed page is selected, taps add its neighbours, and line and strip leave most of the height to the pages`, async ({ page, context }) => {
      await page.setViewportSize({ width, height: 844 });
      await greyedAttack(page);
      const cdp = await context.newCDPSession(page);
      await hold(page, cdp, tile(page, '0:04').locator('.thumb'));
      await expect(page.locator('sectile-lightbox dialog')).toBeHidden();
      expect(await selection(page)).toBe('0:04');
      await expect(tile(page, '0:04')).toHaveClass(/\bdim\b/);
      await expect(tile(page, '0:04')).toHaveClass(/\bselected\b/);
      // Taps on its neighbours, one found and one greyed, add them and enlarge none.
      await tile(page, '0:03').locator('.thumb').tap();
      await tile(page, '0:05').locator('.thumb').tap();
      expect(await selection(page)).toBe('0:03-0:05');
      await expect(page.locator('sectile-lightbox dialog')).toBeHidden();
      // Both at once: the line below the toolbar and the strip below the grid.
      await expect(page.getByTestId('results')).toBeVisible();
      await expect(page.getByTestId('selection')).toBeVisible();
      await expect(page.getByTestId('selection-count')).toHaveText('3 slides');
      const { left, lineBottom, stripTop } = await room(page);
      expect(stripTop).toBeGreaterThan(lineBottom);
      expect(left).toBeGreaterThanOrEqual(844 * 0.7);
      // Nothing of the line or the strip reaches out of the viewer.
      for (const part of ['results', 'selection']) {
        const box = (await page.getByTestId(part).boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      console.log(`room at ${width}: ${JSON.stringify(await room(page))}`);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/joint-${width}.png` });
      // Taken out one by one, the selection ends and a tap enlarges again.
      await page.getByTestId('selection-clear').tap();
      expect(await selection(page)).toBe('');
      await tile(page, '0:05').locator('.thumb').tap();
      await expect(page.getByTestId('lightbox-among')).toHaveText('not among the 7 found');
    });
  }
});

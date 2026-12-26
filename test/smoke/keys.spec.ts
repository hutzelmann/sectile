import { expect, test, type Locator, type Page } from '@playwright/test';

/** Opens a page with the viewer and waits until the grid shows previews and all headings. */
async function openDeck(page: Page, path = './'): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('ready', () => { (window as unknown as Record<string, unknown>).__ready = true; });
  });
  await page.goto(path);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
}

interface Viewer {
  setZoom(zoom: number | { columns: number }): void;
  updateComplete: Promise<boolean>;
}

async function columns(page: Page, count: number): Promise<void> {
  await page.evaluate(async (n) => {
    const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
    viewer.setZoom({ columns: n });
    await viewer.updateComplete;
  }, count);
}

const tile = (page: Page, label: string): Locator => page.locator(`.tile[data-label="${label}"]`);
const selection = (page: Page): Promise<string> =>
  page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { selection: string }).selection);
const hash = (page: Page) => decodeURIComponent(new URL(page.url()).hash);
/** The label of the slide that has the focus, or what else has it. */
const focused = (page: Page): Promise<string | null> => page.evaluate(() => {
  const active = document.querySelector('sectile-viewer')!.shadowRoot!.activeElement;
  return active?.closest('.tile')?.getAttribute('data-label') ?? active?.className ?? null;
});
/** Presses a key and waits until the selection reads as expected. */
async function press(page: Page, key: string, expected: string): Promise<void> {
  await page.keyboard.press(key);
  await expect.poll(() => selection(page)).toBe(expected);
}

// The fixture deck at four per row: `1` and `2`, then each chapter with its title slide in a
// row of its own (`0:01`) and three sections of four slides, a row each (`0:02` to `0:05`,
// `0:06` to `0:09`, `0:10` to `0:13`).
test.describe('moving the selection by key', () => {
  test.beforeEach(async ({ page }) => {
    await openDeck(page);
    await columns(page, 4);
  });

  test('moves a single selected slide with the arrows, and the focus with it (scenarios: Left and right, Up and down)', async ({ page }) => {
    await tile(page, '0:03').locator('.thumb').click();
    await press(page, 'ArrowRight', '0:04');
    await expect(tile(page, '0:04')).toHaveClass(/selected/);
    await expect(tile(page, '0:03')).not.toHaveClass(/selected/);
    await expect.poll(() => focused(page)).toBe('0:04');
    expect(hash(page)).toBe('#sel=0:04');
    await press(page, 'ArrowLeft', '0:03');
    await press(page, 'ArrowLeft', '0:02');
    // Across the row and the section: the slide before in reading order.
    await press(page, 'ArrowLeft', '0:01');
    await press(page, 'ArrowDown', '0:02');
    await press(page, 'ArrowRight', '0:03');
    // Down and up keep the column, past the heading between the rows.
    await press(page, 'ArrowDown', '0:07');
    await press(page, 'ArrowDown', '0:11');
    await press(page, 'ArrowUp', '0:07');
    await expect.poll(() => focused(page)).toBe('0:07');
    expect(hash(page)).toBe('#sel=0:07');
  });

  test('extends the selection with Shift and moves on from the slide reached last (scenario: Extending)', async ({ page }) => {
    await tile(page, '0:02').locator('.thumb').click();
    await press(page, 'Shift+ArrowRight', '0:02, 0:03');
    await press(page, 'Shift+ArrowRight', '0:02-0:04');
    await press(page, 'Shift+ArrowDown', '0:02-0:08');
    await press(page, 'Shift+ArrowUp', '0:02-0:04');
    await press(page, 'Shift+ArrowLeft', '0:02, 0:03');
    // Back over the start: the range turns round.
    await press(page, 'Shift+ArrowLeft', '0:02');
    await press(page, 'Shift+ArrowLeft', '0:01, 0:02');
    expect(hash(page)).toBe('#sel=0:01,0:02');
    // A plain arrow: one slide again, beside the one reached last.
    await press(page, 'ArrowRight', '0:02');
    // Several slides picked with Ctrl: the arrow moves on from the last one clicked.
    await tile(page, '0:07').locator('.thumb').click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] });
    expect(await selection(page)).toBe('0:02, 0:07');
    await press(page, 'ArrowRight', '0:08');
  });

  test('goes to the ends and by pages, keeping the slide in view (scenarios: Home and End, Page keys)', async ({ page }) => {
    await tile(page, '0:03').locator('.thumb').click();
    await press(page, 'End', '3:13');
    await expect(tile(page, '3:13')).toBeInViewport();
    await expect.poll(() => focused(page)).toBe('3:13');
    await press(page, 'Home', '1');
    await expect(tile(page, '1')).toBeInViewport();
    // A page: several rows at once, further than one arrow goes, and still in view.
    await press(page, 'ArrowDown', '0:01');
    await page.keyboard.press('PageDown');
    await expect.poll(() => selection(page)).not.toBe('0:01');
    const after = await selection(page);
    expect(['0:02', '0:06']).not.toContain(after);
    await expect(tile(page, after)).toBeInViewport();
    await page.keyboard.press('PageUp');
    await expect.poll(() => selection(page)).toBe('0:01');
    await press(page, 'Shift+End', '0:01-3:13');
  });

  test('jumps by section and by chapter with Ctrl (scenario: Sections and chapters)', async ({ page }) => {
    await tile(page, '0:03').locator('.thumb').click();
    await press(page, 'Control+ArrowRight', '0:06');
    await press(page, 'ArrowRight', '0:07');
    // Back from the middle of a section: its first slide; again: that of the section before.
    await press(page, 'Control+ArrowLeft', '0:06');
    await press(page, 'Control+ArrowLeft', '0:02');
    await press(page, 'Control+ArrowDown', '1:01');
    await expect(tile(page, '1:01')).toBeInViewport();
    await press(page, 'Control+ArrowDown', '2:01');
    await press(page, 'Control+ArrowUp', '1:01');
    await press(page, 'Control+Shift+ArrowRight', '1:01, 1:02');
  });

  test('opens the slide the keys stand on with Enter (scenario: Enter)', async ({ page }) => {
    await tile(page, '0:03').locator('.thumb').click();
    await press(page, 'ArrowRight', '0:04');
    await expect.poll(() => focused(page)).toBe('0:04');
    await page.keyboard.press('Enter');
    await expect(page.locator('sectile-lightbox dialog')).toHaveAttribute('open', '');
    await expect(page.getByTestId('lightbox-label')).toHaveText('0:04');
    // In the lightbox the arrows step through slides; the selection stays.
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('lightbox-label')).toHaveText('0:05');
    expect(await selection(page)).toBe('0:04');
    await page.keyboard.press('Escape');
    // Closed, the slide the lightbox showed last is selected and has the focus.
    await expect.poll(() => focused(page)).toBe('0:05');
    expect(await selection(page)).toBe('0:05');
    await press(page, 'ArrowLeft', '0:04');
    // The grid itself has the focus: Enter opens the selected slide all the same.
    await page.locator('.scroller').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('sectile-lightbox dialog')).toHaveAttribute('open', '');
    await expect(page.getByTestId('lightbox-label')).toHaveText('0:04');
  });

  test('copies the range with Ctrl+C (scenario: Copying)', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard can only be read back in Chromium');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await tile(page, '0:02').locator('.thumb').click();
    await press(page, 'Shift+ArrowRight', '0:02, 0:03');
    await press(page, 'Shift+ArrowRight', '0:02-0:04');
    await page.keyboard.press('Control+c');
    await expect(page.getByTestId('note')).toHaveText('Copied the slide numbers: 0:02-0:04');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('0:02-0:04');
  });

  test('leaves the arrows to the grid without a selection, and to the contents there (scenarios: Nothing selected, Elsewhere)', async ({ page }) => {
    const scrollTop = () => page.locator('.scroller').evaluate((el) => el.scrollTop);
    await page.locator('.scroller').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect.poll(scrollTop).toBeGreaterThan(0);
    expect(await selection(page)).toBe('');
    // A selection, but the focus in the contents: the arrow is not the selection's.
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 0; });
    await tile(page, '0:03').locator('.thumb').click();
    await page.getByTestId('toc-toggle').click();
    await page.getByTestId('toc').getByRole('button', { name: '1. Introduction', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(200);
    expect(await selection(page)).toBe('0:03');
    // In the search field the keys are the field's.
    await page.getByTestId('search').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Home');
    expect(await selection(page)).toBe('0:03');
  });

  test('stays at the last slide when there is none further, without scrolling away (scenario: At the end)', async ({ page }) => {
    const scrollTop = () => page.locator('.scroller').evaluate((el) => el.scrollTop);
    await tile(page, '1').locator('.thumb').click();
    const before = await scrollTop();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(150);
    expect(await selection(page)).toBe('1');
    expect(await scrollTop()).toBe(before);
    // At the other end: the last slide stays, and the grid where it is.
    await page.keyboard.press('End');
    await expect.poll(() => selection(page)).toBe('3:13');
    await expect(tile(page, '3:13')).toBeInViewport();
    const end = await scrollTop();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(150);
    expect(await selection(page)).toBe('3:13');
    expect(await scrollTop()).toBe(end);
  });

  test('moves among the slides shown under a search', async ({ page }) => {
    await page.getByTestId('search').fill('cartography');
    await expect(page.getByTestId('search-status')).toContainText('13 of 54');
    await tile(page, '3:01').locator('.thumb').click();
    await press(page, 'ArrowLeft', '3:01');
    await press(page, 'End', '3:13');
    await press(page, 'Home', '3:01');
  });

  test('moves among the slides that stand as tiles when slides lie in piles', async ({ page }) => {
    await page.getByTestId('collapse-all').click();
    await tile(page, '0:01').locator('.thumb').click();
    // The slides of the sections lie in piles: the next tile is the title slide of the next chapter.
    await press(page, 'ArrowRight', '1:01');
    await press(page, 'ArrowLeft', '0:01');
    await expect(page.locator('.stub').first()).toBeVisible();
  });
});

test.describe('the selection in the address of a host page', () => {
  test('writes its part after the host\'s place and keeps that place (scenario: Selection beside the place of a host)', async ({ page }) => {
    await openDeck(page, './host.html#deck/deck.pdf/0:01');
    await tile(page, '0:02').locator('.thumb').click();
    expect(hash(page)).toBe('#deck/deck.pdf/0:01?sel=0:02');
    await tile(page, '0:04').locator('.thumb').click({ modifiers: ['Shift'] });
    expect(hash(page)).toBe('#deck/deck.pdf/0:01?sel=0:02-0:04');
    // By key too, as it changes.
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => hash(page)).toBe('#deck/deck.pdf/0:01?sel=0:05');
    // The host moves on within its own part; the next selection keeps the host's new place.
    await page.evaluate(() => (window as unknown as { setPlace(label: string): void }).setPlace('1:01'));
    expect(hash(page)).toBe('#deck/deck.pdf/1:01?sel=0:05');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => hash(page)).toBe('#deck/deck.pdf/1:01?sel=0:06');
    // No selection: the host's place alone, without a question mark.
    await page.keyboard.press('Escape');
    await expect.poll(() => hash(page)).toBe('#deck/deck.pdf/1:01');
    // No entry in the history for any of it.
    expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(2);
  });

  test('restores the selection from such an address and reads nothing from the host\'s part (scenario: Address of a host with a selection)', async ({ page }) => {
    await openDeck(page, './host.html#deck/deck.pdf/0:01?sel=1:02-1:04,2:01');
    await expect(tile(page, '1:02')).toBeInViewport();
    expect(await selection(page)).toBe('1:02-1:04, 2:01');
    await expect(tile(page, '1:03')).toHaveClass(/selected/);
    // An address that only looks like the viewer's own is the host's: nothing is selected.
    await openDeck(page, './host.html#sel=1:02');
    expect(await selection(page)).toBe('');
    await expect(page.locator('.tile.selected')).toHaveCount(0);
  });

  test('copies links that hold the host\'s place and lead to the slide (scenario: Link to a slide in a host)', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard can only be read back in Chromium');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openDeck(page, './host.html#deck/deck.pdf/0:01');
    await tile(page, '0:02').locator('.thumb').click();
    await tile(page, '0:04').hover();
    await tile(page, '0:04').locator('.copy').click();
    await expect(page.getByTestId('note')).toHaveText('Link to slide 0:04 copied.');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    // The slide, without the selection, after the host's place.
    expect(copied).toMatch(/\/host\.html#deck\/deck\.pdf\/0:01\?p=0:04$/);
    await openDeck(page, copied.replace('0:04', '3:05'));
    await expect(tile(page, '3:05')).toBeInViewport();
  });
});

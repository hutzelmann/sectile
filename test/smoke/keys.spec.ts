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

/** Presses a key and waits until the page with this label has the focus. */
async function go(page: Page, key: string, label: string): Promise<void> {
  await page.keyboard.press(key);
  await expect.poll(() => focused(page)).toBe(label);
}

// The fixture deck at four per row: `1` and `2`, then each chapter with its title slide in a
// row of its own (`0:01`) and three sections of four slides, a row each (`0:02` to `0:05`,
// `0:06` to `0:09`, `0:10` to `0:13`).
test.describe('going from page to page by key', () => {
  test.beforeEach(async ({ page }) => {
    await openDeck(page);
    await columns(page, 4);
  });

  test('the arrows move the focus and leave the selection (scenarios: Left and right, Up and down)', async ({ page }) => {
    await tile(page, '0:03').locator('.thumb').click();
    await go(page, 'ArrowRight', '0:04');
    // What is selected stays: the arrows only go.
    expect(await selection(page)).toBe('0:03');
    expect(hash(page)).toBe('#sel=0:03');
    await go(page, 'ArrowLeft', '0:03');
    await go(page, 'ArrowLeft', '0:02');
    // Across the row and the section: the slide before in reading order.
    await go(page, 'ArrowLeft', '0:01');
    await go(page, 'ArrowDown', '0:02');
    await go(page, 'ArrowRight', '0:03');
    // Down and up keep the column, past the heading between the rows.
    await go(page, 'ArrowDown', '0:07');
    await go(page, 'ArrowDown', '0:11');
    await go(page, 'ArrowUp', '0:07');
    await expect(tile(page, '0:07')).toBeInViewport();
    expect(await selection(page)).toBe('0:03');
  });

  test('with nothing selected the arrows go just the same, and Space selects where they stand (scenario: Several pages by keys)', async ({ page }) => {
    await page.getByTestId('search').focus();
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focused(page)).toBe('1');
    await go(page, 'ArrowDown', '0:01');
    await go(page, 'ArrowDown', '0:02');
    await press(page, 'Space', '0:02');
    await go(page, 'ArrowRight', '0:03');
    await go(page, 'ArrowRight', '0:04');
    await press(page, 'Space', '0:02, 0:04');
    await go(page, 'ArrowDown', '0:08');
    await press(page, 'Space', '0:02, 0:04, 0:08');
    // Space again takes the page out; the others stay.
    await press(page, 'Space', '0:02, 0:04');
    await expect(tile(page, '0:04')).toHaveAttribute('aria-selected', 'true');
    await expect(tile(page, '0:08')).toHaveAttribute('aria-selected', 'false');
  });

  test('Shift with an arrow extends the selection from where it began (scenario: Extending)', async ({ page }) => {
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
    await expect.poll(() => focused(page)).toBe('0:01');
    // A plain arrow goes on and keeps what is selected.
    await go(page, 'ArrowRight', '0:02');
    expect(await selection(page)).toBe('0:01, 0:02');
    // Without a selection, Shift begins one at the page the keys stand on.
    await page.keyboard.press('Escape');
    await expect.poll(() => selection(page)).toBe('');
    await press(page, 'Shift+ArrowRight', '0:02, 0:03');
  });

  test('Home and End keep to the row, with Ctrl they go to the ends; the page keys go by screens (scenarios: Home and End, Page keys)', async ({ page }) => {
    await tile(page, '0:03').locator('.thumb').click();
    await go(page, 'End', '0:05');
    await go(page, 'Home', '0:02');
    await go(page, 'Control+End', '3:13');
    await expect(tile(page, '3:13')).toBeInViewport();
    await go(page, 'Control+Home', '1');
    await expect(tile(page, '1')).toBeInViewport();
    // A page: several rows at once, further than one arrow goes, and still in view.
    await go(page, 'ArrowDown', '0:01');
    await page.keyboard.press('PageDown');
    await expect.poll(() => focused(page)).not.toBe('0:01');
    const after = (await focused(page))!;
    expect(['0:02', '0:06']).not.toContain(after);
    await expect(tile(page, after)).toBeInViewport();
    await go(page, 'PageUp', '0:01');
    expect(await selection(page)).toBe('0:03');
    await press(page, 'Shift+Control+End', '0:03-3:13');
  });

  test('Ctrl with an arrow goes by section and by chapter (scenario: Sections and chapters)', async ({ page }) => {
    await tile(page, '0:03').locator('.thumb').click();
    await go(page, 'Control+ArrowRight', '0:06');
    await go(page, 'ArrowRight', '0:07');
    // Back from the middle of a section: its first slide; again: that of the section before.
    await go(page, 'Control+ArrowLeft', '0:06');
    await go(page, 'Control+ArrowLeft', '0:02');
    await go(page, 'Control+ArrowDown', '1:01');
    await expect(tile(page, '1:01')).toBeInViewport();
    await go(page, 'Control+ArrowDown', '2:01');
    await go(page, 'Control+ArrowUp', '1:01');
    await press(page, 'Control+Shift+ArrowRight', '0:03-1:02');
  });

  test('Enter enlarges the page the keys stand on, and the focus comes back to the page left (scenario: Enter)', async ({ page }) => {
    await tile(page, '0:03').locator('.thumb').click();
    await go(page, 'ArrowRight', '0:04');
    await page.keyboard.press('Enter');
    await expect(page.locator('sectile-lightbox dialog')).toHaveAttribute('open', '');
    await expect(page.getByTestId('lightbox-label')).toHaveText('0:04');
    // In the lightbox the arrows step through slides.
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('lightbox-label')).toHaveText('0:05');
    await page.keyboard.press('Escape');
    // Closed, the slide the lightbox showed last has the focus, and a single selected slide went along.
    await expect.poll(() => focused(page)).toBe('0:05');
    expect(await selection(page)).toBe('0:05');
    await go(page, 'ArrowLeft', '0:04');
    // The grid itself has the focus: Enter opens the selected slide all the same.
    await page.locator('.scroller').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('sectile-lightbox dialog')).toHaveAttribute('open', '');
    await expect(page.getByTestId('lightbox-label')).toHaveText('0:05');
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

  test('an arrow on the grid itself comes in at a page; the page keys scroll there, and the contents keep their arrows (scenarios: Nothing selected, Elsewhere)', async ({ page }) => {
    const scrollTop = () => page.locator('.scroller').evaluate((el) => el.scrollTop);
    await page.locator('.scroller').focus();
    // The page keys are the browser's while no page has the focus.
    await page.keyboard.press('PageDown');
    await expect.poll(scrollTop).toBeGreaterThan(0);
    expect(await focused(page)).toBe('scroller');
    // Once the browser's own scrolling has come to rest: back to the top.
    await page.waitForTimeout(700);
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 0; });
    await expect.poll(scrollTop).toBe(0);
    // The viewer learns where the grid stands from the scroll event, which comes with the next frame.
    await page.evaluate(() => new Promise((seen) => requestAnimationFrame(() => requestAnimationFrame(seen))));
    // An arrow comes in at the first page in view, and the next one goes on from it.
    await go(page, 'ArrowDown', '1');
    await go(page, 'ArrowDown', '0:01');
    expect(await selection(page)).toBe('');
    // The focus in the contents: the arrow is not the grid's.
    await tile(page, '0:03').locator('.thumb').click();
    await page.getByTestId('toc-toggle').click();
    const entry = page.getByTestId('toc').getByRole('button', { name: '1. Introduction', exact: true });
    await entry.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(200);
    expect(await selection(page)).toBe('0:03');
    await expect(entry).toBeFocused();
    // In the search field the keys are the field's.
    await page.getByTestId('search').fill('x');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Home');
    await expect(page.getByTestId('search')).toBeFocused();
    expect(await selection(page)).toBe('0:03');
  });

  test('stays at the last slide when there is none further, without scrolling away (scenario: At the end)', async ({ page }) => {
    const scrollTop = () => page.locator('.scroller').evaluate((el) => el.scrollTop);
    await tile(page, '1').locator('.thumb').click();
    const before = await scrollTop();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Home');
    await page.waitForTimeout(150);
    expect(await focused(page)).toBe('1');
    expect(await scrollTop()).toBe(before);
    // At the other end: the last slide stays, and the grid where it is.
    await go(page, 'Control+End', '3:13');
    await expect(tile(page, '3:13')).toBeInViewport();
    const end = await scrollTop();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('End');
    await page.waitForTimeout(150);
    expect(await focused(page)).toBe('3:13');
    expect(await scrollTop()).toBe(end);
  });

  test('goes among the slides shown under a search', async ({ page }) => {
    await page.getByTestId('search').fill('cartography');
    await expect(page.getByTestId('search-status')).toContainText('13 of 54');
    // Down from the search field: the first page found.
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => focused(page)).toBe('3:01');
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(100);
    expect(await focused(page)).toBe('3:01');
    await go(page, 'Control+End', '3:13');
    await go(page, 'Control+Home', '3:01');
  });

  test('goes among the slides that stand as tiles when slides lie in piles (scenario: Slides in piles)', async ({ page }) => {
    await page.getByTestId('collapse-all').click();
    await tile(page, '0:01').locator('.thumb').click();
    // The slides of the sections lie in piles: the next tile is the title slide of the next chapter.
    await go(page, 'ArrowRight', '1:01');
    await go(page, 'ArrowLeft', '0:01');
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
    await page.keyboard.press('Shift+ArrowRight');
    await expect.poll(() => hash(page)).toBe('#deck/deck.pdf/0:01?sel=0:02-0:05');
    // The host moves on within its own part; the next selection keeps the host's new place.
    await page.evaluate(() => (window as unknown as { setPlace(label: string): void }).setPlace('1:01'));
    expect(hash(page)).toBe('#deck/deck.pdf/1:01?sel=0:02-0:05');
    await page.keyboard.press('Shift+ArrowRight');
    await expect.poll(() => hash(page)).toBe('#deck/deck.pdf/1:01?sel=0:02-0:06');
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

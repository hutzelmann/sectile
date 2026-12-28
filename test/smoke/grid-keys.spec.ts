import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * The grid is one stop for Tab: it comes in at a page, goes through what that page offers and
 * leaves past the pages. What folds is one step back from a page. Roles and numbers for
 * assistive technology follow the grid pattern of the ARIA practices.
 */
async function openDeck(page: Page, path = './'): Promise<void> {
  await page.goto(path);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
}

const tile = (page: Page, label: string): Locator => page.locator(`.tile[data-label="${label}"]`);
/** What has the focus: the label of its page with its class, or its class alone. */
const focused = (page: Page): Promise<string> => page.evaluate(() => {
  const active = document.querySelector('sectile-viewer')!.shadowRoot!.activeElement;
  const label = active?.closest('.tile')?.getAttribute('data-label');
  return `${label ? `${label} ` : ''}${active?.className ?? ''}`.trim();
});
const inGrid = (page: Page): Promise<boolean> => page.evaluate(() => {
  const root = document.querySelector('sectile-viewer')!.shadowRoot!;
  return root.querySelector('.sheet')!.contains(root.activeElement);
});
async function go(page: Page, key: string, what: string): Promise<void> {
  await page.keyboard.press(key);
  await expect.poll(() => focused(page)).toBe(what);
}

test.describe('Tab and the grid', () => {
  test('comes in at the first page in view, goes through what it offers and leaves (scenario: One stop)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('settings-toggle').focus();
    // The toolbar ends with the download; the next stop is the first page, then what it offers, then nothing more of the grid.
    await go(page, 'Tab', 'tool');
    await go(page, 'Tab', '1 thumb');
    await go(page, 'Tab', '1 copy');
    expect(await page.locator('.sheet button:not([tabindex="-1"])').count()).toBe(2);
    await page.keyboard.press('Tab');
    expect(await inGrid(page)).toBe(false);
    // Back the same way: one step from the page is the toolbar again.
    await tile(page, '1').locator('.copy').focus();
    await go(page, 'Shift+Tab', '1 thumb');
    await go(page, 'Shift+Tab', 'tool');
  });

  test('comes back to the page visited last, also when it is far out of view (scenarios: The page visited last, Out of view)', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:03').locator('.thumb').focus();
    await go(page, 'ArrowDown', '0:07 thumb');
    await page.getByTestId('search').focus();
    // Scrolled to the end with the mouse: the page is no longer near the view.
    await page.locator('.scroller').evaluate((element) => { element.scrollTop = element.scrollHeight; });
    await expect(tile(page, '3:13')).toBeInViewport();
    for (let i = 0; i < 12 && !(await inGrid(page)); i++) await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('0:07 thumb');
    await expect(tile(page, '0:07')).toBeInViewport();
    // A page clicked with the mouse is visited as well.
    await tile(page, '0:09').locator('.thumb').click();
    await page.getByTestId('search').focus();
    for (let i = 0; i < 12 && !(await inGrid(page)); i++) await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('0:09 thumb');
  });

  test('a page hidden by a search gives way to the next one shown (scenario: Under a filter)', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:03').locator('.thumb').focus();
    await page.getByTestId('search').fill('cartography');
    await expect(page.getByTestId('search-status')).toContainText('13 of 54');
    // Under a search the line below the toolbar adds three stops on the way.
    for (let i = 0; i < 16 && !(await inGrid(page)); i++) await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('3:01 thumb');
    await page.getByTestId('search').focus();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('search')).toHaveValue('');
    // The page come in at is now the one visited: Tab leads back to it, among all pages again.
    for (let i = 0; i < 12 && !(await inGrid(page)); i++) await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('3:01 thumb');
    await go(page, 'ArrowLeft', '2:13 thumb');
  });
});

test.describe('what folds, by key', () => {
  test('is one step back from a page; the arrows go on among headings, and Tab leads back (scenarios: The heading above, Among headings, A folded section)', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:07').locator('.thumb').focus();
    await page.keyboard.press('Shift+Tab');
    const heading = (name: string) => page.locator('.heading-button', { hasText: name });
    await expect(heading('2. Organization part 2')).toBeFocused();
    // Fold it with Space, go to the next heading, fold that one and come back up.
    await page.keyboard.press('Space');
    await expect(heading('2. Organization part 2')).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('ArrowDown');
    await expect(heading('3. Organization part 3')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    // A folded section is reached like any other, and opens again.
    await expect(heading('2. Organization part 2')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(heading('2. Organization part 2')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('End');
    await expect(heading('3. Cartography part 3')).toBeFocused();
    await expect(heading('3. Cartography part 3')).toBeInViewport();
    await page.keyboard.press('Home');
    await expect(heading('0. Organization')).toBeFocused();
    // On from a heading: back to the page the keys stood on.
    await go(page, 'Tab', '0:07 thumb');
    // One more step back from the heading leaves the grid.
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    expect(await inGrid(page)).toBe(false);
  });

  test('the arrows pass a folded section on their way from page to page (scenario: Past a folded section)', async ({ page }) => {
    await openDeck(page);
    await page.evaluate(async () => {
      const viewer = document.querySelector('sectile-viewer') as unknown as { setZoom(zoom: { columns: number }): void; updateComplete: Promise<boolean> };
      viewer.setZoom({ columns: 4 });
      await viewer.updateComplete;
    });
    await page.locator('.heading-button', { hasText: '2. Organization part 2' }).click();
    await tile(page, '0:03').locator('.thumb').focus();
    await go(page, 'ArrowDown', '0:11 thumb');
    await go(page, 'ArrowUp', '0:03 thumb');
    await go(page, 'End', '0:05 thumb');
    await go(page, 'ArrowRight', '0:10 thumb');
  });
});

test.describe('the page the keys stand on', () => {
  test('has a ring of its own, apart from a selected page, before its preview is drawn (scenario: Seen)', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:03').locator('.thumb').focus();
    await page.keyboard.press('Space');
    await go(page, 'ArrowRight', '0:04 thumb');
    const ring = (label: string) => tile(page, label).evaluate((element) => {
      const style = getComputedStyle(element);
      return { width: style.outlineWidth, style: style.outlineStyle, colour: style.outlineColor, shadow: style.boxShadow };
    });
    const on = await ring('0:04');
    expect(on.style).toBe('solid');
    expect(on.width).toBe('3px');
    // The selected page beside it has the ring of the selection and none of the keys.
    const selected = await ring('0:03');
    expect(selected.style).toBe('none');
    expect(selected.shadow).not.toBe(on.shadow);
    // Far down, where no preview is drawn yet when the key arrives: the ring is there at once.
    await page.keyboard.press('Control+End');
    await expect.poll(() => focused(page)).toBe('3:13 thumb');
    expect((await ring('3:13')).style).toBe('solid');
    await expect(tile(page, '3:13')).toBeInViewport();
  });
});

test.describe('roles and numbers for assistive technology', () => {
  test('a grid of rows and cells that keeps its headings, with the number of every row (scenario: Roles)', async ({ page }) => {
    await openDeck(page);
    const sheet = page.locator('.sheet');
    await expect(sheet).toHaveRole('grid');
    await expect(sheet).toHaveAccessibleName('Pages');
    await expect(sheet).toHaveAttribute('aria-multiselectable', 'true');
    const facts = await sheet.evaluate((element) => {
      const rows = [...element.querySelectorAll('[role="row"]')];
      const numbers = rows.map((row) => Number(row.getAttribute('aria-rowindex')));
      return {
        count: Number(element.getAttribute('aria-rowcount')), drawn: rows.length, numbers,
        // Every child of the grid is a row or hidden from assistive technology; every child of a row a cell or hidden.
        strays: [...element.children].filter((child) => child.getAttribute('role') !== 'row' && child.getAttribute('aria-hidden') !== 'true').length
          + rows.flatMap((row) => [...row.children]).filter((child) => child.getAttribute('role') !== 'gridcell' && child.getAttribute('aria-hidden') !== 'true').length,
      };
    });
    expect(facts.strays).toBe(0);
    // Fewer rows are drawn than there are: each says which one it is, in rising order.
    expect(facts.count).toBeGreaterThan(facts.drawn);
    expect(facts.numbers[0]).toBe(1);
    expect(facts.numbers.every((number, at) => at === 0 || number > facts.numbers[at - 1])).toBe(true);
    expect(Math.max(...facts.numbers)).toBeLessThanOrEqual(facts.count);
    // Headings stay headings, inside their cell; a page is a button in its cell.
    await expect(sheet.getByRole('row').getByRole('gridcell').getByRole('heading', { name: '0. Organization', level: 1 })).toBeVisible();
    await expect(sheet.getByRole('gridcell').getByRole('button', { name: /^Page 0:01/ })).toBeVisible();
    await tile(page, '0:02').locator('.thumb').focus();
    await page.keyboard.press('Space');
    await expect(sheet.getByRole('gridcell', { selected: true })).toHaveCount(1);
    await expect(tile(page, '0:02')).toHaveAttribute('aria-selected', 'true');
  });

  test('the numbers hold at the end of the grid, where the row of the page visited is drawn far from the others', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:03').locator('.thumb').focus();
    await page.getByTestId('search').focus();
    await page.locator('.scroller').evaluate((element) => { element.scrollTop = element.scrollHeight; });
    await expect(tile(page, '3:13')).toBeInViewport();
    const numbers = await page.locator('.sheet [role="row"]').evaluateAll((rows) => rows.map((row) => Number(row.getAttribute('aria-rowindex'))));
    expect(numbers.every((number, at) => at === 0 || number > numbers[at - 1])).toBe(true);
    await expect(tile(page, '0:03')).toHaveCount(1);
  });
});

test.describe('keys of others', () => {
  test('an extension is asked first, and a host page still hears every key (scenario: Keys of others)', async ({ page }) => {
    await openDeck(page);
    await page.evaluate(() => {
      const seen = window as unknown as { __keys: string[]; __take: boolean };
      seen.__keys = [];
      seen.__take = false;
      document.addEventListener('keydown', (event) => seen.__keys.push(`${event.key}${event.defaultPrevented ? '!' : ''}`));
      document.querySelector('sectile-viewer')!.use({ id: 'keys', key: (event: KeyboardEvent) => seen.__take && event.key === 'ArrowRight' });
    });
    const keys = () => page.evaluate(() => (window as unknown as { __keys: string[] }).__keys.splice(0));
    await tile(page, '0:03').locator('.thumb').focus();
    await go(page, 'ArrowRight', '0:04 thumb');
    // The host page hears the key, marked as used.
    expect(await keys()).toEqual(['ArrowRight!']);
    // An extension that takes the key keeps the grid from it.
    await page.evaluate(() => { (window as unknown as { __take: boolean }).__take = true; });
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(150);
    expect(await focused(page)).toBe('0:04 thumb');
    // Outside the grid the arrows are not the viewer's: the host gets them unused.
    await page.getByTestId('info-toggle').focus();
    await keys();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Home');
    expect(await keys()).toEqual(['ArrowDown', 'Home']);
  });
});

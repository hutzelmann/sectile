import { expect, test, type Page } from '@playwright/test';
import { openDeck, withSelectionPanel, switchMap, tile, dialog, lightboxLabel, textRead } from './viewer-helpers.js';

test.describe('the selection panel on demand', () => {
  test('stays closed when a slide is clicked, and opens from the toolbar (scenarios: Closed after a click, Opened on demand)', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').click();
    await expect(tile(page, '0:02')).toHaveClass(/selected/);
    const toggle = page.getByTestId('selection-toggle');
    await expect(toggle).toHaveText('1');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('selection')).toHaveCount(0);
    // More slides: still no panel.
    await tile(page, '0:04').locator('.thumb').click({ modifiers: ['Shift'] });
    await expect(toggle).toHaveText('3');
    await expect(page.getByTestId('selection')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await tile(page, '0:02').locator('.thumb').click();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('selection')).toContainText('1 page');
    await expect(page.getByTestId('selection-text')).toHaveText('0:02');
  });

  test('stays open once opened, for the next selection and the next visit (scenario: Stays open)', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').click();
    await page.getByTestId('selection-toggle').click();
    await expect(page.getByTestId('selection')).toBeVisible();
    await page.getByTestId('selection-clear').click();
    await expect(page.getByTestId('selection')).toHaveCount(0);
    await tile(page, '0:03').locator('.thumb').click();
    await expect(page.getByTestId('selection-text')).toHaveText('0:03');
    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await tile(page, '0:05').locator('.thumb').click();
    await expect(page.getByTestId('selection-text')).toHaveText('0:05');
  });
});

test.describe('selecting slides', () => {
  test.beforeEach(async ({ page }) => { await withSelectionPanel(page); });

  const selectedLabels = (page: Page) =>
    page.locator('.tile.selected').evaluateAll((tiles) => [...new Set(tiles.map((t) => t.getAttribute('data-label')))]);
  const hash = (page: Page) => decodeURIComponent(new URL(page.url()).hash);
  const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

  test('selects on click, opens on double click', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:03').locator('.thumb').click();
    await expect(tile(page, '0:03')).toHaveClass(/selected/);
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    expect(await selectedLabels(page)).toEqual(['0:03']);
    await expect(page.getByTestId('selection-text')).toHaveText('0:03');
    expect(hash(page)).toBe('#sel=0:03');

    // Another plain click moves the selection.
    await tile(page, '0:05').locator('.thumb').click();
    expect(await selectedLabels(page)).toEqual(['0:05']);

    await tile(page, '0:04').locator('.thumb').dblclick();
    await expect(dialog(page)).toHaveAttribute('open', '');
    await expect(lightboxLabel(page)).toHaveText('0:04');
    // The address then names the open slide and the selection.
    expect(hash(page)).toBe('#p=0:04&sel=0:04');
  });

  test('extends with Shift and toggles with Ctrl, like files in a folder', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').click();
    await tile(page, '0:06').locator('.thumb').click({ modifiers: ['Shift'] });
    expect(await selectedLabels(page)).toEqual(['0:02', '0:03', '0:04', '0:05', '0:06']);
    await expect(page.getByTestId('selection-text')).toHaveText('0:02-0:06');
    await expect(page.getByTestId('selection')).toContainText('5 pages');

    await tile(page, '0:04').locator('.thumb').click({ modifiers: [mod] });
    expect(await selectedLabels(page)).toEqual(['0:02', '0:03', '0:05', '0:06']);
    await expect(page.getByTestId('selection-text')).toHaveText('0:02, 0:03, 0:05, 0:06');

    await tile(page, '0:09').locator('.thumb').click({ modifiers: [mod] });
    await tile(page, '2').locator('.thumb').click({ modifiers: [mod] });
    await expect(page.getByTestId('selection-text')).toHaveText('2, 0:02, 0:03, 0:05, 0:06, 0:09');
    expect(hash(page)).toBe('#sel=2,0:02,0:03,0:05,0:06,0:09');

    // Shift from the last anchor (slide 2) replaces the selection with that range.
    await tile(page, '0:03').locator('.thumb').click({ modifiers: ['Shift'] });
    await expect(page.getByTestId('selection-text')).toHaveText('2-0:03');
  });

  test('copies the range and clears the selection', async ({ page, context, browserName }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').click();
    await tile(page, '0:04').locator('.thumb').click({ modifiers: ['Shift'] });
    await tile(page, '0:08').locator('.thumb').click({ modifiers: [mod] });
    if (browserName === 'chromium') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.getByTestId('selection-copy').click();
      await expect(page.getByTestId('note')).toHaveText('Copied the page numbers: 0:02-0:04, 0:08');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('0:02-0:04, 0:08');
    }
    // The words of the phone's strip, and no "–" or "×" beside them.
    await expect(page.getByTestId('selection').locator('.selection-range button')).toHaveText(['Copy', 'Clear']);
    await expect(page.getByTestId('selection').locator('.selection-head button, .selection-range svg')).toHaveCount(0);
    await page.getByTestId('selection-clear').click();
    await expect(page.locator('.tile.selected')).toHaveCount(0);
    await expect(page.getByTestId('selection')).toHaveCount(0);
    expect(hash(page)).toBe('');
  });

  test('Escape closes the open panel first and clears the selection only with none open (scenario: Escape)', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').click();
    await tile(page, '0:04').locator('.thumb').click({ modifiers: ['Shift'] });
    await expect(page.getByTestId('selection')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('selection')).toHaveCount(0);
    expect(await selectedLabels(page)).toEqual(['0:02', '0:03', '0:04']);
    // Another panel as well: again the panel goes, and the selection stays.
    await page.getByTestId('info-toggle').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('info')).toHaveCount(0);
    expect(await selectedLabels(page)).toEqual(['0:02', '0:03', '0:04']);
    await page.keyboard.press('Escape');
    await expect(page.locator('.tile.selected')).toHaveCount(0);
  });

  test('reads a selection from the address and keeps it across a reload', async ({ page }) => {
    await openDeck(page, './#sel=1:02-1:04,2:01');
    await expect(tile(page, '1:02')).toBeInViewport(); // the first selected slide is brought into view
    await expect(page.getByTestId('selection-text')).toHaveText('1:02-1:04, 2:01');
    expect(await selectedLabels(page)).toEqual(expect.arrayContaining(['1:02', '1:03', '1:04']));
    await expect(page.getByTestId('selection')).toContainText('4 pages');

    await tile(page, '1:03').locator('.thumb').click({ modifiers: [mod] });
    expect(hash(page)).toBe('#sel=1:02,1:04,2:01');
    await page.reload();
    await expect(page.getByTestId('selection-text')).toHaveText('1:02, 1:04, 2:01');

    // The host can read and set it too, and hears about changes.
    const seen = await page.evaluate(() => new Promise((resolve) => {
      const viewer = document.querySelector('sectile-viewer') as HTMLElement & { selection: string };
      viewer.addEventListener('selectionchange', (event) => resolve((event as CustomEvent).detail), { once: true });
      viewer.selection = '0:02-0:04';
    }));
    expect(seen).toEqual({ labels: ['0:02', '0:03', '0:04'], text: '0:02-0:04', frames: [3, 4, 5] });
    expect(await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { selection: string }).selection))
      .toBe('0:02-0:04');
  });

  test('selects by keyboard: Space toggles, Shift+Space extends, Ctrl+A takes all that is shown', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').focus();
    await page.keyboard.press('Space');
    await expect(tile(page, '0:02')).toHaveClass(/selected/);
    await tile(page, '0:04').locator('.thumb').focus();
    await page.keyboard.press('Shift+Space');
    await expect(page.getByTestId('selection-text')).toHaveText('0:02-0:04');
    await page.keyboard.press('Space'); // toggles 0:04 off
    await expect(page.getByTestId('selection-text')).toHaveText('0:02, 0:03');

    await page.getByTestId('search').fill('cartography');
    await expect(page.getByTestId('search-status')).toContainText('13 of 54');
    await page.locator('.tile .thumb').first().focus();
    await page.keyboard.press(`${mod}+a`);
    await expect(page.getByTestId('selection')).toContainText('13 pages');
    await expect(page.getByTestId('selection-text')).toHaveText('3:01-3:13');
  });

  test('shows the selection in a panel at the top right that can be hidden and brought back', async ({ page }) => {
    await openDeck(page);
    await expect(page.getByTestId('selection-toggle')).toHaveCount(0); // nothing selected: no button
    await tile(page, '0:02').locator('.thumb').click();
    await tile(page, '0:04').locator('.thumb').click({ modifiers: ['Shift'] });
    const panel = page.getByTestId('selection');
    const toggle = page.getByTestId('selection-toggle');
    await expect(panel).toBeVisible();
    await expect(toggle).toHaveText('3');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    // Top right of the grid: below the toolbar, left of the map, not at the bottom.
    const box = (await panel.boundingBox())!;
    const bar = (await page.locator('.bar').boundingBox())!;
    const map = (await page.getByTestId('minimap').boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(box.y).toBeLessThan(bar.y + bar.height + 40);
    expect(box.x + box.width).toBeLessThanOrEqual(map.x);
    expect(box.x).toBeGreaterThan(1280 / 2);

    // Hidden, the selection stays and the button still tells how many slides it holds.
    await toggle.click();
    await expect(panel).toHaveCount(0);
    await expect(toggle).toHaveText('3');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(tile(page, '0:03')).toHaveClass(/selected/);
    await tile(page, '0:06').locator('.thumb').click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] });
    await expect(toggle).toHaveText('4');

    // The choice is kept for the next visit; the button brings the panel back.
    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page.getByTestId('selection-toggle')).toHaveText('4');
    await expect(page.getByTestId('selection')).toHaveCount(0);
    await page.getByTestId('selection-toggle').click();
    await expect(page.getByTestId('selection-text')).toHaveText('0:02-0:04, 0:06');
    // Without the map the panel moves to the edge.
    await switchMap(page);
    const edge = (await page.getByTestId('selection').boundingBox())!;
    expect(1280 - (edge.x + edge.width)).toBeLessThan(40);
  });

  test('lines up the selection panel and the search options in one row', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').click();
    await page.getByTestId('search-options').click();
    const selection = (await page.getByTestId('selection').boundingBox())!;
    const search = (await page.getByTestId('search-panel').boundingBox())!;
    // Same top line, the search options to the left with a small gap, no overlap.
    expect(Math.abs(selection.y - search.y)).toBeLessThan(1);
    const gap = selection.x - (search.x + search.width);
    expect(gap).toBeGreaterThanOrEqual(6);
    expect(gap).toBeLessThanOrEqual(12);
    const look = (id: string) => page.getByTestId(id).evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.borderRadius, style.boxShadow, style.paddingTop];
    });
    expect(await look('selection')).toEqual(await look('search-panel'));

    // Too little room for a row: the search options go below, right edges in line.
    await page.setViewportSize({ width: 840, height: 720 });
    const upper = (await page.getByTestId('selection').boundingBox())!;
    const lower = (await page.getByTestId('search-panel').boundingBox())!;
    expect(lower.y).toBeGreaterThanOrEqual(upper.y + upper.height + 6);
    expect(Math.abs(upper.x + upper.width - (lower.x + lower.width))).toBeLessThan(1);
  });

  test('a filled search field has a cross that empties it and takes the cursor', async ({ page }) => {
    await openDeck(page);
    const field = page.getByTestId('search');
    const cross = page.getByTestId('search-clear');
    await expect(cross).toHaveCount(0); // nothing to clear
    await field.fill('anchorage');
    await expect(page.getByTestId('search-status')).not.toHaveText('');
    await expect(tile(page, '0:02')).toHaveCount(0); // filtered out
    await expect(cross).toBeVisible();
    // Beside the options button, not on top of it or of the count.
    const [a, b, c] = await Promise.all([cross.boundingBox(), page.getByTestId('search-options').boundingBox(), page.getByTestId('search-status').boundingBox()]);
    expect(a!.x + a!.width).toBeLessThanOrEqual(b!.x + 1);
    expect(c!.x + c!.width).toBeLessThanOrEqual(a!.x + 1);

    await page.getByTestId('zoom-slider').focus(); // focus elsewhere
    await cross.click();
    await expect(field).toHaveValue('');
    await expect(field).toBeFocused();
    await expect(cross).toHaveCount(0);
    await expect(page.getByTestId('search-status')).toHaveText('');
    await expect(tile(page, '0:02')).toBeVisible(); // the filter is gone
    // Typing goes straight into the field.
    await page.keyboard.type('trust');
    await expect(field).toHaveValue('trust');
  });

  test('extends a range over the slides shown under a filter only', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('search').fill('keelboat OR elmwood OR "index of chapters"');
    await expect(page.getByTestId('search-status')).toHaveText('3 of 54');
    await tile(page, '2').locator('.thumb').click();
    await tile(page, '3:06').locator('.thumb').click({ modifiers: ['Shift'] });
    await expect(page.getByTestId('selection-text')).toHaveText('2, 2:03, 3:06');
  });

  test('the strip of a narrow viewer cuts a range that does not fit, with an ellipsis, and "Copy" gives all of it (scenario: A long range)', async ({ page, context, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width: 390, height: 780 });
    await openDeck(page, './?file=tags.pdf');
    const all = await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer')!;
      viewer.selection = viewer.model!.frames.filter((_, index) => index % 2 === 0).map((frame) => frame.label).join(',');
      return viewer.selection;
    });
    const text = page.getByTestId('selection-text');
    await expect(text).toHaveText(all);
    const cut = await text.evaluate((el) => ({ more: el.scrollWidth > el.clientWidth, sign: getComputedStyle(el).textOverflow, clipped: getComputedStyle(el).overflowX, height: el.getBoundingClientRect().height }));
    expect(cut).toMatchObject({ more: true, sign: 'ellipsis', clipped: 'hidden' });
    // One line of text.
    expect(cut.height).toBeLessThan(40);
    await expect(page.getByTestId('selection-copy')).toBeInViewport({ ratio: 1 });
    if (browserName !== 'chromium') return;
    await page.getByTestId('selection-copy').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(all);
  });
});

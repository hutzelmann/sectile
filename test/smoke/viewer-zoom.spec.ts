import { expect, test, type Page } from '@playwright/test';
import { openDeck, tile } from './viewer-helpers.js';

/** Tile width, and how far it is from a width at which whole columns fill the row. */
const rowFit = async (page: Page) => page.locator('.scroller').evaluate((scroller) => {
  const first = scroller.querySelector('.tile')!.getBoundingClientRect();
  const width = first.width;
  // The gap grows with the tiles: read it from a row that holds two. A grid of one column has
  // none, and there the gap does not change how many tiles fit.
  const row = [...scroller.querySelectorAll('.row.tiles')].find((r) => r.querySelectorAll('.tile').length > 1);
  const pair = row ? [...row.querySelectorAll('.tile')].map((t) => t.getBoundingClientRect()) : null;
  const gap = pair ? pair[1].left - pair[0].right : 0;
  const rowWidth = scroller.clientWidth - 2 * (first.left - scroller.getBoundingClientRect().left);
  const columns = (rowWidth + gap) / (width + gap);
  // The columns the grid lays out, as the layout counts them, and the pixels they leave empty.
  const count = Math.max(1, Math.floor(columns + 1e-6));
  const space = rowWidth - count * width - (count - 1) * gap;
  return { width, gap, columns, off: Math.abs(columns - Math.round(columns)), count, space };
});

/**
 * True when whole columns fill the row. Tiles and gaps are whole pixels, so each tile may be
 * up to a pixel short of the exact fit, and each gap a pixel narrower than at that fit.
 */
const fillsRow = (fit: { count: number; space: number }) => fit.space < 2 * fit.count - 1;

test.describe('zoom', () => {
  test('buttons step to widths that fill the row, and the level is remembered', async ({ page }) => {
    await openDeck(page);
    // Without an earlier visit the grid starts with whole columns filling the row.
    const first = await rowFit(page);
    expect(first.off).toBeLessThan(0.03);
    expect(Math.round(first.columns)).toBe(5);
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { setZoom(w: number): void }).setZoom(200));
    const before = await rowFit(page);
    expect(before.width).toBeCloseTo(200, 0);
    expect(before.off).toBeGreaterThan(0.05); // free width: space left over in the row

    await page.getByTestId('zoom-in').click();
    const fitted = await rowFit(page);
    expect(fitted.width).toBeGreaterThan(before.width);
    expect(fitted.off).toBeLessThan(0.03);
    expect(Math.round(fitted.columns)).toBe(Math.floor(before.columns));

    await page.getByTestId('zoom-in').click();
    const larger = await rowFit(page);
    expect(larger.off).toBeLessThan(0.03);
    expect(Math.round(larger.columns)).toBe(Math.round(fitted.columns) - 1);

    await page.getByTestId('zoom-out').click();
    expect((await rowFit(page)).width).toBeCloseTo(fitted.width, 0);

    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    expect((await rowFit(page)).width).toBeCloseTo(fitted.width, 0);
  });

  test('keeps the slide under the pointer', async ({ page }) => {
    await openDeck(page);
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 1500; });
    await expect(page.locator('.tile').first()).toBeVisible();
    // A tile well inside the viewport (rows above and below it are rendered too).
    // The grid draws the rows of the new place a moment after the scroll.
    const inside = () => page.locator('.scroller').evaluate((scroller) => {
      const top = scroller.getBoundingClientRect().top;
      const found = [...scroller.querySelectorAll('.tile')].find((t) => t.getBoundingClientRect().top - top > 200);
      return found?.getAttribute('data-label') ?? null;
    });
    await expect.poll(inside).not.toBeNull();
    const label = await inside();
    const target = tile(page, label!);
    const box = (await target.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 20, y);
    await page.keyboard.down('Control');
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -60);
    await page.keyboard.up('Control');
    await expect.poll(async () => {
      const now = await tile(page, label!).first().boundingBox();
      return now !== null && now.width > box.width + 5 && now.y <= y && now.y + now.height >= y;
    }).toBe(true);
  });

  test('puts small tiles closer together than large ones', async ({ page }) => {
    await openDeck(page);
    const viewer = (columns: number) => page.evaluate((n) =>
      (document.querySelector('sectile-viewer') as unknown as { setZoom(z: { columns: number }): void }).setZoom({ columns: n }), columns);
    const normal = await rowFit(page);
    expect(normal.gap).toBe(16);
    await viewer(10);
    await expect.poll(async () => (await rowFit(page)).gap).toBeLessThan(10);
    const dense = await rowFit(page);
    expect(fillsRow(dense)).toBe(true);
    await viewer(2);
    await expect.poll(async () => (await rowFit(page)).gap).toBe(24);
  });

  test('keeps the title on the smallest cards, cut short', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('zoom-slider').fill('0');
    const card = tile(page, '0:02');
    await expect.poll(async () => (await card.boundingBox())!.width).toBeLessThan(130);
    const title = card.locator('.title');
    await expect(title).toBeVisible();
    await expect(title).toHaveText('Definition of Soundings 0.1.1');
    // It has room for a few letters and ends in an ellipsis, on one line with the label.
    const shape = await title.evaluate((el) => ({
      width: el.getBoundingClientRect().width, cut: el.scrollWidth > el.clientWidth,
      overflow: getComputedStyle(el).textOverflow, sameRow: Math.abs(el.getBoundingClientRect().top - el.previousElementSibling!.getBoundingClientRect().top) < 4,
    }));
    expect(shape.width).toBeGreaterThan(20);
    expect(shape).toMatchObject({ cut: true, overflow: 'ellipsis', sameRow: true });
  });

  test('zooms with the plus and minus keys and the slider', async ({ page }) => {
    await openDeck(page);
    const width = async () => (await tile(page, '0:02').boundingBox())!.width;
    const start = await width();
    await page.locator('.scroller').focus();
    await page.keyboard.press('+');
    await expect.poll(width).toBeGreaterThan(start);
    await page.keyboard.press('-');
    await page.keyboard.press('-');
    await expect.poll(width).toBeLessThan(start);
    await page.getByTestId('zoom-slider').fill('1');
    await expect.poll(() => page.locator('.row.tiles').first().locator('.tile').count()).toBe(1);
  });
});

test.describe('filled rows', () => {
  const columns = async (page: Page) => (await rowFit(page)).count;
  const contents = async (page: Page, open: boolean) => {
    await page.getByTestId('toc-toggle').click();
    await expect(page.getByTestId('toc')).toHaveCount(open ? 1 : 0);
  };
  /** Waits until whole columns fill the row from edge to edge, and returns its fit. */
  const filled = async (page: Page) => {
    await expect.poll(async () => fillsRow(await rowFit(page))).toBe(true);
    return rowFit(page);
  };
  const setZoom = (page: Page, zoom: number | { columns: number }) => page.evaluate((z) =>
    (document.querySelector('sectile-viewer') as unknown as { setZoom(z: number | { columns: number }): void }).setZoom(z), zoom);

  test('stay filled when the contents open, and get their tiles back when they close', async ({ page }) => {
    await openDeck(page);
    const start = await filled(page);
    expect(start.count).toBe(5);

    await contents(page, true);
    await expect.poll(() => columns(page)).toBe(4);
    const open = await filled(page);
    expect(open.width).toBeGreaterThan(start.width * 0.9);

    await contents(page, false);
    await expect.poll(async () => (await rowFit(page)).width).toBeCloseTo(start.width, 0);
    expect((await filled(page)).count).toBe(5);
  });

  test('come closest to the tiles of a first visit, not to the default width', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 800 });
    await openDeck(page);
    const start = await filled(page);
    expect(start.count).toBe(6);
    // Five columns a little smaller, not four larger than before.
    await contents(page, true);
    await expect.poll(() => columns(page)).toBe(5);
    expect((await filled(page)).width).toBeLessThan(start.width);
  });

  test('lose a column rather than shrink large slides (scenario: Large slides and the contents)', async ({ page }) => {
    await openDeck(page);
    await setZoom(page, { columns: 2 });
    await expect.poll(() => columns(page)).toBe(2);
    const two = await filled(page);
    // Two columns of about 410 px would fit the narrower row, a quarter smaller: one column instead.
    await contents(page, true);
    await expect.poll(() => columns(page)).toBe(1);
    expect((await filled(page)).width).toBeGreaterThan(two.width);

    await contents(page, false);
    await expect.poll(async () => (await rowFit(page)).width).toBeCloseTo(two.width, 0);
    expect((await filled(page)).count).toBe(2);
  });

  test('shrink a little rather than grow much (scenario: A little smaller rather than much larger)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('minimap-toggle').click();
    await expect(page.getByTestId('minimap')).toHaveCount(0);
    await setZoom(page, { columns: 5 });
    await expect.poll(() => columns(page)).toBe(5);
    const wide = await filled(page);
    // The map takes 76 px: five columns some 6 % smaller, not four a fifth larger.
    await page.getByTestId('minimap-toggle').click();
    await expect(page.getByTestId('minimap')).toHaveCount(1);
    await expect.poll(async () => (await rowFit(page)).width).toBeLessThan(wide.width - 2);
    const narrow = await filled(page);
    expect(narrow.count).toBe(5);
    expect(narrow.width).toBeGreaterThan(wide.width * 0.9);
  });

  test('keep the size zoomed to with the contents open', async ({ page }) => {
    await openDeck(page);
    await contents(page, true);
    await expect.poll(() => columns(page)).toBe(4);
    await page.getByTestId('zoom-in').click();
    await expect.poll(() => columns(page)).toBe(3);
    const three = await filled(page);

    await contents(page, false);
    await expect.poll(async () => Math.abs((await rowFit(page)).width - three.width) / three.width).toBeLessThan(0.1);
    await filled(page);
  });

  test('stay filled when the map is turned off and the window narrows', async ({ page }) => {
    await openDeck(page);
    const start = await filled(page);
    await page.getByTestId('minimap-toggle').click();
    await expect(page.getByTestId('minimap')).toHaveCount(0);
    await expect.poll(async () => (await rowFit(page)).width).toBeGreaterThan(start.width + 2);
    const wide = await filled(page);

    await page.setViewportSize({ width: 980, height: 800 });
    await expect.poll(async () => Math.abs((await rowFit(page)).width - wide.width)).toBeGreaterThan(2);
    await filled(page);
  });

  test('leave a free zoom level as it is', async ({ page }) => {
    await openDeck(page);
    await setZoom(page, 200);
    await expect.poll(async () => (await rowFit(page)).width).toBeCloseTo(200, 0);
    const before = await rowFit(page);
    expect(before.off).toBeGreaterThan(0.05);
    await contents(page, true);
    await expect.poll(async () => (await rowFit(page)).columns).toBeLessThan(before.columns - 1);
    expect((await rowFit(page)).width).toBeCloseTo(200, 0);
  });

  test('keep the slide at the top in the top row', async ({ page }) => {
    await openDeck(page);
    const scroller = page.locator('.scroller');
    // A row of slides well down the deck, brought to the top of the grid.
    await scroller.evaluate((el) => { el.scrollTop = 1200; });
    // The rows there are drawn once the grid has followed the scroll.
    const rowBelowTop = () => scroller.evaluate((el) => {
      const top = el.getBoundingClientRect().top;
      const row = [...el.querySelectorAll('.row.tiles')].find((r) => {
        const y = r.getBoundingClientRect().top - top;
        return y > 0 && y < el.clientHeight / 2;
      });
      return row ? row.querySelector('.tile')!.getAttribute('data-label') : null;
    });
    await expect.poll(rowBelowTop).not.toBeNull();
    const label = (await rowBelowTop())!;
    await scroller.evaluate((el, name) => {
      const tile = el.querySelector(`.tile[data-label="${name}"]`)!;
      el.scrollTop += tile.getBoundingClientRect().top - el.getBoundingClientRect().top;
    }, label);
    // The viewer has taken the scroll in.
    await scroller.evaluate(() => new Promise<void>((done) => {
      requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    }));
    await contents(page, true);
    await expect.poll(() => columns(page)).toBe(4);
    await expect.poll(async () => scroller.evaluate((el, name) => {
      const top = el.getBoundingClientRect().top;
      const tile = el.querySelector(`.tile[data-label="${name}"]`)!.getBoundingClientRect();
      return tile.top - top >= -2 && tile.top - top < tile.height / 2;
    }, label)).toBe(true);
  });

  test('render sharp previews at the new width', async ({ page }) => {
    await openDeck(page);
    await contents(page, true);
    await expect.poll(() => columns(page)).toBe(4);
    await expect.poll(() => page.evaluate(() => {
      const root = document.querySelector('sectile-viewer')!.shadowRoot!;
      const view = root.querySelector('.scroller')!.getBoundingClientRect();
      let worst = 0;
      let count = 0;
      for (const canvas of root.querySelectorAll<HTMLCanvasElement>('canvas.preview[data-ready]')) {
        const box = canvas.getBoundingClientRect();
        if (box.bottom < view.top || box.top > view.bottom) continue;
        count++;
        worst = Math.max(worst, Math.abs(canvas.width - box.width * devicePixelRatio));
      }
      return count > 0 && worst < 0.1;
    }), { timeout: 10000 }).toBe(true);
  });

  test('fill the row on a return visit in another window', async ({ page, context }) => {
    await openDeck(page);
    await page.getByTestId('zoom-in').click();
    await page.getByTestId('zoom-in').click();
    await expect.poll(() => columns(page)).toBe(3);
    await filled(page);
    await page.close();

    const other = await context.newPage();
    await other.setViewportSize({ width: 980, height: 800 });
    await openDeck(other);
    await filled(other);
  });

  test('decide a zoom level stored without the flag by the first row', async ({ page, context }) => {
    await openDeck(page);
    const start = await filled(page);
    await page.evaluate((width) => {
      localStorage.setItem('sectile.zoom', String(width));
      localStorage.removeItem('sectile.zoom-fills');
    }, start.width);
    const fitted = await context.newPage();
    await openDeck(fitted);
    await contents(fitted, true);
    await expect.poll(() => columns(fitted)).toBe(4);
    await filled(fitted);

    await fitted.evaluate(() => {
      localStorage.setItem('sectile.zoom', '200');
      localStorage.removeItem('sectile.zoom-fills');
    });
    const free = await context.newPage();
    await openDeck(free);
    expect((await rowFit(free)).width).toBeCloseTo(200, 0);
    await contents(free, true);
    await expect.poll(async () => (await rowFit(free)).columns).toBeLessThan(5);
    expect((await rowFit(free)).width).toBeCloseTo(200, 0);
  });
});

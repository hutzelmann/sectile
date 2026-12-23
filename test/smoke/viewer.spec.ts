import { expect, test, type Locator, type Page } from '@playwright/test';

/** Opens the standalone page and waits until the grid shows previews. */
async function openDeck(page: Page, path = './'): Promise<void> {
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
async function withSelectionPanel(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (window.localStorage.getItem('sectile.selection') === null) window.localStorage.setItem('sectile.selection', '1');
  });
}

const tile = (page: Page, label: string): Locator => page.locator(`.tile[data-label="${label}"]`);
const dialog = (page: Page): Locator => page.locator('sectile-lightbox dialog');
const lightboxLabel = (page: Page): Locator => page.getByTestId('lightbox-label');
const heading = (page: Page, name: string): Locator => page.getByRole('heading', { name, exact: true });

/** Waits until the slide text has been read for the search. */
async function textRead(page: Page): Promise<void> {
  await expect(page.getByTestId('search-status')).toHaveText('');
}

test.describe('grid', () => {
  test('a card pointed at stays in place and casts a deeper shadow (scenario: Card pointed at)', async ({ page }) => {
    await openDeck(page);
    const card = tile(page, '0:02');
    await page.mouse.move(2, 2);
    const shadow = () => card.evaluate((el) => getComputedStyle(el).boxShadow);
    const [before, resting] = [(await card.boundingBox())!, await shadow()];
    await card.locator('.thumb').hover();
    await expect.poll(shadow).not.toBe(resting);
    expect(await card.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
    const after = (await card.boundingBox())!;
    expect(Math.abs(after.y - before.y) + Math.abs(after.x - before.x)).toBeLessThan(0.1);
  });

  test('shows headings by outline depth and titled tiles', async ({ page }) => {
    await openDeck(page);
    // The grid starts at its very top, also after the headings have arrived.
    expect(await page.locator('.scroller').evaluate((el) => el.scrollTop)).toBe(0);
    await expect(page).toHaveTitle('Fixture Deck');
    expect(await page.evaluate(() => (window as unknown as { __ready: unknown }).__ready))
      .toEqual({ title: 'Fixture Deck', frames: 54, pages: 90 });
    await expect(page.locator('h1', { hasText: '0. Organization' })).toBeVisible();
    await expect(page.locator('h2', { hasText: '1. Organization part 1' })).toBeVisible();
    await expect(tile(page, '0:02').locator('.label')).toHaveText('0:02');
    await expect(tile(page, '0:02').locator('.title')).toHaveText('Definition of Soundings 0.1.1');
    // The leading group has no heading: the first row holds tiles.
    await expect(tile(page, '2').locator('.title')).toHaveText('Index of Chapters');
  });

  test('renders only tiles near the viewport', async ({ page }) => {
    await openDeck(page);
    await expect(tile(page, '3:13')).toHaveCount(0);
    expect(await page.locator('canvas.preview').count()).toBeLessThan(40);
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect(tile(page, '3:13')).toBeVisible();
    await expect(tile(page, '0:02')).toHaveCount(0);
  });

  test('collapses overlay steps and unfolds them', async ({ page }) => {
    await openDeck(page);
    await expect(tile(page, '0:03')).toHaveCount(1);
    await expect(tile(page, '0:03').getByTestId('steps-badge')).toHaveText('3');
    await expect(tile(page, '0:03')).toHaveAttribute('data-step', '2');

    await tile(page, '0:03').getByTestId('steps-badge').click();
    await expect(tile(page, '0:03')).toHaveCount(3);
    await expect(tile(page, '0:05')).toHaveCount(1);
    await tile(page, '0:03').first().getByTestId('steps-badge').click();
    await expect(tile(page, '0:03')).toHaveCount(1);

    await page.getByTestId('overlays-toggle').click();
    await expect(tile(page, '0:03')).toHaveCount(3);
    await expect(tile(page, '0:05')).toHaveCount(2);
  });

  test('opens a slide from the keyboard', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toHaveAttribute('open', '');
    await expect(lightboxLabel(page)).toHaveText('0:02');
  });

  test('draws slides as cards with a border line and square corners', async ({ page }) => {
    await openDeck(page);
    const card = await tile(page, '0:02').evaluate((el) => {
      const style = getComputedStyle(el);
      return { shadow: style.boxShadow, radius: style.borderTopLeftRadius };
    });
    expect(card.radius).toBe('0px');
    // A 1 px line around the card (drawn as a ring) and a soft shadow below it.
    expect(card.shadow).toMatch(/0px 0px 0px 1px/);
    expect(card.shadow).toMatch(/0px 1px 2px 0px/);
  });

  for (const scale of [1, 1.5, 2, 3]) {
    test.describe(`at ${scale} device pixels per pixel`, () => {
      test.use({ deviceScaleFactor: scale });

      test('shows previews pixel for pixel, also after zooming', async ({ page }) => {
        await openDeck(page);
        /** Bitmap size against the size it is shown at, in device pixels, for the visible previews. */
        const mismatch = () => page.evaluate(() => {
          const root = document.querySelector('sectile-viewer')!.shadowRoot!;
          const view = root.querySelector('.scroller')!.getBoundingClientRect();
          const worst = { width: 0, height: 0, x: 0, count: 0 };
          for (const canvas of root.querySelectorAll<HTMLCanvasElement>('canvas.preview[data-ready]')) {
            const box = canvas.getBoundingClientRect();
            if (box.bottom < view.top || box.top > view.bottom) continue;
            worst.count++;
            worst.width = Math.max(worst.width, Math.abs(canvas.width - box.width * devicePixelRatio));
            worst.height = Math.max(worst.height, Math.abs(canvas.height - box.height * devicePixelRatio));
            const x = box.left * devicePixelRatio;
            worst.x = Math.max(worst.x, Math.abs(x - Math.round(x)));
          }
          return worst;
        });
        const settled = async () => {
          await expect.poll(async () => {
            const m = await mismatch();
            // Browsers lay out in 1/64 px, so a tenth of a device pixel is as exact as it gets.
            return m.count > 0 && m.width < 0.1 && m.height < 0.1 && m.x < 0.1;
          }, { timeout: 10000 }).toBe(true);
        };
        await settled();

        const zoom = (factor: number) => page.evaluate((f) => {
          const viewer = document.querySelector('sectile-viewer') as unknown as { _tileWidth: number; setZoom(w: number): void };
          viewer.setZoom(viewer._tileWidth * f);
        }, factor);
        await zoom(1.18); // a little in: must not show the old preview stretched
        await settled();
        await zoom(1 / 2.2); // far out: must not show it squeezed
        await settled();
        await zoom(3.7);
        await settled();
      });
    });
  }

  test('makes small previews easier to read unless plain previews are asked for', async ({ page }) => {
    await openDeck(page);
    /** Average brightness of a preview, and how many of its pixels are neither white nor the tint. */
    const brightness = () => tile(page, '0:02').locator('canvas.preview[data-ready]').evaluate((c: HTMLCanvasElement) => {
      const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
      return sum / (data.length / 4) / 3;
    });
    const enhanced = await brightness();
    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('plain-previews', ''));
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect.poll(async () => (await tile(page, '0:02').locator('canvas.preview[data-ready]').count()) === 1).toBe(true);
    const plain = await brightness();
    // Text and tint are darker in the enhanced preview; the plain one is as the PDF renders.
    expect(enhanced).toBeLessThan(plain - 0.5);
    await page.evaluate(() => document.querySelector('sectile-viewer')!.removeAttribute('plain-previews'));
    await expect.poll(brightness).toBeCloseTo(enhanced, 1);
  });

  test('follows the system colour scheme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openDeck(page);
    const dark = await page.locator('.bar').evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.emulateMedia({ colorScheme: 'light' });
    const light = await page.locator('.bar').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(dark).not.toBe(light);
    expect(light).toBe('rgb(251, 251, 252)');
  });
});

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
    await expect.poll(() => scroller.evaluate((el) => {
      const viewer = (el.getRootNode() as ShadowRoot).host as unknown as { _scrollTop: number };
      return Math.abs(viewer._scrollTop - el.scrollTop);
    })).toBeLessThan(1);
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

test.describe('lightbox', () => {
  test('changes to the next and the previous slide at once, sharp', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:05').locator('.thumb').dblclick();
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    await page.waitForTimeout(1200); // the neighbours are made ahead
    // Within the update that the key press starts, no timer or frame later: the new label and a sharp picture, never a rough one.
    const stepped = (key: string) => page.evaluate(async (pressed) => {
      const viewer = document.querySelector('sectile-viewer')!;
      const lightbox = viewer.shadowRoot!.querySelector('sectile-lightbox')!;
      const canvas = lightbox.shadowRoot!.querySelector('canvas')!;
      const before = canvas.toDataURL();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: pressed, bubbles: true, cancelable: true }));
      await viewer.updateComplete;
      await lightbox.updateComplete;
      return {
        label: lightbox.shadowRoot!.querySelector('[data-testid=lightbox-label]')!.textContent,
        sharp: canvas.dataset.sharp, changed: canvas.toDataURL() !== before, wide: canvas.width > 600,
      };
    }, key);
    expect(await stepped('ArrowRight')).toEqual({ label: '0:06', sharp: 'true', changed: true, wide: true });
    await page.waitForTimeout(1200);
    expect(await stepped('ArrowLeft')).toEqual({ label: '0:05', sharp: 'true', changed: true, wide: true });
  });

  test('shows path and label, steps through overlays, closes on the last frame', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:03').getByTestId('steps-badge').click();
    await tile(page, '0:03').first().locator('.thumb').dblclick();
    await expect(dialog(page)).toHaveAttribute('open', '');
    await expect(lightboxLabel(page)).toHaveText('0:03');
    await expect(page.getByTestId('lightbox-path'))
      .toHaveText('0. Organization › 1. Organization part 1 › Anchorage Models 0.1.2');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('1 / 3');
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    // The double click selected the slide on its way; the address names both.
    expect(new URL(page.url()).hash).toBe('#p=0:03&sel=0:03');

    await page.keyboard.press('ArrowRight');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('2 / 3');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('3 / 3');
    await page.keyboard.press('ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('0:04');
    // The address follows the slide shown, without new history entries.
    expect(new URL(page.url()).hash).toBe('#p=0:04&sel=0:03');
    expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(2);
    await page.keyboard.press('ArrowLeft');
    await expect(lightboxLabel(page)).toHaveText('0:03');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('3 / 3');

    for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowDown');
    await expect(lightboxLabel(page)).toHaveText('0:09');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await expect(tile(page, '0:09')).toBeInViewport();
    await expect(tile(page, '0:09').locator('.thumb')).toBeFocused();
    // The single selected slide followed to the slide the lightbox was left on.
    expect(new URL(page.url()).hash).toBe('#sel=0:09');
  });

  test('takes the arrow keys also when focus is not in the dialog', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:06').locator('.thumb').dblclick();
    await expect(lightboxLabel(page)).toHaveText('0:06');
    // Some browsers leave focus on the page when a dialog opens; a click beside the controls does too.
    await page.evaluate(() => {
      let active: Element | null = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      (active as HTMLElement | null)?.blur();
    });
    await page.keyboard.press('ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('0:07');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(lightboxLabel(page)).toHaveText('0:05');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('2 / 2');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('1 / 2');
    await page.keyboard.press('Shift+ArrowDown');
    await expect(lightboxLabel(page)).toHaveText('0:06');
    // The grid behind does not react to the keys (no zoom on "+").
    const width = (await tile(page, '0:06').boundingBox())?.width;
    await page.keyboard.press('+');
    expect((await tile(page, '0:06').boundingBox())?.width).toBe(width);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await expect(tile(page, '0:06').locator('.thumb')).toBeFocused();
  });

  test('closes on a click outside the slide', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').dblclick();
    await expect(dialog(page)).toHaveAttribute('open', '');
    await page.locator('sectile-lightbox .stage').click({ position: { x: 3, y: 3 } });
    await expect(dialog(page)).not.toHaveAttribute('open', '');
  });

  test('keeps focus inside', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').dblclick();
    await expect(dialog(page)).toHaveAttribute('open', '');
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      const where = await page.evaluate(() => {
        const viewer = document.querySelector('sectile-viewer')!.shadowRoot!;
        const inGrid = viewer.activeElement && viewer.activeElement.tagName !== 'SECTILE-LIGHTBOX';
        return inGrid ? 'grid' : 'lightbox-or-browser';
      });
      expect(where).toBe('lightbox-or-browser');
    }
  });

  test('makes PDF links work', async ({ page, context }) => {
    await context.route('https://example.org/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Example</title>' }));
    await openDeck(page);
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 1500; });
    await tile(page, '1:02').locator('.thumb').dblclick();
    const links = page.locator('sectile-lightbox .pdf-link');
    await expect(links).toHaveCount(2);

    const web = links.nth(1);
    await expect(web).toHaveAttribute('href', 'https://example.org/');
    await expect(web).toHaveAttribute('target', '_blank');
    const [popup] = await Promise.all([context.waitForEvent('page'), web.click()]);
    await popup.waitForLoadState();
    expect(popup.url()).toBe('https://example.org/');
    await expect(dialog(page)).toHaveAttribute('open', '');

    await links.nth(0).click();
    await expect(lightboxLabel(page)).toHaveText('3:01');
  });

  test('shows a linked frame as in the handout, a linked step as it is (scenarios: Link to a frame with steps, Link to a later step, Link to a frame of one page)', async ({ page }) => {
    await openDeck(page, './?file=links.pdf');
    const steps = page.locator('sectile-lightbox .steps');
    const links = page.locator('sectile-lightbox .pdf-link');
    const from = async () => {
      expect(await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { open(l: string): boolean }).open('1'))).toBe(true);
      await expect(lightboxLabel(page)).toHaveText('1');
      await expect(links).toHaveCount(3);
    };

    await from();
    await links.nth(0).click();
    await expect(lightboxLabel(page)).toHaveText('2');
    await expect(steps).toHaveText('3 / 3');

    await from();
    await links.nth(1).click();
    await expect(lightboxLabel(page)).toHaveText('2');
    await expect(steps).toHaveText('2 / 3');

    await from();
    await links.nth(2).click();
    await expect(lightboxLabel(page)).toHaveText('3');
    await expect(steps).toHaveCount(0);
  });

  test('lets the host cancel the selection', async ({ page }) => {
    await openDeck(page);
    await page.evaluate(() => {
      document.querySelector('sectile-viewer')!.addEventListener('select', (event) => {
        event.preventDefault();
        (window as unknown as Record<string, unknown>).__selected = (event as CustomEvent).detail;
      });
    });
    await tile(page, '0:03').locator('.thumb').dblclick();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __selected?: unknown }).__selected))
      .toEqual({ frameIndex: 4, step: 2, pageIndex: 6, pageLabel: '0:03', title: 'Anchorage Models 0.1.2' });
    await expect(dialog(page)).not.toHaveAttribute('open', '');
  });
});

test.describe('navigation', () => {
  test('table of contents jumps and the bar shows the current section', async ({ page }) => {
    await openDeck(page);
    await expect(page.getByTestId('crumbs')).toHaveText('Fixture Deck');
    await page.getByTestId('toc-toggle').click();
    const toc = page.getByTestId('toc');
    await toc.getByRole('button', { name: '2. Introduction part 2', exact: true }).click();
    await expect(page.getByTestId('crumbs').locator('.crumb')).toHaveText(['1. Introduction', '2. Introduction part 2']);
    await expect(toc.locator('[aria-current]')).toHaveText('2. Introduction part 2');
    const top = await heading(page, '2. Introduction part 2').evaluate((el) =>
      el.getBoundingClientRect().top - el.closest('.scroller')!.getBoundingClientRect().top);
    expect(top).toBeLessThan(20);

    await toc.getByRole('button', { name: '3. Cartography', exact: true }).click();
    await expect(page.getByTestId('crumbs').locator('.crumb')).toHaveText(['3. Cartography']);
    await page.getByTestId('toc-toggle').click();
    await expect(toc).toHaveCount(0);
  });

  test('opens a deep link and marks the slide', async ({ page }) => {
    await openDeck(page, './#p=2:05');
    await expect(tile(page, '2:05')).toBeInViewport();
    await expect(tile(page, '2:05')).toHaveClass(/marked/);
    // Changing the fragment moves on.
    await page.evaluate(() => { window.location.hash = '#p=3:10'; });
    await expect(tile(page, '3:10')).toBeInViewport();
    await expect(tile(page, '3:10')).toHaveClass(/marked/);
  });

  test('marks only a slide reached by link, and not for ever', async ({ page }) => {
    await openDeck(page);
    // Opening and closing a slide leaves no mark behind, also not after a reload.
    await tile(page, '0:04').locator('.thumb').dblclick();
    await expect(dialog(page)).toHaveAttribute('open', '');
    expect(new URL(page.url()).hash).toContain('p=0:04');
    await page.keyboard.press('Escape');
    expect(new URL(page.url()).hash).not.toContain('p=');
    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page.locator('.tile.marked')).toHaveCount(0);

    // A link to a slide marks it; the mark goes when the reader selects something.
    await page.goto('./#p=0:06');
    await page.reload();
    await expect(tile(page, '0:06')).toHaveClass(/marked/);
    await tile(page, '0:03').locator('.thumb').click();
    await expect(page.locator('.tile.marked')).toHaveCount(0);
    await expect(tile(page, '0:03')).toHaveClass(/selected/);
  });

  test('says when a linked slide does not exist', async ({ page }) => {
    await openDeck(page, './#p=99:99');
    await expect(page.getByTestId('note')).toHaveText('Slide 99:99 was not found.');
    await expect(tile(page, '1')).toBeInViewport();
  });

  test('copies a link to a slide', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard can only be read back in Chromium');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openDeck(page, './?file=deck.pdf');
    await tile(page, '0:04').hover();
    await tile(page, '0:04').locator('.copy').click();
    await expect(page.getByTestId('note')).toHaveText('Link to slide 0:04 copied.');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(/\/\?file=deck\.pdf#p=0:04$/);
  });

  test('shows copy link on the tile pointed at only (scenario: Pointer on a tile)', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:04').hover();
    await expect(tile(page, '0:04').locator('.copy')).toHaveCSS('opacity', '1');
    await expect(tile(page, '0:02').locator('.copy')).toHaveCSS('opacity', '0');
  });

  test('goes to a slide on request of the host', async ({ page }) => {
    await openDeck(page);
    const result = await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer') as HTMLElement & { goTo(label: string): boolean };
      return [viewer.goTo('3:05'), viewer.goTo('nope')];
    });
    expect(result).toEqual([true, false]);
    await expect(tile(page, '3:05')).toBeInViewport();
  });

  test('collapses and expands sections', async ({ page }) => {
    await openDeck(page);
    await expect(tile(page, '0:02')).toBeVisible();
    await heading(page, '1. Organization part 1').getByRole('button').click();
    await expect(tile(page, '0:02')).toHaveCount(0);
    await expect(heading(page, '2. Organization part 2')).toBeVisible();
    await heading(page, '1. Organization part 1').getByRole('button').click();
    await expect(tile(page, '0:02')).toBeVisible();

    // The fixture deck holds sections: the button folds their slides into piles first, then everything.
    await page.getByTestId('collapse-all').click();
    await expect(page.getByTestId('collapse-all')).toHaveAttribute('aria-label', 'Collapse all sections');
    await page.getByTestId('collapse-all').click();
    await expect(page.locator('h1')).toHaveCount(4);
    await expect(page.locator('h2')).toHaveCount(0);
    await expect(page.locator('.tile')).toHaveCount(2); // the leading group has no heading to fold
    await page.getByTestId('collapse-all').click();
    await expect(page.locator('h2').first()).toBeVisible();
  });
});

test.describe('search', () => {
  test('filters to matching slides, tolerating a typo', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('search').fill('kerberso');
    await expect(page.locator('.tile')).toHaveCount(1);
    await expect(tile(page, '2:03')).toBeVisible();
    await expect(page.getByRole('heading')).toHaveText(['2. Tidal Modelling', '1. Tidal Modelling part 1']);
    await expect(page.getByTestId('search-status')).toHaveText('1 of 54');
    const filters = await page.evaluate(() => (window as unknown as { __filters: { count: number }[] }).__filters);
    expect(filters[filters.length - 1]).toEqual({ query: 'kerberso', count: 1, total: 54 });

    await page.getByTestId('search').fill('');
    await expect(tile(page, '0:02')).toBeVisible();
    await expect(page.locator('h1').first()).toHaveText('0. Organization');
  });

  test('keeps a whole section when its heading matches', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search').fill('tidal modelling');
    await expect(page.getByTestId('search-status')).toContainText('13 of 54');
    await expect(page.locator('h1')).toHaveText(['2. Tidal Modelling']);
    await expect(tile(page, '2:01')).toBeVisible();
  });

  test('says when nothing matches', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search').fill('zzzzqqqq');
    await expect(page.getByTestId('empty')).toContainText('No slide matches');
    await expect(page.locator('.tile')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(tile(page, '0:02')).toBeVisible();
  });

  test('steps through the filtered slides only', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('search').fill('signatures');
    await expect(page.getByTestId('search-status')).toContainText('of 54');
    const labels = await page.locator('.tile').evaluateAll((tiles) => tiles.map((t) => t.getAttribute('data-label')));
    expect(labels.length).toBeGreaterThan(1);
    await page.locator('.tile .thumb').first().dblclick();
    await page.keyboard.press('Shift+ArrowDown');
    await expect(lightboxLabel(page)).toHaveText(labels[1]!);
  });
});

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
    await expect(page.getByTestId('selection')).toContainText('1 slide');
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
    await expect(page.getByTestId('selection')).toContainText('5 slides');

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
      await expect(page.getByTestId('note')).toHaveText('Copied: 0:02-0:04, 0:08');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('0:02-0:04, 0:08');
    }
    await page.getByTestId('selection-clear').click();
    await expect(page.locator('.tile.selected')).toHaveCount(0);
    await expect(page.getByTestId('selection')).toHaveCount(0);
    expect(hash(page)).toBe('');

    await tile(page, '0:02').locator('.thumb').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.tile.selected')).toHaveCount(0);
  });

  test('reads a selection from the address and keeps it across a reload', async ({ page }) => {
    await openDeck(page, './#sel=1:02-1:04,2:01');
    await expect(tile(page, '1:02')).toBeInViewport(); // the first selected slide is brought into view
    await expect(page.getByTestId('selection-text')).toHaveText('1:02-1:04, 2:01');
    expect(await selectedLabels(page)).toEqual(expect.arrayContaining(['1:02', '1:03', '1:04']));
    await expect(page.getByTestId('selection')).toContainText('4 slides');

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
    await expect(page.getByTestId('selection')).toContainText('13 slides');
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
    await page.getByTestId('selection-hide').click();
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
    await page.getByTestId('minimap-toggle').click();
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
});

test.describe('links between slides', () => {
  test.beforeEach(async ({ page }) => { await withSelectionPanel(page); });

  // The fixture: 2:02 links to 0:02 and 3:01; 0:06 and 3:02 link to 2:02; 1:02 links to 3:01.
  const related = (page: Page, kind: 'link-to' | 'link-from') =>
    page.locator(`.tile.${kind}`).evaluateAll((tiles) => [...new Set(tiles.map((t) => t.getAttribute('data-label')))]);
  const select = (page: Page, text: string) => page.evaluate((t) => {
    (document.querySelector('sectile-viewer') as unknown as { selection: string }).selection = t;
  }, text);

  test('shows where the selected slide links to and where it is linked from', async ({ page }) => {
    await openDeck(page);
    await textRead(page); // links are read in the same pass as the slide text
    await select(page, '2:02');
    await expect(page.getByTestId('links-to')).toHaveText('links to 2');
    await expect(page.getByTestId('linked-from')).toHaveText('linked from 2');

    // The chips go through the slides, round and round.
    await page.getByTestId('links-to').click();
    await expect(tile(page, '0:02')).toBeInViewport();
    await expect(tile(page, '0:02')).toHaveClass(/link-to/);
    await expect(tile(page, '0:02').getByTestId('tag-to')).toBeVisible();
    expect(await related(page, 'link-from')).toContain('0:06');
    await page.getByTestId('links-to').click();
    await expect(tile(page, '3:01')).toBeInViewport();
    await expect(tile(page, '3:01')).toHaveClass(/link-to/);
    await expect(tile(page, '3:02')).toHaveClass(/link-from/);
    await expect(tile(page, '3:02').getByTestId('tag-from')).toBeVisible();
    await page.getByTestId('links-to').click();
    await expect(tile(page, '0:02')).toBeInViewport();

    // The selected slide itself carries no relation, and a slide without links shows no chips.
    await page.getByTestId('linked-from').click();
    await expect(tile(page, '0:06')).toBeInViewport();
    await select(page, '0:04');
    await expect(page.getByTestId('selection')).toBeVisible();
    await expect(page.getByTestId('links-to')).toHaveCount(0);
    await expect(page.getByTestId('linked-from')).toHaveCount(0);
    await expect(page.locator('.tile.link-to, .tile.link-from')).toHaveCount(0);
  });

  test('adds the related slides to the selection with Shift, and tells the host', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await select(page, '2:02');
    await page.getByTestId('linked-from').click({ modifiers: ['Shift'] });
    await expect(page.getByTestId('selection-text')).toHaveText('0:06, 2:02, 3:02');
    // Links inside the selection no longer count; what is left points out of it.
    await expect(page.getByTestId('linked-from')).toHaveCount(0);
    await expect(page.getByTestId('links-to')).toHaveText('links to 2');

    const links = await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer') as unknown as { linksOf(l: string): unknown };
      return [viewer.linksOf('2:02'), viewer.linksOf('3:01'), viewer.linksOf('0:04'), viewer.linksOf('nope')];
    });
    expect(links).toEqual([
      { to: ['0:02', '3:01'], from: ['0:06', '3:02'] },
      { to: [], from: ['1:02', '2:02'] },
      { to: [], from: [] },
      { to: [], from: [] },
    ]);
  });

  test('hides all slides that are not linked with the selection, on request', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    const shown = () => page.locator('.tile').evaluateAll((tiles) => [...new Set(tiles.map((t) => t.getAttribute('data-label')))]);
    await select(page, '2:02');
    const toggle = page.getByTestId('related-only');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    // The selected slide, the two it links to and the two that link to it; nothing else.
    await expect.poll(shown).toEqual(['0:02', '0:06', '2:02', '3:01', '3:02']);
    await expect(tile(page, '2:02')).toHaveClass(/selected/);
    await expect(tile(page, '0:02')).toHaveClass(/link-to/);
    await expect(tile(page, '3:02')).toHaveClass(/link-from/);
    // Sections without any of them are gone; the map still shows the whole deck.
    await expect(page.locator('h2', { hasText: '2. Organization part 2' })).toBeVisible();
    await expect(page.locator('h2', { hasText: '3. Organization part 3' })).toHaveCount(0);
    await expect(page.locator('sectile-minimap .strip')).toHaveAttribute('data-filtered', 'true');

    // Following a link moves the circle: select 3:01, which 1:02 and 2:02 link to.
    await tile(page, '3:01').locator('.thumb').click();
    await expect.poll(shown).toEqual(['1:02', '2:02', '3:01']);

    // It combines with the search …
    await page.getByTestId('search').fill('trawl');
    await expect.poll(shown).toEqual(['2:02']);
    await page.getByTestId('search').fill('');
    await expect.poll(shown).toEqual(['1:02', '2:02', '3:01']);

    // … and ends with the toggle or with the selection.
    await toggle.click();
    await expect(tile(page, '3:01')).toBeInViewport();
    expect((await shown()).length).toBeGreaterThan(5);
    await toggle.click();
    await expect.poll(shown).toEqual(['1:02', '2:02', '3:01']);
    await page.getByTestId('selection-clear').click();
    await expect(page.locator('h1').first()).toHaveText('0. Organization');
    expect((await shown()).length).toBeGreaterThan(5);
    await select(page, '2:02');
    await expect(page.getByTestId('related-only')).toHaveAttribute('aria-pressed', 'false');
  });

  test('draws the relations into the map', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    const picture = () => page.locator('sectile-minimap canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
    const plain = await picture();
    await select(page, '0:04'); // selected, but no links
    const selectedOnly = await picture();
    expect(selectedOnly).not.toBe(plain);
    await select(page, '2:02');
    // Violet and green appear: count pixels that are neither grey nor the accent blue.
    const colours = await page.locator('sectile-minimap canvas').evaluate((c: HTMLCanvasElement) => {
      const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
      let green = 0;
      let violet = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
        if (g > r + 60 && g > b + 20) green++;
        if (r > g + 50 && b > g + 80) violet++;
      }
      return { green, violet };
    });
    expect(colours.green).toBeGreaterThan(20);
    expect(colours.violet).toBeGreaterThan(20);
  });
});

test.describe('search syntax and options', () => {
  const shownLabels = (page: Page) =>
    page.locator('.tile').evaluateAll((tiles) => tiles.map((t) => t.getAttribute('data-label')));

  test('accepts OR, exclusion and phrases', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    const search = page.getByTestId('search');
    const status = page.getByTestId('search-status');

    await search.fill('keelboat OR elmwood');
    await expect(status).toHaveText('2 of 54');
    expect(await shownLabels(page)).toEqual(['2:03', '3:06']);

    await search.fill('keelboat | elmwood -curves');
    await expect(status).toHaveText('1 of 54');
    expect(await shownLabels(page)).toEqual(['2:03']);

    // The whole chapter but the slide with that phrase.
    await search.fill('cartography');
    await expect(status).toHaveText('13 of 54');
    await search.fill('cartography -"elmwood keels"');
    await expect(status).toHaveText('12 of 54');
    await search.fill('cartography -"curves elmwood"');
    await expect(status).toHaveText('13 of 54');

    await search.fill('"tickets expire"');
    await expect(status).toHaveText('1 of 54');
    await search.fill('"expire tickets"');
    await expect(status).toHaveText('0 of 54');

    // Only an exclusion: everything else stays.
    await search.fill('-cartography');
    await expect(status).toHaveText('41 of 54');
    await expect(page.locator('h1', { hasText: '3. Cartography' })).toHaveCount(0);
  });

  test('explains the syntax in a panel that closes again', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search-options').click();
    const panel = page.getByTestId('search-panel');
    await expect(panel).toContainText('rye OR wheat');
    await expect(panel).toContainText('leave out slides with this word');
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await page.getByTestId('search-options').click();
    await expect(panel).toBeVisible();
    await page.locator('.scroller').click({ position: { x: 300, y: 500 } });
    await expect(panel).toHaveCount(0);
  });

  test('keeps empty sections with a placeholder on request', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('search').fill('keelboat');
    await expect(page.getByRole('heading')).toHaveCount(2); // default: sections without a match are gone
    await expect(page.locator('.ghost')).toHaveCount(0);

    await page.getByTestId('search-options').click();
    await page.getByTestId('keep-empty').check();
    await page.keyboard.press('Escape');
    // The match keeps its place; the kept sections are above and below it.
    await expect(tile(page, '2:03')).toBeInViewport();
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 0; });
    await expect(page.locator('h1', { hasText: '0. Organization' })).toBeVisible();
    await expect(page.locator('h2', { hasText: '1. Organization part 1' })).toBeVisible();
    await expect(page.locator('.ghost').first()).toHaveText('No match in this section');
    // A placeholder has the size of a slide.
    const ghost = (await page.locator('.ghost').first().boundingBox())!;
    await page.getByTestId('search').fill('');
    await expect(page.locator('.ghost')).toHaveCount(0);
    const slide = (await tile(page, '0:02').boundingBox())!;
    expect(ghost.width).toBeCloseTo(slide.width, 0);
    expect(ghost.height).toBeCloseTo(slide.height, 0);

    // The match itself is still there, under its heading, without a placeholder beside it.
    await page.getByTestId('search').fill('keelboat');
    await expect(page.getByTestId('search-status')).toHaveText('1 of 54');
    await page.getByTestId('toc-toggle').click();
    await page.getByTestId('toc').getByRole('button', { name: '1. Tidal Modelling part 1', exact: true }).click();
    await expect(tile(page, '2:03')).toBeVisible();
    await expect(page.locator('[data-ghost]')).not.toHaveCount(0);
    const section = page.locator('h2', { hasText: '1. Tidal Modelling part 1' });
    const gap = await section.evaluate((el) => {
      const root = el.getRootNode() as ShadowRoot;
      const next = [...root.querySelectorAll('.row')].filter((r) => r.getBoundingClientRect().top > el.getBoundingClientRect().top)
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
      return next.hasAttribute('data-ghost');
    });
    expect(gap).toBe(false);

    // The host can set the same by attribute.
    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('empty-sections', 'hide'));
    await expect(page.locator('.ghost')).toHaveCount(0);
  });
});

test.describe('chapter colours', () => {
  const bandColours = (page: Page) => page.locator('.band').evaluateAll((bands) =>
    bands.map((b) => [b.getAttribute('data-chapter'), getComputedStyle(b).backgroundColor]));
  /** The strong chapter colour: the spine at the left edge of a chapter's stretch. */
  const spines = (page: Page) => page.locator('.band').evaluateAll((bands) =>
    bands.map((b) => [b.getAttribute('data-chapter'), getComputedStyle(b).borderLeftColor]));

  test('gives each chapter its own background, from its heading to the next chapter', async ({ page }) => {
    await openDeck(page);
    const first = page.locator('.band[data-chapter="0"]');
    await expect(first).toBeVisible();
    // The band starts at the chapter heading and spans the full width of the grid.
    const band = (await first.boundingBox())!;
    const heading = (await page.locator('h1', { hasText: '0. Organization' }).boundingBox())!;
    expect(Math.abs(band.y - heading.y)).toBeLessThan(2);
    expect(band.width).toBeCloseTo(await page.locator('.scroller').evaluate((el) => el.clientWidth), 0);
    // Slides before the first chapter have the plain background.
    expect((await tile(page, '1').boundingBox())!.y).toBeLessThan(band.y);

    // The next chapter follows without a gap, in another colour.
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 900; });
    await expect(page.locator('.band[data-chapter="1"]')).toBeVisible();
    const colours = new Map(await bandColours(page) as [string, string][]);
    expect(colours.get('0')).not.toBe(colours.get('1'));
    const a = (await page.locator('.band[data-chapter="0"]').boundingBox())!;
    const b = (await page.locator('.band[data-chapter="1"]').boundingBox())!;
    expect(Math.abs(a.y + a.height - b.y)).toBeLessThan(1);
    const next = (await page.locator('h1', { hasText: '1. Introduction' }).boundingBox())!;
    expect(Math.abs(b.y - next.y)).toBeLessThan(2);
  });

  test('uses the same colours in the table of contents and keeps them under a filter', async ({ page }) => {
    await openDeck(page);
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect(page.locator('.band[data-chapter="3"]')).toBeVisible();
    const grid = new Map(await bandColours(page) as [string, string][]);
    const spine = new Map(await spines(page) as [string, string][]);
    expect(spine.get('3')).not.toBe(grid.get('3'));
    await page.getByTestId('toc-toggle').click();
    // Every entry of a chapter carries the chapter's colour at its left edge.
    const entry = page.getByTestId('toc').getByRole('button', { name: '2. Cartography part 2', exact: true });
    expect(await entry.evaluate((el) => getComputedStyle(el).borderLeftColor)).toBe(spine.get('3'));
    const other = page.getByTestId('toc').getByRole('button', { name: '0. Organization', exact: true });
    expect(await other.evaluate((el) => getComputedStyle(el).borderLeftColor)).not.toBe(spine.get('3'));

    // Filtered down to the last chapter, it keeps its colour.
    await page.getByTestId('search').fill('cartography');
    await expect(page.getByTestId('search-status')).toContainText('13 of 54');
    await expect(page.locator('.band')).toHaveCount(1);
    expect((await bandColours(page))[0]).toEqual(['3', grid.get('3')]);
  });
});

test.describe('map of the deck', () => {
  const scrollTop = (page: Page) => page.locator('.scroller').evaluate((el) => el.scrollTop);

  test('shows where the reader is and moves the grid on click and drag', async ({ page }) => {
    await openDeck(page);
    const map = page.getByTestId('minimap');
    const view = page.getByTestId('minimap-view');
    await expect(map).toBeVisible();
    const box = (await map.boundingBox())!;
    expect(box.x + box.width).toBeCloseTo(1280, 0); // at the right edge

    // The frame in the map covers the share of the grid that is visible, from the top.
    const start = (await view.boundingBox())!;
    expect(start.y).toBeCloseTo(box.y, 0);
    // The map keeps the grid's proportions unless the deck is too long for its height.
    const expected = await page.locator('.scroller').evaluate((el, map) =>
      el.clientHeight * Math.min(map.width / el.clientWidth, map.height / el.scrollHeight), box);
    expect(Math.abs(start.height - expected)).toBeLessThan(2);

    // A click below the frame brings that part of the deck into view, centred.
    // (The fixture deck is short: its picture ends above the bottom of the map.)
    const picture = await page.locator('.scroller').evaluate((el, map) =>
      el.scrollHeight * Math.min(map.width / el.clientWidth, map.height / el.scrollHeight), box);
    const target = box.y + picture * 0.6;
    await page.mouse.click(box.x + box.width / 2, target);
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(1000);
    const moved = (await view.boundingBox())!;
    expect(Math.abs(moved.y + moved.height / 2 - target)).toBeLessThan(3);
    await expect(tile(page, '0:02')).toHaveCount(0);

    // Dragging the frame scrolls along.
    const before = await scrollTop(page);
    await page.mouse.move(box.x + 20, moved.y + moved.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 20, moved.y + moved.height / 2 - 40, { steps: 4 });
    await page.mouse.up();
    await expect.poll(() => scrollTop(page)).toBeLessThan(before - 300);

    // Scrolling the grid moves the frame.
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 0; });
    await expect.poll(async () => (await view.boundingBox())!.y).toBeCloseTo(box.y, 0);
  });

  test('keeps the whole deck under a search and goes to the nearest match', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    const strip = page.locator('sectile-minimap .strip');
    const view = page.getByTestId('minimap-view');
    const map = (await page.getByTestId('minimap').boundingBox())!;
    await expect(strip).toHaveAttribute('data-filtered', 'false');
    const pictureOf = () => page.locator('sectile-minimap canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
    const whole = await pictureOf();

    // Two matches far apart: one in chapter 2, one in chapter 3.
    await page.getByTestId('search').fill('keelboat OR elmwood');
    await expect(page.getByTestId('search-status')).toHaveText('2 of 54');
    await expect(strip).toHaveAttribute('data-filtered', 'true');
    expect(await pictureOf()).not.toBe(whole); // same deck, other slides shaded

    // The frame spans the slides that are visible in the grid: here both matches, which lie
    // far apart in the deck, so the frame is much taller than the two rows the grid shows.
    await expect(tile(page, '2:03')).toBeInViewport();
    await expect(tile(page, '3:06')).toBeInViewport();
    const span = (await view.boundingBox())!;
    const gridShare = await page.locator('.scroller').evaluate((el) => el.scrollHeight / el.clientHeight);
    expect(gridShare).toBeLessThanOrEqual(1); // the filtered grid fits the window
    expect(span.y).toBeGreaterThan(map.y + 60); // it starts where chapter 2 lies, not at the top
    expect(span.height).toBeGreaterThan(20);

    // Shrink the window so only one match fits, then point at the end of the deck in the map.
    await page.setViewportSize({ width: 1280, height: 420 });
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 0; });
    await expect(tile(page, '3:06')).not.toBeInViewport();
    const small = (await page.getByTestId('minimap').boundingBox())!;
    const picture = await page.locator('.scroller').evaluate((el, m) => m.width / el.clientWidth, small);
    const deckHeight = await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer') as unknown as { model: { frames: unknown[] } };
      return viewer.model.frames.length;
    });
    expect(deckHeight).toBe(54);
    await page.mouse.click(small.x + small.width / 2, small.y + Math.min(small.height - 4, 3688 * picture * 0.95));
    await expect(tile(page, '3:06')).toBeInViewport();

    // Clearing the search gives the plain map back.
    await page.getByTestId('search').fill('');
    await expect(strip).toHaveAttribute('data-filtered', 'false');
  });

  test('can be switched off and stays off on the next visit', async ({ page }) => {
    await openDeck(page);
    const toggle = page.getByTestId('minimap-toggle');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const wide = await page.locator('.scroller').evaluate((el) => el.clientWidth);
    await toggle.click();
    await expect(page.getByTestId('minimap')).toHaveCount(0);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => page.locator('.scroller').evaluate((el) => el.clientWidth)).toBeGreaterThan(wide + 50);

    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page.getByTestId('minimap')).toHaveCount(0);
    await page.getByTestId('minimap-toggle').click();
    await expect(page.getByTestId('minimap')).toBeVisible();
  });

  test('follows the host attribute and is hidden from assistive technology', async ({ page }) => {
    await page.goto('./embed.html');
    await expect(page.locator('#a canvas.preview[data-ready]').first()).toBeVisible();
    // Both viewers are narrow, so neither shows the map unless the host asks for it.
    await expect(page.locator('sectile-minimap')).toHaveCount(0);
    await page.evaluate(() => document.querySelector('#b')!.setAttribute('minimap', 'on'));
    await expect(page.locator('#b sectile-minimap')).toHaveCount(1);
    await page.evaluate(() => document.querySelector('#b')!.setAttribute('minimap', 'off'));
    await expect(page.locator('#b sectile-minimap')).toHaveCount(0);
    await page.evaluate(() => document.querySelector('#b')!.setAttribute('minimap', 'on'));
    await expect(page.locator('#b sectile-minimap .strip')).toHaveAttribute('aria-hidden', 'true');
  });

  test('is off on a narrow screen until asked for', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await openDeck(page);
    await expect(page.getByTestId('minimap')).toHaveCount(0);
    await page.getByTestId('minimap-toggle').click();
    await expect(page.getByTestId('minimap')).toBeVisible();
  });
});

test.describe('place', () => {
  type Viewer = { place: { slide: string; fraction?: number; offset?: number } | null };
  const placeOf = (page: Page) => page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as Viewer).place);
  const setPlace = (page: Page, place: Viewer['place']) => page.evaluate((p) => {
    (document.querySelector('sectile-viewer') as unknown as Viewer).place = p;
  }, place);
  // Far away while the tile is not there (tiles come and go as the grid is drawn), so that polling tries again.
  const topOf = async (page: Page, label: string) => {
    const scroller = await page.locator('.scroller').boundingBox();
    const box = await tile(page, label).boundingBox({ timeout: 1000 }).catch(() => null);
    return scroller && box ? box.y - scroller.y : Number.POSITIVE_INFINITY;
  };

  test('reads and sets the slide at the top of the grid, also before the slides are known', async ({ page }) => {
    await openDeck(page);
    expect((await placeOf(page))!.slide).toBe('1');
    await setPlace(page, { slide: '2:07', fraction: 0, offset: 0 });
    await expect.poll(async () => Math.round(await topOf(page, '2:07'))).toBeLessThanOrEqual(30);
    // The place names the first slide of the row at the top: the row of 2:07.
    const place = (await placeOf(page))!;
    expect(Math.round(await topOf(page, place.slide))).toBe(Math.round(await topOf(page, '2:07')));

    // Set again on a fresh page before its PDF is read: the grid opens there.
    await page.evaluate(() => {
      const old = document.querySelector('sectile-viewer')!;
      const viewer = document.createElement('sectile-viewer') as HTMLElement & Viewer & { src: string };
      viewer.style.height = '100vh';
      old.replaceWith(viewer);
      viewer.place = { slide: '1:06', fraction: 0, offset: 0 };
      viewer.src = 'deck.pdf';
    });
    await expect(tile(page, '1:06')).toBeVisible();
    await expect.poll(async () => Math.round(await topOf(page, '1:06'))).toBeLessThanOrEqual(30);
    const there = (await placeOf(page))!.slide;
    // A place that names no slide changes nothing.
    await setPlace(page, { slide: 'nope' });
    expect((await placeOf(page))!.slide).toBe(there);
  });
});

test.describe('robustness', () => {
  test('finds matches inside collapsed sections', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('collapse-all').click(); // the piles
    await page.getByTestId('collapse-all').click(); // everything
    await expect(page.locator('h2')).toHaveCount(0);
    await page.getByTestId('search').fill('keelboat');
    await expect(tile(page, '2:03')).toBeVisible();
    await expect(page.locator('.tile')).toHaveCount(1);
  });

  test('announces every change of the search result', async ({ page }) => {
    await openDeck(page);
    const queries = ['signatures', 'exchange', 'zzzzqqqq', ''];
    for (const query of queries) {
      await page.getByTestId('search').fill(query);
      await expect.poll(async () => {
        const filters = await page.evaluate(() => (window as unknown as { __filters?: { query: string }[] }).__filters ?? []);
        return filters[filters.length - 1]?.query;
      }).toBe(query);
    }
    const filters = await page.evaluate(() => (window as unknown as { __filters: { query: string; count: number; total: number }[] }).__filters);
    expect(filters.map((f) => f.query)).toEqual(queries);
    expect(filters[2]).toEqual({ query: 'zzzzqqqq', count: 0, total: 54 });
    expect(filters[3]).toEqual({ query: '', count: 54, total: 54 });
  });

  test('works again after the element was removed and added back', async ({ page }) => {
    await openDeck(page);
    await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer')!;
      viewer.remove();
      document.body.append(viewer);
    });
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await tile(page, '0:02').locator('.thumb').dblclick();
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    await page.keyboard.press('Escape');
    // Resizing is tracked again.
    await page.setViewportSize({ width: 700, height: 800 });
    await expect.poll(async () => (await page.locator('.row.tiles').nth(2).locator('.tile').count())).toBeLessThanOrEqual(3);
  });

  test('shows another PDF after the source changes, also in the lightbox', async ({ page }) => {
    await openDeck(page, './?file=small.pdf');
    await page.locator('.tile .thumb').first().dblclick();
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    const before = await page.locator('sectile-lightbox canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
    await page.keyboard.press('Escape');
    await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as { src: string }).src = 'plain.pdf'; });
    await expect(page.locator('.tile .label')).toHaveText(['1', '2', '3', '4', '5']);
    await page.locator('.tile .thumb').first().dblclick();
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    const after = await page.locator('sectile-lightbox canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
    expect(after).not.toBe(before);
    // plain.pdf is portrait: the slide box follows the page, not the first deck.
    const box = (await page.locator('sectile-lightbox .slide').boundingBox())!;
    expect(box.height).toBeGreaterThan(box.width);
  });

  test('makes the previews of the slides out of view ahead, once the page is idle', async ({ page }) => {
    await openDeck(page);
    const held = () => page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { previews: { held: number } }).previews.held);
    const shown = await page.locator('.tile').count();
    // Not all at once: first what is in view. Then, after the text is read, all others, one by one.
    await expect.poll(held, { timeout: 30000 }).toBe(54);
    expect(shown).toBeLessThan(54);
    // A jump to the far end finds the previews there: painted in the very next frame.
    const ready = await page.evaluate(async () => {
      const root = document.querySelector('sectile-viewer')!.shadowRoot!;
      const scroller = root.querySelector('.scroller')!;
      scroller.scrollTop = scroller.scrollHeight;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await (document.querySelector('sectile-viewer') as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const all = [...root.querySelectorAll<HTMLCanvasElement>('canvas.preview')];
      return { all: all.length, ready: all.filter((canvas) => canvas.dataset.ready).length };
    });
    expect(ready.all).toBeGreaterThan(0);
    expect(ready.ready).toBe(ready.all);
  });

  test('renders previews sharp at a remembered zoom level', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('sectile.zoom', '600'));
    await openDeck(page);
    const first = page.locator('canvas.preview[data-ready]').first();
    const css = (await first.boundingBox())!.width;
    expect(css).toBeCloseTo(600, 0);
    await expect.poll(() => first.evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThanOrEqual(css * 0.9);
  });

  test('says in the lightbox that a link was copied', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard permission can only be granted in Chromium');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openDeck(page);
    await tile(page, '0:04').locator('.thumb').dblclick();
    await page.getByRole('button', { name: 'Copy link to this slide' }).click();
    await expect(page.getByTestId('lightbox-note')).toHaveText('Link to slide 0:04 copied.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/#p=0:04$/);
  });

  test('keeps arrow keys working on the last slide', async ({ page }) => {
    await openDeck(page, './?file=small.pdf');
    await page.locator('.tile .thumb').last().dblclick();
    await page.locator('sectile-lightbox .nav.next').click({ force: true });
    await expect(page.locator('sectile-lightbox .nav.next')).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(lightboxLabel(page)).toHaveText('d');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
  });

  test('zoom keys work right after the page has loaded', async ({ page }) => {
    await openDeck(page);
    const width = async () => (await tile(page, '0:02').boundingBox())!.width;
    const start = await width();
    await page.keyboard.press('+');
    await expect.poll(width).toBeGreaterThan(start);
  });
});

test.describe('standalone page', () => {
  test('shows another file from the same folder', async ({ page }) => {
    await openDeck(page, './?file=sheet.pdf');
    await expect(page).toHaveTitle('Exercise Sheets');
    await expect(page.locator('h1').first()).toHaveText('1. Part 1');
    // The problems share their pages: no headings over nothing, but named on the page's card
    // and listed in the contents, which lead to the page.
    await expect(page.locator('h2')).toHaveCount(0);
    await expect(page.locator('.tile[data-label="1"] .title')).toHaveText(/^1\.1: Problem 1 · 1\.2: /);
    await page.getByTestId('toc-toggle').click();
    const part = page.getByTestId('toc-part').filter({ hasText: '2.1: Problem 4' });
    await expect(part.locator('.part-page')).toHaveText('2');
    await part.click();
    await expect(page.locator('.tile[data-label="2"]')).toHaveClass(/marked/);
    await expect(page.getByTestId('download')).toHaveAttribute('href', 'sheet.pdf');
  });

  test('shows a PDF without outline, labels and title', async ({ page }) => {
    await openDeck(page, './?file=plain.pdf');
    await expect(page).toHaveTitle('plain.pdf');
    await expect(page.getByRole('heading')).toHaveCount(0);
    await expect(page.locator('.tile .label')).toHaveText(['1', '2', '3', '4', '5']);
    await expect(page.getByTestId('toc-toggle')).toHaveCount(0);
  });

  for (const bad of ['https://example.org/x.pdf', '../secret.pdf', '//example.org/x.pdf', 'notes.txt']) {
    test(`refuses the file name ${bad}`, async ({ page }) => {
      const outside: string[] = [];
      page.on('request', (request) => {
        if (!request.url().startsWith('http://127.0.0.1')) outside.push(request.url());
      });
      await page.goto(`./?file=${encodeURIComponent(bad)}`);
      await expect(page.getByRole('alert')).toContainText('not allowed');
      await expect(page.locator('sectile-viewer')).toHaveCount(0);
      expect(outside).toEqual([]);
    });
  }

  test('names and downloads a PDF by the file name the host gives', async ({ page }) => {
    const about = async () => {
      await page.getByTestId('info-toggle').click();
      return page.getByTestId('info-name');
    };
    await openDeck(page, './kept.html?file=plain.pdf');
    await expect(await about()).toHaveText('plain.pdf');
    await openDeck(page, './kept.html?file=plain.pdf');
    await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as { fileName: string }).fileName = 'notes.pdf'; });
    await expect(await about()).toHaveText('notes.pdf');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
    expect(download.suggestedFilename()).toBe('notes.pdf');
  });

  test('downloads the PDF that is shown', async ({ page }) => {
    await openDeck(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
    expect(download.suggestedFilename()).toBe('deck.pdf');
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true });

  test('shows the grid and opens a slide on tap', async ({ page }) => {
    await openDeck(page);
    await expect(page.locator('h1').first()).toBeVisible();
    // Two columns fill the narrow row on a first visit.
    const first = (await tile(page, '1').boundingBox())!;
    const second = (await tile(page, '2').boundingBox())!;
    expect(second.y).toBe(first.y);
    // Up to the padding of the grid, beside the room kept for a scroll bar. Tiles and the gap
    // are whole pixels, so the row may end up to a pixel per tile and per gap short.
    const edge = await page.locator('.scroller').evaluate((el) => el.getBoundingClientRect().left + el.clientWidth - 12);
    const space = edge - (second.x + second.width);
    expect(space).toBeGreaterThan(-0.5);
    expect(space).toBeLessThan(3);
    await tile(page, '0:02').locator('.thumb').tap();
    await expect(dialog(page)).toHaveAttribute('open', '');
    await page.getByTestId('lightbox-close').tap();
    await expect(dialog(page)).not.toHaveAttribute('open', '');
  });

  test('shows no copy link on tiles, and a tap on the corner opens the slide (scenario: Touch screen)', async ({ page }) => {
    await openDeck(page);
    expect(await page.evaluate(() => matchMedia('(any-hover: hover)').matches)).toBe(false);
    const copies = page.locator('.tile .copy');
    expect(await copies.count()).toBeGreaterThan(0);
    for (const opacity of await copies.evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity))) {
      expect(opacity).toBe('0');
    }
    // The hidden button lies on the top right corner of the slide; the tap goes through it to the tile.
    const corner = (await tile(page, '0:02').locator('.copy').boundingBox())!;
    await page.touchscreen.tap(corner.x + corner.width / 2, corner.y + corner.height / 2);
    await expect(dialog(page)).toHaveAttribute('open', '');
    await expect(lightboxLabel(page)).toContainText('0:02');
    await expect(page.getByRole('button', { name: 'Copy link to this slide' })).toBeVisible();
    await expect(page.getByTestId('note')).not.toHaveText(/copied/);
  });
});

test.describe('keyboard only', () => {
  /** Presses Tab until the focused element matches, and fails after too many presses. */
  async function tabTo(
    page: Page, matches: (el: { tag: string; cls: string; label: string }) => boolean, key = 'Tab',
  ): Promise<void> {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press(key);
      const focused = await page.evaluate(() => {
        let el: Element | null = document.activeElement;
        while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
        return { tag: el?.tagName ?? '', cls: el?.className?.toString() ?? '', label: el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? '' };
      });
      if (matches(focused)) return;
    }
    throw new Error('focus never reached the wanted element');
  }

  test('reaches toolbar, table of contents, headings, tiles and the lightbox', async ({ page }) => {
    await openDeck(page);

    // Focus starts in the grid; the toolbar lies before it.
    await tabTo(page, (el) => el.label === 'Table of contents', 'Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('toc')).toBeVisible();
    // Opening the table of contents moves focus into it.
    await expect(page.getByTestId('toc').locator('.toc-entry').first()).toBeFocused();
    await tabTo(page, (el) => el.cls.includes('toc-entry') && el.label === '1. Introduction');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('crumbs').locator('.crumb')).toHaveText(['1. Introduction']);

    await tabTo(page, (el) => el.cls.includes('heading-button'));
    const name = await page.evaluate(() => {
      const root = document.querySelector('sectile-viewer')!.shadowRoot!;
      return root.activeElement!.textContent!.trim();
    });
    await page.keyboard.press('Space');
    await expect(heading(page, name).getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Space');
    await expect(heading(page, name).getByRole('button')).toHaveAttribute('aria-expanded', 'true');

    await tabTo(page, (el) => el.cls === 'thumb');
    await tabTo(page, (el) => el.cls === 'badge');
    await page.keyboard.press('Enter');
    await expect(page.locator('.badge[aria-expanded="true"]').first()).toBeVisible();

    await tabTo(page, (el) => el.cls === 'thumb');
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toHaveAttribute('open', '');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    const back = await page.evaluate(() => {
      const root = document.querySelector('sectile-viewer')!.shadowRoot!;
      return root.activeElement?.className;
    });
    expect(back).toBe('thumb');
  });

  test('focuses the search box with the slash key', async ({ page }) => {
    await openDeck(page);
    await page.locator('.scroller').focus();
    await page.keyboard.press('/');
    await expect(page.getByTestId('search')).toBeFocused();
  });
});

test.describe('embedded in a host page', () => {
  test('two elements work side by side and host styles stay out', async ({ page }) => {
    await page.goto('./embed.html');
    const a = page.locator('#a');
    const b = page.locator('#b');
    await expect(a.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(b.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page).toHaveTitle('Host page');

    // Settings per element.
    await expect(a.locator('.tile[data-label="c"] .title')).toHaveText('Frame c');
    await expect(a.getByTestId('download')).toHaveCount(0);
    await expect(b.getByTestId('download')).toHaveCount(1);
    expect((await b.locator('.tile').first().boundingBox())!.width).toBeCloseTo(150, 0);
    // No deep links unless asked for: no copy-link buttons, the address stays as it is.
    await expect(a.locator('.copy')).toHaveCount(0);

    // Host styles do not reach inside; custom properties do.
    const heading = a.locator('h1').first();
    expect(await heading.evaluate((el) => getComputedStyle(el).color)).not.toBe('rgb(220, 20, 60)');
    const badge = a.getByTestId('steps-badge').first();
    expect(await badge.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(0, 128, 0)');
    expect(await badge.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('0px');

    // A link of the host at the start of the toolbar: left of the contents button, as high as
    // the tools, and the toolbar as high as without it.
    const bar = a.locator('.bar');
    const height = (await bar.boundingBox())!.height;
    await a.evaluate((viewer) => {
      const link = document.createElement('a');
      link.slot = 'toolbar-start';
      link.href = '#home';
      link.id = 'home';
      link.textContent = 'H';
      viewer.append(link);
    });
    const home = (await page.locator('#home').boundingBox())!;
    const contents = (await a.getByTestId('toc-toggle').boundingBox())!;
    expect(home.x + home.width).toBeLessThanOrEqual(contents.x);
    expect(Math.round(home.height)).toBe(Math.round(contents.height));
    expect(Math.abs(home.y - contents.y)).toBeLessThanOrEqual(1);
    expect((await bar.boundingBox())!.height).toBe(height);
    expect(await page.locator('#home').evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe('none');

    await a.locator('.tile .thumb').first().dblclick();
    await expect(a.locator('sectile-lightbox dialog')).toHaveAttribute('open', '');
    await expect(b.locator('sectile-lightbox dialog')).not.toHaveAttribute('open', '');
    expect(new URL(page.url()).hash).toBe('');
  });
});

import { expect, test, type Page } from '@playwright/test';
import { openDeck, withSelectionPanel, tile, textRead } from './viewer-helpers.js';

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
    await page.getByTestId('search').fill('tidal');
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

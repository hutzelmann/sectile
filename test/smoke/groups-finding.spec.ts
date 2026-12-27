import { expect, test, type Locator, type Page } from '@playwright/test';
import { openDeck, type Viewer, tile, heading, rowOf, columns, show, order, type TrayBox, trays, box } from './groups-helpers.js';

test.describe('jump to a group', () => {
  const ring = (page: Page): Locator => page.locator('svg.ring path');
  /** The box of the line itself on the page: its extent within the picture it lies in. */
  const ringBox = (page: Page) => ring(page).evaluate((path) => {
    const inner = (path as SVGPathElement).getBBox();
    const picture = path.parentElement!.getBoundingClientRect();
    return {
      left: picture.left + inner.x, right: picture.left + inner.x + inner.width,
      top: picture.top + inner.y, bottom: picture.top + inner.y + inner.height,
    };
  });
  const entry = (page: Page, title: string): Locator => page.getByTestId('toc').getByRole('button', { name: title, exact: true });
  /** Whether the ring runs around the tray of this group: around all its parts, and no further. */
  const around = async (page: Page, name: string): Promise<boolean> => {
    if (await ring(page).count() !== 1) return false;
    const parts = await trays(page, name);
    const line = await ringBox(page);
    if (parts.length === 0) return false;
    const edge = (pick: (part: TrayBox) => number, of: (...values: number[]) => number) => of(...parts.map(pick));
    return Math.abs(line.left - edge((part) => part.left, Math.min)) <= 1 && Math.abs(line.right - edge((part) => part.right, Math.max)) <= 1
      && Math.abs(line.top - edge((part) => part.top, Math.min)) <= 1 && Math.abs(line.bottom - edge((part) => part.bottom, Math.max)) <= 1;
  };

  test('puts its row at the top and rings it (scenario: Jump from the table of contents)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('toc-toggle').click();
    await entry(page, 'Topic 2').click();
    await expect(ring(page)).toHaveCount(1);
    // The row that holds 1:12 is the first thing in the grid.
    const scroller = await box(page.locator('.scroller'));
    await expect.poll(async () => (await box(rowOf(page, '1:12'))).top - scroller.top).toBeLessThan(8);
    expect((await box(rowOf(page, '1:12'))).top - scroller.top).toBeGreaterThanOrEqual(0);
    // "Topic 2" has the ring, "Topic 1" beside it has none.
    await expect.poll(() => around(page, 'Topic 2')).toBe(true);
    expect(await around(page, 'Topic 1')).toBe(false);
    expect(await ring(page).evaluate((path) => getComputedStyle(path).stroke)).toBe(
      await tile(page, '1:12').evaluate((el) => getComputedStyle(el).getPropertyValue('--_mark').trim() && (() => {
        const probe = document.createElement('i');
        probe.style.color = getComputedStyle(el).getPropertyValue('--_mark');
        el.append(probe);
        const colour = getComputedStyle(probe).color;
        probe.remove();
        return colour;
      })()));

    // Scenario "Ring goes with a selection".
    await tile(page, '1:12').locator('.thumb').click();
    await expect(ring(page)).toHaveCount(0);

    // Scenario "Ring moves with the next jump".
    await entry(page, 'Topic 2').click();
    await expect(ring(page)).toHaveCount(1);
    await entry(page, 'Topic 1').click();
    await expect(ring(page)).toHaveCount(1);
    await expect.poll(() => around(page, 'Topic 1')).toBe(true);
    expect(await around(page, 'Topic 2')).toBe(false);
    // A jump to a heading with a row of its own needs no ring.
    await entry(page, '3. Introduction part 3').click();
    await expect(ring(page)).toHaveCount(0);
  });

  test('opens the folded section above it (scenario: Group in a folded section)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    await page.locator('h2', { hasText: '3. Introduction part 3' }).locator('button').click();
    await expect(tile(page, '1:12')).toHaveCount(0);
    await page.getByTestId('toc-toggle').click();
    await entry(page, 'Topic 2').click();
    await expect(tile(page, '1:12')).toBeVisible();
    await expect(page.locator('h2', { hasText: '3. Introduction part 3' }).locator('button')).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => around(page, 'Topic 2')).toBe(true);
  });

  test('rings a group over several rows as one shape, from the heading bar', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await page.evaluate(async () => {
      const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
      viewer.place = { slide: '1:19', fraction: 0.5, offset: 0 };
      await viewer.updateComplete;
    });
    await page.getByTestId('crumbs').getByRole('button', { name: 'A long case study' }).click();
    await expect(ring(page)).toHaveCount(1);
    await expect(tile(page, '1:14')).toBeVisible();
    // From the top of the first row to the bottom of the third, from edge to edge. (Read
    // again until the grid has come to rest after the jump.)
    expect(await trays(page, 'A long case study')).toHaveLength(3);
    await expect.poll(() => around(page, 'A long case study')).toBe(true);
    // One closed line around the whole shape, none across it.
    const d = (await ring(page).getAttribute('d'))!;
    expect(d.match(/M/g)).toHaveLength(1);
    expect(d.match(/Z/g)).toHaveLength(1);
  });
});

test.describe('search with groups', () => {
  test('hides a group without a match; the rest closes up (scenario: Group hidden)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search').fill('1:12');
    await expect(page.locator('.tile')).toHaveCount(1);
    await expect(heading(page, 'Topic 2')).toBeVisible();
    await expect(heading(page, 'Topic 1')).toHaveCount(0);
    expect(await order(rowOf(page, '1:12'))).toEqual(['h3:Topic 2', '1:12']);
    // In the first place of its row, on its tray.
    const [tray] = await trays(page, 'Topic 2');
    const slide = await box(tile(page, '1:12'));
    expect(slide.left - tray.left).toBeLessThan(12);
    await expect(page.locator('.tray')).toHaveCount(1);
  });

  test('keeps it with a placeholder in the row when asked (scenario: Group kept)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search').fill('1:12');
    await expect(page.locator('.tile')).toHaveCount(1);
    await page.getByTestId('search-options').click();
    await page.getByTestId('keep-empty').check();
    // The panel is closed first: a press beside it would close it and do nothing else.
    await page.keyboard.press('Escape');
    await show(page, '1:12');
    expect(await order(rowOf(page, '1:12'))).toEqual(['h3:Topic 1', 'placeholder', 'h3:Topic 2', '1:12']);
    const placeholder = rowOf(page, '1:12').locator('.ghost');
    await expect(placeholder).toHaveText('No match in this section');
    // As large as a slide, on the tray of its group, the slide of the next group beside it.
    const empty = await box(placeholder);
    const slide = await box(tile(page, '1:12'));
    expect(empty.right - empty.left).toBeCloseTo(slide.right - slide.left, 1);
    expect(empty.bottom - empty.top).toBeCloseTo(slide.bottom - slide.top, 1);
    expect(empty.top).toBeCloseTo(slide.top, 1);
    const [tray] = await trays(page, 'Topic 1');
    expect(tray.left).toBeLessThan(empty.left);
    expect(tray.right).toBeGreaterThan(empty.right);
    expect(tray.right).toBeLessThan(slide.left);

    // Scenario "Folded group under a kept search": the stub, no placeholder.
    await heading(page, 'Topic 1').locator('button').click();
    expect(await order(rowOf(page, '1:12'))).toEqual(['h3:Topic 1', 'stub', 'h3:Topic 2', '1:12']);
  });
});

test.describe('groups in the map', () => {
  test.use({ deviceScaleFactor: 2 });

  /**
   * Where the row of this slide lies in the map: what the picture shows on the line through
   * its slides and on the line through the lane above them, and where two slides are.
   */
  const inMap = (page: Page, label: string, others: string[]) => page.evaluate(([first, ...rest]) => {
    const root = document.querySelector('sectile-viewer')!.shadowRoot!;
    const sheet = root.querySelector('.sheet') as HTMLElement;
    const slide = (name: string) => root.querySelector(`.tile[data-label="${name}"]`) as HTMLElement;
    const row = slide(first).parentElement as HTMLElement;
    const canvas = root.querySelector('sectile-minimap')!.shadowRoot!.querySelector('canvas')!;
    const ratio = canvas.width / canvas.clientWidth;
    const sx = canvas.clientWidth / sheet.clientWidth;
    const sy = Math.min(sx, canvas.clientHeight / sheet.clientHeight);
    const top = parseFloat(row.style.top);
    const lane = parseFloat(row.style.paddingTop);
    const image = slide(first).querySelector('.thumb')!.getBoundingClientRect().height;
    const context = canvas.getContext('2d')!;
    /** Runs of pixels on a line of the picture that stand out from the chapter's colour at its left edge. */
    const runs = (y: number, darker: boolean) => {
      const { data } = context.getImageData(0, Math.round(y * sy * ratio), canvas.width, 1);
      const lightness = (i: number) => (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3;
      let count = 0;
      let inside = false;
      for (let i = 0; i < canvas.width; i++) {
        const out = darker ? lightness(i) < lightness(0) - 40 : lightness(i) > lightness(0) + 6;
        if (out && !inside) count++;
        inside = out;
      }
      return count;
    };
    const left = sheet.getBoundingClientRect().left;
    const at = (name: string) => {
      const b = slide(name).getBoundingClientRect();
      return { x: (b.left + b.width / 2 - left) * sx, y: (top + lane + image / 2) * sy };
    };
    return {
      lane,
      slides: runs(top + lane + image / 2, false),
      bars: runs(top + lane - Math.max(1, Math.min(2, lane * sy)) / (2 * sy), true),
      points: rest.map(at),
    };
  }, [label, ...others]);

  test('shows the groups of a row side by side, a bar above each (scenario: Section with groups)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    await expect(page.getByTestId('minimap')).toBeVisible();
    expect(await order(rowOf(page, '1:10'))).toEqual(['h3:Topic 1', '1:10', '1:11', 'h3:Topic 2', '1:12', '1:13']);
    const map = await inMap(page, '1:10', []);
    expect(map.lane).toBe(26);
    // Four boxes in one row; above them two bars, one for each group.
    expect(map.slides).toBe(4);
    expect(map.bars).toBe(2);
    // A row without groups: its four boxes, and the one bar of its section's heading above them.
    await show(page, '1:06');
    const plain = await inMap(page, '1:06', []);
    expect(plain.lane).toBe(0);
    expect(plain.slides).toBe(4);
    expect(plain.bars).toBe(1);
  });

  test('draws the stub of a folded group as an outline', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    await heading(page, 'Topic 1').locator('button').click();
    await expect(page.locator('.stub')).toHaveCount(1);
    // The two slides of "Topic 2" as boxes; the stub beside them is no box.
    await expect.poll(async () => (await inMap(page, '1:12', [])).slides).toBe(2);
    expect((await inMap(page, '1:12', [])).bars).toBe(2);
  });

  test('names the group under the pointer (scenario: Tooltip beside another group)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    const map = (await page.getByTestId('minimap').boundingBox())!;
    const { points } = await inMap(page, '1:10', ['1:12', '1:10', '1:13']);
    const strip = page.locator('sectile-minimap .strip');
    await page.mouse.move(map.x + points[0].x, map.y + points[0].y);
    await expect(strip).toHaveAttribute('title', 'Topic 2');
    await page.mouse.move(map.x + points[1].x, map.y + points[1].y);
    await expect(strip).toHaveAttribute('title', 'Topic 1');
    await page.mouse.move(map.x + points[2].x, map.y + points[2].y);
    await expect(strip).toHaveAttribute('title', 'Topic 2');
  });
});

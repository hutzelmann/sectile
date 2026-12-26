import { expect, test, type Locator, type Page } from '@playwright/test';

/** Opens the standalone page and waits until the grid shows previews and all headings. */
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

const tile = (page: Page, label: string): Locator => page.locator(`.tile[data-label="${label}"]`);
const heading = (page: Page, name: string): Locator => page.getByRole('heading', { name, exact: true });
const button = (page: Page): Locator => page.getByTestId('collapse-all');
/** The tab of a section's folder: an `h2` that holds its name. */
const tab = (page: Page, name: string): Locator => page.locator('.folder-tab', { has: page.getByRole('button', { name, exact: true }) });
/** The folder of a section, found by the id its tab carries. */
const folderOf = async (page: Page, name: string): Promise<Locator> =>
  page.locator(`.folder.section[data-section-folder="${await tab(page, name).getAttribute('data-heading')}"]`);
/** The pile of a section's own slides, and the pile of a group in a folder. */
const pileOf = (page: Page, name: string): Locator => page.locator(`.stub.own[aria-label^="${name}:"]`);
const groupPile = (page: Page, name: string): Locator => page.locator(`.stub.in-folder[aria-label^="${name}:"]`);
/** A heading row of the grid, not a tab. */
const headingRow = (page: Page, name: string): Locator => page.locator('.row.heading', { has: page.getByRole('button', { name, exact: true }) });
const rowWith = (page: Page, inner: Locator): Locator => page.locator('.row.tiles', { has: inner });

const box = async (locator: Locator) => {
  const b = (await locator.boundingBox())!;
  return { left: b.x, right: b.x + b.width, top: b.y, bottom: b.y + b.height };
};

async function columns(page: Page, count: number): Promise<void> {
  await page.evaluate(async (n) => {
    const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
    viewer.setZoom({ columns: n });
    await viewer.updateComplete;
  }, count);
}

/** Scrolls down the grid from its top until the element is drawn, then brings it into view. */
async function reach(page: Page, target: Locator): Promise<void> {
  const scrollGrid = (to: number | null) => page.evaluate(async (at) => {
    const viewer = document.querySelector('sectile-viewer') as unknown as Viewer & { shadowRoot: ShadowRoot };
    const scroller = viewer.shadowRoot.querySelector('.scroller') as HTMLElement;
    const before = scroller.scrollTop;
    scroller.scrollTop = at ?? before + 0.7 * scroller.clientHeight;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    await viewer.updateComplete;
    return scroller.scrollTop !== before;
  }, to);
  await scrollGrid(0);
  while ((await target.count()) === 0) {
    if (!(await scrollGrid(null))) break;
  }
  await target.first().scrollIntoViewIfNeeded({ timeout: 5000 });
}

/** Folds the slides into piles: the first step of the toolbar's fold button. */
async function fold(page: Page): Promise<void> {
  await expect(button(page)).toHaveAttribute('aria-label', 'Fold sections into piles');
  await button(page).click();
  await expect(button(page)).toHaveAttribute('aria-label', 'Collapse all sections');
}

/** What a row holds, in the order of the page: headings, piles, stubs and slides. */
const order = (row: Locator): Promise<string[]> => row.evaluate((el) => [...el.children].flatMap((child) => (child.matches('.as-cell') ? [...child.children] : [child])).flatMap((child) => {
  if (/^H[1-6]$/.test(child.tagName)) return [`${child.tagName.toLowerCase()}:${child.querySelector('button')?.getAttribute('aria-label')}`];
  if (child.matches('.tile')) return [child.getAttribute('data-label') ?? ''];
  if (child.matches('.stub.own')) return ['pile'];
  if (child.matches('.stub')) return [`stub:${child.getAttribute('aria-label')?.split(':')[0]}`];
  if (child.matches('.ghost')) return ['placeholder'];
  return [];
}));

test.describe('sections in folders', () => {
  test.beforeEach(async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
  });

  test('puts the sections side by side, each name on the tab of its folder (scenarios: Sections side by side, Section in a folder)', async ({ page }) => {
    await fold(page);
    await expect(page.locator('.row.heading.rank-2')).toHaveCount(0);
    expect(await order(rowWith(page, tile(page, '1:01')))).toEqual([
      '1:01', 'h2:1.1 Docking Principles', 'pile', 'stub:Economy of movements',
      'stub:Lengthy group name / one that has to wrap twice', 'stub:Open decks',
    ]);
    expect(await order(rowWith(page, groupPile(page, 'Warm-up')))).toEqual([
      'h2:1.2 Case Studies', 'stub:Warm-up', 'stub:A long case study', 'stub:Wrap-up', 'h2:1.3 Summary', 'pile',
    ]);
    expect(await tab(page, '1.1 Docking Principles').evaluate((el) => el.tagName)).toBe('H2');
  });

  test('gives a section its row back while one of its groups is open, and takes it again (scenarios: One group open, Folded back by hand)', async ({ page }) => {
    await fold(page);
    await groupPile(page, 'Open decks').click();
    await expect(headingRow(page, '1.1 Docking Principles')).toBeVisible();
    for (const label of ['1:10', '1:11']) await expect(tile(page, label)).toBeVisible();
    await expect(tab(page, '1.2 Case Studies')).toBeVisible();
    await expect(tab(page, '1.3 Summary')).toBeVisible();
    // Folded again by its name: back in the folder.
    await heading(page, 'Open decks').locator('button').click();
    await expect(headingRow(page, '1.1 Docking Principles')).toHaveCount(0);
    await expect(tab(page, '1.1 Docking Principles')).toBeVisible();
  });

  test('keeps the row of a section whose groups are folded by hand (scenario: Groups folded by hand only)', async ({ page }) => {
    for (const name of ['Warm-up', 'A long case study', 'Wrap-up']) {
      await reach(page, heading(page, name));
      await heading(page, name).locator('button').click();
    }
    await expect(page.locator('.stub:not(.own)')).toHaveCount(3);
    await expect(headingRow(page, '1.2 Case Studies')).toHaveCount(1);
    await expect(page.locator('.folder.section')).toHaveCount(0);
  });

  test('keeps the rows of folded sections (scenario: Folded sections keep their rows)', async ({ page }) => {
    await fold(page);
    await button(page).click();
    await expect(button(page)).toHaveAttribute('aria-label', 'Expand all sections');
    await heading(page, '1. Principles').locator('button').click();
    for (const name of ['1.1 Docking Principles', '1.2 Case Studies', '1.3 Summary']) {
      await expect(headingRow(page, name).locator('button')).toHaveAttribute('aria-expanded', 'false');
    }
    await expect(page.locator('.folder.section')).toHaveCount(0);
  });

  test('starts a folder where two places are left and repeats its name where it goes on (scenario: Two places left)', async ({ page }) => {
    await columns(page, 4);
    await fold(page);
    expect(await order(rowWith(page, tile(page, '1:01')))).toEqual([
      '1:01', 'h2:1.1 Docking Principles', 'pile', 'stub:Economy of movements', 'stub:Lengthy group name / one that has to wrap twice',
    ]);
    const second = rowWith(page, groupPile(page, 'Open decks'));
    expect(await order(second)).toEqual(['stub:Open decks', 'h2:1.2 Case Studies', 'stub:Warm-up', 'stub:A long case study', 'stub:Wrap-up']);
    expect(await order(rowWith(page, pileOf(page, '1.3 Summary')))).toEqual(['h2:1.3 Summary', 'pile']);
    // The pile of "Open decks" stands under the name of its section again: a tab marked as
    // continued, set back, hidden from assistive technology and no heading.
    const again = second.locator('.folder-tab.again');
    await expect(again).toHaveCount(1);
    await expect(again).toHaveText('↳ 1.1 Docking Principles');
    await expect(again).toHaveAttribute('aria-hidden', 'true');
    expect(await again.evaluate((el) => el.tagName)).toBe('DIV');
    await expect(page.getByRole('heading', { name: '1.1 Docking Principles', exact: true })).toHaveCount(1);
    await expect(page.locator('.folder-tab.again')).toHaveCount(1);
    const [tabBox, pile, next] = [await box(again), await box(groupPile(page, 'Open decks')), await box(tab(page, '1.2 Case Studies'))];
    expect(tabBox.bottom).toBeLessThanOrEqual(pile.top + 1);
    expect(Math.abs(tabBox.left - pile.left)).toBeLessThan(16);
    expect(tabBox.right).toBeLessThanOrEqual(next.left);
    expect(await again.evaluate((el) => getComputedStyle(el).fontWeight)).not.toBe(
      await tab(page, '1.2 Case Studies').evaluate((el) => getComputedStyle(el).fontWeight));
  });

  test('leaves a single place free before a folder that does not fit it (scenario: One place left)', async ({ page }) => {
    await columns(page, 3);
    await fold(page);
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 0; });
    expect(await order(rowWith(page, tile(page, '1:01')))).toEqual(['1:01', 'h2:1.1 Docking Principles', 'pile', 'stub:Economy of movements']);
    const second = rowWith(page, groupPile(page, 'Open decks'));
    expect(await order(second)).toEqual(['stub:Lengthy group name / one that has to wrap twice', 'stub:Open decks']);
    // Below its own start: one shape, no name again; the place after it stays free.
    await expect(second.locator('.folder-tab.again')).toHaveCount(0);
    await reach(page, groupPile(page, 'Warm-up'));
    expect(await order(rowWith(page, groupPile(page, 'Warm-up')))).toEqual(['h2:1.2 Case Studies', 'stub:Warm-up', 'stub:A long case study', 'stub:Wrap-up']);
  });

  test('splits a folder longer than a row into one shape (scenario: Longer than a row)', async ({ page }) => {
    await columns(page, 3);
    await fold(page);
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 0; });
    expect(await order(rowWith(page, tile(page, '1:01')))).toEqual(['1:01', 'h2:1.1 Docking Principles', 'pile', 'stub:Economy of movements']);
    const second = rowWith(page, groupPile(page, 'Open decks'));
    expect(await order(second)).toEqual(['stub:Lengthy group name / one that has to wrap twice', 'stub:Open decks']);
    // Its part there is joined to the part above, with no strip of background between them.
    const id = await tab(page, '1.1 Docking Principles').getAttribute('data-heading');
    const parts = page.locator(`.folder.section[data-section-folder="${id}"]`);
    await expect(parts).toHaveCount(2);
    await expect(parts.nth(1)).toHaveClass(/joined/);
    const [upper, lower] = [await box(parts.nth(0)), await box(parts.nth(1))];
    const join = await parts.nth(1).evaluate((el) => parseFloat(getComputedStyle(el, '::before').height));
    expect(lower.top - join).toBeLessThanOrEqual(upper.bottom);
    expect(await order(rowWith(page, groupPile(page, 'Warm-up')))).toEqual([
      'h2:1.2 Case Studies', 'stub:Warm-up', 'stub:A long case study', 'stub:Wrap-up',
    ]);
  });
});

test.describe('the folder of a section', () => {
  test.beforeEach(async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await fold(page);
  });

  test('carries the name and the number on its tab (scenario: Name on the tab)', async ({ page }) => {
    const name = tab(page, '1.1 Docking Principles');
    await expect(name).toHaveText('1.1 Docking Principles');
    await expect(heading(page, '1.1 Docking Principles')).toHaveCount(1);
    const count = await name.locator('button').evaluate((el) => getComputedStyle(el, '::after').content);
    expect(count).toBe('"10"');
    // The tab stands on its folder: no wider, from its left edge.
    const [shape, folder] = [await box(name), await box(await folderOf(page, '1.1 Docking Principles'))];
    expect(shape.left).toBeCloseTo(folder.left, 0);
    expect(shape.right).toBeLessThanOrEqual(folder.right);
    expect(shape.bottom).toBeCloseTo(folder.top + 1, 0);
  });

  test('cuts the name to its folder and drops the number (scenario: Narrow folder)', async ({ page }) => {
    await page.evaluate(async () => {
      const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
      viewer.setZoom(1);
      await viewer.updateComplete;
    });
    const name = tab(page, '1.3 Summary');
    await name.scrollIntoViewIfNeeded();
    const [shape, folder] = [await box(name), await box(await folderOf(page, '1.3 Summary'))];
    expect(folder.right - folder.left).toBeLessThan(120);
    expect(shape.right).toBeLessThanOrEqual(folder.right + 0.5);
    const after = await name.locator('button').evaluate((el) => getComputedStyle(el, '::after').display);
    expect(after).toBe('none');
    await expect(name.locator('button')).toHaveAttribute('title', '1.3 Summary');
  });

  test('leaves the space of two trays between two folders (scenario: Space between folders)', async ({ page }) => {
    const left = await box(await folderOf(page, '1.2 Case Studies'));
    const right = await box(await folderOf(page, '1.3 Summary'));
    expect(right.left - left.right).toBeCloseTo(4, 0);
    // Each reaches 6 px beyond its piles.
    const pile = await box(pileOf(page, '1.3 Summary'));
    expect(pile.left - right.left).toBeCloseTo(6, 0);
    expect(right.bottom - pile.bottom).toBeCloseTo(6, 0);
  });
});

test.describe('piles of groups in a folder', () => {
  test.beforeEach(async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await fold(page);
  });

  test('names the group in the caption and the pages in the tooltip (scenario: Caption with the name)', async ({ page }) => {
    const pile = groupPile(page, 'Open decks');
    await expect(pile.locator('.caption .title')).toHaveText('Open decks');
    await expect(pile.locator('.caption .label')).toHaveCount(0);
    await expect(pile.locator('.stub-count')).toHaveText('2');
    await expect(pile).toHaveAttribute('title', 'Open decks: 1:10–1:11, 2 pages');
    const row = rowWith(page, pile);
    await expect(row.locator('.tray')).toHaveCount(0);
    await expect(row.locator('.group-name')).toHaveCount(0);
    await expect(heading(page, 'Open decks')).toHaveCount(0);
  });

  test('can be reached by keyboard (scenario: Piles by keyboard)', async ({ page }) => {
    await tab(page, '1.1 Docking Principles').locator('button').focus();
    const names = [
      '1.1 Docking Principles: show the 4 pages', 'Economy of movements: show the 2 pages',
      'Lengthy group name / one that has to wrap twice: show the 2 pages', 'Open decks: show the 2 pages',
    ];
    // From what folds to what folds next: the down arrow.
    for (const name of names) {
      await page.keyboard.press('ArrowDown');
      await expect(page.getByRole('button', { name, exact: true })).toBeFocused();
    }
  });
});

test.describe('the fixture deck in folders', () => {
  test('keeps the rows of chapters (scenario: Chapters keep their rows)', async ({ page }) => {
    await openDeck(page);
    await fold(page);
    await expect(page.locator('.row.heading.rank-1')).toHaveCount(4);
    for (const label of ['0:01', '1:01', '2:01', '3:01']) await expect(tile(page, label)).toHaveCount(1);
  });

  test('stand under no name in a lane (scenario: Group in a folder)', async ({ page }) => {
    await openDeck(page);
    await fold(page);
    await expect(page.locator('.group-name', { hasText: 'Topic' })).toHaveCount(0);
    await expect(page.locator('h3')).toHaveCount(0);
    await expect(groupPile(page, 'Topic 1')).toHaveCount(1);
  });
});

test.describe('opening a section in a folder', () => {
  test.beforeEach(async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await fold(page);
  });

  test('opens one pile and gives the section its row back (scenario: Opening a pile)', async ({ page }) => {
    const before = await box(tab(page, '1.2 Case Studies'));
    await pileOf(page, '1.3 Summary').click();
    await expect(headingRow(page, '1.3 Summary')).toBeVisible();
    for (const label of ['1:27', '1:28', '1:29', '1:30', '1:31', '1:32']) await expect(tile(page, label)).toHaveCount(1);
    await expect.poll(async () => Math.abs((await box(tab(page, '1.2 Case Studies'))).top - before.top)).toBeLessThan(1);
    expect((await box(tab(page, '1.2 Case Studies'))).left).toBeCloseTo(before.left, 0);
    await expect(tile(page, '1:27').locator('.thumb')).toBeFocused();
  });

  test.describe('in a low window', () => {
    // The first row loses the lane of the tab: the grid must be scrolled to keep 1:01 in place.
    test.use({ viewport: { width: 1280, height: 360 } });

    test('opens the whole section by its name (scenario: Opening by the name)', async ({ page }) => {
      await page.locator('.scroller').evaluate((el) => { el.scrollTop = 60; });
      await expect.poll(() => page.locator('.scroller').evaluate((el) => el.scrollTop)).toBe(60);
      const before = await box(tile(page, '1:01'));
      await tab(page, '1.1 Docking Principles').locator('button').click();
      await expect(headingRow(page, '1.1 Docking Principles')).toBeVisible();
      // Its own slides and those of its groups are tiles; no pile of it is left (the rows
      // further down are not drawn in this low window).
      for (const label of ['1:02', '1:03', '1:04', '1:05']) await expect(tile(page, label)).toHaveCount(1);
      await expect(page.locator('.stub.own[aria-label^="1.1 Docking Principles:"]')).toHaveCount(0);
      await expect(page.locator('.stub[aria-label^="Economy of movements:"]')).toHaveCount(0);
      await expect.poll(async () => Math.abs((await box(tile(page, '1:01'))).top - before.top)).toBeLessThan(1);
      // The other sections still lie in their folders, further down.
      await reach(page, tab(page, '1.3 Summary'));
      await expect(tab(page, '1.2 Case Studies')).toHaveCount(1);
      await expect(tab(page, '1.3 Summary')).toHaveCount(1);
    });
  });

  test('opens by keyboard from the name (scenario: Name by keyboard)', async ({ page }) => {
    const name = tab(page, '1.1 Docking Principles').locator('button');
    await expect(name).toHaveAttribute('aria-expanded', 'false');
    await name.focus();
    await page.keyboard.press('Enter');
    await expect(headingRow(page, '1.1 Docking Principles')).toBeVisible();
    await expect(tile(page, '1:02').locator('.thumb')).toBeFocused();
  });
});

test.describe('jumps to folders', () => {
  const ring = (page: Page): Locator => page.locator('svg.ring path');
  const ringBox = (page: Page) => ring(page).evaluate((path) => {
    const inner = (path as SVGPathElement).getBBox();
    const picture = path.parentElement!.getBoundingClientRect();
    return { left: picture.left + inner.x, right: picture.left + inner.x + inner.width, top: picture.top + inner.y, bottom: picture.top + inner.y + inner.height };
  });
  const entry = (page: Page, title: string): Locator => page.getByTestId('toc').getByRole('button', { name: title, exact: true });

  test('rings the folder of a section (scenario: Jump from the table of contents)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await fold(page);
    await page.getByTestId('toc-toggle').click();
    await entry(page, '1.3 Summary').click();
    await expect(ring(page)).toHaveCount(1);
    await expect(page.locator('.row.heading.rank-2')).toHaveCount(0);
    // The row of the two folders at the top, the ring round the folder of 1.3 and not of 1.2.
    // The row at the top, or as near it as the end of this short grid allows.
    const scroller = await box(page.locator('.scroller'));
    const row = rowWith(page, pileOf(page, '1.3 Summary'));
    const atEnd = () => page.locator('.scroller').evaluate((el) => el.scrollTop >= el.scrollHeight - el.clientHeight - 1);
    await expect.poll(async () => (await box(row)).top - scroller.top < 8 || await atEnd()).toBe(true);
    expect((await box(row)).top - scroller.top).toBeLessThan(scroller.bottom - scroller.top);
    const line = await ringBox(page);
    const pile = await box(pileOf(page, '1.3 Summary'));
    const other = await box(await folderOf(page, '1.2 Case Studies'));
    expect(line.left).toBeLessThan(pile.left);
    expect(line.right).toBeGreaterThan(pile.right);
    // Beside the folder of 1.2, or below it where the open contents leave fewer tiles per row.
    expect(line.left > other.right || line.top > other.bottom - 12).toBe(true);
  });

  test('rings the pile of a group in a folder (scenario: Group in a folder)', async ({ page }) => {
    await openDeck(page);
    await fold(page);
    await page.getByTestId('toc-toggle').click();
    await entry(page, 'Topic 2').click();
    await expect(ring(page)).toHaveCount(1);
    const line = await ringBox(page);
    const pile = await box(groupPile(page, 'Topic 2'));
    expect(Math.abs(line.left - (pile.left - 6))).toBeLessThanOrEqual(1.5);
    expect(Math.abs(line.right - (pile.right + 6))).toBeLessThanOrEqual(1.5);
    await expect(tab(page, '3. Introduction part 3')).toHaveCount(1);
  });
});

test.describe('folders in the map', () => {
  test.use({ deviceScaleFactor: 2 });

  /** Runs on the map's line through the slides of this row and on the line of its lane. */
  const inMap = (inner: Locator) => inner.evaluate((element) => {
    const root = element.getRootNode() as ShadowRoot;
    const sheet = root.querySelector('.sheet') as HTMLElement;
    const row = element.closest('.row') as HTMLElement;
    const canvas = root.querySelector('sectile-minimap')!.shadowRoot!.querySelector('canvas')!;
    const ratio = canvas.width / canvas.clientWidth;
    const sx = canvas.clientWidth / sheet.clientWidth;
    const sy = Math.min(sx, canvas.clientHeight / sheet.clientHeight);
    const top = parseFloat(row.style.top);
    const lane = parseFloat(row.style.paddingTop);
    const context = canvas.getContext('2d')!;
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
    const b = element.getBoundingClientRect();
    return {
      slides: runs(top + lane + 30, false),
      bars: runs(top + lane - Math.max(1, Math.min(2, lane * sy)) / (2 * sy), true),
      lane: { x: (b.left + b.width / 2 - left) * sx, top: top * sy, bottom: (top + lane) * sy },
      pile: { x: (b.left + b.width / 2 - left) * sx, y: (top + lane + b.height / 2) * sy },
    };
  });

  test('draws a bar above each folder and names the section over its tab (scenario: Folders in the map)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await fold(page);
    await expect(page.getByTestId('minimap')).toBeVisible();
    const first = await inMap(pileOf(page, '1.1 Docking Principles'));
    expect(first.slides).toBe(1);
    expect(first.bars).toBe(1);
    const second = await inMap(groupPile(page, 'Warm-up'));
    expect(second.slides).toBe(0);
    expect(second.bars).toBe(2);
    // Over the tab the section, over the pile its group.
    const map = (await page.getByTestId('minimap').boundingBox())!;
    const strip = page.locator('sectile-minimap .strip');
    // The lane is less than two pixels high in the map: point at a whole pixel inside it, as a
    // browser may round where the pointer is.
    const y = Math.ceil(map.y + second.lane.top + 0.05);
    expect(y).toBeLessThan(map.y + second.lane.bottom);
    await page.mouse.move(map.x + second.lane.x, y);
    await expect(strip).toHaveAttribute('title', '1.2 Case Studies');
    await page.mouse.move(map.x + second.pile.x, map.y + second.pile.y);
    await expect(strip).toHaveAttribute('title', 'Warm-up');
  });
});

test.describe('folding a section back into its folder', () => {
  test.beforeEach(async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
  });

  test.describe('in a low window', () => {
    // The row before the section gains the lane of the tab again: the grid must be scrolled to
    // keep 1:01 in place.
    test.use({ viewport: { width: 1280, height: 360 } });

    test('puts an opened section back beside what stood before it (scenario: Back into the folder)', async ({ page }) => {
      await fold(page);
      await page.locator('.scroller').evaluate((el) => { el.scrollTop = 60; });
      await expect.poll(() => page.locator('.scroller').evaluate((el) => el.scrollTop)).toBe(60);
      await tab(page, '1.1 Docking Principles').locator('button').click();
      await expect(headingRow(page, '1.1 Docking Principles')).toBeVisible();
      const before = await box(tile(page, '1:01'));
      await headingRow(page, '1.1 Docking Principles').locator('button').click();
      await expect(headingRow(page, '1.1 Docking Principles')).toHaveCount(0);
      expect(await order(rowWith(page, tile(page, '1:01')))).toEqual([
        '1:01', 'h2:1.1 Docking Principles', 'pile', 'stub:Economy of movements',
        'stub:Lengthy group name / one that has to wrap twice', 'stub:Open decks',
      ]);
      await expect.poll(async () => Math.abs((await box(tile(page, '1:01'))).top - before.top)).toBeLessThan(1);
      await expect(button(page)).toHaveAttribute('aria-label', 'Collapse all sections');
    });
  });

  test('puts it back after one pile was opened (scenario: After one pile was opened)', async ({ page }) => {
    await fold(page);
    await pileOf(page, '1.3 Summary').click();
    await expect(headingRow(page, '1.3 Summary')).toBeVisible();
    await headingRow(page, '1.3 Summary').locator('button').click();
    await expect(headingRow(page, '1.3 Summary')).toHaveCount(0);
    expect(await order(rowWith(page, groupPile(page, 'Warm-up')))).toEqual([
      'h2:1.2 Case Studies', 'stub:Warm-up', 'stub:A long case study', 'stub:Wrap-up', 'h2:1.3 Summary', 'pile',
    ]);
  });

  test('folds an open group with it (scenario: With one group open)', async ({ page }) => {
    await fold(page);
    await groupPile(page, 'Open decks').click();
    await expect(tile(page, '1:10')).toBeVisible();
    await headingRow(page, '1.1 Docking Principles').locator('button').click();
    await expect(headingRow(page, '1.1 Docking Principles')).toHaveCount(0);
    await expect(tab(page, '1.1 Docking Principles')).toBeVisible();
    await expect(groupPile(page, 'Open decks')).toBeVisible();
    await expect(tile(page, '1:10')).toHaveCount(0);
  });

  test('puts it back by keyboard, focus on the name on the tab (scenario: By keyboard)', async ({ page }) => {
    await fold(page);
    await tab(page, '1.1 Docking Principles').locator('button').click();
    const name = headingRow(page, '1.1 Docking Principles').locator('button');
    await expect(name).toBeVisible();
    await name.focus();
    await page.keyboard.press('Space');
    await expect(headingRow(page, '1.1 Docking Principles')).toHaveCount(0);
    await expect(tab(page, '1.1 Docking Principles').locator('button')).toBeFocused();
  });

  test('folds a heading as before in the open view (scenario: Open view)', async ({ page }) => {
    await headingRow(page, '1.1 Docking Principles').locator('button').click();
    await expect(headingRow(page, '1.1 Docking Principles').locator('button')).toHaveAttribute('aria-expanded', 'false');
    await expect(tile(page, '1:02')).toHaveCount(0);
    await expect(page.locator('.folder.section')).toHaveCount(0);
  });

  test('folds a chapter as before (scenario: A chapter)', async ({ page }) => {
    await fold(page);
    await heading(page, '1. Principles').locator('button').click();
    await expect(heading(page, '1. Principles').locator('button')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.folder.section')).toHaveCount(0);
    await expect(tile(page, '1:01')).toHaveCount(0);
  });
});

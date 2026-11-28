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
  goTo(label: string): boolean;
  updateComplete: Promise<boolean>;
}

const tile = (page: Page, label: string): Locator => page.locator(`.tile[data-label="${label}"]`);
const heading = (page: Page, name: string): Locator => page.getByRole('heading', { name, exact: true });
const button = (page: Page): Locator => page.getByTestId('collapse-all');
/** The pile without a name below this heading. */
const pileOf = (page: Page, name: string): Locator => page.locator(`.stub.own[aria-label^="${name}:"]`);
const folderOf = async (page: Page, name: string): Promise<Locator> =>
  page.locator(`.folder[data-folder="${await pileOf(page, name).getAttribute('data-pile')}"]`);
/** The row of the grid that holds this element. */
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

/** Folds the slides into piles: the first step of the toolbar's fold button. */
async function fold(page: Page): Promise<void> {
  await expect(button(page)).toHaveAttribute('aria-label', 'Fold slides into piles');
  await button(page).click();
  await expect(button(page)).toHaveAttribute('aria-label', 'Collapse all sections');
}

/** Scrolls the grid by this many pixels, or to `to`, and waits until the viewer has drawn the rows there. */
const scrollGrid = (page: Page, by: number, to?: number): Promise<boolean> => page.evaluate(async ([step, at]) => {
  const viewer = document.querySelector('sectile-viewer') as unknown as Viewer & { shadowRoot: ShadowRoot };
  const scroller = viewer.shadowRoot.querySelector('.scroller') as HTMLElement;
  const before = scroller.scrollTop;
  scroller.scrollTop = at ?? before + step * scroller.clientHeight;
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  await viewer.updateComplete;
  return scroller.scrollTop !== before;
}, [by, to] as const);

/** Scrolls down the grid from its top until the element is drawn, then brings it into view. */
async function reach(page: Page, target: Locator): Promise<void> {
  await scrollGrid(page, 0, 0);
  while ((await target.count()) === 0) {
    // At the end of the grid without finding it: let the assertion below say so.
    if (!(await scrollGrid(page, 0.7))) break;
  }
  await target.first().scrollIntoViewIfNeeded({ timeout: 5000 });
}

/** What a row holds, in the order of the page: names of groups, piles, stubs and slides. */
const order = (row: Locator): Promise<string[]> => row.evaluate((el) => [...el.children].flatMap((child) => {
  if (/^H[1-6]$/.test(child.tagName)) return [`${child.tagName.toLowerCase()}:${child.querySelector('button')?.getAttribute('aria-label')}`];
  if (child.matches('.tile')) return [child.getAttribute('data-label') ?? ''];
  if (child.matches('.stub.own')) return ['pile'];
  if (child.matches('.stub')) return ['stub'];
  return [];
}));

test.describe('own slides in one pile', () => {
  test.beforeEach(async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
  });

  test('folds the slides of a section without groups into one pile (scenario: Section without groups)', async ({ page }) => {
    await fold(page);
    await reach(page, pileOf(page, '1.3 Summary'));
    await expect(heading(page, '1.3 Summary')).toBeVisible();
    expect(await heading(page, '1.3 Summary').evaluate((el) => el.tagName)).toBe('H2');
    expect(await order(rowWith(page, pileOf(page, '1.3 Summary')))).toEqual(['pile']);
    for (const label of ['1:27', '1:29', '1:32']) await expect(tile(page, label)).toHaveCount(0);
  });

  test('puts the pile of a section before its groups (scenario: Section with groups)', async ({ page }) => {
    await fold(page);
    expect(await order(rowWith(page, pileOf(page, '1.1 Docking Principles')))).toEqual([
      'pile', 'h3:Economy of movements', 'stub', 'h3:Lengthy group name / one that has to wrap twice', 'stub', 'h3:Open decks', 'stub',
    ]);
    await expect(pileOf(page, '1.1 Docking Principles').locator('.caption .label')).toHaveText('1:02–1:05');
  });

  test('makes no pile where a section has no slides of its own (scenario: Section without slides of its own)', async ({ page }) => {
    await fold(page);
    await reach(page, heading(page, 'Warm-up'));
    expect(await order(rowWith(page, heading(page, 'Warm-up')))).toEqual([
      'h3:Warm-up', 'stub', 'h3:A long case study', 'stub', 'h3:Wrap-up', 'stub',
    ]);
    await expect(page.locator('.stub.own[aria-label^="1.2 Case Studies:"]')).toHaveCount(0);
  });

  test('leaves the slides of a chapter open (scenario: Slides of a chapter)', async ({ page }) => {
    await fold(page);
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 0; });
    await expect(tile(page, '1:01')).toBeVisible();
  });

  test('names no pile and gives its pages and number (scenario: Caption of the pile)', async ({ page }) => {
    await fold(page);
    await reach(page, pileOf(page, '1.3 Summary'));
    const pile = pileOf(page, '1.3 Summary');
    await expect(pile.locator('.caption .label')).toHaveText('1:27–1:32');
    await expect(pile.locator('.stub-count')).toHaveText('6');
    // Nothing stands in the lane above it: no name, no heading of the page.
    const row = rowWith(page, pile);
    await expect(row.locator('.group-name')).toHaveCount(0);
    await expect(row.locator('h3')).toHaveCount(0);
  });

  test('shows the slide with a figure on the pile (scenario: A later slide with a figure)', async ({ page }) => {
    await fold(page);
    await reach(page, pileOf(page, '1.3 Summary'));
    const pile = pileOf(page, '1.3 Summary');
    await expect(pile).toHaveAttribute('data-decided', '');
    await expect(pile).toHaveAttribute('data-cover', '1:29');
  });

  test('lies in a folder as far beyond it as a tray reaches (scenario: Same reach as a tray)', async ({ page }) => {
    await fold(page);
    await reach(page, pileOf(page, '1.3 Summary'));
    const pile = await box(pileOf(page, '1.3 Summary'));
    const folder = await box(await folderOf(page, '1.3 Summary'));
    expect(pile.left - folder.left).toBeCloseTo(6, 0);
    expect(folder.right - pile.right).toBeCloseTo(6, 0);
    expect(folder.bottom - pile.bottom).toBeCloseTo(6, 0);
    expect(pile.top - folder.top).toBeCloseTo(6, 0);
  });

  test('has a tab without text, clear of the heading above (scenario: Tab clear of the heading)', async ({ page }) => {
    await fold(page);
    await reach(page, pileOf(page, '1.3 Summary'));
    const folder = await folderOf(page, '1.3 Summary');
    const shape = await box(folder);
    const tab = await folder.evaluate((el) => {
      const style = getComputedStyle(el, '::before');
      return { content: style.content, height: parseFloat(style.height), width: parseFloat(style.width), left: parseFloat(style.left) };
    });
    // A tab of 7 px above the folder (and a pixel over its edge), at its left, less than half as wide.
    expect(tab.content).toBe('""');
    expect(tab.left).toBe(0);
    expect(tab.width).toBeLessThan((shape.right - shape.left) / 2);
    const tabTop = shape.top + 1 - tab.height;
    const headingButton = await box(heading(page, '1.3 Summary').locator('button'));
    expect(tabTop - headingButton.bottom).toBeGreaterThanOrEqual(2);
  });

  test('takes no more than 8 px for the tab (scenario: Room for the tab)', async ({ page }) => {
    await reach(page, tile(page, '1:27'));
    const below = async (inner: Locator) => (await box(inner)).top - (await box(heading(page, '1.3 Summary').locator('button'))).bottom;
    const open = await below(tile(page, '1:27'));
    await fold(page);
    await reach(page, pileOf(page, '1.3 Summary'));
    const folded = await below(pileOf(page, '1.3 Summary'));
    expect(folded - open).toBeGreaterThan(0);
    expect(folded - open).toBeLessThanOrEqual(8);
    // Where the pile shares its row with named groups, the row has the lane of any row with names.
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 0; });
    const lane = (row: Locator) => row.evaluate((el) => parseFloat((el as HTMLElement).style.paddingTop));
    expect(await lane(rowWith(page, pileOf(page, '1.1 Docking Principles')))).toBe(26);
    await reach(page, heading(page, 'Warm-up'));
    expect(await lane(rowWith(page, heading(page, 'Warm-up')))).toBe(26);
  });
});

test.describe('the folder', () => {
  test('takes the hue of its chapter (scenario: Hue of the chapter)', async ({ page }) => {
    await openDeck(page);
    await fold(page);
    const colour = (target: Locator) => target.evaluate((el) => getComputedStyle(el).backgroundColor);
    await reach(page, pileOf(page, '1. Organization part 1'));
    const first = await colour(await folderOf(page, '1. Organization part 1'));
    await reach(page, pileOf(page, '1. Tidal Modelling part 1'));
    const third = await colour(await folderOf(page, '1. Tidal Modelling part 1'));
    expect(first).not.toBe(third);
    await reach(page, heading(page, 'Topic 1'));
    const tray = await page.locator('.tray').first().evaluate((el) => getComputedStyle(el).backgroundColor);
    expect([first, third]).not.toContain(tray);
  });
});

test.describe('opening a pile without a name', () => {
  test.beforeEach(async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await fold(page);
  });

  test('shows the slides in its place (scenario: Opening from the pile)', async ({ page }) => {
    await reach(page, pileOf(page, '1.3 Summary'));
    const before = await box(heading(page, '1.3 Summary'));
    await pileOf(page, '1.3 Summary').click();
    for (const label of ['1:27', '1:28', '1:29', '1:30', '1:31', '1:32']) await expect(tile(page, label)).toHaveCount(1);
    await expect(pileOf(page, '1.3 Summary')).toHaveCount(0);
    await expect.poll(async () => Math.abs((await box(heading(page, '1.3 Summary'))).top - before.top)).toBeLessThan(1);
  });

  test('opens by keyboard and gives focus to the first slide (scenario: By keyboard)', async ({ page }) => {
    await reach(page, pileOf(page, '1.3 Summary'));
    await heading(page, '1.3 Summary').locator('button').focus();
    await page.keyboard.press('Tab');
    const pile = pileOf(page, '1.3 Summary');
    await expect(pile).toBeFocused();
    await expect(pile).toHaveAccessibleName('1.3 Summary: show the 6 slides');
    await expect(pile).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Enter');
    await expect(tile(page, '1:32')).toHaveCount(1);
    await expect(tile(page, '1:27').locator('.thumb')).toBeFocused();
  });

  test('is hidden with its heading and back when it opens (scenario: Heading folded and opened)', async ({ page }) => {
    await reach(page, pileOf(page, '1.3 Summary'));
    await heading(page, '1.3 Summary').locator('button').click();
    await expect(pileOf(page, '1.3 Summary')).toHaveCount(0);
    await expect(tile(page, '1:27')).toHaveCount(0);
    await heading(page, '1.3 Summary').locator('button').click();
    await expect(pileOf(page, '1.3 Summary')).toBeVisible();
    await expect(tile(page, '1:27')).toHaveCount(0);
  });

  test('opens when one of its slides is brought into view (scenario: A slide brought into view)', async ({ page }) => {
    await expect(pileOf(page, '1.1 Docking Principles')).toBeVisible();
    expect(await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as Viewer).goTo('1:03'))).toBe(true);
    await expect(pileOf(page, '1.1 Docking Principles')).toHaveCount(0);
    for (const label of ['1:02', '1:03', '1:04', '1:05']) await expect(tile(page, label)).toHaveCount(1);
    await expect(tile(page, '1:03')).toHaveClass(/marked/);
  });

  test('opens when the lightbox closes on one of its slides (scenario: Lightbox closed on a slide of a pile)', async ({ page }) => {
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 0; });
    await tile(page, '1:01').locator('.thumb').dblclick();
    await expect(page.getByTestId('lightbox-label')).toHaveText('1:01');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('lightbox-label')).toHaveText('1:02');
    await page.keyboard.press('Escape');
    await expect(page.locator('sectile-lightbox dialog')).not.toHaveAttribute('open', '');
    await expect(pileOf(page, '1.1 Docking Principles')).toHaveCount(0);
    await expect(tile(page, '1:02')).toBeInViewport();
  });
});

test.describe('piles and search', () => {
  test('opens the piles for a new query (scenario: Match in a pile)', async ({ page }) => {
    await openDeck(page);
    await expect(page.getByTestId('search-status')).toHaveText('');
    await fold(page);
    await expect(tile(page, '2:03')).toHaveCount(0);
    await page.getByTestId('search').fill('keelboat');
    await expect(tile(page, '2:03')).toBeVisible();
    await expect(page.locator('.stub.own')).toHaveCount(0);
  });
});

test.describe('piles in the map', () => {
  test.use({ deviceScaleFactor: 2 });

  test('draws a pile as an outline and names its heading (scenario: Pile in the map)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await fold(page);
    await reach(page, pileOf(page, '1.3 Summary'));
    await expect(page.getByTestId('minimap')).toBeVisible();
    // The middle of the pile, in the map's picture.
    const spot = await pileOf(page, '1.3 Summary').evaluate((pile) => {
      const root = pile.getRootNode() as ShadowRoot;
      const sheet = root.querySelector('.sheet') as HTMLElement;
      const canvas = root.querySelector('sectile-minimap')!.shadowRoot!.querySelector('canvas')!;
      const sx = canvas.clientWidth / sheet.clientWidth;
      const sy = Math.min(sx, canvas.clientHeight / sheet.clientHeight);
      const b = pile.getBoundingClientRect();
      const s = sheet.getBoundingClientRect();
      const x = (b.left + b.width / 2 - s.left) * sx;
      const y = (b.top + b.height / 2 - s.top) * sy;
      // Pixels along that line which are lighter than the chapter colour: slides drawn as boxes.
      const ratio = canvas.width / canvas.clientWidth;
      const { data } = canvas.getContext('2d')!.getImageData(0, Math.round(y * ratio), canvas.width, 1);
      const light = (i: number) => (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3;
      let boxes = 0;
      let inside = false;
      for (let i = 0; i < canvas.width; i++) {
        const out = light(i) > light(0) + 6;
        if (out && !inside) boxes++;
        inside = out;
      }
      return { x, y, boxes };
    });
    expect(spot.boxes).toBe(0);
    const map = (await page.getByTestId('minimap').boundingBox())!;
    await page.mouse.move(map.x + spot.x, map.y + spot.y);
    await expect(page.locator('sectile-minimap .strip')).toHaveAttribute('title', '1.3 Summary');
  });
});

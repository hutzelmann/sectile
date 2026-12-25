import { expect, test, type Locator, type Page } from '@playwright/test';

/** Opens the standalone page and waits until the grid shows previews and all headings. */
async function openDeck(page: Page, path = './?file=parts.pdf'): Promise<void> {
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

const PART_1 = 'Part I · Basics';
const PART_2 = 'Part II · Practice';
const CHAPTERS = ['0. Organization', '1. Principles', '2. Methods', '3. Tools', '4. Cases', '5. Wrap-Up'];

const tile = (page: Page, label: string): Locator => page.locator(`.tile[data-label="${label}"]`);
const heading = (page: Page, name: string): Locator => page.getByRole('heading', { name, exact: true });
/** A heading row of the grid: of a part its divider. */
const headingRow = (page: Page, name: string): Locator => page.locator('.row.heading', { has: page.getByRole('button', { name, exact: true }) });
const divider = (page: Page, name: string): Locator => page.locator('.row.heading.rank-0', { has: page.getByRole('button', { name, exact: true }) });
const fold = (page: Page): Locator => page.getByTestId('collapse-all');
const tocEntry = (page: Page, name: string): Locator => page.locator(`.toc-entry[aria-label="${name}"]`);
/** The names of the heading rows shown, from top to bottom. */
const headingRows = (page: Page): Promise<string[]> => page.locator('.row.heading').evaluateAll((rows) => rows
  .sort((a, b) => parseFloat((a as HTMLElement).style.top) - parseFloat((b as HTMLElement).style.top))
  .map((row) => row.querySelector('.heading-text')!.textContent!.trim()));
const labels = (page: Page): Promise<string[]> => page.locator('.tile').evaluateAll((all) => all.map((t) => t.getAttribute('data-label')!));

const box = async (locator: Locator) => {
  const b = (await locator.boundingBox())!;
  return { left: b.x, right: b.x + b.width, top: b.y, bottom: b.y + b.height, height: b.height };
};
/** How far below the top of the grid's viewport an element stands. */
const fromTop = async (page: Page, locator: Locator): Promise<number> =>
  (await box(locator)).top - (await box(page.locator('.scroller'))).top;

/** What the contents show at the end of an entry: the number of its slides. */
const countOf = (page: Page, title: string): Promise<string> => page.evaluate((name) => {
  const entries = [...document.querySelector('sectile-viewer')!.shadowRoot!.querySelectorAll('.toc-entry')];
  const entry = entries.find((each) => each.getAttribute('aria-label') === name)!;
  const content = getComputedStyle(entry, '::after').content;
  return content === 'none' || content === 'normal' ? '' : content.replace(/"/g, '');
}, title);

/** The rows of the statistics table, cell by cell. */
const infoTable = (page: Page): Promise<string[][]> => page.evaluate(() => {
  const table = document.querySelector('sectile-viewer')!.shadowRoot!.querySelector('[data-testid="info-table"]') as HTMLTableElement | null;
  return table ? [...table.rows].map((row) => [...row.cells].map((cell) => cell.textContent!.trim())) : [];
});

test.describe('a deck with parts, all of it in view', () => {
  // Tall enough for the whole grid at eight tiles per row: every row is drawn.
  test.use({ viewport: { width: 1280, height: 3600 } });

  test.beforeEach(async ({ page }) => {
    await openDeck(page);
    await columns(page, 8);
  });

  test('makes a part an h1, a chapter an h2 and so on down (scenario: Deck with parts)', async ({ page }) => {
    const tag = (name: string) => heading(page, name).evaluate((el) => el.tagName);
    expect(await tag(PART_1)).toBe('H1');
    expect(await tag('1. Principles')).toBe('H2');
    expect(await tag('0. Organization')).toBe('H2');
    expect(await tag('1.1 Terms')).toBe('H3');
    expect(await tag('0.1 Contact')).toBe('H3');
    expect(await tag('1.2.1 Tidal Models')).toBe('H4');
    // The same kind of heading looks the same at the top and in a part.
    const size = (name: string) => heading(page, name).evaluate((el) => getComputedStyle(el).fontSize);
    expect(await size('1. Principles')).toBe(await size('0. Organization'));
    expect(await size('1.1 Terms')).toBe(await size('0.1 Contact'));
  });

  test('gives a section in a part its heading row, and trays to subsections only (scenarios: Section without subsections in a part, Subsections in a part)', async ({ page }) => {
    await expect(headingRow(page, '1.1 Terms')).toHaveCount(1);
    await expect(headingRow(page, '2.2 Tests')).toHaveCount(1);
    await expect(headingRow(page, '1.2.1 Tidal Models')).toHaveCount(0);
    await expect(page.locator('.group-name', { hasText: '1.2.1 Tidal Models' })).toHaveCount(1);
    await expect(page.locator('.group-name')).toHaveCount(2);
    // The tiles of "1.1 Terms" follow its row.
    const row = await box(headingRow(page, '1.1 Terms'));
    for (const label of ['1:02', '1:03', '1:04']) expect((await box(tile(page, label))).top).toBeGreaterThanOrEqual(row.bottom - 1);
  });

  test('colours each chapter, in turn across the parts (scenarios: Chapters in parts, Part between two chapters)', async ({ page }) => {
    const bands = await page.locator('.band').evaluateAll((all) => all.map((b) => ({
      chapter: b.getAttribute('data-chapter'), colour: getComputedStyle(b).backgroundColor,
      top: b.getBoundingClientRect().top, bottom: b.getBoundingClientRect().bottom,
    })));
    expect(bands.map((band) => band.chapter)).toEqual(['0', '1', '2', '3', '4', '5']);
    expect(new Set(bands.map((band) => band.colour)).size).toBe(6);
    // Each stretch starts at its chapter's heading.
    for (const [index, name] of CHAPTERS.entries()) {
      expect(Math.abs(bands[index].top - (await box(headingRow(page, name))).top)).toBeLessThan(1.5);
    }
    // The divider of the second part stands between two stretches, in none.
    const part = await box(divider(page, PART_2));
    expect(Math.abs(bands[2].bottom - part.top)).toBeLessThan(1.5);
    expect(Math.abs(bands[3].top - part.bottom)).toBeLessThan(1.5);
    for (const band of bands) expect(band.bottom <= part.top + 1 || band.top >= part.bottom - 1).toBe(true);
  });

  test('shows a part as a low divider above its first chapter (scenarios: Above the first chapter, Chapter after the last part)', async ({ page }) => {
    await expect(page.locator('.row.heading.rank-0')).toHaveCount(2);
    const part = await box(divider(page, PART_1));
    const chapter = await box(headingRow(page, '1. Principles'));
    expect((await box(tile(page, '0:05'))).bottom).toBeLessThan(part.top);
    expect(Math.abs(part.bottom - chapter.top)).toBeLessThan(1.5);
    expect(part.height).toBeLessThan(chapter.height);
    // Its name: small capitals, muted, nearer to its chapter than to what stands above.
    const name = divider(page, PART_1).locator('.heading-text');
    expect(await name.evaluate((el) => getComputedStyle(el).textTransform)).toBe('uppercase');
    expect(await name.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeLessThan(
      await headingRow(page, '1.1 Terms').locator('.heading-text').evaluate((el) => parseFloat(getComputedStyle(el).fontSize)));
    const text = await box(name);
    expect(text.top - part.top).toBeGreaterThan(part.bottom - text.bottom);
    // A thin rule from the name to the right edge.
    const rule = await divider(page, PART_1).evaluate((el) => {
      const style = getComputedStyle(el, '::after');
      return { width: style.borderTopWidth, grow: style.flexGrow };
    });
    expect(rule).toEqual({ width: '1px', grow: '1' });
    // No divider before the chapter that follows the last part.
    const last = await box(headingRow(page, '5. Wrap-Up'));
    expect((await box(divider(page, PART_2))).top).toBeLessThan((await box(tile(page, '4:03'))).top);
    expect((await box(tile(page, '4:03'))).bottom).toBeLessThan(last.top);
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`keeps the name on a divider readable in the ${scheme} appearance (scenario: Light and dark)`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      const contrast = await divider(page, PART_1).locator('.heading-text').evaluate((el) => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const context = canvas.getContext('2d', { willReadFrequently: true })!;
        const luminance = (colour: string) => {
          context.clearRect(0, 0, 1, 1);
          context.fillStyle = colour;
          context.fillRect(0, 0, 1, 1);
          const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3)
            .map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        // The plain background: that of the nearest element behind the divider that has one.
        let behind: Element | null = el;
        let background = 'rgba(0, 0, 0, 0)';
        while (behind && /rgba\(0, 0, 0, 0\)|transparent/.test(background)) {
          background = getComputedStyle(behind).backgroundColor;
          behind = behind.parentElement ?? (behind.getRootNode() as ShadowRoot).host ?? null;
        }
        const [a, b] = [luminance(getComputedStyle(el).color), luminance(background)];
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
      expect(contrast).toBeGreaterThanOrEqual(4.5);
    });
  }

  test('shows the slides of a part on its divider (scenario: Name and count)', async ({ page }) => {
    await expect(divider(page, PART_1).getByRole('button')).toHaveAttribute('data-count', '14');
    await expect(divider(page, PART_2).getByRole('button')).toHaveAttribute('data-count', '8');
    await expect(divider(page, PART_1).getByRole('button')).toHaveAttribute('aria-expanded', 'true');
  });

  test('folds slides into piles below chapters that stay open (scenarios: Folded into piles, Chapter whose sections hold no subsections)', async ({ page }) => {
    await expect(fold(page)).toHaveAttribute('aria-label', 'Fold sections into piles');
    await fold(page).click();
    // The dividers and the chapters keep their rows; no section has one.
    expect(await headingRows(page)).toEqual(['0. Organization', PART_1, '1. Principles', '2. Methods', PART_2, '3. Tools', '4. Cases', '5. Wrap-Up']);
    await expect(page.locator('.row.heading.rank-0')).toHaveCount(2);
    // Only the slides of chapters and those before the first are tiles.
    expect((await labels(page)).sort()).toEqual(['0:01', '1', '1:01', '2', '2:01', '3:01', '4:01', '5:01']);
    // Sections lie in folders beside the chapter's slide, also in a part.
    for (const name of ['0.1 Contact', '0.2 Exam', '1.1 Terms', '1.2 Models', '2.1 Reviews']) {
      await expect(page.locator('.folder-tab', { has: page.getByRole('button', { name, exact: true }) })).toHaveCount(1);
    }
    const row = (inner: Locator) => page.locator('.row.tiles', { has: inner });
    await expect(row(tile(page, '1:01')).locator('.folder-tab')).toHaveCount(2);
    await expect(row(tile(page, '1:01')).locator('.stub')).toHaveCount(4);
    // No chapter and no part lies in a pile or a folder.
    for (const name of [...CHAPTERS, PART_1, PART_2]) {
      await expect(page.locator(`.stub[aria-label^="${name}:"]`)).toHaveCount(0);
      await expect(page.locator('.folder-tab', { has: page.getByRole('button', { name, exact: true }) })).toHaveCount(0);
    }
  });

  test('folds and opens a part from its divider (scenarios: By keyboard, Folding a part by hand)', async ({ page }) => {
    const toggle = divider(page, PART_2).getByRole('button');
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(headingRow(page, '3. Tools')).toHaveCount(0);
    await expect(headingRow(page, '4. Cases')).toHaveCount(0);
    await expect(tile(page, '3:02')).toHaveCount(0);
    const rows = await headingRows(page);
    expect(rows.slice(rows.indexOf(PART_2))).toEqual([PART_2, '5. Wrap-Up', '5.1 Review']);
    expect(Math.abs((await box(divider(page, PART_2))).bottom - (await box(headingRow(page, '5. Wrap-Up'))).top)).toBeLessThan(1.5);
    // The first part by the pointer: the divider of the second follows it.
    await divider(page, PART_1).getByRole('button').click();
    expect(await headingRows(page)).toEqual(['0. Organization', '0.1 Contact', '0.2 Exam', PART_1, PART_2, '5. Wrap-Up', '5.1 Review']);
    // Again: as before.
    await divider(page, PART_1).getByRole('button').click();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.tile')).toHaveCount(32);
    await expect(page.locator('.row.heading')).toHaveCount(18);
  });

  test('stops at the chapters with its fold control (scenario: Three steps in a deck with parts)', async ({ page }) => {
    await expect(fold(page)).toHaveAttribute('aria-label', 'Fold sections into piles');
    await fold(page).click();
    await expect(fold(page)).toHaveAttribute('aria-label', 'Collapse all sections');
    await fold(page).click();
    await expect(fold(page)).toHaveAttribute('aria-label', 'Expand all sections');
    // The leading slides, the folded rows of the six chapters and the two dividers.
    expect(await headingRows(page)).toEqual(['0. Organization', PART_1, '1. Principles', '2. Methods', PART_2, '3. Tools', '4. Cases', '5. Wrap-Up']);
    expect(await labels(page)).toEqual(['1', '2']);
    await expect(page.locator('.stub')).toHaveCount(0);
    for (const name of CHAPTERS) await expect(headingRow(page, name).getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    for (const name of [PART_1, PART_2]) await expect(divider(page, name).getByRole('button')).toHaveAttribute('aria-expanded', 'true');
    await fold(page).click();
    await expect(fold(page)).toHaveAttribute('aria-label', 'Fold sections into piles');
    await expect(page.locator('.tile')).toHaveCount(32);
    await expect(page.locator('.row.heading')).toHaveCount(18);
    await expect(page.locator('.group-name')).toHaveCount(2);
  });

  test('opens a part folded by hand when its control opens everything (scenario: A part folded by hand, then the control)', async ({ page }) => {
    await divider(page, PART_1).getByRole('button').click();
    await expect(headingRow(page, '1. Principles')).toHaveCount(0);
    while ((await fold(page).getAttribute('data-step')) !== 'open') await fold(page).click();
    // Folded by hand, the part stays folded while the control folds the rest.
    await expect(divider(page, PART_1).getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    await fold(page).click();
    await expect(divider(page, PART_1).getByRole('button')).toHaveAttribute('aria-expanded', 'true');
    await expect(headingRow(page, '1. Principles')).toHaveCount(1);
    await expect(headingRow(page, '2. Methods')).toHaveCount(1);
    await expect(page.locator('.tile')).toHaveCount(32);
  });

  test('shows the divider of a part with a match only (scenario: Under a search)', async ({ page }) => {
    await page.getByTestId('search').fill('Nautilus');
    await expect.poll(() => labels(page)).toEqual(['3:02']);
    expect(await headingRows(page)).toEqual([PART_2, '3. Tools', '3.1 Sextants']);
    // The chapter keeps its colour, the fourth.
    await expect(page.locator('.band')).toHaveCount(1);
    await expect(page.locator('.band')).toHaveAttribute('data-chapter', '3');
  });

  test('lists a part as a label above its chapters, all chapters at one indent (scenarios: Chapters align, Entry of a part, Deck with parts of the colours)', async ({ page }) => {
    await page.getByTestId('toc-toggle').click();
    await expect(page.getByTestId('toc')).toBeVisible();
    const left = async (name: string) => (await box(tocEntry(page, name).locator('.toc-title'))).left;
    const chapter = await left('0. Organization');
    expect(await left('1. Principles')).toBe(chapter);
    expect(await left('5. Wrap-Up')).toBe(chapter);
    expect(await left(PART_1)).toBe(chapter);
    const section = await left('0.1 Contact');
    expect(section).toBeGreaterThan(chapter);
    expect(await left('1.1 Terms')).toBe(section);
    expect(await left('1.2.1 Tidal Models')).toBeGreaterThan(section);
    // In reading order, with the number of its slides.
    const names = await page.locator('.toc-entry').evaluateAll((all) => all.map((entry) => entry.getAttribute('aria-label')));
    expect(names.slice(2, 5)).toEqual(['0.2 Exam', PART_1, '1. Principles']);
    expect(await countOf(page, PART_1)).toBe('14');
    expect(await countOf(page, PART_2)).toBe('8');
    // Capitals, muted, and no colour of a chapter; its chapters keep theirs.
    const style = (name: string) => tocEntry(page, name).evaluate((el) => {
      const computed = getComputedStyle(el);
      return { edge: computed.borderLeftColor, transform: computed.textTransform, colour: computed.color };
    });
    const part = await style(PART_1);
    expect(part.edge).toBe('rgba(0, 0, 0, 0)');
    expect(part.transform).toBe('uppercase');
    expect(part.colour).not.toBe((await style('1. Principles')).colour);
    const spine = await page.locator('.band[data-chapter="2"]').evaluate((el) => getComputedStyle(el).borderLeftColor);
    expect((await style('2. Methods')).edge).toBe(spine);
    expect((await style('2.1 Reviews')).edge).toBe(spine);
    expect((await style('1. Principles')).edge).not.toBe(spine);
  });
});

test.describe('parts in the map', () => {
  test.use({ viewport: { width: 1280, height: 3600 }, deviceScaleFactor: 2 });

  /** The stretch of the map's line through the bar of a heading row that is darker than its left end, in CSS pixels. */
  const bar = (page: Page, name: string) => page.evaluate((title) => {
    const root = document.querySelector('sectile-viewer')!.shadowRoot!;
    const sheet = root.querySelector('.sheet') as HTMLElement;
    const row = [...root.querySelectorAll<HTMLElement>('.row.heading')]
      .find((each) => each.querySelector('.heading-text')!.textContent!.trim() === title)!;
    const canvas = root.querySelector('sectile-minimap')!.shadowRoot!.querySelector('canvas')!;
    const ratio = canvas.width / canvas.clientWidth;
    const sx = canvas.clientWidth / sheet.clientWidth;
    const sy = Math.min(sx, canvas.clientHeight / sheet.clientHeight);
    const top = parseFloat(row.style.top) * sy;
    const height = parseFloat(row.style.height) * sy;
    const context = canvas.getContext('2d')!;
    // The longest run of pixels darker than the row's ground, on any line of the row.
    let longest = 0;
    // The ground: the row's first line, above its bar.
    // Lightness over white: the map is clear where no chapter lies.
    const over = (data: Uint8ClampedArray, i: number) =>
      255 - (255 - (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3) * data[i * 4 + 3] / 255;
    const ground = over(context.getImageData(canvas.width >> 1, Math.ceil(top * ratio) + 1, 1, 1).data, 0);
    for (let y = Math.ceil(top * ratio) + 1; y <= Math.ceil((top + height) * ratio); y++) {
      const { data } = context.getImageData(0, y, canvas.width, 1);
      const lightness = (i: number) => over(data, i);
      let run = 0;
      for (let i = 0; i < canvas.width; i++) {
        run = lightness(i) < ground - 12 ? run + 1 : 0;
        longest = Math.max(longest, run);
      }
    }
    return { length: longest / ratio, width: canvas.clientWidth };
  }, name);

  test('draws a part as a bar across, and the same bars for the same ranks (scenarios: Deck with parts, Same bars for chapters)', async ({ page }) => {
    await openDeck(page);
    await columns(page, 8);
    await expect(page.getByTestId('minimap')).toBeVisible();
    await expect.poll(async () => (await bar(page, PART_1)).length).toBeGreaterThan(10);
    const [first, second] = [await bar(page, PART_1), await bar(page, PART_2)];
    expect(first.length).toBeGreaterThan(first.width * 0.9);
    expect(second.length).toBeGreaterThan(second.width * 0.9);
    const chapter = (await bar(page, '0. Organization')).length;
    expect(chapter).toBeLessThan(first.width * 0.7);
    expect((await bar(page, '1. Principles')).length).toBeCloseTo(chapter, 0);
    const section = (await bar(page, '0.1 Contact')).length;
    expect(section).toBeLessThan(chapter);
    expect((await bar(page, '1.1 Terms')).length).toBeCloseTo(section, 0);
    // The stretches of the six chapters, in their colours, and the tooltip of a part.
    const map = (await page.getByTestId('minimap').boundingBox())!;
    const at = await page.evaluate((title) => {
      const root = document.querySelector('sectile-viewer')!.shadowRoot!;
      const sheet = root.querySelector('.sheet') as HTMLElement;
      const row = [...root.querySelectorAll<HTMLElement>('.row.heading')]
        .find((each) => each.querySelector('.heading-text')!.textContent!.trim() === title)!;
      const canvas = root.querySelector('sectile-minimap')!.shadowRoot!.querySelector('canvas')!;
      const sx = canvas.clientWidth / sheet.clientWidth;
      const sy = Math.min(sx, canvas.clientHeight / sheet.clientHeight);
      return { x: canvas.clientWidth / 2, y: (parseFloat(row.style.top) + parseFloat(row.style.height) / 2) * sy };
    }, PART_2);
    await page.mouse.move(map.x + at.x, map.y + at.y);
    await expect(page.locator('sectile-minimap .strip')).toHaveAttribute('title', PART_2);
  });
});

test.describe('going to a part', () => {
  test('scrolls to the divider from the contents (scenario: Jump to a part)', async ({ page }) => {
    await openDeck(page);
    await columns(page, 5);
    await page.getByTestId('toc-toggle').click();
    await tocEntry(page, PART_2).click();
    await expect(divider(page, PART_2)).toBeVisible();
    await expect.poll(() => fromTop(page, divider(page, PART_2))).toBeLessThan(30);
    expect(await fromTop(page, divider(page, PART_2))).toBeGreaterThanOrEqual(0);
    expect(Math.abs((await box(divider(page, PART_2))).bottom - (await box(headingRow(page, '3. Tools'))).top)).toBeLessThan(1.5);
    await expect(tocEntry(page, PART_2)).toHaveAttribute('aria-current', 'location');
  });

  test('marks the last chapter as the place when it was gone to, though it cannot reach the top (scenario: The last chapter)', async ({ page }) => {
    await openDeck(page);
    await columns(page, 5);
    await page.getByTestId('toc-toggle').click();
    await tocEntry(page, '5. Wrap-Up').click();
    await expect(headingRow(page, '5. Wrap-Up')).toBeVisible();
    // The grid ends before the heading comes to the top.
    expect(await fromTop(page, headingRow(page, '5. Wrap-Up'))).toBeGreaterThan(30);
    await expect(tocEntry(page, '5. Wrap-Up')).toHaveAttribute('aria-current', 'location');
    await expect(page.getByTestId('crumbs')).toContainText('5. Wrap-Up');
    // Once the reader scrolls, the place is what stands at the top again.
    await page.locator('sectile-viewer .scroller').evaluate((scroller) => { scroller.scrollTop -= 200; });
    await expect(tocEntry(page, '5. Wrap-Up')).not.toHaveAttribute('aria-current', 'location');
  });

  test('opens a folded part for a heading in it (scenario: Jump into a folded part)', async ({ page }) => {
    await openDeck(page);
    await columns(page, 5);
    await page.getByTestId('toc-toggle').click();
    await tocEntry(page, PART_1).click();
    await divider(page, PART_1).getByRole('button').click();
    await expect(divider(page, PART_1).getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    await tocEntry(page, '2.1 Reviews').click();
    await expect(headingRow(page, '2.1 Reviews')).toBeVisible();
    await expect.poll(() => fromTop(page, headingRow(page, '2.1 Reviews'))).toBeLessThan(30);
    await tocEntry(page, PART_1).click();
    await expect(divider(page, PART_1).getByRole('button')).toHaveAttribute('aria-expanded', 'true');
  });

  test('names the part first in the heading bar (scenarios: In a part, Outside the parts)', async ({ page }) => {
    await openDeck(page);
    // One tile per row: every section is longer than the viewport.
    await columns(page, 1);
    const crumbs = page.getByTestId('crumbs').locator('.crumb');
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { goTo(label: string): void }).goTo('1:03'));
    await expect(tile(page, '1:03')).toBeVisible();
    await page.getByTestId('toc-toggle').click();
    await tocEntry(page, '1.1 Terms').click();
    await expect(crumbs).toHaveText([PART_1, '1. Principles', '1.1 Terms']);
    await tocEntry(page, '5.1 Review').click();
    await expect(crumbs).toHaveText(['5. Wrap-Up', '5.1 Review']);
    await tocEntry(page, '0.2 Exam').click();
    await expect(crumbs).toHaveText(['0. Organization', '0.2 Exam']);
  });
});

test.describe('statistics of a deck with parts', () => {
  test('lists the chapters, each part above its own with their sums (scenarios: Deck with parts, Sums of a part, Not in the totals)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info-table')).toBeVisible();
    expect(await infoTable(page)).toEqual([
      ['Chapter', 'Sections', 'Subsec.', 'Pages'],
      ['Before the first chapter', '–', '–', '2'],
      ['0. Organization', '2', '–', '5'],
      [PART_1, '4', '2', '14'],
      ['1. Principles', '2', '2', '9'],
      ['2. Methods', '2', '–', '5'],
      [PART_2, '3', '–', '8'],
      ['3. Tools', '2', '–', '5'],
      ['4. Cases', '1', '–', '3'],
      ['5. Wrap-Up', '1', '–', '3'],
      ['6 chapters', '10', '2', '32'],
    ]);
    // Six chapters in six colours; the rows of parts have none and are muted.
    const rows = await page.evaluate(() => [...document.querySelector('sectile-viewer')!.shadowRoot!
      .querySelectorAll('[data-testid="info-table"] tbody tr')].map((tr) => ({
      part: tr.classList.contains('part'),
      edge: getComputedStyle(tr.querySelector('th')!).borderLeftColor,
      colour: getComputedStyle(tr.querySelector('th')!).color,
    })));
    expect(rows.map((row) => row.part)).toEqual([false, false, true, false, false, true, false, false, false]);
    const parts = rows.filter((row) => row.part);
    const chapters = rows.slice(1).filter((row) => !row.part);
    expect(new Set(chapters.map((row) => row.edge)).size).toBe(6);
    for (const part of parts) {
      expect(part.edge).toBe('rgba(0, 0, 0, 0)');
      expect(part.colour).toBe(rows[0].colour);
      expect(part.colour).not.toBe(chapters[0].colour);
    }
  });

  test('goes to the divider of a part and stays open (scenario: Going to a part)', async ({ page }) => {
    await openDeck(page);
    await columns(page, 5);
    await page.getByTestId('info-toggle').click();
    await page.getByTestId('info').getByRole('button', { name: PART_2 }).click();
    await expect(divider(page, PART_2)).toBeVisible();
    await expect.poll(() => fromTop(page, divider(page, PART_2))).toBeLessThan(30);
    await expect(page.getByTestId('info')).toBeVisible();
  });
});

test.describe('a deck without parts', () => {
  test('keeps its headings, its contents and its table (scenarios: Deck without parts)', async ({ page }) => {
    await openDeck(page, './');
    await expect(page.locator('.row.heading.rank-0')).toHaveCount(0);
    expect(await heading(page, '0. Organization').evaluate((el) => el.tagName)).toBe('H1');
    expect(await heading(page, '1. Organization part 1').evaluate((el) => el.tagName)).toBe('H2');
    await page.getByTestId('toc-toggle').click();
    const indent = (name: string) => tocEntry(page, name).evaluate((el) => getComputedStyle(el).paddingLeft);
    expect(await indent('0. Organization')).toBe('12px');
    expect(await indent('1. Organization part 1')).toBe('26px');
    expect(await indent('Topic 1')).toBe('40px');
    await expect(page.locator('.toc-entry.rank-0')).toHaveCount(0);
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info-table')).toBeVisible();
    await expect(page.getByTestId('info-table').locator('tr.part')).toHaveCount(0);
    expect((await infoTable(page)).map((row) => row[0])).toEqual(['Chapter', 'Before the first chapter', '0. Organization',
      '1. Introduction', '2. Tidal Modelling', '3. Cartography', '4 chapters']);
  });
});

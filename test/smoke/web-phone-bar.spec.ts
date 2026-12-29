import { expect, type Page } from '@playwright/test';
import { fixture, group, open, pick, test } from './web-helpers.js';

/**
 * The toolbar of the web page on a phone, by touch: few rows, so that the pages keep the screen.
 * Measured, since a tool that grows or a control that gets a row to itself is not seen otherwise.
 */
const OS = ['Offshore-Sailings-1-Networks.pdf', 'Offshore-Sailings-2-Storage.pdf', 'Offshore-Sailings-3-Passages.pdf'];
const PARTS = ['talk_part1.pdf', 'talk_part2.pdf'];
const ANSWER = 'sectile: 1\nfile: talk_part1.pdf\npages: 12\n1 Start\n  2 First\n3 End\n';
/** The toolbar of several PDFs ended here before the tools grew for a finger: it is not to be taller. */
const TALLEST = 156;

interface State { name: string; files: string[]; answer?: string; copied?: boolean; selected?: string; rows: number; bottom: number; add: boolean }
const STATES: State[] = [
  { name: 'several PDFs without sections', files: PARTS, rows: 3, bottom: TALLEST, add: true },
  { name: 'several PDFs with sections', files: OS, rows: 3, bottom: TALLEST, add: false },
  { name: 'several PDFs, some with sections', files: PARTS, answer: ANSWER, rows: 3, bottom: TALLEST, add: true },
  { name: 'one PDF without sections', files: ['plain.pdf'], rows: 2, bottom: 100, add: true },
  { name: 'one PDF with sections', files: ['deck.pdf'], rows: 2, bottom: 100, add: false },
  // Pages selected: what is selected stands in a strip below the pages, and the toolbar gets no tool for it.
  { name: 'several PDFs without sections, pages selected', files: PARTS, selected: '1/1, 1/2', rows: 3, bottom: TALLEST, add: true },
  { name: 'one PDF with sections, pages selected', files: ['deck.pdf'], selected: '0:02', rows: 2, bottom: 100, add: false },
  // The prompt is copied and the answer awaited: the button then has its longest word.
  { name: 'one PDF, the answer awaited', files: ['plain.pdf'], copied: true, rows: 2, bottom: 100, add: true },
];

interface Control { id: string; left: number; top: number; width: number; height: number; row: number }

/** Every control of the toolbar that is seen, in the order of the document, with the row it stands on. */
function controls(page: Page): Promise<{ bottom: number; all: Control[] }> {
  return page.evaluate(() => {
    const viewer = document.querySelector('sectile-viewer:not([hidden])')!;
    const bar = viewer.shadowRoot!.querySelector('.bar')!;
    const seen = [...bar.children].flatMap((child) => (child instanceof HTMLSlotElement ? child.assignedElements() : [child]))
      .map((element) => ({ element: element as HTMLElement, box: element.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && box.height > 0);
    const middles: number[] = [];
    const all = seen.map(({ element, box }) => {
      const middle = box.top + box.height / 2;
      let row = middles.findIndex((other) => Math.abs(other - middle) < 12);
      if (row < 0) row = middles.push(middle) - 1;
      return { id: element.dataset.testid ?? element.className, left: box.left, top: box.top, width: box.width, height: box.height, row };
    });
    return { bottom: bar.getBoundingClientRect().bottom, all };
  });
}

for (const width of [360, 390, 430]) {
  test.describe(`the toolbar on a phone ${width} px wide, by touch`, () => {
    test.use({ viewport: { width, height: 844 }, hasTouch: true });

    for (const state of STATES) {
      test(`${state.name}: at most ${state.rows} rows, read in the order seen`, async ({ page }) => {
        await open(page);
        await pick(page, ...state.files);
        if (state.files.length > 1) await group(page);
        if (state.answer) {
          await page.getByTestId('ask-open').click();
          await page.getByTestId('sections-text').fill(state.answer);
          await page.getByTestId('sections-show').click();
        }
        await page.getByTestId(state.files.length > 1 ? 'lecture-open' : 'open-only').click();
        const shown = page.locator('sectile-viewer:not([hidden])');
        await expect(shown.locator('.thumb').first()).toBeVisible({ timeout: 20000 });
        await expect(shown.getByTestId('edit-tool')).toBeVisible();
        await expect(shown.getByRole('button', { name: 'Add sections', exact: true })).toHaveCount(state.add ? 1 : 0);
        if (state.copied) {
          await shown.getByTestId('sections-add').click();
          await shown.getByTestId('way-ai').click();
          await shown.getByTestId('prompt-copy').click();
          await page.keyboard.press('Escape');
          await expect(shown.getByTestId('sections-add')).toHaveAccessibleName('Paste the answer');
        }

        if (state.selected) {
          await shown.evaluate((viewer, range) => { (viewer as unknown as { selection: string }).selection = range; }, state.selected);
          await expect(shown.getByTestId('selection')).toBeVisible();
        }

        const { bottom, all } = await controls(page);
        expect(new Set(all.map(({ row }) => row)).size, all.map(({ id, row }) => `${id}:${row}`).join(' ')).toBeLessThanOrEqual(state.rows);
        expect(bottom).toBeLessThanOrEqual(state.bottom);
        // Tab and a screen reader go through the controls as they stand: row by row, each row from the left.
        const order = all.map(({ id }) => id);
        expect([...all].sort((a, b) => a.row - b.row || a.left - b.left).map(({ id }) => id)).toEqual(order);
        // Nothing reaches out of the window, and "Edit" is known by its name, without a word on it.
        expect(Math.max(...all.map(({ left, width: wide }) => left + wide))).toBeLessThanOrEqual(width);
        await expect(shown.getByTestId('edit-tool')).toHaveAccessibleName('Edit');
        await expect(shown.getByTestId('edit-tool')).toHaveText('', { useInnerText: true });
        // A finger gets its 40 px: on every button of the bar, where the browser says that a finger points.
        if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
          for (const { id, height } of all.filter(({ id }) => !/crumbs/.test(id))) expect(height, id).toBeGreaterThanOrEqual(40);
        }
        // The name of what is open stands between "All PDFs" and "Add PDFs", on the first row.
        if (state.files.length > 1) expect(all.slice(0, 3).map(({ id, row }) => `${id}:${row}`)).toEqual(['all-pdfs:0', 'where:0', 'deck-add:0']);
      });
    }
  });
}

test.describe('selecting neighbours on a phone, with a finger', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('a finger held on a page and a tap on its neighbour select both, on the first two rows, and no page moves', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'real touches are sent through the protocol of Chromium');
    await open(page);
    await pick(page, ...PARTS);
    await group(page);
    await page.getByTestId('lecture-open').click();
    const shown = page.locator('sectile-viewer:not([hidden])');
    await expect(shown.locator('canvas.preview[data-ready]').first()).toBeVisible({ timeout: 20000 });
    // The note about the long press, shown once, has gone: what moves the pages after it is the selection.
    await expect(shown.getByTestId('note')).toBeHidden({ timeout: 10000 });
    const cdp = await context.newCDPSession(page);
    const finger = async (at: { x: number; y: number }, ms: number) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...at, id: 1 }] });
      await page.waitForTimeout(ms);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    /** Where the first six pages and the toolbar stand. */
    const places = () => shown.evaluate((viewer) => {
      const root = viewer.shadowRoot!;
      const box = (element: Element) => { const { left, top, right, bottom } = element.getBoundingClientRect(); return [left, top, right, bottom].map(Math.round); };
      return { pages: [...root.querySelectorAll('.tile')].slice(0, 6).map(box), bar: box(root.querySelector('.bar')!) };
    });
    const middle = (box: number[]) => ({ x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 });
    const before = await places();
    // Two pages stand side by side: the first two rows are pages 1 to 4.
    expect(before.pages[0][1]).toBe(before.pages[1][1]);
    expect(before.pages[2][1]).toBe(before.pages[3][1]);
    for (const [held, tapped, text] of [[0, 1, 'Harbour Timetables: 1, 2'], [2, 3, 'Harbour Timetables: 3, 4']] as const) {
      await shown.evaluate((viewer) => (viewer as unknown as { notify(text: string): void }).notify(''));
      await finger(middle(before.pages[held]), 700);
      await expect(shown.getByTestId('selection-text')).toHaveText(text.split(', ')[0]); // the PDF by the name the overview shows, with its own page numbers
      // With the first page selected nothing has moved, and the neighbour is free for the next tap.
      expect(await places()).toEqual(before);
      await finger(middle(before.pages[tapped]), 60);
      await expect(shown.getByTestId('selection-text')).toHaveText(text);
      expect(await places()).toEqual(before);
      // What is selected stands below the grid, with its count, "Copy" and "Clear": over no page, and within the window.
      const strip = (await shown.getByTestId('selection').boundingBox())!;
      const grid = (await shown.locator('.scroller').boundingBox())!;
      expect(strip.y).toBeGreaterThanOrEqual(grid.y + grid.height - 1);
      expect(strip.y + strip.height).toBeLessThanOrEqual(844);
      await expect(shown.getByTestId('selection-count')).toHaveText('2 pages');
      await expect(shown.getByTestId('selection-copy')).toBeVisible();
      await expect(shown.getByTestId('selection-toggle')).toHaveCount(0);
      // "Copy" says what it copied in a note above the strip: the strip and its buttons stay where they are.
      await shown.getByTestId('selection-copy').tap();
      await expect(shown.getByTestId('note')).toContainText(text);
      expect((await shown.getByTestId('selection').boundingBox())!.y).toBe(strip.y);
      expect(await places()).toEqual(before);
      // "Clear" ends it, and again nothing moves.
      await shown.getByTestId('selection-clear').tap();
      await expect(shown.getByTestId('selection')).toHaveCount(0);
      expect(await places()).toEqual(before);
    }
    // The last row scrolls clear of the strip: with pages selected, the last page is seen whole above it.
    await finger(middle(before.pages[0]), 700);
    await expect(shown.getByTestId('selection')).toBeVisible();
    await shown.locator('.scroller').evaluate((element) => { element.scrollTop = element.scrollHeight; });
    const last = (await shown.locator('.tile').last().boundingBox())!;
    const strip = (await shown.getByTestId('selection').boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(strip.y);
  });

  test('a PDF chosen and opened by taps shows no frame of the keys on its first page; the first arrow key brings it (scenario: Opened by a finger)', async ({ page }) => {
    await open(page);
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('choose').tap();
    await (await chooser).setFiles([fixture('plain.pdf')]);
    await page.getByTestId('open-only').tap();
    const tiles = page.locator('sectile-viewer:not([hidden]) .tile');
    const framed = () => tiles.evaluateAll((all) => all.filter((tile) => getComputedStyle(tile).outlineStyle !== 'none').length);
    await expect(tiles.first().locator('canvas.preview[data-ready]')).toBeVisible();
    // The grid has the focus, so that the keys work; no finger sees it.
    expect(await page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])')!.shadowRoot!.activeElement?.className)).toBe('scroller');
    expect(await framed()).toBe(0);
    await page.keyboard.press('ArrowRight');
    await expect.poll(framed).toBe(1);
  });

  test('PDFs that stand in the list and are opened by a tap show no frame of the keys: "Open as one overview", a card, "Open" (scenario: Opened from the list)', async ({ page }) => {
    await open(page);
    const tiles = page.locator('sectile-viewer:not([hidden]) .tile');
    const framed = async () => {
      await expect(tiles.first()).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])')?.shadowRoot?.activeElement?.className)).toBe('scroller');
      return tiles.evaluateAll((all) => all.filter((tile) => getComputedStyle(tile).outlineStyle !== 'none').length);
    };
    // Put on the list without a press, as PDFs kept on the device are: the list gives its button the focus by itself.
    await pick(page, ...PARTS);
    // Made a group by a tap, so that no mouse is ever used here.
    await page.getByTestId('group-these').tap();
    for (const target of [page.getByTestId('lecture-open'), page.locator('[data-testid="card"]').first()]) {
      await target.tap();
      expect(await framed()).toBe(0);
      await page.getByTestId('all-pdfs').tap();
    }
    await page.getByTestId('all-pdfs').waitFor({ state: 'hidden' });
    await page.reload();
    await pick(page, 'plain.pdf');
    await page.getByTestId('open-only').tap();
    expect(await framed()).toBe(0);
  });
});

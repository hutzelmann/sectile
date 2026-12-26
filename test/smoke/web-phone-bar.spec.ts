import { expect, type Page } from '@playwright/test';
import { open, pick, test } from './web-helpers.js';

/**
 * The toolbar of the web page on a phone, by touch: few rows, so that the pages keep the screen.
 * Measured, since a tool that grows or a control that gets a row to itself is not seen otherwise.
 */
const OS = ['Offshore-Sailings-1-Networks.pdf', 'Offshore-Sailings-2-Storage.pdf', 'Offshore-Sailings-3-Passages.pdf'];
const PARTS = ['talk_part1.pdf', 'talk_part2.pdf'];
const ANSWER = 'sectile: 1\nfile: talk_part1.pdf\npages: 12\n1 Start\n  2 First\n3 End\n';
/** The toolbar of several PDFs ended here before the tools grew for a finger: it is not to be taller. */
const TALLEST = 156;

interface State { name: string; files: string[]; answer?: string; copied?: boolean; rows: number; bottom: number; add: boolean }
const STATES: State[] = [
  { name: 'several PDFs without sections', files: PARTS, rows: 3, bottom: TALLEST, add: true },
  { name: 'several PDFs with sections', files: OS, rows: 3, bottom: TALLEST, add: false },
  { name: 'several PDFs, some with sections', files: PARTS, answer: ANSWER, rows: 3, bottom: TALLEST, add: true },
  { name: 'one PDF without sections', files: ['plain.pdf'], rows: 2, bottom: 100, add: true },
  { name: 'one PDF with sections', files: ['deck.pdf'], rows: 2, bottom: 100, add: false },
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
        if (state.answer) {
          await page.getByTestId('ask-open').click();
          await page.getByTestId('sections-text').fill(state.answer);
          await page.getByTestId('sections-show').click();
        }
        await page.getByTestId(state.files.length > 1 ? 'lecture-open' : 'open-only').click();
        const shown = page.locator('sectile-viewer:not([hidden])');
        await expect(shown.locator('.thumb').first()).toBeVisible({ timeout: 20000 });
        await expect(shown.getByTestId('edit-tool')).toBeVisible();
        await expect(shown.getByTestId('sections-add').filter({ hasText: 'Add sections' })).toHaveCount(state.add ? 1 : 0);
        if (state.copied) {
          await shown.getByTestId('sections-add').click();
          await shown.getByTestId('prompt-copy').click();
          await page.keyboard.press('Escape');
          await expect(shown.getByTestId('sections-add')).toHaveText('Paste answer');
          await expect(shown.getByTestId('sections-add')).toHaveAccessibleName('Paste the answer');
        }

        const { bottom, all } = await controls(page);
        expect(new Set(all.map(({ row }) => row)).size, all.map(({ id, row }) => `${id}:${row}`).join(' ')).toBeLessThanOrEqual(state.rows);
        expect(bottom).toBeLessThanOrEqual(state.bottom);
        // Tab and a screen reader go through the controls as they stand: row by row, each row from the left.
        const order = all.map(({ id }) => id);
        expect([...all].sort((a, b) => a.row - b.row || a.left - b.left).map(({ id }) => id)).toEqual(order);
        // Nothing reaches out of the window, and "Edit" keeps its word.
        expect(Math.max(...all.map(({ left, width: wide }) => left + wide))).toBeLessThanOrEqual(width);
        await expect(shown.getByTestId('edit-tool')).toHaveText('Edit');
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

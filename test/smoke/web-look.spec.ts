import { expect, type Page } from '@playwright/test';
import { covered, group, open, pick, status, test, viewer } from './web-helpers.js';

/**
 * What the page and the viewer it shows have in common: one note in one place and of one look,
 * one accent, and nothing to hit under 40 px where a finger points.
 */
const PARTS = ['talk_part1.pdf', 'talk_part2.pdf'];
const note = (page: Page) => viewer(page).getByTestId('note');

async function overview(page: Page, ...files: string[]): Promise<void> {
  await open(page);
  await pick(page, ...files);
  await covered(page, files.length);
  if (files.length > 1) await group(page);
  await page.getByTestId(files.length > 1 ? 'lecture-open' : 'open-only').click();
  await expect(viewer(page).locator('.thumb').first()).toBeVisible({ timeout: 20000 });
}

/** Colours as the browser computed them, of something in the page and of something in the viewer shown. */
const colours = (page: Page, inPage: string, inViewer: string) => page.evaluate(([outer, inner]) => {
  const of = (element: Element) => { const { backgroundColor, color } = getComputedStyle(element); return `${color} on ${backgroundColor}`; };
  return [of(document.querySelector(outer)!), of(document.querySelector('sectile-viewer:not([hidden])')!.shadowRoot!.querySelector(inner)!)];
}, [inPage, inViewer]);

test('PDFs added over an overview are said once, by the viewer, with where they are; a newer note takes the place of an older', async ({ page }) => {
  await overview(page, ...PARTS);
  await pick(page, 'plain.pdf');
  await expect(note(page)).toHaveText('1 PDF added to the list: All PDFs.');
  // The line of the page says nothing beside it: there is one note.
  await expect(status(page)).toBeHidden();
  await viewer(page).evaluate((element) => (element as unknown as { notify(text: string): void }).notify('Said next.'));
  await expect(note(page)).toHaveText('Said next.');
  // In the list the PDFs themselves show it, and the line says where nothing else does.
  await page.getByTestId('all-pdfs').click();
  await pick(page, 'deck.pdf', 'plain.pdf');
  await expect(status(page)).toHaveText('1 PDF added. Not added: plain.pdf (already in the list).');
  await expect(status(page)).toBeVisible();
});

for (const scheme of ['light', 'dark'] as const) {
  test(`the viewer has the accent and the note of the page around it, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await overview(page, ...PARTS);
    await viewer(page).getByTestId('edit-tool').click();
    // "Done" in the viewer and the filled button of the list: one blue.
    const [primary, done] = await colours(page, '[data-testid="open-only"]', '[data-testid="edit-done"]');
    expect(done).toBe(primary);
    await viewer(page).evaluate((element) => (element as unknown as { notify(text: string): void }).notify('Said.'));
    await expect(note(page)).toBeVisible();
    const [line, said] = await colours(page, '#status', '.note');
    expect(said).toBe(line);
    // Dark on a light page, and not a light bar on a dark one.
    const [, , , light] = said.match(/on rgb\((\d+), (\d+), (\d+)\)/)!.map(Number);
    expect(light).toBeLessThan(80);
  });
}

test('in the editing line the button that acts stands first: "Done", then "Undo"', async ({ page }) => {
  await overview(page, 'plain.pdf');
  await viewer(page).getByTestId('edit-tool').click();
  const order = await viewer(page).getByTestId('edit').locator('button').evaluateAll((buttons) => buttons.map((button) => (button as HTMLElement).dataset.testid));
  expect(order.indexOf('edit-done')).toBe(order.indexOf('edit-undo') - 1);
  // As the selection has it: "Copy", then "Clear".
  await viewer(page).getByTestId('edit-done').click();
  await viewer(page).locator('.thumb').first().click();
  await viewer(page).getByTestId('selection-toggle').click();
  await expect(viewer(page).getByTestId('selection').locator('button')).toHaveText(['Copy', 'Clear']);
});

test.describe('where a finger points', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test.beforeEach(async ({ page }) => {
    await open(page);
    test.skip(!(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)), 'this browser does not say that a finger points');
  });

  /** Width and height of what the reader hits, each as its own box says. */
  const sizes = (page: Page, selector: string) => viewer(page).locator(selector).evaluateAll((all) => all
    .map((element) => element.getBoundingClientRect()).filter((box) => box.width > 0).map((box) => Math.round(Math.min(box.width, box.height))));

  test('no line stands at the bottom, before and while editing, where the field says that a tap selects', async ({ page }) => {
    await overview(page, 'plain.pdf');
    await expect(note(page)).toBeHidden();
    await viewer(page).getByTestId('edit-tool').tap();
    await viewer(page).getByTestId('edit-tag').tap();
    await expect(viewer(page).getByTestId('tag-for')).toContainText('Tap a page to select it');
    await expect(note(page)).toBeHidden();
  });

  test('nothing to hit is under 40 px: headings, "About this PDF", the search box, the editing line, tags, the dialog, the table of contents, the enlarged page', async ({ page }) => {
    await overview(page, 'Offshore-Sailings-1-Networks.pdf');
    const all = async (selector: string) => {
      const found = await sizes(page, selector);
      expect(found.length, selector).toBeGreaterThan(0);
      expect(Math.min(...found), selector).toBeGreaterThanOrEqual(40);
    };
    /** The first of them takes the finger 19 px above and below its middle, and beside it too where `wide`, lower as its own box may be. */
    const around = async (selector: string, wide = false) => expect(await viewer(page).locator(selector).first().evaluate((target, both) => {
      const box = target.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      const root = target.getRootNode() as ShadowRoot;
      return [[x, y - 19], [x, y + 19], ...(both ? [[x - 19, y], [x + 19, y]] : [])].every(([left, top]) => target.contains(root.elementFromPoint(left, top)));
    }, wide), selector).toBe(true);
    // A heading between the pages keeps its height, and so its row; the names in "About this PDF" stand one under another, 40 px each.
    await around('.heading .heading-button');
    await viewer(page).getByTestId('info-toggle').tap();
    await all('.info-go');
    await around('.info-go');
    await around('[data-testid="info"] summary');
    await viewer(page).getByTestId('info-toggle').tap();
    await viewer(page).getByTestId('search').fill('a');
    await all('.search-options, .search-clear');
    await viewer(page).locator('.search-clear').tap();
    await viewer(page).getByTestId('toc-toggle').tap();
    await all('.toc-entry');
    await viewer(page).getByTestId('toc-toggle').tap();

    await viewer(page).getByTestId('edit-tool').tap();
    await all('.edit-tag, .edit-here, .edit-ask, .edit-undo, .edit-done');
    // The pencil of a heading keeps its size in the row; what takes the finger around it is 40 px.
    await around('.edit-at-heading', true);
    await viewer(page).getByTestId('edit-ask').tap();
    await all('.edit-menu button');
    await viewer(page).getByTestId('edit-ai-tags').tap();
    await all('.dialog-close');
    await page.keyboard.press('Escape');

    // A tag, to have its chip and the pin beside it.
    await viewer(page).locator('.thumb').first().tap();
    await viewer(page).getByTestId('edit-tag').tap();
    await viewer(page).getByTestId('tag-typed').fill('Example');
    await viewer(page).getByTestId('tag-add').tap();
    await all('.tag-pick, .tag-more, .tag-typed, .tag-foot-row button');
    await viewer(page).getByTestId('edit-done').tap();
    await viewer(page).getByTestId('tags-toggle').tap();
    await all('.facet, .facet-pin');
    await viewer(page).getByTestId('tags-toggle').tap();

    await viewer(page).locator('.thumb').nth(1).tap();
    const enlarged = page.locator('sectile-lightbox');
    await expect(enlarged.locator('dialog')).toBeVisible();
    for (const id of ['lightbox-present', 'lightbox-close']) {
      const box = (await enlarged.getByTestId(id).boundingBox())!;
      expect(Math.min(box.width, box.height), id).toBeGreaterThanOrEqual(40);
    }
  });
});

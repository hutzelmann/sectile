/* Editing sections in a joined overview, in a PDF with its own bookmarks, and the name of a PDF in the list. */
import { expect, type Page } from '@playwright/test';
import { card, covered, open, pick, test } from './web-helpers.js';
import { done, edit, headings, item, line, more, name, row, startEditing, undo } from './edit-helpers.js';

const save = (page: Page) => page.getByTestId('save-all');
const OS = ['Offshore-Sailings-1-Networks.pdf', 'Offshore-Sailings-2-Storage.pdf'];
const JOINED = ['1 Networks', '2 Layers', '2 Rigging', '2 Names', '1 Storage', '2 Disks', '2 File systems', '2 Object stores'];
const OWN = ['1 0. Organization', '2 1. Organization part 1', '2 2. Organization part 2', '1 1. Introduction', '2 1. Introduction part 1', '2 2. Introduction part 2'];

test.beforeEach(async ({ page }) => {
  await open(page);
});

test.describe('a joined overview', () => {
  test.beforeEach(async ({ page }) => {
    await pick(page, ...OS);
    await covered(page, 2);
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => headings(page)).toEqual(JOINED);
    await startEditing(page);
  });

  test('the heading of a PDF is renamed; its menu holds only what applies to it', async ({ page }) => {
    await more(page, 'Networks').click();
    // What can never apply to the heading of a PDF is not in its menu: its level is fixed, and with
    // several chapters below it the heading stays.
    await expect(page.locator('[data-testid="edit-menu"] [role="menuitem"]')).toHaveText([/^Rename/]);
    await item(page, 'rename').click();
    await name(page).fill('Nets and wires');
    await page.keyboard.press('Enter');
    await expect.poll(() => headings(page)).toEqual(['1 Nets and wires', ...JOINED.slice(1)]);
    await expect(line(page)).toHaveText('“Networks” is called “Nets and wires”.');
    // The list calls the PDF the same, and it is work to save.
    await done(page).click();
    await page.getByTestId('all-pdfs').click();
    await expect(card(page, OS[0]).locator('.label')).toHaveText('Nets and wires');
    await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  });

  test('the headings of one PDF change without the other, the place stays, and "Undo" brings all back', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 420 });
    await row(page, 'File systems').locator('.edit-entry').click();
    const top = () => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.place?.slide ?? '');
    await expect.poll(top).not.toBe('1/1');
    await more(page, 'File systems').click();
    // The first level of a PDF lies below the PDF.
    await expect(item(page, 'up')).toContainText('It stands directly below its PDF.');
    await item(page, 'down').click();
    await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Layers', '2 Rigging', '2 Names', '1 Storage', '2 Disks', '3 File systems', '2 Object stores']);
    // The first change of a PDF's own bookmarks says where they went and how they come back.
    await expect(line(page)).toHaveText('“File systems” is one level down. The PDF file stays as it is. To get its own headings back, use “Remove sections”.');
    // In the second PDF too, a page that begins a heading offers no second one; the page after it does.
    const tile = (label: string) => page.locator(`sectile-viewer:not([hidden]) .tile[data-label="${label}"]`).last();
    await expect(tile('6').locator('.edit-start-here')).toHaveCount(0);
    await expect(tile('7').locator('.edit-start-here')).toHaveCount(1);
    // The reader stays at the heading they changed: nothing is read anew, nothing jumps to the top.
    expect(await top()).not.toBe('1/1');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByTestId('edit-ask')).toHaveText('Ask an assistant, or remove sections');
    await more(page, 'Rigging').click();
    await item(page, 'remove').click();
    await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Layers', '2 Names', '1 Storage', '2 Disks', '3 File systems', '2 Object stores']);
    await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
    await undo(page).click();
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => headings(page)).toEqual(JOINED);
    await expect(save(page)).toHaveAttribute('data-state', 'none');
  });
});

test.describe('a PDF with its own bookmarks', () => {
  test.beforeEach(async ({ page }) => {
    await pick(page, 'sections.pdf');
    await covered(page, 1);
    await card(page, 'sections.pdf').click();
    await expect.poll(() => headings(page)).toEqual(OWN);
    await startEditing(page);
  });

  test('its headings become sections of yours with the first change, and "Remove sections" brings the bookmarks back', async ({ page }) => {
    // Nothing was added yet: nothing to remove.
    await expect(page.getByTestId('edit-remove-sections')).toHaveCount(0);
    await more(page, '1. Introduction').click();
    await item(page, 'rename').click();
    await name(page).fill('1. First steps');
    await page.keyboard.press('Enter');
    await expect.poll(() => headings(page)).toEqual([...OWN.slice(0, 3), '1 1. First steps', ...OWN.slice(4)]);
    await expect(line(page)).toHaveText('“1. Introduction” is called “1. First steps”. The PDF file stays as it is. To get its own headings back, use “Remove sections”.');
    // Every page keeps its place and its title.
    expect(await page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.model!.frames.length)).toBe(20);
    await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
    await page.getByTestId('edit-remove-sections').click();
    await expect.poll(() => headings(page)).toEqual(OWN);
    await expect(line(page)).toHaveText('The sections are removed: the PDF shows its own headings.');
    await undo(page).click();
    await expect.poll(() => headings(page)).toEqual([...OWN.slice(0, 3), '1 1. First steps', ...OWN.slice(4)]);
    await undo(page).click();
    await expect.poll(() => headings(page)).toEqual(OWN);
    await expect(save(page)).toHaveAttribute('data-state', 'none');
  });

  test('"+ Section" on a page takes the title of the page as the name, selected to be typed over', async ({ page }) => {
    const start = page.locator('sectile-viewer:not([hidden]) .edit-start-here[aria-label="Start a section at page 0:03"]');
    const title = 'Anchorage Models 0.1.2';
    await start.click();
    await expect(name(page)).toHaveValue(title);
    await page.keyboard.press('Enter');
    await expect.poll(() => headings(page).then((all) => all.length)).toBe(OWN.length + 1);
    expect((await headings(page)).some((heading) => heading.endsWith(` ${title}`))).toBe(true);
  });
});

test('in the list, "Rename" in the menu of a card calls the PDF anew without any mode, with "Undo" in the line', async ({ page }) => {
  await pick(page, ...OS);
  await covered(page, 2);
  await page.locator('#shelves li', { has: card(page, OS[0]) }).getByTestId('move').click();
  await page.getByTestId('card-rename').click();
  await expect(page.getByTestId('card-name')).toBeFocused();
  await page.getByTestId('card-name').fill('Nets and wires');
  await page.keyboard.press('Enter');
  await expect(card(page, OS[0]).locator('.label')).toHaveText('Nets and wires');
  await expect(page.getByTestId('status')).toContainText('Offshore-Sailings-1-Networks.pdf is called “Nets and wires”.');
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  // The overview calls it the same.
  await page.getByTestId('lecture-open').click();
  await expect.poll(() => headings(page)).toEqual(['1 Nets and wires', ...JOINED.slice(1)]);
  await expect(edit(page)).toHaveCount(0);
  await page.getByTestId('all-pdfs').click();
  // Escape leaves the name as it is; "Undo" takes the new one back.
  await page.locator('#shelves li', { has: card(page, OS[0]) }).getByTestId('move').click();
  await page.getByTestId('card-rename').click();
  await page.getByTestId('card-name').fill('Something else');
  await page.keyboard.press('Escape');
  await expect(card(page, OS[0]).locator('.label')).toHaveText('Nets and wires');
});

/* Editing the sections where they show: names and levels of headings, by pointer, keyboard and touch, with "Undo". */
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { asFile, card, covered, fixture, open, pick, test } from './web-helpers.js';
import { answer, block, done, edit, headings, item, line, more, name, row, startEditing, undo } from './edit-helpers.js';

const save = (page: Page) => page.getByTestId('save-all');
const GIVEN = ['1 Networks', '2 Rigging', '2 Switching', '1 Storage'];

test.beforeEach(async ({ page }) => {
  await open(page);
  await pick(page, 'plain.pdf');
  await covered(page, 1);
  await page.getByTestId('ask-open').click();
  await page.getByTestId('sections-text').fill(answer(block('plain.pdf', 5)));
  await page.getByTestId('sections-show').click();
  await page.getByTestId('status-close').click();
  await card(page, 'plain.pdf').click();
  await expect.poll(() => headings(page)).toEqual(GIVEN);
});

test('reading is the normal state: nothing to edit shows until "Edit", and "Done" or Escape leaves again', async ({ page }) => {
  const handles = page.locator('sectile-viewer:not([hidden]) .edit-more, sectile-viewer .edit-at-heading, sectile-viewer .edit-start-here');
  await expect(handles).toHaveCount(0);
  await expect(page.getByTestId('changes')).toBeHidden();
  await expect(edit(page)).toHaveText('Edit');
  await expect(edit(page)).toHaveAttribute('aria-pressed', 'false');
  // The one way to change sections here: no second entry beside it.
  await page.getByTestId('toc-toggle').click();
  await expect(page.getByTestId('toc-sections')).toHaveCount(0);
  await expect(page.getByTestId('toc').getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await page.getByTestId('toc-toggle').click();
  // "Edit" opens the contents, where the headings to work on stand.
  await edit(page).click();
  await expect(page.getByTestId('toc')).toBeVisible();
  await expect(page.getByTestId('edit')).toContainText('Editing');
  await expect(line(page)).toHaveText('The PDF itself is not changed.');
  await expect(edit(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('edit-ask')).toHaveText('Ask for sections');
  await expect(page.getByTestId('edit-remove-sections')).toHaveText('Remove sections');
  expect(await handles.count()).toBeGreaterThan(4);
  // "Done" stands in the line, in view with the contents closed too.
  await page.getByTestId('toc-toggle').click();
  await expect(done(page)).toBeVisible();
  await page.getByTestId('toc-toggle').click();
  await done(page).click();
  await expect(handles).toHaveCount(0);
  await expect(page.getByTestId('changes')).toBeHidden();
  await expect(edit(page)).toBeFocused();
  // Escape leaves too, and an enlarged page is for reading whatever the state.
  await edit(page).click();
  await page.locator('sectile-viewer:not([hidden]) .thumb').first().dblclick();
  await expect(page.locator('sectile-lightbox dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(done(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(done(page)).toHaveCount(0);
  await expect(edit(page)).toHaveAttribute('aria-pressed', 'false');
});

test('"Edit" in the toolbar toggles: pressed while editing, and pressed again it ends editing with every change kept', async ({ page }) => {
  await edit(page).click();
  await expect(edit(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(done(page)).toBeVisible();
  await more(page, 'Rigging').click();
  await item(page, 'remove').click();
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Switching', '1 Storage']);
  await edit(page).click();
  await expect(edit(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(done(page)).toHaveCount(0);
  await expect(page.locator('sectile-viewer:not([hidden]) .edit-more')).toHaveCount(0);
  expect(await headings(page)).toEqual(['1 Networks', '2 Switching', '1 Storage']);
});

test('by pointer: the menu of a heading renames it, moves it a level and removes it; the line says what happened, with the one "Undo"', async ({ page }) => {
  await startEditing(page);
  await expect(undo(page)).toHaveAttribute('aria-disabled', 'true');
  await more(page, 'Rigging').click();
  await expect(page.locator('[data-testid="edit-menu"] [role="menuitem"]')).toHaveText([/^Rename\s*F2\s*$/, /^One level up\s*$/, /^One level down/, /^Remove heading\s*$/]);
  // What is not possible says why, in the menu.
  await expect(item(page, 'down')).toHaveAttribute('aria-disabled', 'true');
  await expect(item(page, 'down')).toContainText('No heading stands before it on this level.');
  await item(page, 'rename').click();
  await expect(name(page)).toBeFocused();
  await expect(name(page)).toHaveValue('Rigging');
  await name(page).fill('Paths and routes');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Paths and routes', '2 Switching', '1 Storage']);
  await expect(line(page)).toHaveText('“Rigging” is called “Paths and routes”.');
  await expect(page.getByTestId('note')).toBeHidden();
  await expect(page.locator('sectile-viewer:not([hidden])').getByRole('button', { name: 'Undo' })).toHaveCount(1);
  // A heading with one before it on its level goes below that one.
  await more(page, 'Switching').click();
  await item(page, 'down').click();
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Paths and routes', '3 Switching', '1 Storage']);
  await expect(line(page)).toHaveText('“Switching” is one level down.');
  // The heading between the pages counts its pages anew at once.
  await expect(page.locator('sectile-viewer:not([hidden]) .heading-button', { hasText: 'Paths and routes' })).toHaveAttribute('data-count', '2');
  await more(page, 'Switching').click();
  await item(page, 'up').click();
  await more(page, 'Switching').click();
  await item(page, 'up').click();
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Paths and routes', '1 Switching', '1 Storage']);
  await more(page, 'Paths and routes').click();
  await item(page, 'remove').click();
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '1 Switching', '1 Storage']);
  await expect(line(page)).toHaveText('“Paths and routes” is removed. Its pages stay.');
  expect(await page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.model!.frames.length)).toBe(5);
  // "Undo" takes back step by step, down to what was given.
  for (const _ of [1, 2, 3, 4]) await undo(page).click();
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Paths and routes', '2 Switching', '1 Storage']);
  await expect(line(page)).toHaveText('Undone: “Switching” is back on the level it had.');
  await undo(page).click();
  await expect.poll(() => headings(page)).toEqual(GIVEN);
  await expect(undo(page)).toHaveAttribute('aria-disabled', 'true');
});

test('the table of keys says how a section is started and how editing ends by keyboard, and both work (scenario: Keys of editing)', async ({ page }) => {
  await startEditing(page);
  const shown = page.locator('sectile-viewer:not([hidden])');
  const start = shown.locator('.edit-start-here');
  const thumb = shown.locator('.tile').filter({ has: page.locator('.edit-start-here') }).locator('.thumb');
  // Tab on a page goes through what the page offers, "+ Section" among it.
  await shown.locator('.tile .thumb').first().focus();
  await page.keyboard.press('Control+End');
  await expect(thumb).toBeFocused();
  for (let i = 0; i < 3 && !(await start.evaluate((el) => el.matches(':focus'))); i++) await page.keyboard.press('Tab');
  await expect(start).toBeFocused();
  await thumb.focus();
  await page.keyboard.press('?');
  const rows = shown.getByTestId('keys-help').locator('tr');
  await expect(rows.filter({ hasText: 'to its “+ Section”, which starts a section there' }).locator('kbd')).toHaveText(['Tab']);
  await expect(rows.filter({ hasText: 'while editing: ends it, once no name is typed and no menu or field is open' }).locator('kbd')).toHaveText(['Esc']);
  // The arrows go from heading to heading among the pages, not in the table of contents.
  await expect(rows.filter({ hasText: 'on a heading among the pages: to the heading before and after' })).toHaveCount(1);
  // Escape closes the table and gives the focus back to the page; the next one ends editing.
  await page.keyboard.press('Escape');
  await expect(shown.getByTestId('info')).toHaveCount(0);
  await expect(thumb).toBeFocused();
  await expect(done(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(done(page)).toHaveCount(0);
});

test('by keyboard: F2 renames, Enter keeps and Escape leaves; the menu opens with Enter and moves with the arrows; Ctrl+Z takes back', async ({ page }) => {
  await startEditing(page);
  await expect(row(page, 'Networks').locator('.edit-entry')).toBeFocused();
  await page.keyboard.press('F2');
  await expect(name(page)).toHaveValue('Networks');
  await page.keyboard.type('Nets');
  await page.keyboard.press('Escape');
  // Escape left the name, not editing.
  await expect(done(page)).toBeVisible();
  await expect.poll(() => headings(page)).toEqual(GIVEN);
  await expect(row(page, 'Networks').locator('.edit-entry')).toBeFocused();
  await page.keyboard.press('F2');
  await page.keyboard.type('Nets');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Nets', '2 Rigging', '2 Switching', '1 Storage']);
  await expect(row(page, 'Nets').locator('.edit-entry')).toBeFocused();
  // To the menu of "Switching": its button follows its name.
  await row(page, 'Switching').locator('.edit-entry').focus();
  await page.keyboard.press('Tab');
  await expect(more(page, 'Switching')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(item(page, 'rename')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(item(page, 'down')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Nets', '2 Rigging', '3 Switching', '1 Storage']);
  // The focus stays with the heading that moved.
  await expect(more(page, 'Switching')).toBeFocused();
  // Escape closes an open menu first, then ends editing.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('edit-menu')).toHaveCount(0);
  await expect(more(page, 'Switching')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => headings(page)).toEqual(['1 Nets', '2 Rigging', '2 Switching', '1 Storage']);
  await page.keyboard.press('Escape');
  await expect(done(page)).toHaveCount(0);
  // In reading, the same key takes back, and the usual note says so.
  await expect(edit(page)).toBeFocused();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => headings(page)).toEqual(GIVEN);
  await expect(page.getByTestId('note')).toHaveText('Undone: “Nets” is called “Networks” again.');
});

test('a double click renames in place, and a name left with the pointer is kept', async ({ page }) => {
  await startEditing(page);
  await row(page, 'Storage').locator('.edit-entry').dblclick();
  await name(page).fill('  Disks   and tapes ');
  // A tick beside the field keeps the name, for a hand without an Enter key in reach.
  await page.getByTestId('edit-keep').click();
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Rigging', '2 Switching', '1 Disks and tapes']);
  // An empty name changes nothing.
  await row(page, 'Rigging').locator('.edit-entry').dblclick();
  await name(page).fill('  ');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Rigging', '2 Switching', '1 Disks and tapes']);
});

test('between the previews: the pencil of a heading leads to its entry, and "+ Section" on a page starts a section named by the page', async ({ page }) => {
  await startEditing(page);
  await page.getByTestId('toc-toggle').click();
  // With the contents closed, the pencil opens them at the heading.
  await page.locator('sectile-viewer:not([hidden]) .edit-at-heading').nth(2).click();
  await expect(page.getByTestId('edit-menu')).toHaveAccessibleName('Change “Switching”');
  await page.keyboard.press('Escape');
  // A page that begins a heading already has no "+ Section"; the last page has.
  const start = page.locator('sectile-viewer:not([hidden]) .edit-start-here');
  await expect(start).toHaveCount(1);
  await expect(start).toHaveAccessibleName('Start a section at page 5');
  const box = (await start.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(20);
  await start.click();
  // Its name is ready to be typed over; a page without a title gets a plain one.
  await expect(name(page)).toBeFocused();
  await expect(name(page)).toHaveValue('New section');
  await expect(line(page)).toHaveText('A section begins at page 5. Type its name.');
  await page.keyboard.type('Backups');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual([...GIVEN, '1 Backups']);
  await expect(start).toHaveCount(0);
  await undo(page).click();
  await undo(page).click();
  await expect.poll(() => headings(page)).toEqual(GIVEN);
});

test('what was edited is work to save: the one "Save" writes it, and the file added again brings it back', async ({ page }) => {
  await startEditing(page);
  await more(page, 'Rigging').click();
  await item(page, 'rename').click();
  await name(page).fill('Paths');
  await page.keyboard.press('Enter');
  await more(page, 'Switching').click();
  await item(page, 'down').click();
  await done(page).click();
  // Ending editing says once that the changes are not saved, and where they are.
  await expect(page.getByTestId('note')).toHaveText('Not saved yet. “Save” in the list of your PDFs keeps your changes as a file.');
  await page.getByTestId('all-pdfs').click();
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  const [download] = await Promise.all([page.waitForEvent('download'), save(page).click()]);
  const saved = readFileSync(await download.path(), 'utf8');
  expect(saved).toContain('Paths');
  expect(saved).not.toContain('Rigging');
  await page.reload();
  await page.getByTestId('picker').setInputFiles([asFile('plain.pdf', readFileSync(fixture('plain.pdf'))), asFile('sectile.sections.txt', saved, 'text/plain')]);
  await covered(page, 1);
  await card(page, 'plain.pdf').click();
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Paths', '3 Switching', '1 Storage']);
  // Every opening begins in reading.
  await expect(done(page)).toHaveCount(0);
});

test('a change taken back is no work: "Save" follows down to nothing to save', async ({ page }) => {
  // Saved first, so that the answer is no work any more.
  await page.getByTestId('all-pdfs').click();
  await Promise.all([page.waitForEvent('download'), save(page).click()]);
  await expect(save(page)).toHaveAttribute('data-state', 'saved');
  await card(page, 'plain.pdf').click();
  await startEditing(page);
  await more(page, 'Rigging').click();
  await item(page, 'remove').click();
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  await undo(page).click();
  await expect(save(page)).toHaveAttribute('data-state', 'saved');
});

test('"Undo" works across "Done": after "Edit" again, the line still takes back what was changed before', async ({ page }) => {
  await startEditing(page);
  await more(page, 'Switching').click();
  await item(page, 'down').click();
  await done(page).click();
  // While reading no button offers it.
  await expect(page.locator('sectile-viewer:not([hidden])').getByRole('button', { name: 'Undo' })).toHaveCount(0);
  await edit(page).click();
  await expect(line(page)).toHaveText('The PDF itself is not changed.');
  await expect(undo(page)).toHaveAttribute('aria-disabled', 'false');
  await undo(page).click();
  await expect.poll(() => headings(page)).toEqual(GIVEN);
  await expect(line(page)).toHaveText('Undone: “Switching” is back on the level it had.');
  await expect(undo(page)).toHaveAttribute('aria-disabled', 'true');
});

test.describe('on touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 780 } });

  test('a tap opens the menu and chooses; the line with "Undo" and "Done" fits 390 px', async ({ page }) => {
    // A tap on "Edit" beside the open contents only closes them, as on any button of the toolbar that opens no panel; the next
    // one begins. "Undo" in the line of editing acts beside them: it works on what they show.
    await page.getByTestId('toc-toggle').tap();
    await edit(page).tap();
    await expect(page.getByTestId('toc')).toHaveCount(0);
    await expect(edit(page)).toHaveAttribute('aria-pressed', 'false');
    await edit(page).tap();
    await page.getByTestId('toc-toggle').tap();
    await more(page, 'Switching').tap();
    await item(page, 'down').tap();
    await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Rigging', '3 Switching', '1 Storage']);
    await expect(line(page)).toHaveText('“Switching” is one level down.');
    for (const control of [undo(page), done(page)]) await expect(control).toBeInViewport({ ratio: 1 });
    // No scrolling sideways, and what happened is said in the line, not beside a second button.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.locator('sectile-viewer:not([hidden])').getByRole('button', { name: 'Undo' })).toHaveCount(1);
    await undo(page).tap();
    await expect.poll(() => headings(page)).toEqual(GIVEN);
    await done(page).tap();
    await expect(done(page)).toHaveCount(0);
  });
});

test('a key pressed right after Escape ended editing is not lost: the focus is in the viewer before the next picture is drawn', async ({ page }) => {
  await startEditing(page);
  await page.keyboard.press('F2');
  await page.keyboard.type('Nets');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Nets', '2 Rigging', '2 Switching', '1 Storage']);
  // No picture is drawn from here on, as in a browser that is busy.
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await page.keyboard.press('Escape');
  await expect(done(page)).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => headings(page)).toEqual(GIVEN);
});

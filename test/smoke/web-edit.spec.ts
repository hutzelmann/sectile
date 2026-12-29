/* Editing the sections where they show: names and levels of headings, by pointer, keyboard and touch, with "Undo". */
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { asFile, card, covered, fixture, open, pick, test } from './web-helpers.js';
import { answer, block, done, edit, headings, here, item, line, more, name, row, startAt, startEditing, undo } from './edit-helpers.js';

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

test('reading is the normal state: nothing to edit shows until "Edit", and "Done" or Escape leaves again, with the contents as they were', async ({ page }) => {
  const handles = page.locator('sectile-viewer:not([hidden]) .edit-more, sectile-viewer .edit-at-heading, sectile-viewer [data-testid="edit-here"]');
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
  await expect(line(page)).toBeVisible();
  await expect(edit(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('edit-ask')).toHaveText('Sections with AI');
  await expect(page.getByTestId('edit-remove-sections')).toHaveText('Remove sections');
  expect(await handles.count()).toBeGreaterThan(4);
  // "Done" stands in the line, in view with the contents closed too.
  await page.getByTestId('toc-toggle').click();
  await expect(done(page)).toBeVisible();
  await page.getByTestId('toc-toggle').click();
  await done(page).click();
  await expect(handles).toHaveCount(0);
  // No card carries a button of editing: the titles keep their width.
  await expect(page.locator('sectile-viewer:not([hidden]) .tile .caption button')).toHaveCount(0);
  await expect(page.getByTestId('changes')).toBeHidden();
  await expect(edit(page)).toBeFocused();
  // The contents that "Edit" opened close with "Done".
  await expect(page.getByTestId('toc')).toHaveCount(0);
  // Escape leaves too, and an enlarged page is for reading whatever the state.
  await edit(page).click();
  await page.locator('sectile-viewer:not([hidden]) .thumb').first().dblclick();
  await expect(page.locator('sectile-lightbox dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(done(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(done(page)).toHaveCount(0);
  await expect(edit(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('toc')).toHaveCount(0);
  // Contents the reader had open before stay open after "Done".
  await page.getByTestId('toc-toggle').click();
  await edit(page).click();
  await done(page).click();
  await expect(page.getByTestId('toc')).toBeVisible();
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
  const thumb = shown.locator('.tile[data-label="5"] .thumb');
  // Space selects the page the keys stand on; "Section here", reached with Shift+Tab, starts the section there.
  await shown.locator('.tile .thumb').first().focus();
  await page.keyboard.press('Control+End');
  await expect(thumb).toBeFocused();
  await page.keyboard.press('Space');
  for (let i = 0; i < 40 && !(await here(page).evaluate((el) => el.matches(':focus'))); i++) await page.keyboard.press('Shift+Tab');
  await expect(here(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(name(page)).toBeFocused();
  await page.keyboard.type('Backups');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page).then((all) => all.at(-1))).toBe('1 Backups');
  // In a wide viewer the contents stay beside the pages.
  await expect(shown.getByTestId('toc')).toBeVisible();
  await undo(page).click();
  await undo(page).click();
  // S on a page starts the section there, with nothing selected; a selection made for something else stays.
  await shown.locator('.tile[data-label="1"] .thumb').click();
  await page.keyboard.press('Control+End');
  await expect(thumb).toBeFocused();
  await page.keyboard.press('s');
  await expect(name(page)).toBeFocused();
  // The line names the level: the page lay in a chapter without sections, and a chapter starts beside it.
  await expect(line(page)).toHaveText('A chapter begins at page 5. Type its name.');
  await page.keyboard.type('Sails');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page).then((all) => all.at(-1))).toBe('1 Sails');
  expect(await shown.evaluate((el) => (el as HTMLElement & { selection: string }).selection)).toBe('1');
  // The letter typed into a name is a letter.
  expect(await headings(page)).toHaveLength(GIVEN.length + 1);
  await undo(page).click();
  await undo(page).click();
  await expect(here(page)).toHaveAttribute('title', /S: at the page the keys stand on/);
  await thumb.focus();
  await page.keyboard.press('?');
  const rows = shown.getByTestId('keys-help').locator('tr');
  await expect(rows.filter({ hasText: 'while editing, on a page: starts a section there, as “Section here” does at the first selected page' }).locator('kbd')).toHaveText(['S']);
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

test('between the previews: the pencil of a heading leads to its entry, and "Section here" starts a section at the selected page, named by the page', async ({ page }) => {
  await startEditing(page);
  await page.getByTestId('toc-toggle').click();
  // With the contents closed, the pencil opens them at the heading.
  await page.locator('sectile-viewer:not([hidden]) .edit-at-heading').nth(2).click();
  await expect(page.getByTestId('edit-menu')).toHaveAccessibleName('Change “Switching”');
  await page.keyboard.press('Escape');
  // "Section here" stands beside "Tag" and works on the selection as "Tag" does: with no page selected it says what to do.
  const selection = () => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.selection);
  await expect(here(page)).toHaveText('Section here');
  await here(page).click();
  await expect(line(page)).toHaveText('Select a page first: the section starts there.');
  expect(await headings(page)).toEqual(GIVEN);
  // A page that begins a heading already gets no second one.
  await startAt(page, '2');
  await expect(line(page)).toHaveText('A section begins at page 2 already.');
  expect(await headings(page)).toEqual(GIVEN);
  // Of several pages selected the first counts: here the last page, which begins nothing.
  await page.locator('sectile-viewer:not([hidden]) .tile[data-label="5"] .thumb').click();
  expect(await selection()).toBe('5');
  await here(page).click();
  // Its name is ready to be typed over; a page without a title gets a plain one.
  await expect(name(page)).toBeFocused();
  await expect(name(page)).toHaveValue('New chapter');
  await expect(line(page)).toHaveText('A chapter begins at page 5. Type its name.');
  await page.keyboard.type('Backups');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual([...GIVEN, '1 Backups']);
  // The page was selected for this: the next section starts at another.
  expect(await selection()).toBe('');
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

  test('a tap opens the menu and chooses; the line keeps one row of 390 px with its five buttons; a tap selects a page and "Section" starts a section there', async ({ page }) => {
    // A tap on "Edit" beside the open contents begins at once, as every button of the toolbar acts, and closes them: one panel
    // at a time. "Undo" in the line of editing acts beside them: it works on what they show.
    await page.getByTestId('toc-toggle').tap();
    await edit(page).tap();
    await expect(page.getByTestId('toc')).toHaveCount(0);
    await expect(edit(page)).toHaveAttribute('aria-pressed', 'true');
    // Nothing happened yet: that the PDF is not changed would take a row of its own here, and is left out. What happens is said.
    await expect(line(page)).toBeHidden();
    const tools = (await done(page).boundingBox())!;
    const pages = (await page.locator('sectile-viewer:not([hidden]) .scroller').boundingBox())!;
    expect(pages.y - (tools.y + tools.height)).toBeLessThan(12);
    await page.getByTestId('toc-toggle').tap();
    await more(page, 'Switching').tap();
    await item(page, 'down').tap();
    await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Rigging', '3 Switching', '1 Storage']);
    await expect(line(page)).toHaveText('“Switching” is one level down.');
    await expect(line(page)).toBeVisible();
    for (const control of [undo(page), done(page)]) await expect(control).toBeInViewport({ ratio: 1 });
    // No scrolling sideways, and what happened is said in the line, not beside a second button.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.locator('sectile-viewer:not([hidden])').getByRole('button', { name: 'Undo' })).toHaveCount(1);
    await undo(page).tap();
    await expect.poll(() => headings(page)).toEqual(GIVEN);
    // One row: "Tag", "Section" (without "here", for the width) with the button for its level, "Sections with AI", "Done", "Undo", each for a finger.
    await page.getByTestId('toc-toggle').tap();
    const shown = page.locator('sectile-viewer:not([hidden])');
    const boxes = await Promise.all(['edit-tag', 'edit-here', 'edit-level', 'edit-ask', 'edit-done', 'edit-undo'].map(async (id) => (await shown.getByTestId(id).boundingBox())!));
    expect(Math.max(...boxes.map((box) => box.y)) - Math.min(...boxes.map((box) => box.y))).toBeLessThan(2);
    expect(Math.min(...boxes.map((box) => box.height))).toBeGreaterThanOrEqual(40);
    await expect(here(page).locator('span')).toBeHidden();
    // No card carries a button; a tap selects the page, and "Section" starts the section there, its name ready.
    await expect(shown.locator('.tile .caption button')).toHaveCount(0);
    await here(page).tap();
    await expect(line(page)).toHaveText('Select a page first: the section starts there.');
    // The last page is drawn once it is scrolled to.
    await shown.evaluate((viewer) => { const scroller = viewer.shadowRoot!.querySelector('.scroller')!; scroller.scrollTop = scroller.scrollHeight; });
    await shown.locator('.tile[data-label="5"] .thumb').tap();
    await expect(page.locator('sectile-lightbox dialog')).toBeHidden();
    await here(page).tap();
    await expect(name(page)).toBeFocused();
    await name(page).fill('Backups');
    await page.keyboard.press('Enter');
    await expect.poll(() => headings(page)).toEqual([...GIVEN, '1 Backups']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // The name is given: the contents that lay over the pages are closed, and the pages are free for the next section.
    await expect(page.getByTestId('toc')).toHaveCount(0);
    // The tick does the same, and its tap goes to nothing under it.
    await undo(page).tap();
    await undo(page).tap();
    await expect.poll(() => headings(page)).toEqual(GIVEN);
    await shown.locator('.tile[data-label="5"] .thumb').tap();
    await here(page).tap();
    await expect(name(page)).toBeFocused();
    await shown.getByTestId('edit-keep').tap();
    await expect(page.getByTestId('toc')).toHaveCount(0);
    await expect.poll(() => headings(page)).toHaveLength(GIVEN.length + 1);
    expect(await shown.evaluate((el) => (el as HTMLElement & { selection: string }).selection)).toBe('');
    await expect(page.locator('sectile-lightbox dialog')).toBeHidden();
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

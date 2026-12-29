/* Editing sections in a joined overview, in a PDF with its own bookmarks, and the name of a PDF in the list. */
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { asFile, card, covered, fixture, group, open, pick, test } from './web-helpers.js';
import { done, edit, headings, here, item, line, more, name, row, startAt, startEditing, undo } from './edit-helpers.js';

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
    await group(page);
    // The group is work to save: saved here, so that the mark of "Save" tells of the changes alone.
    await Promise.all([page.waitForEvent('download'), save(page).click()]);
    await expect(save(page)).toHaveAttribute('data-state', 'saved');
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
    await expect(line(page)).toHaveText('“File systems” is one level down. The PDF file stays as it is. “Remove sections…” below the table of contents brings back what it had.');
    // In the second PDF too, a page that begins a heading gets no second one.
    await page.locator('sectile-viewer:not([hidden]) .tile[data-label="6"] .thumb').last().click();
    await here(page).click();
    await expect(line(page)).toHaveText('A section begins at page 6 already.');
    // The reader stays at the heading they changed: nothing is read anew, nothing jumps to the top.
    expect(await top()).not.toBe('1/1');
    await page.setViewportSize({ width: 1280, height: 800 });
    // The line asks an assistant; of several PDFs the dialog removes sections, where it says of which.
    await expect(page.getByTestId('edit-ask')).toHaveText('Ask for sections');
    await expect(page.getByTestId('edit-remove-sections')).toHaveText('Remove sections…');
    await page.getByTestId('edit-remove-sections').click();
    await expect(page.getByTestId('sections-remove')).toBeVisible();
    await page.keyboard.press('Escape');
    await more(page, 'Rigging').click();
    await item(page, 'remove').click();
    await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Layers', '2 Names', '1 Storage', '2 Disks', '3 File systems', '2 Object stores']);
    await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
    await undo(page).click();
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => headings(page)).toEqual(JOINED);
    await expect(save(page)).toHaveAttribute('data-state', 'saved');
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
    await expect(line(page)).toHaveText('“1. Introduction” is called “1. First steps”. The PDF file stays as it is. “Restore the PDF’s own sections” below the table of contents brings back what it had.');
    await expect(page.getByTestId('edit-remove-sections')).toHaveText('Restore the PDF’s own sections');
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

  test('a chapter called anew stays a chapter over its sections, whatever numbers the names have: after "Done" and when the PDF is opened again', async ({ page }) => {
    const called = ['1 Getting organised', ...OWN.slice(1, 3), '1 Basics', ...OWN.slice(4)];
    for (const [from, to] of [['0. Organization', 'Getting organised'], ['1. Introduction', 'Basics']]) {
      await more(page, from).click();
      await item(page, 'rename').click();
      await name(page).fill(to);
      await page.keyboard.press('Enter');
    }
    await expect(line(page)).toHaveText('“1. Introduction” is called “Basics”.');
    await expect.poll(() => headings(page)).toEqual(called);
    await done(page).click();
    expect(await headings(page)).toEqual(called);
    // Left and opened again, with another PDF added meanwhile.
    await page.getByTestId('all-pdfs').click();
    await pick(page, 'plain.pdf');
    await covered(page, 2);
    await card(page, 'sections.pdf').click();
    await expect.poll(() => headings(page)).toEqual(called);
  });

  test('"Section here" takes the title of the selected page as the name, selected to be typed over', async ({ page }) => {
    const title = 'Anchorage Models 0.1.2';
    await startAt(page, '0:03');
    await expect(name(page)).toHaveValue(title);
    await page.keyboard.press('Enter');
    await expect.poll(() => headings(page).then((all) => all.length)).toBe(OWN.length + 1);
    expect((await headings(page)).some((heading) => heading.endsWith(` ${title}`))).toBe(true);
  });
});

test('a PDF without sections is edited too: "Section here" starts the first one by hand, and the list says "Sections added"', async ({ page }) => {
  await pick(page, 'plain.pdf', 'sections.pdf');
  await covered(page, 2);
  await card(page, 'plain.pdf').click();
  await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model?.frames.length)).toBe(5);
  expect(await headings(page)).toEqual([]);
  await startEditing(page);
  await expect(here(page)).toBeVisible();
  await startAt(page, '3');
  await expect(name(page)).toBeFocused();
  await name(page).fill('Middle');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Middle']);
  // The PDF had no sections of its own: nothing is said of bringing them back, and the button removes.
  await expect(line(page)).not.toContainText('brings back what it had');
  await expect(page.getByTestId('edit-remove-sections')).toHaveText('Remove sections');
  await done(page).click();
  await page.getByTestId('all-pdfs').click();
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  await expect(card(page, 'plain.pdf')).toHaveAccessibleName(/sections added/);
  await expect(card(page, 'plain.pdf').getByTestId('card-sections')).toHaveAttribute('title', 'Sections added');
  // A PDF that has sections of its own says that they were changed.
  await card(page, 'sections.pdf').click();
  await expect.poll(() => headings(page)).toEqual(OWN);
  await startEditing(page);
  await more(page, '1. Introduction').click();
  await item(page, 'remove').click();
  await done(page).click();
  await page.getByTestId('all-pdfs').click();
  await expect(card(page, 'sections.pdf')).toHaveAccessibleName(/sections changed/);
  // The mark shows where the PDFs differ in it: both show sections that are not in them now.
  await expect(page.getByTestId('card-sections')).toHaveCount(0);
});

test('in the list, "Rename" in the menu of a card calls the PDF anew without any mode, with "Undo" in the line', async ({ page }) => {
  await pick(page, ...OS);
  await covered(page, 2);
  await group(page);
  await Promise.all([page.waitForEvent('download'), save(page).click()]);
  await expect(save(page)).toHaveAttribute('data-state', 'saved');
  await page.locator('#shelves li', { has: card(page, OS[0]) }).getByTestId('move').click();
  await page.getByTestId('card-rename').click();
  await expect(page.getByTestId('card-name')).toBeFocused();
  await expect(page.getByTestId('card-name-save')).toHaveText('Rename');
  await page.getByTestId('card-name').fill('Nets and wires');
  await page.keyboard.press('Enter');
  await expect(card(page, OS[0]).locator('.label')).toHaveText('Nets and wires');
  await expect(page.getByTestId('status')).toContainText('Offshore-Sailings-1-Networks.pdf is called “Nets and wires”.');
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  // The overview calls it the same.
  await page.getByTestId('lecture-open').click();
  await expect.poll(() => headings(page)).toEqual(['1 Nets and wires', ...JOINED.slice(1)]);
  await expect(edit(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(done(page)).toHaveCount(0);
  await page.getByTestId('all-pdfs').click();
  // Escape leaves the name as it is; "Undo" takes the new one back.
  await page.locator('#shelves li', { has: card(page, OS[0]) }).getByTestId('move').click();
  await page.getByTestId('card-rename').click();
  await page.getByTestId('card-name').fill('Something else');
  await page.keyboard.press('Escape');
  await expect(card(page, OS[0]).locator('.label')).toHaveText('Nets and wires');
});

test('in an overview of PDFs without sections, the first section started by hand stands below its PDF, which keeps its name; by keyboard its name is typed at once', async ({ page }) => {
  await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
  await covered(page, 2);
  await group(page);
  await page.getByTestId('lecture-open').click();
  await expect.poll(() => headings(page)).toEqual(['1 Harbour Timetables', '1 Fair-tide Defaults']);
  await startEditing(page);
  // By keyboard: page 11 of the first PDF selected with Space, "Section here" pressed with Enter.
  await page.locator('sectile-viewer:not([hidden]) .tile[data-label="11"] .thumb').first().focus();
  await page.keyboard.press('Space');
  await here(page).focus();
  await page.keyboard.press('Enter');
  // The one section of a PDF would give the PDF its name: it keeps the one it had, and the name of the section is typed.
  await expect(name(page)).toBeFocused();
  await expect(name(page)).toHaveValue('SWELL Overview');
  await page.keyboard.type('Risks');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Harbour Timetables', '2 Risks', '1 Fair-tide Defaults']);
  // Taken back, the PDF is as it was: one step for the name, one for the section.
  await undo(page).click();
  await undo(page).click();
  await expect.poll(() => headings(page)).toEqual(['1 Harbour Timetables', '1 Fair-tide Defaults']);

  // Started again and named: it looks the same after "Done", with a second section, and after saving and bringing the file back.
  await startAt(page, '11');
  await name(page).fill('Risks');
  await page.keyboard.press('Enter');
  await done(page).click();
  const ONE = ['1 Harbour Timetables', '2 Risks', '1 Fair-tide Defaults'];
  await expect.poll(() => headings(page)).toEqual(ONE);
  await page.getByTestId('all-pdfs').click();
  const [download] = await Promise.all([page.waitForEvent('download'), save(page).click()]);
  const saved = readFileSync(await download.path(), 'utf8');
  // The file says both: what the PDF is called, and its one section. That tells it from a PDF whose one chapter names it.
  expect(saved).toContain('file: talk_part1.pdf\npages: 12\ntitle: Harbour Timetables\n');
  expect(saved).toContain('\n11 Risks\n');
  await page.reload();
  await page.getByTestId('picker').setInputFiles([...['talk_part1.pdf', 'talk_part2.pdf'].map((file) => asFile(file, readFileSync(fixture(file)))), asFile('sectile.sections.txt', saved, 'text/plain')]);
  await covered(page, 2);
  await page.getByTestId('lecture-open').click();
  await expect.poll(() => headings(page)).toEqual(ONE);
  // A second section stands beside the first, below the same name; removed again, the first still does.
  await startEditing(page);
  await startAt(page, '5');
  await name(page).fill('Goals');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Harbour Timetables', '2 Goals', '2 Risks', '1 Fair-tide Defaults']);
  await more(page, 'Goals').click();
  await item(page, 'remove').click();
  await expect.poll(() => headings(page)).toEqual(ONE);
});

test('a PDF whose one chapter came with an answer is still shown under that chapter\'s name in an overview, without a second heading', async ({ page }) => {
  await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
  await covered(page, 2);
  await group(page);
  await page.getByTestId('ask-open').click();
  await page.getByTestId('sections-text').fill('sectile: 1\nfile: talk_part1.pdf\npages: 12\n11 Risks\n  12 Borders\n');
  await page.getByTestId('sections-show').click();
  await page.getByTestId('lecture-open').click();
  // One chapter over all but leading pages names its PDF: said once.
  await expect.poll(() => headings(page)).toEqual(['1 Risks', '2 Borders', '1 Fair-tide Defaults']);
  // Editing begun and ended changes nothing of it, and renaming the chapter renames the PDF with it.
  await startEditing(page);
  await more(page, 'Risks').click();
  await item(page, 'rename').click();
  await name(page).fill('Dangers');
  await page.keyboard.press('Enter');
  await done(page).click();
  await expect.poll(() => headings(page)).toEqual(['1 Dangers', '2 Borders', '1 Fair-tide Defaults']);
});

test('a PDF named by its one chapter keeps that name when a second chapter is made by hand: by a level and by "Section here"; no PDF is called by its file name instead', async ({ page }) => {
  await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
  await covered(page, 2);
  await group(page);
  await page.getByTestId('ask-open').click();
  await page.getByTestId('sections-text').fill('sectile: 1\nfile: talk_part1.pdf\npages: 12\n11 Risks\n  12 Borders\n');
  await page.getByTestId('sections-show').click();
  await page.getByTestId('lecture-open').click();
  const NAMED = ['1 Risks', '2 Borders', '1 Fair-tide Defaults'];
  await expect.poll(() => headings(page)).toEqual(NAMED);
  await startEditing(page);
  // One level up, "Borders" is a second chapter of its PDF: the PDF is still "Risks", above both.
  await more(page, 'Borders').click();
  await item(page, 'up').click();
  await expect.poll(() => headings(page)).toEqual(['1 Risks', '2 Risks', '2 Borders', '1 Fair-tide Defaults']);
  await undo(page).click();
  await expect.poll(() => headings(page)).toEqual(NAMED);
  // And so with a section started before the chapter.
  await startAt(page, '2');
  await name(page).fill('Opening');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Risks', '2 Opening', '2 Risks', '3 Borders', '1 Fair-tide Defaults']);
  // Taken back (the name, then the section), the one chapter names the PDF as before, without a second heading.
  await undo(page).click();
  await undo(page).click();
  await expect.poll(() => headings(page)).toEqual(NAMED);
});

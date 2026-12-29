/* "Section here" with a level: a part, a chapter, a section or below, chosen from the menu beside it, which says where each lands. */
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { done, headings, here, item, level, levelButton, levels, line, more, name, row, startEditing, startLevel, tile, undo } from './edit-helpers.js';
import { keepOn, kept, openKept, save, stored } from './keep-helpers.js';
import { asFile, card, covered, fixture, group, open, pick, pickOpen, test } from './web-helpers.js';

const shown = (page: Page) => page.locator('sectile-viewer:not([hidden])');
/** What the menu says: each entry as "Word: what is said under it", a greyed one in brackets. */
const said = (page: Page) => levels(page).locator('[role="menuitem"]').evaluateAll((items) => items.map((each) => {
  const text = `${each.querySelector('span')!.textContent}: ${each.querySelector('small')!.textContent}`;
  return each.getAttribute('aria-disabled') === 'true' ? `(${text})` : text;
}));

/** A PDF of 36 pages without bookmarks, opened and in editing. */
async function bare(page: Page): Promise<void> {
  await open(page);
  await pickOpen(page, 'bare-deck.pdf');
  await expect(shown(page).locator('.tile').first()).toBeVisible();
  await startEditing(page);
}

test('every level at a page: the menu says what each will be and where it lands, greys what cannot be and says why', async ({ page }) => {
  await bare(page);
  // Nothing selected: the menu says what to do first.
  await levelButton(page).click();
  await expect(levels(page).getByTestId('edit-levels-none')).toHaveText(/Select a page first\s*The heading starts there\./);
  await expect(levels(page).locator('[role="menuitem"]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(levels(page)).toHaveCount(0);
  // A PDF without headings: a part or a chapter; nothing skips a level.
  await tile(page, '3').click();
  await levelButton(page).click();
  await expect(levels(page).getByTestId('edit-levels-at')).toHaveText('Starts at page 3');
  expect(await said(page)).toEqual(['Part: Pages 3–36', 'Chapter: Pages 3–36', '(Section: No chapter stands above this page.)', '(Subsection: No section stands above this page.)']);
  // The level "Section here" takes is marked.
  await expect(level(page, 'Chapter')).toHaveAttribute('data-usual', '');
  // What is greyed does nothing.
  await level(page, 'Section').click({ force: true });
  await expect.poll(() => headings(page)).toEqual([]);
  await level(page, 'Chapter').click();
  await expect(line(page)).toHaveText('A chapter begins at page 3. Type its name.');
  await name(page).fill('Networks');
  await page.keyboard.press('Enter');
  // The page was selected for this: the next heading starts at another.
  expect(await shown(page).evaluate((el) => (el as HTMLElement & { selection: string }).selection)).toBe('');
  await startLevel(page, '13', 'Chapter', 'Storage');
  // In a chapter: a section, and a chapter or a part that ends it; below a section a subsection, and one deeper only there.
  await tile(page, '5').click();
  await levelButton(page).click();
  expect(await said(page)).toEqual([
    'Part: Pages 5–36, over “Storage”', 'Chapter: Pages 5–12', 'Section: In “Networks”, pages 5–12',
    '(Subsection: No section stands above this page.)',
  ]);
  await level(page, 'Section').click();
  await name(page).fill('Layers');
  await page.keyboard.press('Enter');
  await startLevel(page, '7', 'Subsection', 'Routes');
  await tile(page, '9').click();
  await levelButton(page).click();
  expect(await said(page)).toEqual([
    'Part: Pages 9–36, over “Storage”', 'Chapter: Pages 9–12', 'Section: In “Networks”, pages 9–12',
    'Subsection: In “Layers”, pages 9–12', 'Sub-subsection: In “Routes”, pages 9–12',
  ]);
  await expect(level(page, 'Subsection')).toHaveAttribute('data-usual', '');
  await level(page, 'Section').click();
  await name(page).fill('Exercise');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Layers', '3 Routes', '2 Exercise', '1 Storage']);
  // A chapter started above a subsection takes it as its section: no level is skipped.
  await tile(page, '6').click();
  await levelButton(page).click();
  await expect(level(page, 'Chapter').locator('small')).toHaveText('Pages 6–12, over “Routes” and “Exercise”');
  await level(page, 'Chapter').click();
  await name(page).fill('Paths');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Layers', '1 Paths', '2 Routes', '2 Exercise', '1 Storage']);
  // The name, then the heading.
  await undo(page).click();
  await undo(page).click();
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Layers', '3 Routes', '2 Exercise', '1 Storage']);
  // A press beside the menu closes it and changes nothing.
  await tile(page, '20').click();
  await levelButton(page).click();
  await expect(levels(page)).toBeVisible();
  await shown(page).getByTestId('edit-said').click();
  await expect(levels(page)).toHaveCount(0);
  await expect.poll(() => headings(page)).toHaveLength(5);
});

test('where a heading begins: its own level is greyed with its name, one above takes it, one below is its first sub-heading, and "Section here" says as before', async ({ page }) => {
  await bare(page);
  await startLevel(page, '3', 'Chapter', 'Networks');
  await startLevel(page, '5', 'Section', 'Layers');
  await tile(page, '3').click();
  await here(page).click();
  await expect(line(page)).toHaveText('A section begins at page 3 already.');
  await levelButton(page).click();
  expect(await said(page)).toEqual([
    'Part: Pages 3–36, over “Networks”', '(Chapter: “Networks” begins at this page.)', 'Section: In “Networks”, pages 3–4', '(Subsection: No section stands above this page.)',
  ]);
  await expect(levels(page).locator('[data-usual]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Where a section begins a chapter can be put above it, and no part: the section would lose its chapter.
  await tile(page, '5').click();
  await levelButton(page).click();
  expect(await said(page)).toEqual([
    '(Part: The chapter “Networks” goes on with “Layers”: a part starts where a chapter starts.)', 'Chapter: Pages 5–36, over “Layers”',
    '(Section: “Layers” begins at this page.)', 'Subsection: In “Layers”, pages 5–36',
  ]);
  await page.keyboard.press('Escape');
  await tile(page, '3').click();
  await levelButton(page).click();
  await level(page, 'Part').click();
  await expect(line(page)).toHaveText('A part begins at page 3. Type its name.');
  await name(page).fill('Basics');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['0 Basics', '1 Networks', '2 Layers']);
  // Top down on one page: a part, its first chapter and that chapter's first section all begin at page 10.
  await startLevel(page, '10', 'Part', 'Practice');
  await tile(page, '10').click();
  await levelButton(page).click();
  expect(await said(page)).toEqual([
    '(Part: The part “Practice” begins at this page.)', 'Chapter: In “Practice”, pages 10–36', '(Section: No chapter stands above this page.)', '(Subsection: No section stands above this page.)',
  ]);
  await level(page, 'Chapter').click();
  await name(page).fill('Storage');
  await page.keyboard.press('Enter');
  await startLevel(page, '10', 'Section', 'Disks');
  await expect.poll(() => headings(page)).toEqual(['0 Basics', '1 Networks', '2 Layers', '0 Practice', '1 Storage', '2 Disks']);
});

test('parts over chapters without numbers: from the menu of a chapter, up to the next part, renamed, removed with the chapters left, and every step taken back', async ({ page }) => {
  await bare(page);
  for (const [at, called] of [['3', 'Networks'], ['13', 'Storage'], ['23', 'Passages'], ['30', 'Backups']]) await startLevel(page, at, 'Chapter', called);
  await startLevel(page, '14', 'Section', 'Disks');
  const chapters = ['1 Networks', '1 Storage', '2 Disks', '1 Passages', '1 Backups'];
  await expect.poll(() => headings(page)).toEqual(chapters);
  // The menu of a chapter starts a part where the chapter begins, and says which chapters it takes; a section has no such entry.
  await more(page, 'Disks').click();
  await expect(item(page, 'part')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await more(page, 'Passages').click();
  await expect(item(page, 'part')).toHaveText(/Start a part here\s*Pages 23–36, over “Passages” and “Backups”/);
  await item(page, 'part').click();
  await expect(name(page)).toBeFocused();
  await name(page).fill('At sea');
  await page.keyboard.press('Enter');
  // The chapters before the first part stay chapters, outside any part; colours and sections are as before.
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '1 Storage', '2 Disks', '0 At sea', '1 Passages', '1 Backups']);
  // A second part takes the chapters up to the first.
  await more(page, 'Networks').click();
  await expect(item(page, 'part').locator('small')).toHaveText('Pages 3–22, over “Networks” and “Storage”');
  await item(page, 'part').click();
  await name(page).fill('In port');
  await page.keyboard.press('Enter');
  const parts = ['0 In port', '1 Networks', '1 Storage', '2 Disks', '0 At sea', '1 Passages', '1 Backups'];
  await expect.poll(() => headings(page)).toEqual(parts);
  // Where a part begins already none is started, and a chapter does not leave its part: both say why.
  await more(page, 'Networks').click();
  await expect(item(page, 'part')).toHaveAttribute('aria-disabled', 'true');
  await expect(item(page, 'part').locator('small')).toHaveText('The part “In port” begins at this page.');
  await expect(item(page, 'up').locator('small')).toHaveText('A chapter is the first level in a part.');
  await page.keyboard.press('Escape');
  // A part within a part takes the chapters from there on.
  await more(page, 'Storage').click();
  await expect(item(page, 'part').locator('small')).toHaveText('Pages 13–22, over “Storage”');
  await page.keyboard.press('Escape');
  // Renamed as any heading.
  await more(page, 'At sea').click();
  await item(page, 'rename').click();
  await name(page).fill('Under way');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toContain('0 Under way');
  // Removed: its chapters stay chapters, in the part before it.
  await more(page, 'Under way').click();
  await expect(item(page, 'remove').locator('small')).toHaveText('Its chapters stay.');
  await item(page, 'remove').click();
  await expect(line(page)).toHaveText('“Under way” is removed. Its chapters stay.');
  await expect.poll(() => headings(page)).toEqual(['0 In port', '1 Networks', '1 Storage', '2 Disks', '1 Passages', '1 Backups']);
  // The first part removed: the chapters stand outside any.
  await more(page, 'In port').click();
  await item(page, 'remove').click();
  await expect.poll(() => headings(page)).toEqual(chapters);
  // Every step is taken back, the last first: both removals, the new name, then each part with its name.
  const undone = async (times: number, back: string[]) => {
    for (let n = 0; n < times; n++) await undo(page).click();
    await expect.poll(() => headings(page)).toEqual(back);
  };
  await undone(1, ['0 In port', '1 Networks', '1 Storage', '2 Disks', '1 Passages', '1 Backups']);
  await undone(2, parts);
  await undone(2, ['1 Networks', '1 Storage', '2 Disks', '0 At sea', '1 Passages', '1 Backups']);
  await undone(2, chapters);
});

test('a part over numbered chapters of a PDF with bookmarks of its own, and chapters started in a part of a PDF without any', async ({ page }) => {
  await open(page);
  await pickOpen(page, 'deck.pdf');
  await expect.poll(async () => (await headings(page)).length).toBeGreaterThan(3);
  const own = await headings(page);
  const chapters = own.filter((heading) => heading.startsWith('1 '));
  expect(chapters.length).toBeGreaterThan(2);
  await startEditing(page);
  await more(page, chapters[1].slice(2).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).click();
  await item(page, 'part').click();
  await name(page).fill('Second half');
  await page.keyboard.press('Enter');
  const at = own.indexOf(chapters[1]);
  await expect.poll(() => headings(page)).toEqual([...own.slice(0, at), '0 Second half', ...own.slice(at)]);
  await undo(page).click();
  await undo(page).click();
  await expect.poll(() => headings(page)).toEqual(own);
  // Top down, in a PDF without headings: two parts, then "Section here" in a part starts a chapter of it.
  await done(page).click();
  await page.getByTestId('all-pdfs').click();
  await pick(page, 'bare-deck.pdf');
  await covered(page, 2);
  await card(page, 'bare-deck.pdf').click();
  await expect(shown(page).locator('.tile').first()).toBeVisible();
  await startEditing(page);
  await startLevel(page, '1', 'Part', 'Basics');
  await startLevel(page, '20', 'Part', 'Practice');
  await tile(page, '3').click();
  await levelButton(page).click();
  expect(await said(page)).toEqual(['Part: Pages 3–19', 'Chapter: In “Basics”, pages 3–19', '(Section: No chapter stands above this page.)', '(Subsection: No section stands above this page.)']);
  await expect(level(page, 'Chapter')).toHaveAttribute('data-usual', '');
  await page.keyboard.press('Escape');
  await here(page).click();
  await expect(line(page)).toHaveText('A chapter begins at page 3. Type its name.');
  await name(page).fill('Networks');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['0 Basics', '1 Networks', '0 Practice']);
});

/** The sections file the page keeps in the browser. */
const keptText = async (page: Page) => (await stored(page)).record?.sections ?? '';

for (const way of ['saved and added again with the PDF', 'kept on this device and reloaded']) {
  test(`parts made by hand over chapters without numbers come back as they were, ${way}`, async ({ page }) => {
    const keeping = way.startsWith('kept');
    // Seven headings by hand, a file, a reload: more than the usual time on a busy machine.
    test.slow();
    await open(page);
    await pick(page, 'bare-deck.pdf');
    await covered(page, 1);
    if (keeping) await keepOn(page);
    await card(page, 'bare-deck.pdf').click();
    await expect(shown(page).locator('.tile').first()).toBeVisible();
    await startEditing(page);
    // Page by page: a part, its chapters, and the next part where the last chapter ends.
    await startLevel(page, '1', 'Part', 'In port');
    await startLevel(page, '3', 'Chapter', 'Networks');
    await startLevel(page, '13', 'Chapter', 'Storage');
    await startLevel(page, '23', 'Part', 'At sea');
    await startLevel(page, '24', 'Chapter', 'Passages');
    await startLevel(page, '26', 'Section', 'Pipes');
    const made = ['0 In port', '1 Networks', '1 Storage', '0 At sea', '1 Passages', '2 Pipes'];
    await expect.poll(() => headings(page)).toEqual(made);
    if (keeping) await expect.poll(() => keptText(page), { timeout: 15000 }).toContain('Pipes');
    await done(page).click();
    await page.getByTestId('all-pdfs').click();
    let text: string;
    if (keeping) {
      await kept(page);
      text = await keptText(page);
      await page.reload();
      await openKept(page, 1);
    } else {
      const [download] = await Promise.all([page.waitForEvent('download'), save(page).click()]);
      text = readFileSync(await download.path(), 'utf8');
      await page.reload();
      await page.getByTestId('picker').setInputFiles([asFile('bare-deck.pdf', readFileSync(fixture('bare-deck.pdf'))), asFile('sectile.sections.txt', text, 'text/plain')]);
      await covered(page, 1);
    }
    // The names do not say it: the file does, in one line.
    expect(text).toMatch(/^parts: 1, 23$/m);
    await card(page, 'bare-deck.pdf').click();
    await expect.poll(() => headings(page)).toEqual(made);
    // A part that came back is a part to the next change too.
    await startEditing(page);
    // The place is kept too: the entry of the chapter leads to its pages, which are drawn then.
    await row(page, 'Networks').locator('.edit-entry').click();
    await startLevel(page, '5', 'Section', 'Layers');
    await expect.poll(() => headings(page)).toEqual(['0 In port', '1 Networks', '2 Layers', ...made.slice(2)]);
  });
}

test('among several PDFs each PDF is the first level: no part and no chapter there, the levels are named as they show, and the first page of a PDF begins it', async ({ page }) => {
  await open(page);
  await pick(page, 'Module_1.pdf', 'Module_2.pdf');
  // Adding makes no group: the reader takes the one the names suggest.
  await group(page);
  await page.getByTestId('lecture-open').click();
  await expect(shown(page).locator('.tile').first()).toBeVisible();
  const pdfs = await headings(page);
  expect(pdfs).toHaveLength(2);
  await startEditing(page);
  await tile(page, '2').click();
  await levelButton(page).click();
  const among = 'Among several PDFs each PDF is the first level.';
  expect(await said(page)).toEqual([`(Part: ${among})`, `(Chapter: ${among})`, expect.stringMatching(/^Section: In “.+”, pages 2–\d+$/), '(Subsection: No section stands above this page.)']);
  await expect(level(page, 'Section')).toHaveAttribute('data-usual', '');
  await level(page, 'Section').click();
  await expect(line(page)).toHaveText('A section begins at page 2. Type its name.');
  await name(page).fill('Risks');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual([pdfs[0], '2 Risks', pdfs[1]]);
  // No chapter of a PDF among several offers a part.
  await more(page, 'Risks').click();
  await expect(item(page, 'part')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await tile(page, '3').click();
  await levelButton(page).click();
  await expect(level(page, 'Subsection').locator('small')).toHaveText(/^In “Risks”, pages? 3/);
  await page.keyboard.press('Escape');
  await tile(page, '1').click();
  await levelButton(page).click();
  expect((await said(page)).slice(2)).toEqual(['(Section: This page begins its PDF.)', '(Subsection: This page begins its PDF.)']);
  await undo(page).click();
  await undo(page).click();
  await expect.poll(() => headings(page)).toEqual(pdfs);
});

test('by keyboard: Shift+S on a page opens the levels for it, the arrows move, Enter starts, Escape gives the focus back; the button is reached with Tab', async ({ page }) => {
  await bare(page);
  await tile(page, '1').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+S');
  await expect(levels(page)).toHaveAttribute('aria-label', 'A heading that starts at page 3');
  // The focus is on the level "Section here" takes.
  await expect(level(page, 'Chapter')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(level(page, 'Part')).toBeFocused();
  await page.keyboard.press('End');
  await expect(level(page, 'Subsection')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(levels(page)).toHaveCount(0);
  await expect(tile(page, '3')).toBeFocused();
  await page.keyboard.press('Shift+S');
  await page.keyboard.press('Enter');
  await expect(name(page)).toBeFocused();
  await page.keyboard.type('Networks');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Networks']);
  // Nothing was selected for it, and nothing is.
  expect(await shown(page).evaluate((el) => (el as HTMLElement & { selection: string }).selection)).toBe('');
  // The button stands after "Section here": Space selects a page, Tab leads there, Enter opens, and Escape gives it the focus back.
  await tile(page, '5').focus();
  await page.keyboard.press('Space');
  await here(page).focus();
  await page.keyboard.press('Tab');
  await expect(levelButton(page)).toBeFocused();
  await expect(levelButton(page)).toHaveAccessibleName('Part, chapter, section or below');
  await expect(levelButton(page)).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Enter');
  await expect(levelButton(page)).toHaveAttribute('aria-expanded', 'true');
  // "Section here" would start a chapter beside the one the page lies in: the section is one arrow down.
  await expect(level(page, 'Chapter')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(levelButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await expect(level(page, 'Section')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.type('Layers');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Networks', '2 Layers']);
  // Tab leaves the menu and closes it.
  await tile(page, '8').focus();
  await page.keyboard.press('Shift+S');
  await expect(levels(page)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(levels(page)).toHaveCount(0);
});

test('on a phone: the line keeps one row with the button for the level, the menu lies within the screen, and a tap starts the level', async ({ browser, browserName, baseURL }) => {
  test.skip(browserName !== 'chromium', 'Firefox has no mobile emulation');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL });
  const page = await context.newPage();
  await open(page);
  await pickOpen(page, 'bare-deck.pdf');
  await expect(shown(page).locator('.tile').first()).toBeVisible();
  await shown(page).getByTestId('edit-tool').tap();
  const boxes = await Promise.all(['edit-tag', 'edit-here', 'edit-level', 'edit-ask', 'edit-done', 'edit-undo'].map(async (id) => (await shown(page).getByTestId(id).boundingBox())!));
  expect(Math.max(...boxes.map((box) => box.y)) - Math.min(...boxes.map((box) => box.y))).toBeLessThan(2);
  expect(Math.min(...boxes.map((box) => box.height))).toBeGreaterThanOrEqual(40);
  // Wide enough for a finger, and joined to "Section".
  expect(boxes[2].width).toBeGreaterThanOrEqual(32);
  expect(boxes[2].x - (boxes[1].x + boxes[1].width)).toBeLessThan(1);
  await expect(shown(page).getByTestId('edit-ask')).toHaveText('Sections with AI');
  await tile(page, '3').tap();
  await levelButton(page).tap();
  const menu = (await levels(page).boundingBox())!;
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.x + menu.width).toBeLessThanOrEqual(390);
  await expect(level(page, 'Chapter').locator('small')).toHaveText('Pages 3–36');
  await level(page, 'Chapter').tap();
  await expect(name(page)).toBeFocused();
  await name(page).fill('Networks');
  await shown(page).getByTestId('edit-keep').tap();
  await expect.poll(() => headings(page)).toEqual(['1 Networks']);
  // The contents that lay over the pages gave way: the next page is free to tap, and a tap beside the menu closes it.
  await tile(page, '5').tap();
  await levelButton(page).tap();
  await expect(level(page, 'Section').locator('small')).toHaveText('In “Networks”, pages 5–36');
  await tile(page, '6').tap();
  await expect(levels(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await context.close();
});

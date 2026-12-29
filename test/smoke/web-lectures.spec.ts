/* Several PDFs as one group on the web page. */
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { asFile, card, choose, covered, deckSelect, fixture, group, open, pick, pickOpen, status, test, viewer, treeChosen } from './web-helpers.js';

const CHAPTERS = ['1-Networks', '2-Storage', '3-Passages', '4-Backups'].map((part) => `Offshore-Sailings-${part}.pdf`);
const EXAMS = ['Exam-2025-Winter.pdf', 'Exam-2026-Summer.pdf'];

const lecture = (page: Page) => page.getByTestId('lecture');
const slides = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model?.frames.length ?? 0);

const suggest = (page: Page) => page.getByTestId('group-these');

test.describe('a group in the list', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await pick(page, ...EXAMS, ...CHAPTERS);
    await covered(page, 6);
  });

  test('is not made by adding: the chapters stand together and one press groups them, the exams stay beside them', async ({ page }) => {
    await expect(lecture(page)).toHaveCount(0);
    // As the group would show them, above the PDFs nothing is suggested for.
    const first = page.locator('#shelves > section').first();
    await expect(first).toHaveAttribute('data-testid', 'shelf');
    await expect(first.getByRole('heading', { level: 2 })).toHaveText('Offshore Sailings');
    await expect(first.locator('.label')).toHaveText(['Networks', 'Storage', 'Passages', 'Backups']);
    await expect(suggest(page)).toHaveText(['Group these 4 PDFs']);
    await expect(page.getByTestId('save-all')).toHaveAttribute('data-state', 'none');
    await suggest(page).click();
    await expect(lecture(page)).toHaveCount(1);
    await expect(lecture(page).getByRole('heading', { level: 2 })).toHaveText('Offshore Sailings');
    await expect(lecture(page).getByTestId('lecture-note')).toHaveText('4 PDFs · 50 pages');
    await expect(lecture(page).locator('.label')).toHaveText(['Networks', 'Storage', 'Passages', 'Backups']);
    await expect(page.getByTestId('shelf').locator('.label')).toHaveText(['2025 Winter', '2026 Summer']);
    await expect(page.locator('#shelves > section').first()).toHaveAttribute('data-testid', 'lecture');
    await expect(suggest(page)).toHaveCount(0);
    // Said, and the next press opens it: the focus is on what does.
    await expect(status(page)).toContainText('4 PDFs are now the group “Offshore Sailings”.');
    await expect(page.getByTestId('lecture-open')).toBeFocused();
    // A group is work of the reader that only a saved file keeps.
    await expect(page.getByTestId('save-all')).toHaveAttribute('data-state', 'unsaved');
  });

  test('is dissolved by "Ungroup" and comes back whole with "Undo", with one press each', async ({ page }) => {
    await group(page);
    await card(page, CHAPTERS[1]).locator('xpath=..').getByTestId('move').click();
    await page.locator('.move-menu [data-move="earlier"]').click();
    await page.getByTestId('lecture-rename').click();
    await page.getByTestId('lecture-name').fill('Systems');
    await page.getByTestId('lecture-name').press('Enter');
    await page.getByTestId('ungroup').click();
    await expect(lecture(page)).toHaveCount(0);
    await expect(status(page)).toContainText('“Systems” is ungrouped: its 4 PDFs stand among the others.');
    // No state between: nothing says "separate", and what the names suggest is offered again.
    await expect(page.getByTestId('lecture-note')).toHaveCount(0);
    await expect(suggest(page)).toHaveText(['Group these 4 PDFs']);
    await expect(suggest(page)).toBeFocused();
    // Undo brings the group back as it was: its name and the order the reader gave it.
    await status(page).getByTestId('undo').click();
    await expect(lecture(page).getByRole('heading', { level: 2 })).toHaveText('Systems');
    await expect(lecture(page).locator('.label')).toHaveText(['Storage', 'Networks', 'Passages', 'Backups']);
    await expect(status(page)).toBeEmpty();
    // Ungrouped for good, the suggestion gives the group of the names again.
    await page.getByTestId('ungroup').click();
    await suggest(page).click();
    await expect(lecture(page).locator('.label')).toHaveText(['Networks', 'Storage', 'Passages', 'Backups']);
    await expect(page.getByTestId('lecture-open')).toBeFocused();
  });

  test('opens as one overview, and Back leads to the list', async ({ page }) => {
    await group(page);
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => slides(page)).toBe(50);
    await expect(page.locator('#deck-title')).toHaveText('Offshore Sailings');
    await expect(viewer(page)).toBeFocused();
    await expect(treeChosen(page)).toHaveText('Offshore Sailings');
    await page.goBack();
    await expect(page.getByTestId('lecture-open')).toBeFocused();
    await page.goForward();
    await expect.poll(() => slides(page)).toBe(50);
  });

  test('switches from the group to one PDF of it and back', async ({ page }) => {
    await group(page);
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => slides(page)).toBe(50);
    await choose(page, CHAPTERS[1]);
    await expect.poll(() => slides(page)).toBe(13);
    // The group itself stands above its PDFs in the tree, with their count.
    await deckSelect(page).click();
    await expect(page.locator('[data-testid="deck-tree"] .where-whole')).toHaveText('Offshore Sailings4 PDFs');
    await page.locator('[data-testid="deck-tree"] .where-whole').click();
    await expect.poll(() => slides(page)).toBe(50);
  });

  test('opens a PDF of it alone from its card, grouped or not', async ({ page }) => {
    await card(page, CHAPTERS[1]).click();
    await expect.poll(() => slides(page)).toBe(13);
    await page.getByTestId('all-pdfs').click();
    await group(page);
    await card(page, CHAPTERS[1]).click();
    await expect.poll(() => slides(page)).toBe(13);
  });
});

test.describe('files that could be one group', () => {
  test.beforeEach(async ({ page }) => { await open(page); });

  test('stay in the list one beside the other; Enter groups them, and Enter again opens the group', async ({ page }) => {
    await pick(page, ...CHAPTERS);
    await expect(page.getByTestId('ready')).toHaveText('All 4 PDFs are ready.');
    await expect(suggest(page)).toBeFocused();
    // They stay as they are: nothing is grouped and nothing opens by itself a moment later.
    await page.waitForTimeout(500);
    await expect(lecture(page)).toHaveCount(0);
    await expect(viewer(page)).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(lecture(page)).toHaveCount(1);
    await expect(page.getByTestId('lecture-open')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(() => slides(page)).toBe(50);
    await page.getByTestId('all-pdfs').click();
    await expect(lecture(page)).toHaveCount(1);
  });

  test('can be grouped where their names have no numbers', async ({ page }) => {
    await pick(page, 'deck.pdf', 'talk_notes.pdf', 'talk_part1.pdf');
    await covered(page, 3);
    await expect(lecture(page)).toHaveCount(0);
    await expect(suggest(page)).toHaveText('Group these 2 PDFs');
    await suggest(page).click();
    await expect(lecture(page).locator('.label')).toHaveCount(2);
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => slides(page)).toBeGreaterThan(12);
    await page.getByTestId('all-pdfs').click();
    await page.getByTestId('ungroup').click();
    await expect(suggest(page)).toBeFocused();
  });
});

/** A generated PDF under another name. */
const named = (name: string, from: string) => asFile(name, readFileSync(fixture(from)));
const headings = (page: Page) => page.locator('#shelves h2').allTextContents();

test('nothing is suggested for PDFs that share nothing, and a group made of them is not called "Other PDFs"', async ({ page }) => {
  await open(page);
  // Two in landscape and one in portrait that share nothing, and one that cannot be opened.
  await pick(page, 'deck.pdf', 'small.pdf', 'sheet.pdf', 'locked.pdf');
  await covered(page, 3);
  const shelf = page.getByTestId('shelf');
  await expect(shelf.getByTestId('card')).toHaveCount(3);
  // Their names give no reason to group them: "New group" is there for the reader.
  await expect(suggest(page)).toHaveCount(0);
  await page.getByTestId('group-new').click();
  await page.keyboard.press('Enter');
  await page.getByTestId('group-pick').click();
  // What cannot be opened is not offered.
  const boxes = page.getByTestId('group-picker').locator('input[type="checkbox"]');
  await expect(boxes).toHaveCount(3);
  for (const box of await boxes.all()) await box.check();
  await page.getByTestId('group-pick-add').click();
  await expect(lecture(page).getByTestId('card')).toHaveCount(3);
  // It stays where it was, under the one heading "Other PDFs".
  expect(await headings(page)).toEqual(['3 PDFs', 'Other PDFs']);
  await expect(shelf.getByTestId('card-problem')).toHaveCount(1);
  await page.getByTestId('ungroup').click();
  await expect(suggest(page)).toHaveCount(0);
});

test('"Group these" stands where the names share something and takes every PDF it stands above; a second group from the same names is not called like the first', async ({ page }) => {
  await open(page);
  await page.getByTestId('picker').setInputFiles([named('set_a.pdf', 'deck.pdf'), named('set_b.pdf', 'small.pdf'), named('set_c.pdf', 'sheet.pdf')]);
  await covered(page, 3);
  // Two in landscape and one in portrait: the button says how many it groups.
  await expect(suggest(page)).toHaveText('Group these 3 PDFs');
  await suggest(page).click();
  await expect(lecture(page).getByTestId('card')).toHaveCount(3);
  expect(await headings(page)).toEqual(['set']);
  // PDFs of the same names that come later stand beside it, and are grouped for themselves.
  await page.locator('#shelves li').first().getByTestId('move').click();
  await page.locator('.move-menu [data-move="later"]').click();
  await page.getByTestId('picker').setInputFiles([named('set_d.pdf', 'marp.pdf'), named('set_e.pdf', 'pptx.pdf')]);
  await covered(page, 5);
  await expect(lecture(page)).toHaveCount(1);
  await expect(suggest(page)).toHaveText('Group these 2 PDFs');
  await suggest(page).click();
  await expect(lecture(page)).toHaveCount(2);
  expect(await headings(page)).toEqual(['set', '2 PDFs']);
});

/** A sections file for chapters 2 and 1, in this order, under titles of its own. */
const SECTIONS = `sectile: 1
title: Systems
---
file: ${CHAPTERS[1]}
title: Keeping data
pages: 13

3 Disks and more
  4 Spinning disks
---
file: ${CHAPTERS[0]}
title: Moving data
pages: 16

3 Wires
  4 The layer model
`;

test('a sections file makes the group, with its order, its titles and its sections', async ({ page }) => {
  await open(page);
  await page.getByTestId('picker').setInputFiles([...CHAPTERS, ...EXAMS].map(fixture));
  await covered(page, 6);
  await page.getByTestId('picker').setInputFiles([{ name: 'systems.sections.txt', mimeType: 'text/plain', buffer: Buffer.from(SECTIONS) }]);
  const block = lecture(page).first();
  await expect(block.getByRole('heading', { level: 2 })).toHaveText('Systems');
  await expect(block.locator('.label')).toHaveText(['Keeping data', 'Moving data']);
  await block.getByTestId('lecture-open').click();
  await expect.poll(() => slides(page)).toBe(29);
  await expect(page.locator('sectile-viewer:not([hidden]) .row.heading.rank-1').first()).toHaveText('Keeping data');
  await expect(page.locator('sectile-viewer:not([hidden]) .row.heading.rank-2').first()).toHaveText('Disks and more');
});

test.describe('Back and the large view', () => {
  const stepOf = (page: Page) => page.evaluate(() => JSON.stringify(history.state));
  const enlarged = (page: Page) => page.locator('sectile-lightbox dialog[open]');
  const enlarge = (page: Page) => page.locator('.tile[data-frame="22"]').dblclick();

  test('closes the large view and keeps the place, then leads to the list', async ({ page }) => {
    await open(page);
    await pick(page, ...CHAPTERS);
    await group(page);
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => slides(page)).toBe(50);
    const own = await stepOf(page);
    expect(own).not.toMatch(/[A-Za-z]{2,}-|Offshore|names/);
    // A slide of the second PDF, far below the start.
    await page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.goTo('2/7'));
    await expect(page.locator('.tile[data-frame="22"]')).toBeInViewport();
    await enlarge(page);
    await expect(enlarged(page)).toBeVisible();
    await page.goBack();
    await expect(enlarged(page)).toHaveCount(0);
    await expect(page.locator('.tile[data-frame="22"]')).toBeInViewport();
    expect(await stepOf(page)).toBe(own);
    await page.goBack();
    await expect(lecture(page)).toBeVisible();
  });

  test('leaves no step behind when the large view is closed by a key', async ({ page }) => {
    await open(page);
    await pickOpen(page, 'talk_part1.pdf');
    await expect.poll(() => slides(page)).toBeGreaterThan(0);
    await page.locator('.tile[data-frame="0"]').dblclick();
    await expect(enlarged(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(enlarged(page)).toHaveCount(0);
    await expect.poll(() => stepOf(page)).toMatch(/^\{"deck":\d+\}$/);
    await page.goBack();
    await expect(card(page, 'talk_part1.pdf')).toBeVisible();
  });
});

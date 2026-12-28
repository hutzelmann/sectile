/* Several PDFs of one lecture on the web page. */
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { asFile, card, choose, covered, deckSelect, fixture, open, pick, pickOpen, test, viewer, treeChosen } from './web-helpers.js';

const CHAPTERS = ['1-Networks', '2-Storage', '3-Passages', '4-Backups'].map((part) => `Offshore-Sailings-${part}.pdf`);
const EXAMS = ['Exam-2025-Winter.pdf', 'Exam-2026-Summer.pdf'];

const lecture = (page: Page) => page.getByTestId('lecture');
const slides = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model?.frames.length ?? 0);

test.describe('lectures in the list', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await pick(page, ...EXAMS, ...CHAPTERS);
    await covered(page, 6);
  });

  test('proposes the chapters as one lecture and leaves the exams a shelf', async ({ page }) => {
    await expect(lecture(page)).toHaveCount(1);
    await expect(lecture(page).getByRole('heading', { level: 2 })).toHaveText('Offshore Sailings');
    await expect(lecture(page).getByTestId('lecture-note')).toHaveText('4 PDFs · 50 pages');
    await expect(lecture(page).locator('.label')).toHaveText(['Networks', 'Storage', 'Passages', 'Backups']);
    await expect(page.getByTestId('shelf').locator('.label')).toHaveText(['2025 Winter', '2026 Summer']);
    await expect(page.locator('#shelves > section').first()).toHaveAttribute('data-testid', 'lecture');
    await expect(page.getByTestId('shelf').getByTestId('lecture-combine')).toHaveCount(0);
  });

  test('separates it and combines it again, with one press each', async ({ page }) => {
    await page.getByTestId('lecture-separate').click();
    await expect(lecture(page)).toHaveCount(0);
    await expect(page.getByTestId('lecture-note')).toHaveText('4 separate PDFs');
    const combine = page.getByTestId('lecture-combine');
    await expect(combine).toHaveText('Combine 4 PDFs into one overview');
    await expect(combine).toBeFocused();
    await expect(page.getByTestId('status')).toContainText('4 PDFs are shown separately');
    await combine.click();
    await expect(lecture(page)).toHaveCount(1);
    await expect(page.getByTestId('lecture-open')).toBeFocused();
    // The line follows the state: combined again, it no longer says that they are separate.
    await expect(page.getByTestId('status')).toBeEmpty();
  });

  test('opens it as one overview, and Back leads to the list', async ({ page }) => {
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

  test('switches from the lecture to one PDF of it and back', async ({ page }) => {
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

  test('opens a PDF of it alone from its card', async ({ page }) => {
    await card(page, CHAPTERS[1]).click();
    await expect.poll(() => slides(page)).toBe(13);
  });
});

test.describe('files that are one lecture', () => {
  test.beforeEach(async ({ page }) => { await open(page); });

  test('stay in the list as one lecture, and Enter opens it', async ({ page }) => {
    await pick(page, ...CHAPTERS);
    await expect(page.getByTestId('ready')).toHaveText('All 4 PDFs are ready.');
    await expect(lecture(page)).toHaveCount(1);
    await expect(page.getByTestId('lecture-open')).toBeFocused();
    // It stays there: nothing opens by itself a moment later.
    await page.waitForTimeout(500);
    await expect(viewer(page)).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect.poll(() => slides(page)).toBe(50);
    await page.getByTestId('all-pdfs').click();
    await expect(lecture(page)).toHaveCount(1);
  });

  test('can be combined by hand where sectile proposes nothing', async ({ page }) => {
    await pick(page, 'deck.pdf', 'talk_notes.pdf', 'talk_part1.pdf');
    await covered(page, 3);
    await expect(lecture(page)).toHaveCount(0);
    const combine = page.getByTestId('lecture-combine');
    await expect(combine).toHaveText('Combine 2 PDFs into one overview');
    await combine.click();
    await expect(lecture(page).locator('.label')).toHaveCount(2);
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => slides(page)).toBeGreaterThan(12);
    await page.getByTestId('all-pdfs').click();
    await page.getByTestId('lecture-separate').click();
    await expect(page.getByTestId('lecture-combine')).toBeFocused();
  });
});

/** A generated PDF under another name. */
const named = (name: string, from: string) => asFile(name, readFileSync(fixture(from)));
const headings = (page: Page) => page.locator('#shelves h2').allTextContents();

test('"Combine" takes every PDF it stands above and says their number, and the group is not called "Other PDFs"', async ({ page }) => {
  await open(page);
  // Two in landscape and one in portrait that share nothing, and one that cannot be opened.
  await pick(page, 'deck.pdf', 'small.pdf', 'sheet.pdf', 'locked.pdf');
  await covered(page, 3);
  const shelf = page.getByTestId('shelf');
  await expect(shelf.locator('h2')).toHaveText('Other PDFs');
  await expect(shelf.getByTestId('card')).toHaveCount(3);
  await expect(page.getByTestId('lecture-combine')).toHaveText('Combine 3 PDFs into one overview');
  await page.getByTestId('lecture-combine').click();
  await expect(lecture(page).getByTestId('card')).toHaveCount(3);
  // What cannot be opened stays where it was, under the one heading "Other PDFs".
  expect(await headings(page)).toEqual(['3 PDFs', 'Other PDFs']);
  await expect(shelf.getByTestId('card-problem')).toHaveCount(1);
  await page.getByTestId('lecture-separate').click();
  await expect(page.getByTestId('lecture-combine')).toHaveText('Combine 3 PDFs into one overview');
});

test('a second group from the same names is not called like the first', async ({ page }) => {
  await open(page);
  await page.getByTestId('picker').setInputFiles([named('set_a.pdf', 'deck.pdf'), named('set_b.pdf', 'small.pdf'), named('set_c.pdf', 'sheet.pdf')]);
  await covered(page, 3);
  await page.getByTestId('lecture-combine').click();
  expect(await headings(page)).toEqual(['set']);
  // Arranged, the group is the visitor's; PDFs of the same names that come later are combined beside it.
  await page.locator('#shelves li').first().getByTestId('move').click();
  await page.locator('.move-menu [data-move="later"]').click();
  await page.getByTestId('picker').setInputFiles([named('set_d.pdf', 'marp.pdf'), named('set_e.pdf', 'pptx.pdf')]);
  await covered(page, 5);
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

test('a sections file makes the lecture, with its order, its titles and its sections', async ({ page }) => {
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

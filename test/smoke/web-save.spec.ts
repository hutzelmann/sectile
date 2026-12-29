/* The bar of the list: one "Save" that says where the work stands, the browser's question on leaving, and the line with "Undo". */
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { asFile, card, covered, fixture, group, open, pick, test } from './web-helpers.js';

const PDFS = ['plain.pdf', 'untitled-deck.pdf', 'talk_notes.pdf'];
const block = (name: string, pages: number) => `file: ${name}\npages: ${pages}\n1 Start\n  1 First\n  2 Second\n3 End\n  3 Third\n`;
const ANSWER = `\`\`\`\nsectile: 1\n${block('plain.pdf', 5)}\n${block('untitled-deck.pdf', 36)}\`\`\`\n`;

const save = (page: Page) => page.getByTestId('save-all');
const note = (page: Page) => page.getByTestId('status');

/** Whether the browser would ask before the page is left or reloaded: what the page answers its `beforeunload`. */
const asks = (page: Page) => page.evaluate(() => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
});

async function takeAnswer(page: Page): Promise<void> {
  await page.getByTestId('ask-open').click();
  await page.getByTestId('sections-text').fill(ANSWER);
  await page.getByTestId('sections-show').click();
  await expect(note(page)).toContainText('Added sections for 2 PDFs, 1 group.');
}

test.beforeEach(async ({ page }) => {
  await open(page);
  await pick(page, ...PDFS);
  await covered(page, 3);
});

test('one bar on the heading\'s line holds "Add PDFs" and one "Save", and nothing of it stands below the PDFs', async ({ page }) => {
  await expect(page.locator('.bar').getByRole('heading', { level: 1 })).toHaveText('Your PDFs');
  await expect(page.locator('.bar button')).toHaveText(['Remove all', 'Add PDFs', 'Save']);
  const [heading, button] = [(await page.locator('.bar h1').boundingBox())!, (await save(page).boundingBox())!];
  expect(button.y).toBeLessThan(heading.y + heading.height);
  expect(button.y + button.height).toBeGreaterThan(heading.y);
  // After an answer too: one button saves, in the same place, and one button of the page is filled.
  const before = (await save(page).boundingBox())!;
  await takeAnswer(page);
  await expect(page.getByRole('button', { name: /^Save/ })).toHaveCount(1);
  expect((await save(page).boundingBox())!.y).toBe(before.y);
  expect(Math.abs((await save(page).boundingBox())!.x + (await save(page).boundingBox())!.width - before.x - before.width)).toBeLessThanOrEqual(1);
  await expect(page.locator('#list button.primary:visible')).toHaveText(['Open as one overview']);
  // Nothing follows the PDFs, and no paragraph speaks of reloading.
  await expect(page.locator('#shelves ~ *')).toHaveCount(0);
  await expect(page.locator('#list')).not.toContainText(/reload/i);
  // On a phone the buttons take the line below the heading, and nothing reaches beyond the screen.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(save(page)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('PDFs merely added are nothing to save: "Save" is there, calm, and says why', async ({ page }) => {
  await expect(save(page)).toHaveAttribute('data-state', 'none');
  await expect(save(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(save(page)).toHaveAttribute('title', /^Nothing to save yet\./);
  expect(await asks(page)).toBe(false);
  let downloads = 0;
  page.on('download', () => downloads++);
  // Reached with the keyboard, it says what it would save; no file is written.
  await save(page).focus();
  await page.keyboard.press('Enter');
  await expect(note(page)).toHaveText('Nothing to save yet. Names, groups, order, sections and tags you add here can be saved as one file.');
  expect(downloads).toBe(0);
});

test('"Save" shows what is not saved without relying on colour, and the browser asks before leaving only then', async ({ page }) => {
  await takeAnswer(page);
  // Not saved: a dot before the word, the word stronger, and the name and tooltip say it.
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  await expect(save(page).locator('.dot')).toBeVisible();
  await expect(save(page)).toHaveAccessibleName('Save: not saved yet');
  await expect(save(page)).toHaveAttribute('title', /^Not saved yet\. Saves names, groups, order, added sections and tags as one file\. Add that file next time together with the PDFs\.$/);
  await expect(save(page)).toHaveAttribute('aria-disabled', 'false');
  expect(await asks(page)).toBe(true);
  // Taken back, there is nothing to lose; brought again, there is. The list stays where it is scrolled to
  // (pressed as a pointer does: the test's own click would scroll to the line first).
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const undo = (await page.getByTestId('undo').boundingBox())!;
  await page.mouse.click(undo.x + undo.width / 2, undo.y + undo.height / 2);
  await expect(page.getByTestId('redo')).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(save(page)).toHaveAttribute('data-state', 'none');
  expect(await asks(page)).toBe(false);
  await page.getByTestId('redo').click();
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  expect(await asks(page)).toBe(true);
  // Saved: the dot goes, the message says what the file is for, and the browser no longer asks.
  const [download] = await Promise.all([page.waitForEvent('download'), save(page).click()]);
  await expect(note(page)).toHaveText('Saved as “sectile.sections.txt”. Add it next time together with the PDFs.');
  // The message is the one place that says how the work comes back: it stays until it is closed.
  await expect(page.getByTestId('status-close')).toBeVisible();
  await expect(save(page)).toHaveAttribute('data-state', 'saved');
  await expect(save(page).locator('.dot')).toBeHidden();
  await expect(save(page)).toHaveAccessibleName('Save');
  expect(await asks(page)).toBe(false);
  // Taking back what was saved is a change again.
  // More PDFs alone are no work to save.
  await pick(page, 'small.pdf');
  await covered(page, 4);
  await expect(save(page)).toHaveAttribute('data-state', 'saved');
  expect(await asks(page)).toBe(false);
  // The page keeps nothing; the file added with the PDFs brings it back, saved as it is.
  const saved = readFileSync(await download.path(), 'utf8');
  await page.reload();
  await expect(page.getByTestId('choose')).toBeVisible();
  await page.getByTestId('picker').setInputFiles([...PDFS.map((name) => asFile(name, readFileSync(fixture(name)))), asFile('sectile.sections.txt', saved, 'text/plain')]);
  await covered(page, 3);
  await expect(page.getByTestId('ask-open')).toHaveText('Change sections');
  await expect(save(page)).toHaveAttribute('data-state', 'saved');
  expect(await asks(page)).toBe(false);
});

test('while a PDF is shown, "All PDFs" carries the dot of work not saved, and loses it with "Save"', async ({ page }) => {
  const all = page.getByTestId('all-pdfs');
  const shown = page.locator('sectile-viewer:not([hidden])');
  await card(page, 'plain.pdf').click();
  await expect(all).toHaveAttribute('data-state', 'none');
  await expect(all.locator('.dot')).toBeHidden();
  await expect(all).toHaveAccessibleName('All PDFs');
  await expect(all).toHaveAttribute('title', 'All PDFs');
  // A change by hand: a tag on a page.
  await shown.getByTestId('tags-toggle').click();
  await shown.getByTestId('tags-edit').click();
  await shown.locator('.thumb').first().click();
  await shown.getByTestId('tag-typed').fill('Example');
  await page.keyboard.press('Enter');
  await expect(all).toHaveAttribute('data-state', 'unsaved');
  await expect(all.locator('.dot')).toBeVisible();
  await expect(all).toHaveAccessibleName('All PDFs: not saved yet');
  await expect(all).toHaveAttribute('title', 'All PDFs: your changes are not saved yet, “Save” is there');
  // "Save" is where the button leads; after it the dot is gone here too.
  await all.click();
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  await Promise.all([page.waitForEvent('download'), save(page).click()]);
  await expect(save(page)).toHaveAttribute('data-state', 'saved');
  await card(page, 'plain.pdf').click();
  await expect(all).toHaveAttribute('data-state', 'saved');
  await expect(all.locator('.dot')).toBeHidden();
  await expect(all).toHaveAccessibleName('All PDFs');
  // Sections from an assistant, added in the open PDF, are work not saved as well.
  await shown.getByTestId('sections-add').click();
  await shown.getByTestId('way-ai').click();
  await shown.getByTestId('sections-text').fill('sectile: 1\nfile: plain.pdf\npages: 5\n1 Start\n  2 First\n3 End\n');
  await shown.getByTestId('sections-show').click();
  await expect(all).toHaveAttribute('data-state', 'unsaved');
  await shown.getByTestId('note-action').click();
  await expect(all).toHaveAttribute('data-state', 'saved');
});

test('order, groups and names the reader changed are work to save; removing all leaves nothing to ask about', async ({ page }) => {
  await pick(page, 'Module_1.pdf', 'Module_2.pdf');
  await covered(page, 5);
  // Merely added: nothing to save.
  expect(await asks(page)).toBe(false);
  await expect(save(page)).toHaveAttribute('data-state', 'none');
  // The group taken is work; saved, so that the changes after it start from there.
  await group(page);
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  expect(await asks(page)).toBe(true);
  await Promise.all([page.waitForEvent('download'), save(page).click()]);
  await expect(save(page)).toHaveAttribute('data-state', 'saved');
  // The order of a group.
  await page.locator('#shelves li', { has: card(page, 'Module_2.pdf') }).getByTestId('move').click();
  await page.locator('[data-move="earlier"]').click();
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  expect(await asks(page)).toBe(true);
  // Taken back: as saved.
  await page.getByTestId('undo').click();
  await expect(save(page)).toHaveAttribute('data-state', 'saved');
  expect(await asks(page)).toBe(false);
  // A name.
  await page.getByTestId('lecture-rename').click();
  await page.getByTestId('lecture-name').fill('Harbour basics');
  await page.keyboard.press('Enter');
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  expect(await asks(page)).toBe(true);
  await Promise.all([page.waitForEvent('download'), save(page).click()]);
  expect(await asks(page)).toBe(false);
  // A PDF taken out of its group.
  await page.locator('#shelves li', { has: card(page, 'Module_2.pdf') }).getByTestId('move').click();
  await page.locator('[data-move="alone"]').click();
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  expect(await asks(page)).toBe(true);
  // With all PDFs gone nothing is left to lose; brought back, the work is not saved as before.
  await page.getByTestId('remove-all').click();
  await expect(page.getByTestId('choose')).toBeVisible();
  expect(await asks(page)).toBe(false);
  await page.getByTestId('undo').click();
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  expect(await asks(page)).toBe(true);
});

test('the browser itself asks on a reload with work not saved, and not after saving', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the question of the browser is driven in Chromium; what the page answers is tested in every browser');
  const asked: string[] = [];
  page.on('dialog', (dialog) => { asked.push(dialog.type()); void dialog.accept(); });
  await takeAnswer(page);
  await page.reload();
  expect(asked).toEqual(['beforeunload']);
  // The page keeps nothing all the same.
  await expect(page.getByTestId('choose')).toBeVisible();
  await pick(page, ...PDFS);
  await covered(page, 3);
  await takeAnswer(page);
  await Promise.all([page.waitForEvent('download'), save(page).click()]);
  await page.reload();
  await expect(page.getByTestId('choose')).toBeVisible();
  expect(asked).toEqual(['beforeunload']);
});

test('the line about an answer does not go by itself, and the keyboard reaches "Undo" and its cross', async ({ page }) => {
  await page.clock.install();
  await takeAnswer(page);
  await expect(note(page)).toHaveAttribute('role', 'status');
  // The line has the focus: it is read, and the next Tab is on "Undo", the one after on the cross.
  await expect(note(page)).toBeFocused();
  await page.clock.fastForward(10 * 60 * 1000);
  await expect(page.getByTestId('undo')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('undo')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('status-close')).toBeFocused();
  await expect(page.getByTestId('status-close')).toHaveAccessibleName('Close this message');
  // It waits while a PDF is looked at, and is there again in the list.
  await card(page, 'plain.pdf').click();
  await expect(page.getByTestId('undo')).toBeHidden();
  await page.getByTestId('all-pdfs').click();
  await expect(page.getByTestId('undo')).toBeVisible();
  // Escape closes it as its cross does; the sections stay.
  await page.getByTestId('undo').focus();
  await page.keyboard.press('Escape');
  await expect(note(page)).toBeEmpty();
  await expect(page.getByTestId('lecture-open')).toBeFocused();
  await expect(page.getByTestId('ask-open')).toHaveText('Change sections');
});

test('several groups can each be opened, and none of the buttons is filled; one group has the one filled button', async ({ page }) => {
  await expect(page.locator('#list button.primary:visible')).toHaveCount(0);
  await pick(page, 'Module_1.pdf', 'Module_2.pdf');
  await covered(page, 5);
  await group(page);
  await expect(page.locator('#list button.primary:visible')).toHaveText(['Open as one overview']);
  await pick(page, 'hl-week1.pdf', 'hl-week2.pdf');
  await covered(page, 7);
  await group(page);
  await expect(page.getByTestId('lecture-open')).toHaveCount(2);
  await expect(page.locator('#list button.primary:visible')).toHaveCount(0);
  await expect(page.locator('#list button.main')).toHaveText(['Open as one overview', 'Open as one overview']);
});

test('on a phone the menu of the last card opens clear of the line that stays at the lower edge', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await takeAnswer(page);
  await page.locator('#shelves li').last().getByTestId('move').click();
  const menu = (await page.locator('.move-menu').boundingBox())!;
  expect(menu.y).toBeGreaterThanOrEqual(0);
  expect(menu.y + menu.height).toBeLessThanOrEqual((await note(page).boundingBox())!.y + 1);
  await expect(page.locator('.move-menu [role="menuitem"]').last()).toBeInViewport({ ratio: 1 });
});

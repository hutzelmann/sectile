/* Arranging the PDFs of the list: their order in a group, which group a PDF is in, and what a group is called. */
import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page } from '@playwright/test';
import { asFile, card, covered, fixture, group as take, open, pick, status, test } from './web-helpers.js';

const OS = [1, 2, 3, 4].map((n) => `Offshore-Sailings-${n}-${['Networks', 'Storage', 'Passages', 'Backups'][n - 1]}.pdf`);

const item = (page: Page, name: string) => page.locator('#shelves li', { has: card(page, name) });
const move = (page: Page, name: string) => item(page, name).getByTestId('move');
/** The file names of the cards of a block, in order. */
const names = (block: Locator) => block.getByTestId('card').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.name));
const group = (page: Page) => page.getByTestId('lecture');
/** What the viewer shows, as file names with their numbers. */
const shown = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.sources!.map((source) => `${source.key} ${source.name}`));

/** Many PDFs that differ from one fixture by a comment at their end, named as the parts of one thing. */
function parts(count: number) {
  const bytes = readFileSync(fixture('Module_1.pdf'));
  return Array.from({ length: count }, (_, i) => asFile(`Part_${String(i + 1).padStart(2, '0')}.pdf`, Buffer.concat([bytes, Buffer.from(`\n%${i}\n`)])));
}

/** Holds back what reads the PDFs given from now on; calling what is returned lets it go and waits for all of them. */
async function holdReading(page: Page, count: number): Promise<() => Promise<void>> {
  await page.evaluate(() => {
    const send = XMLHttpRequest.prototype.send;
    const held: (() => void)[] = [];
    let free = false;
    XMLHttpRequest.prototype.send = function (body) {
      if (free) send.call(this, body);
      else held.push(() => send.call(this, body));
    };
    Object.assign(window, { read: () => { free = true; held.splice(0).forEach((go) => go()); } });
  });
  return async () => {
    await page.evaluate(() => (window as unknown as { read(): void }).read());
    await expect(page.getByTestId('ready')).toHaveText(`All ${count} PDFs are ready.`);
  };
}

/** The middle of what is shown now, to press there later, whatever has come to lie there. */
async function middle(target: Locator): Promise<[number, number]> {
  const box = (await target.boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2];
}

test.beforeEach(async ({ page }) => {
  await open(page);
});

test('the order within a group is changed by keyboard, and is the order of the chapters', async ({ page }) => {
  await pick(page, ...OS);
  await covered(page, 4);
  await take(page);
  expect(await names(group(page))).toEqual(OS);
  await move(page, OS[1]).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.move-menu [role="menuitem"]').first()).toBeFocused();
  await expect(page.locator('.move-menu [role="menuitem"]')).toHaveText(['Move towards the start', 'Move towards the end', 'Take out of the group', 'Rename', 'Remove']);
  await page.keyboard.press('Enter');
  expect(await names(group(page))).toEqual([OS[1], OS[0], OS[2], OS[3]]);
  // Said for those who do not see it, and the focus stays with the PDF.
  // The PDF is called as its card calls it.
  await expect(status(page)).toContainText('Storage is 1 of 4 in “Offshore Sailings”.');
  await expect(move(page, OS[1])).toBeFocused();
  // Escape closes the menu and changes nothing.
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(page.locator('.move-menu')).toHaveCount(0);
  await expect(move(page, OS[1])).toBeFocused();
  // The viewer numbers the PDFs as they stand.
  await page.getByTestId('lecture-open').click();
  await expect.poll(() => shown(page)).toEqual([`1 ${OS[1]}`, `2 ${OS[0]}`, `3 ${OS[2]}`, `4 ${OS[3]}`]);
  // Back from the viewer, and with more PDFs added, the arrangement is as it was left.
  await page.goBack();
  expect(await names(group(page))).toEqual([OS[1], OS[0], OS[2], OS[3]]);
  await pick(page, 'plain.pdf');
  await covered(page, 5);
  expect(await names(group(page))).toEqual([OS[1], OS[0], OS[2], OS[3]]);
  // A reload forgets it, as it forgets the PDFs.
  await page.reload();
  await pick(page, ...OS);
  await covered(page, 4);
  await take(page);
  expect(await names(group(page))).toEqual(OS);
});

test('a chapter added later does not join the group by itself: one press adds it, at the end', async ({ page }) => {
  await pick(page, OS[0], OS[1]);
  await covered(page, 2);
  await take(page);
  await move(page, OS[1]).click();
  await page.locator('[data-move="earlier"]').click();
  await pick(page, OS[2]);
  await covered(page, 3);
  expect(await names(group(page))).toEqual([OS[1], OS[0]]);
  await expect(page.getByTestId('group-these')).toHaveText('Add to “Offshore Sailings”');
  await page.getByTestId('group-these').click();
  expect(await names(group(page))).toEqual([OS[1], OS[0], OS[2]]);
  await expect(page.getByTestId('group-these')).toHaveCount(0);
  // Two that come later are added together.
  await pick(page, OS[3], 'Offshore-Sailings-5-Wide.pdf');
  await covered(page, 5);
  await expect(page.getByTestId('group-these')).toHaveText('Add these 2 PDFs to “Offshore Sailings”');
});

test('a PDF is moved into a group, within it and out of it by dragging, and the page does not take it for a file', async ({ page }) => {
  await pick(page, 'Module_1.pdf', 'Module_2.pdf', 'untitled-deck.pdf', 'talk_notes.pdf');
  await covered(page, 4);
  await take(page);
  expect(await names(group(page))).toEqual(['Module_1.pdf', 'Module_2.pdf']);
  // Onto the half of a card towards the start: into the group, before that card.
  await item(page, 'untitled-deck.pdf').dragTo(item(page, 'Module_1.pdf'), { targetPosition: { x: 12, y: 40 } });
  expect(await names(group(page))).toEqual(['untitled-deck.pdf', 'Module_1.pdf', 'Module_2.pdf']);
  await expect(page.getByTestId('veil')).toBeHidden();
  await expect(status(page)).toContainText('1 untitled-deck is 1 of 3 in “Module”.');
  // Within the group.
  await item(page, 'Module_2.pdf').dragTo(item(page, 'untitled-deck.pdf'), { targetPosition: { x: 12, y: 40 } });
  expect(await names(group(page))).toEqual(['Module_2.pdf', 'untitled-deck.pdf', 'Module_1.pdf']);
  // Onto the half towards the end: after that card.
  const width = (await item(page, 'Module_1.pdf').boundingBox())!.width;
  await item(page, 'Module_2.pdf').dragTo(item(page, 'untitled-deck.pdf'), { targetPosition: { x: width - 12, y: 40 } });
  expect(await names(group(page))).toEqual(['untitled-deck.pdf', 'Module_2.pdf', 'Module_1.pdf']);
  // Onto the other PDFs: out of the group.
  await item(page, 'Module_1.pdf').dragTo(page.getByTestId('shelf').locator('h2'));
  expect(await names(group(page))).toEqual(['untitled-deck.pdf', 'Module_2.pdf']);
  expect(await names(page.getByTestId('shelf'))).toContain('Module_1.pdf');
  await expect(status(page)).toContainText('Module_1.pdf is on its own.');
});

test('the same by mouse through the menu: to another group, on its own, a new group', async ({ page }) => {
  await pick(page, ...OS, 'Module_1.pdf', 'Module_2.pdf', 'untitled-deck.pdf', 'plain.pdf', 'talk_notes.pdf');
  await covered(page, 9);
  await take(page, 2);
  const os = page.locator('[data-testid="lecture"]', { has: card(page, OS[0]) });
  await move(page, 'Module_1.pdf').click();
  await page.locator('.move-menu [role="menuitem"]', { hasText: /^Move to “Offshore/ }).click();
  expect(await names(os)).toEqual([...OS, 'Module_1.pdf']);
  // The group it came from stays with the PDF that is left, and its name: the way back.
  await expect(group(page)).toHaveCount(2);
  const module = page.locator('[data-testid="lecture"]', { has: card(page, 'Module_2.pdf') });
  await expect(module.locator('h2')).toHaveText('Module');
  expect(await names(module)).toEqual(['Module_2.pdf']);
  await move(page, OS[3]).click();
  await page.locator('[data-move="alone"]').click();
  expect(await names(os)).toEqual([OS[0], OS[1], OS[2], 'Module_1.pdf']);
  // What was taken out is not put back by its name when more PDFs come: at most that is offered.
  await pick(page, 'talk_part1.pdf');
  await covered(page, 10);
  expect(await names(os)).toEqual([OS[0], OS[1], OS[2], 'Module_1.pdf']);
  // A group begins with one PDF; others are moved into it.
  await move(page, 'plain.pdf').click();
  await page.locator('[data-move="begin"]').click();
  await expect(group(page)).toHaveCount(3);
  const made = page.locator('[data-testid="lecture"]', { has: card(page, 'plain.pdf') });
  // A group of one PDF is called as that PDF, not by a count that reads as its name.
  await expect(made.locator('h2')).toHaveText('plain');
  await expect(made.getByTestId('lecture-note')).toHaveText('1 PDF · 5 pages');
  await move(page, 'talk_notes.pdf').click();
  await page.locator('.move-menu [role="menuitem"]', { hasText: 'Move to “plain”' }).click();
  expect(await names(made)).toEqual(['plain.pdf', 'talk_notes.pdf']);
  await made.getByTestId('lecture-open').click();
  await expect.poll(() => shown(page)).toEqual(['1 plain.pdf', '2 talk_notes.pdf']);
});

test('a PDF taken out and moved back is called as before, and a move is taken back with Undo', async ({ page }) => {
  await pick(page, ...OS, 'plain.pdf');
  await covered(page, 5);
  await take(page);
  const label = card(page, OS[3]).locator('.label');
  const before = await label.textContent();
  expect(before).not.toContain('.pdf');
  await move(page, OS[3]).click();
  await page.locator('[data-move="alone"]').click();
  expect(await names(group(page))).toEqual(OS.slice(0, 3));
  // Undo brings the arrangement back as it was, and the focus stays with the PDF.
  await status(page).getByTestId('undo').click();
  expect(await names(group(page))).toEqual(OS);
  await expect(label).toHaveText(before!);
  await expect(move(page, OS[3])).toBeFocused();
  await expect(status(page)).toBeEmpty();
  // Moved back by the menu it has its short name again, not its file name.
  await move(page, OS[3]).click();
  await page.locator('[data-move="alone"]').click();
  await move(page, OS[3]).click();
  await page.locator('.move-menu [role="menuitem"]', { hasText: /^Move to “Offshore/ }).click();
  expect(await names(group(page))).toEqual(OS);
  await expect(label).toHaveText(before!);
});

test('a typed name stays with the PDF that is left in a group of two, and the menu leads back into it', async ({ page }) => {
  await pick(page, 'Module_1.pdf', 'Module_2.pdf', 'plain.pdf');
  await covered(page, 3);
  await take(page);
  await page.getByTestId('lecture-rename').click();
  await page.getByTestId('lecture-name').fill('Harbour talk');
  await page.keyboard.press('Enter');
  const before = await card(page, 'Module_1.pdf').locator('.label').textContent();
  await move(page, 'Module_1.pdf').click();
  await page.locator('[data-move="alone"]').click();
  await expect(status(page)).toContainText('Module_1.pdf is on its own.');
  await expect(group(page).locator('h2')).toHaveText('Harbour talk');
  expect(await names(group(page))).toEqual(['Module_2.pdf']);
  // What is left can still be opened from its heading.
  await expect(group(page).getByTestId('lecture-open')).toBeVisible();
  // Also once the note with "Undo" is gone: one step back, under the same name and called as before.
  await status(page).getByTestId('status-close').click();
  await move(page, 'Module_1.pdf').click();
  await page.locator('.move-menu [role="menuitem"]', { hasText: 'Move to “Harbour talk”' }).click();
  expect(await names(group(page))).toEqual(['Module_2.pdf', 'Module_1.pdf']);
  await expect(group(page).locator('h2')).toHaveText('Harbour talk');
  await expect(card(page, 'Module_1.pdf').locator('.label')).toHaveText(before!);
  // The last PDF taken out leaves the group in its place, empty and under its name: nothing goes from under the pointer.
  for (const name of ['Module_1.pdf', 'Module_2.pdf']) {
    await move(page, name).click();
    await page.locator('[data-move="alone"]').click();
  }
  await expect(group(page).locator('h2')).toHaveText('Harbour talk');
  await expect(group(page).getByTestId('group-empty')).toBeVisible();
  await expect(group(page).getByTestId('lecture-open')).toHaveCount(0);
  // The way back is as before, and "Remove group" ends it.
  await move(page, 'Module_2.pdf').click();
  await page.locator('.move-menu [role="menuitem"]', { hasText: 'Move to “Harbour talk”' }).click();
  expect(await names(group(page))).toEqual(['Module_2.pdf']);
  await move(page, 'Module_2.pdf').click();
  await page.locator('[data-move="alone"]').click();
  await group(page).getByTestId('group-remove').click();
  await expect(group(page)).toHaveCount(0);
  await expect(status(page)).toContainText('Removed the group “Harbour talk”.');
});

test('a group is called what the visitor types, in the list and in the viewer, until a reload', async ({ page }) => {
  await pick(page, 'Module_1.pdf', 'Module_2.pdf');
  await covered(page, 2);
  await take(page);
  const before = (await group(page).locator('h2').boundingBox())!;
  await page.getByTestId('lecture-rename').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('lecture-name')).toBeFocused();
  await expect(page.getByTestId('lecture-name')).toHaveValue('Module');
  await expect(page.getByTestId('lecture-name-save')).toHaveText('Rename');
  // The field stands where the name stood: nothing below it jumps.
  expect(Math.abs((await page.getByTestId('lecture-name').boundingBox())!.y - before.y)).toBeLessThan(12);
  await page.keyboard.press('Escape');
  await expect(group(page).locator('h2')).toHaveText('Module');
  await page.getByTestId('lecture-rename').click();
  await page.getByTestId('lecture-name').fill('  Distributed   Systems ');
  await page.keyboard.press('Enter');
  await expect(group(page).locator('h2')).toHaveText('Distributed Systems');
  await expect(page.getByTestId('lecture-rename')).toBeFocused();
  await expect(status(page)).toHaveText('The group is called “Distributed Systems”.');
  await group(page).getByTestId('lecture-open').click();
  await expect(page.locator('#deck-title')).toHaveText('Distributed Systems');
  await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.deckTitle)).toBe('Distributed Systems');
  await expect(page.locator('sectile-viewer:not([hidden]) canvas.preview[data-ready]').first()).toBeVisible();
  await page.reload();
  await pick(page, 'Module_1.pdf', 'Module_2.pdf');
  await covered(page, 2);
  await take(page);
  await expect(group(page).locator('h2')).toHaveText('Module');
});

test('what the visitor did last wins over a sections file, and a later file over that', async ({ page }) => {
  const file = asFile('sections.txt', `sectile: 1\ntitle: From the file\n\nfile: ${OS[2]}\n1 A\n  1 B\n\nfile: ${OS[0]}\n1 C\n  1 D\n`, 'text/plain');
  await page.getByTestId('picker').setInputFiles([...[OS[0], OS[1], OS[2]].map((name) => asFile(name, readFileSync(fixture(name)))), file]);
  await covered(page, 3);
  const said = page.locator('[data-testid="lecture"]', { has: card(page, OS[2]) });
  expect(await names(said)).toEqual([OS[2], OS[0]]);
  await move(page, OS[0]).click();
  await page.locator('[data-move="earlier"]').click();
  expect(await names(said)).toEqual([OS[0], OS[2]]);
  await page.getByTestId('picker').setInputFiles([file]);
  await expect.poll(() => names(said)).toEqual([OS[2], OS[0]]);
});

test.describe('with one, nine and forty PDFs', () => {
  test('one PDF has the menu that every PDF has, and no cross', async ({ page }) => {
    await pick(page, 'plain.pdf');
    await covered(page, 1);
    await expect(page.getByTestId('move')).toHaveCount(1);
    await expect(page.getByTestId('remove')).toHaveCount(0);
  });

  test('forty PDFs are grouped with one press and keep their order, also when one is removed while they are read', async ({ page }) => {
    test.slow();
    await page.getByTestId('picker').setInputFiles(parts(40));
    // Removed while the first pages are still being read.
    await page.getByTestId('move').nth(1).click();
    await page.getByTestId('remove').click();
    await expect(page.getByTestId('ready')).toHaveText('All 39 PDFs are ready.', { timeout: 60000 });
    await expect(page.getByTestId('group-these')).toHaveText('Group these 39 PDFs');
    await take(page);
    const all = (await names(group(page)))!;
    expect(all).toHaveLength(39);
    expect(all.slice(0, 3)).toEqual(['Part_01.pdf', 'Part_03.pdf', 'Part_04.pdf']);
    await move(page, 'Part_40.pdf').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    expect((await names(group(page))).slice(-2)).toEqual(['Part_40.pdf', 'Part_39.pdf']);
    await expect(move(page, 'Part_40.pdf')).toBeFocused();
    await page.getByTestId('lecture-open').click();
    await expect.poll(async () => (await shown(page)).slice(-2)).toEqual(['38 Part_40.pdf', '39 Part_39.pdf']);
  });

  test('an open menu does not move when the PDFs are read (scenario: A menu opened while PDFs are read)', async ({ page }) => {
    const read = await holdReading(page, 9);
    await page.getByTestId('picker').setInputFiles(parts(9));
    await page.getByTestId('move').nth(1).click();
    const at = await middle(page.getByTestId('remove'));
    await read();
    await page.mouse.click(...at);
    await expect(page.getByTestId('card')).toHaveCount(8);
    await expect(page.getByTestId('gain')).toBeVisible();
  });

  test('a press held while the PDFs are read is not lost (scenario: Held while PDFs are read)', async ({ page }) => {
    const read = await holdReading(page, 9);
    await page.getByTestId('picker').setInputFiles(parts(9));
    await page.mouse.move(...await middle(page.getByTestId('move').nth(1)));
    await page.mouse.down();
    await read();
    await page.mouse.up();
    await expect(page.getByTestId('remove')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('gain')).toBeVisible();
  });

  test('on a phone the menu stays on the screen and nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await pick(page, ...OS, 'Module_1.pdf', 'Module_2.pdf', 'untitled-deck.pdf', 'plain.pdf', 'talk_notes.pdf');
    await covered(page, 9);
    await take(page, 2);
    await move(page, 'talk_notes.pdf').click();
    const box = (await page.locator('.move-menu').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    for (const one of await page.locator('.move-menu [role="menuitem"]').all()) expect(Math.round((await one.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
    await page.locator('.move-menu [role="menuitem"]', { hasText: 'Move to “Module”' }).click();
    expect(await names(page.locator('[data-testid="lecture"]', { has: card(page, 'Module_1.pdf') }))).toEqual(['Module_1.pdf', 'Module_2.pdf', 'talk_notes.pdf']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    // The note is a strip at the lower edge; the PDF just moved, its menu and the menu opened next are clear of it.
    const note = (await status(page).boundingBox())!;
    expect(Math.round(note.x)).toBe(0);
    expect(Math.round(note.y + note.height)).toBe(844);
    const moved = (await item(page, 'talk_notes.pdf').boundingBox())!;
    expect(moved.y + moved.height).toBeLessThanOrEqual(note.y + 1);
    await move(page, 'plain.pdf').click();
    const menu = (await page.locator('.move-menu').boundingBox())!;
    expect(menu.y + menu.height).toBeLessThanOrEqual((await status(page).boundingBox())!.y + 1);
  });
});

test('a group is called by what its PDFs say, then by their names, then by their count', async ({ page }) => {
  const title = (name: string) => page.locator('[data-testid="lecture"]', { has: card(page, name) }).getByRole('heading', { level: 2 });
  // The largest line the first pages share, where the file names say less.
  await pick(page, 'hl-week1.pdf', 'hl-week2.pdf', 'Course_Chapter1.pdf', 'Course_Chapter2.pdf');
  await covered(page, 4);
  await take(page, 2);
  await expect(title('hl-week1.pdf')).toHaveText('Harbour Logistics');
  // What the names share, without the word for a part.
  await expect(title('Course_Chapter1.pdf')).toHaveText('Course');
  // Names that share a word for a part alone say nothing: the count stands for a name.
  await page.getByTestId('picker').setInputFiles([1, 2].map((n) => asFile(`Part_0${n}.pdf`, readFileSync(fixture(`Module_${n}.pdf`)))));
  await covered(page, 6);
  await take(page);
  await expect(title('Part_01.pdf')).toHaveText('2 PDFs');
  // What the visitor types stands above all of it.
  await page.locator('[data-testid="lecture"]', { has: card(page, 'hl-week1.pdf') }).getByTestId('lecture-rename').click();
  await page.getByTestId('lecture-name').fill('Port Planning');
  await page.keyboard.press('Enter');
  await expect(title('hl-week1.pdf')).toHaveText('Port Planning');
});

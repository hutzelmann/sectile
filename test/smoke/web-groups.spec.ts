/* Groups the reader makes: a new, empty group and what fills it, files dropped on a group, and what a saved file and a kept list hold of them. */
import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page } from '@playwright/test';
import { DB, keepOn, kept, openKept } from './keep-helpers.js';
import { asFile, card, cards, covered, fixture, group as take, open, pick, status, test } from './web-helpers.js';

const OS = [1, 2, 3, 4].map((n) => `Offshore-Sailings-${n}-${['Networks', 'Storage', 'Passages', 'Backups'][n - 1]}.pdf`);
const LOOSE = ['plain.pdf', 'deck.pdf', 'sheet.pdf'];

const item = (page: Page, name: string) => page.locator('#shelves li', { has: card(page, name) });
const groups = (page: Page) => page.getByTestId('lecture');
const named = (page: Page, name: string) => page.locator('[data-testid="lecture"]', { has: page.locator('h2', { hasText: name }) });
const names = (block: Locator) => block.getByTestId('card').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.name));
const save = (page: Page) => page.getByTestId('save-all');
const field = (page: Page) => page.getByTestId('group-empty');

/** A new group called `name`, made with the button and the keyboard's Enter. */
async function begin(page: Page, name: string): Promise<void> {
  await page.getByTestId('group-new').click();
  await expect(page.getByTestId('lecture-name')).toBeFocused();
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await expect(named(page, name)).toHaveCount(1);
}

/** Ticks these PDFs in the list of a group without PDFs, and adds them. */
async function tick(group: Locator, ...labels: string[]): Promise<void> {
  await group.getByTestId('group-pick').click();
  for (const label of labels) await group.getByTestId('group-picker').locator('label', { hasText: label }).click();
  await group.getByTestId('group-pick-add').click();
}

/** Files of the fixtures dragged from outside over `target`, with these events; true where the page took one. */
async function files(page: Page, types: string[], fileNames: string[], target: string): Promise<boolean[]> {
  await page.evaluate(() => document.body.append(Object.assign(document.createElement('input'), { type: 'file', multiple: true, id: 'scratch' })));
  await page.locator('#scratch').setInputFiles(fileNames.map(fixture));
  return page.locator(target).first().evaluate((element, types) => {
    const input = document.querySelector<HTMLInputElement>('#scratch')!;
    const data = new DataTransfer();
    for (const file of input.files!) data.items.add(file);
    input.remove();
    return types.map((type) => !element.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true, composed: true })));
  }, types);
}

test.describe('a new group', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await pick(page, ...LOOSE, 'Module_1.pdf');
    await covered(page, 4);
  });

  test('is empty, takes its name at once, and is filled and emptied by dragging without going away', async ({ page }) => {
    await page.getByTestId('group-new').click();
    // The name is ready to be typed; nothing typed leaves it "New group".
    await expect(page.getByTestId('lecture-name')).toBeFocused();
    await expect(page.getByTestId('lecture-name')).toHaveAttribute('placeholder', 'New group');
    await page.keyboard.press('Enter');
    await expect(groups(page).locator('h2')).toHaveText('New group');
    await page.getByTestId('lecture-rename').click();
    await page.keyboard.type('Handouts');
    await page.keyboard.press('Enter');
    const made = named(page, 'Handouts');
    // One calm field in the place of the cards says what to do, and offers the way without dragging.
    await expect(field(page)).toHaveText(/Drag PDFs here\s*Pick from the list/);
    await expect(made.getByTestId('lecture-open')).toHaveCount(0);
    await expect(made.getByTestId('group-remove')).toHaveText('Remove group');
    // A group that holds nothing is nothing to save.
    await expect(save(page)).toHaveAttribute('data-state', 'none');
    // The first PDF takes the place of the field.
    await item(page, 'plain.pdf').dragTo(field(page));
    expect(await names(made)).toEqual(['plain.pdf']);
    await expect(field(page)).toHaveCount(0);
    await expect(status(page)).toContainText('is 1 of 1 in “Handouts”.');
    await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
    await item(page, 'sheet.pdf').dragTo(made.locator('h2'));
    expect(await names(made)).toEqual(['plain.pdf', 'sheet.pdf']);
    // Dragged out again one by one: the group stays where it is, empty, under its name.
    for (const name of ['plain.pdf', 'sheet.pdf']) await item(page, name).dragTo(page.getByTestId('shelf').first().locator('h2'));
    await expect(made.locator('h2')).toHaveText('Handouts');
    await expect(field(page)).toBeVisible();
    await expect(cards(page)).toHaveCount(4);
    // "Undo" puts the last one back; "Remove group" ends the group, and "Undo" brings that back too.
    await status(page).getByTestId('undo').click();
    expect(await names(made)).toEqual(['sheet.pdf']);
    await item(page, 'sheet.pdf').dragTo(page.getByTestId('shelf').first().locator('h2'));
    await made.getByTestId('group-remove').click();
    await expect(groups(page)).toHaveCount(0);
    await expect(status(page)).toContainText('Removed the group “Handouts”.');
    await status(page).getByTestId('undo').click();
    await expect(made.getByTestId('group-remove')).toBeFocused();
  });

  test('begins with a card dropped on "New group", and no mark stays', async ({ page }) => {
    await item(page, 'deck.pdf').dragTo(page.getByTestId('group-new'));
    await expect(groups(page)).toHaveCount(1);
    expect(await names(groups(page))).toEqual(['deck.pdf']);
    await expect(page.locator('#shelves.dragging, #shelves .dragged, #shelves .lands')).toHaveCount(0);
    // Every card shows that it can be taken: a grip with the hand that grabs, where a pointer rests on things.
    await expect(item(page, 'plain.pdf').locator('.grip')).toBeVisible();
    expect(await item(page, 'plain.pdf').locator('.grip').evaluate((one) => getComputedStyle(one).cursor)).toBe('grab');
  });

  test('is made, named and filled with the keyboard alone', async ({ page }) => {
    await page.getByTestId('group-new').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.type('Handouts');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('lecture-rename')).toBeFocused();
    await expect(status(page)).toHaveText('The group is called “Handouts”.');
    await page.getByTestId('group-pick').focus();
    await page.keyboard.press('Enter');
    // The PDFs of the list with a box each, called as their cards; the first has the focus.
    const boxes = page.getByTestId('group-picker').locator('input[type="checkbox"]');
    await expect(boxes).toHaveCount(4);
    await expect(boxes.first()).toBeFocused();
    await page.keyboard.press('Space');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    const ticked = await page.getByTestId('group-picker').locator('label:has(input:checked)').evaluateAll((all) => all.map((one) => one.getAttribute('title')));
    expect(ticked).toHaveLength(2);
    await page.keyboard.press('Enter');
    expect(await names(named(page, 'Handouts'))).toEqual(ticked);
    await expect(status(page)).toContainText('2 PDFs are in “Handouts”.');
    await expect(named(page, 'Handouts').getByTestId('lecture-open')).toBeFocused();
    // Escape closes the list of another empty group and changes nothing.
    await begin(page, 'Later');
    await named(page, 'Later').getByTestId('group-pick').click();
    await page.keyboard.press('Space');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('group-picker')).toHaveCount(0);
    await expect(named(page, 'Later').getByTestId('group-pick')).toBeFocused();
    await expect(field(page)).toBeVisible();
  });

  test('takes a PDF from another group by the list to tick, which says where it is now', async ({ page }) => {
    await begin(page, 'First');
    await tick(named(page, 'First'), 'deck', 'sheet');
    await begin(page, 'Second');
    await named(page, 'Second').getByTestId('group-pick').click();
    const rows = page.getByTestId('group-picker').locator('label');
    // Those in no group stand first.
    await expect(rows.last()).toContainText('in “First”');
    await expect(rows.first()).not.toContainText('in “');
    await rows.filter({ hasText: 'sheet' }).click();
    await page.getByTestId('group-pick-add').click();
    expect(await names(named(page, 'Second'))).toEqual(['sheet.pdf']);
    expect(await names(named(page, 'First'))).toEqual(['deck.pdf']);
    // The menu of a card names every group, also one that holds nothing.
    await begin(page, 'Third');
    await item(page, 'plain.pdf').getByTestId('move').click();
    await expect(page.locator('.move-menu [role="menuitem"]')).toHaveText(['Move to “First”', 'Move to “Second”', 'Move to “Third”', 'Start a group with this PDF', 'Rename', 'Remove']);
    await page.locator('.move-menu [role="menuitem"]', { hasText: 'Move to “Third”' }).click();
    expect(await names(named(page, 'Third'))).toEqual(['plain.pdf']);
  });
});

test('a group begun by hand is called by what the names of its PDFs share, and its PDFs alike, until the reader types a name', async ({ page }) => {
  const EXAMS = ['Exam-2025-Winter.pdf', 'Exam-2026-Summer.pdf'];
  await open(page);
  await pick(page, ...EXAMS, 'plain.pdf');
  await covered(page, 3);
  await item(page, EXAMS[0]).getByTestId('move').click();
  await page.locator('[data-move="begin"]').click();
  // One PDF alone is called as itself.
  await expect(groups(page).locator('h2')).toHaveText('Exam-2025-Winter');
  await item(page, EXAMS[1]).getByTestId('move').click();
  await page.locator('.move-menu [role="menuitem"]', { hasText: /^Move to “/ }).click();
  await expect(groups(page).locator('h2')).toHaveText('Exam');
  // The year tells the exams apart: it stays, as on the cards before they were grouped.
  await expect(groups(page).locator('.label')).toHaveText(['2025 Winter', '2026 Summer']);
  // One that shares nothing with them: no name is left to share, and each is called in full.
  await item(page, 'plain.pdf').getByTestId('move').click();
  await page.locator('.move-menu [role="menuitem"]', { hasText: /^Move to “/ }).click();
  await expect(groups(page).locator('h2')).toHaveText('3 PDFs');
  await item(page, 'plain.pdf').getByTestId('move').click();
  await page.locator('[data-move="alone"]').click();
  await expect(groups(page).locator('h2')).toHaveText('Exam');
  // The same for a new group filled from the list; a typed name stays whatever comes.
  await groups(page).getByTestId('ungroup').click();
  await page.getByTestId('group-new').click();
  await page.keyboard.press('Enter');
  await tick(groups(page), 'Winter', 'Summer');
  await expect(groups(page).locator('h2')).toHaveText('Exam');
  await page.getByTestId('lecture-rename').click();
  await page.getByTestId('lecture-name').fill('Finals');
  await page.keyboard.press('Enter');
  // Said to a screen reader, not shown: the name stands in its place.
  await expect(status(page)).toHaveText('The group is called “Finals”.');
  expect(await status(page).evaluate((note) => note.getBoundingClientRect().height)).toBeLessThanOrEqual(1);
  await item(page, 'plain.pdf').getByTestId('move').click();
  await page.locator('.move-menu [role="menuitem"]', { hasText: 'Move to “Finals”' }).click();
  await expect(groups(page).locator('h2')).toHaveText('Finals');
});

test('the grip stands at the end of the line of facts, covers nothing of the first page, and the card is no higher for it', async ({ page }) => {
  await open(page);
  await pick(page, 'plain.pdf', 'deck.pdf');
  await covered(page, 2);
  const boxes = await item(page, 'deck.pdf').evaluate((one) => {
    const box = (selector: string) => one.querySelector(selector)!.getBoundingClientRect();
    const grip = one.querySelector<HTMLElement>('.grip')!;
    const height = one.getBoundingClientRect().height;
    grip.style.display = 'none';
    return { cover: box('.cover'), facts: box('.facts'), tool: box('.card-tool'), height, without: one.getBoundingClientRect().height };
  });
  expect(boxes.height).toBe(boxes.without);
  await item(page, 'deck.pdf').locator('.grip').evaluate((one: HTMLElement) => one.style.removeProperty('display'));
  const shown = (await item(page, 'deck.pdf').locator('.grip').boundingBox())!;
  // Below the picture of the page, in the line of the facts, clear of the menu button.
  expect(shown.y).toBeGreaterThanOrEqual(boxes.cover.bottom);
  expect(shown.y + shown.height / 2).toBeGreaterThan(boxes.facts.top);
  expect(shown.y + shown.height / 2).toBeLessThan(boxes.facts.bottom);
  expect(shown.y).toBeGreaterThanOrEqual(boxes.tool.bottom);
});

test.describe('on a phone 390 px wide, by touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('a group is made and filled with taps, and nothing scrolls sideways', async ({ page, browserName }) => {
    await open(page);
    await pick(page, ...LOOSE, 'Module_1.pdf');
    await covered(page, 4);
    await page.getByTestId('group-new').tap();
    await page.getByTestId('lecture-name').fill('Handouts');
    await page.getByTestId('lecture-name-save').tap();
    const made = named(page, 'Handouts');
    await made.getByTestId('group-pick').tap();
    const rows = made.getByTestId('group-picker').locator('label');
    for (const row of await rows.all()) expect(Math.round((await row.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
    await rows.filter({ hasText: 'plain' }).tap();
    await rows.filter({ hasText: 'sheet' }).tap();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    // No grip where no pointer can drag, and no note lies over the list to pick from: the name stands in its place.
    if (browserName === 'chromium') await expect(page.locator('.grip').first()).toBeHidden();
    expect(await status(page).evaluate((note) => note.getBoundingClientRect().height)).toBeLessThanOrEqual(1);
    await made.getByTestId('group-pick-add').tap();
    expect(await names(made)).toEqual(['plain.pdf', 'sheet.pdf']);
    for (const button of [page.getByTestId('group-new'), made.getByTestId('ungroup'), made.getByTestId('lecture-open')]) {
      expect(Math.round((await button.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    // Ungrouped and brought back with one tap each.
    await made.getByTestId('ungroup').tap();
    await expect(groups(page)).toHaveCount(0);
    await status(page).getByTestId('undo').tap();
    expect(await names(made)).toEqual(['plain.pdf', 'sheet.pdf']);
  });
});

test.describe('files dragged from outside', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await pick(page, 'Module_1.pdf', 'Module_2.pdf', 'plain.pdf');
    await covered(page, 3);
    await take(page);
  });

  test('go into the group they are dropped on, which is marked and named while they are over it', async ({ page }) => {
    const target = '[data-testid="lecture"] [data-testid="card"]';
    await files(page, ['dragenter', 'dragover'], ['deck.pdf', 'sheet.pdf'], target);
    await expect(page.getByTestId('veil')).toHaveText('Drop to add to “Module”');
    await expect(groups(page)).toHaveClass(/lands/);
    // Only words and the mark of the group: nothing is drawn around the page.
    expect(await page.getByTestId('veil').evaluate((veil) => { const style = getComputedStyle(veil); return [style.borderTopStyle, style.outlineStyle]; })).toEqual(['none', 'none']);
    await files(page, ['drop'], ['deck.pdf', 'sheet.pdf'], target);
    await covered(page, 5);
    expect(await names(groups(page))).toEqual(['Module_1.pdf', 'Module_2.pdf', 'deck.pdf', 'sheet.pdf']);
    await expect(status(page)).toContainText('They are in “Module”.');
    await expect(page.getByTestId('veil')).toBeHidden();
    await expect(groups(page)).not.toHaveClass(/lands/);
  });

  test('go into the list when dropped anywhere else, and the words say so', async ({ page }) => {
    await files(page, ['dragenter', 'dragover'], ['deck.pdf'], '[data-testid="lecture"] [data-testid="card"]');
    await expect(page.getByTestId('veil')).toHaveText('Drop to add to “Module”');
    // Carried on to the other PDFs: the group is no longer marked.
    await files(page, ['dragover'], ['deck.pdf'], '[data-testid="shelf"] [data-testid="card"]');
    await expect(page.getByTestId('veil')).toHaveText('Drop to add to the list');
    await expect(groups(page)).not.toHaveClass(/lands/);
    await files(page, ['drop'], ['deck.pdf'], '[data-testid="shelf"] [data-testid="card"]');
    await covered(page, 4);
    expect(await names(groups(page))).toEqual(['Module_1.pdf', 'Module_2.pdf']);
    await expect(card(page, 'deck.pdf')).toHaveCount(1);
  });

  test('fill a group that holds no PDF yet', async ({ page }) => {
    await begin(page, 'Handouts');
    await files(page, ['dragenter', 'dragover', 'drop'], ['deck.pdf'], '[data-testid="group-empty"]');
    await covered(page, 4);
    expect(await names(named(page, 'Handouts'))).toEqual(['deck.pdf']);
  });
});

test.describe('what is written down of groups', () => {
  test('a saved file brings the groups back after a reload, and holds no group without PDFs', async ({ page }) => {
    await open(page);
    await pick(page, ...OS.slice(0, 2), ...LOOSE);
    await covered(page, 5);
    await take(page);
    await begin(page, 'Handouts');
    await tick(named(page, 'Handouts'), 'sheet', 'plain');
    await begin(page, 'Nothing yet');
    const [download] = await Promise.all([page.waitForEvent('download'), save(page).click()]);
    const text = readFileSync(await download.path(), 'utf8');
    expect(text).toContain('group: Handouts');
    expect(text).not.toContain('Nothing yet');
    expect(text).not.toContain('shown:');
    // The group without PDFs is gone with the page; the others come back from the file.
    await page.reload();
    await page.getByTestId('picker').setInputFiles([...[...OS.slice(0, 2), ...LOOSE].map((name) => asFile(name, readFileSync(fixture(name)))), asFile('sections.txt', text, 'text/plain')]);
    await covered(page, 5);
    await expect(groups(page).locator('h2')).toHaveText(['Offshore Sailings', 'Handouts']);
    expect(await names(named(page, 'Offshore Sailings'))).toEqual(OS.slice(0, 2));
    expect((await names(named(page, 'Handouts'))).toSorted()).toEqual(['plain.pdf', 'sheet.pdf']);
    await expect(page.getByTestId('group-these')).toHaveCount(0);
  });

  test('a kept list comes back with its groups, and without the one that held no PDF', async ({ page }) => {
    await open(page);
    await pick(page, ...OS, ...LOOSE);
    await covered(page, 7);
    await keepOn(page);
    await take(page);
    await begin(page, 'Handouts');
    await tick(named(page, 'Handouts'), 'sheet', 'plain');
    await begin(page, 'Nothing yet');
    await kept(page);
    await page.reload();
    await openKept(page, 7);
    await expect(groups(page).locator('h2')).toHaveText(['Offshore Sailings', 'Handouts']);
    expect(await names(named(page, 'Offshore Sailings'))).toEqual(OS);
    // deck.pdf was in no group and is in none.
    expect(await names(page.getByTestId('shelf'))).toEqual(['deck.pdf']);
  });

  test('a list kept before groups were written down opens with the group its names made then', async ({ page }) => {
    await open(page);
    await pick(page, ...OS, 'plain.pdf');
    await covered(page, 5);
    await keepOn(page);
    // As it was kept then: nothing written of the list, for the group came from the names.
    await page.evaluate((name) => new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const store = request.result.transaction('set', 'readwrite').objectStore('set');
        const get = store.get('set');
        get.onsuccess = () => { store.put({ ...get.result, sections: null }, 'set').onsuccess = () => { request.result.close(); resolve(); }; };
      };
    }), DB);
    await page.reload();
    await openKept(page, 5);
    await expect(groups(page).locator('h2')).toHaveText(['Offshore Sailings']);
    expect(await names(groups(page))).toEqual(OS);
    expect(await names(page.getByTestId('shelf'))).toEqual(['plain.pdf']);
  });

  test('a file that says "shown: separately" is read without complaint: its PDFs are in no group, one press from being one', async ({ page }) => {
    const blocks = OS.map((name, at) => `file: ${name}\ngroup: Sailing\n${at === 0 ? 'shown: separately\n' : ''}`);
    const text = `sectile: 1\n\n${blocks.join('\n')}\nfile: plain.pdf\ngroup: Rest\n\nfile: deck.pdf\ngroup: Rest\n`;
    await open(page);
    await page.getByTestId('picker').setInputFiles([...[...OS, 'plain.pdf', 'deck.pdf'].map((name) => asFile(name, readFileSync(fixture(name)))), asFile('sections.txt', text, 'text/plain')]);
    await covered(page, 6);
    // The group the file does not say that of stands as the file says it.
    await expect(groups(page).locator('h2')).toHaveText(['Rest']);
    await expect(page.getByTestId('group-these')).toHaveText('Group these 4 PDFs');
    await page.getByTestId('group-these').click();
    await expect(groups(page)).toHaveCount(2);
    expect(await names(groups(page).filter({ has: card(page, OS[0]) }))).toEqual(OS);
  });
});

test.describe('"Add groups with AI"', () => {
  const HAVE = ['talk_notes.pdf', 'sections.pdf', 'contents.pdf', 'article.pdf'];
  const PAGES = [10, 32, 11, 14];
  const offer = (page: Page) => page.getByTestId('ask-open');
  const answer = (groups: string[], more = '') => `Here it is.\n\n\`\`\`\nsectile: 1\n\n${HAVE.map((name, at) => `file: ${name}\npages: ${PAGES[at]}\n${groups[at] === '-' ? '' : `title: Part ${at + 1}\n`}group: ${groups[at]}\n${at === 2 ? more : ''}`).join('\n')}\`\`\`\n`;
  /** How many headings the PDF shown has. */
  const headings = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model?.headings.length ?? 0);

  test.beforeEach(async ({ page }) => {
    await open(page);
    await pick(page, ...HAVE);
    await covered(page, 4);
    await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { (window as unknown as { copied: string }).copied = text; }; });
  });

  test('stands where every PDF has its table of contents and none is in a group, and leads from the button to the group', async ({ page }) => {
    await card(page, 'contents.pdf').click();
    await expect.poll(() => headings(page)).toBeGreaterThan(0);
    const before = await headings(page);
    await page.getByTestId('all-pdfs').click();
    // Quiet, in the place of the offer, with no line that says what is missing: nothing is.
    await expect(offer(page)).toHaveText('Add groups with AI');
    await expect(offer(page)).toHaveClass(/quiet/);
    await expect(page.locator('#gain p')).toBeHidden();
    await offer(page).click();
    const dialog = page.getByTestId('ask-dialog');
    await expect(dialog.locator('h2')).toHaveText('Add groups with an assistant');
    // Said plainly what the assistant gets: no PDF.
    await expect(dialog.locator('#ask-lead')).toHaveText(/The assistant gets the file names, the page counts and the first words of each PDF, not the PDFs\.$/);
    await expect(dialog.getByTestId('step-attach')).toHaveText(/^Do not attach the 4 PDFs: the prompt holds what the assistant needs\./);
    await dialog.getByTestId('prompt-copy').click();
    const prompt = await page.evaluate(() => (window as unknown as { copied: string }).copied);
    // It names every PDF, asks for names and groups, and for nothing of sections.
    for (const [at, name] of HAVE.entries()) expect(prompt).toContain(`file: ${name}\npages: ${PAGES[at]}\ntitle: …\ngroup: …`);
    expect(prompt).toContain('no chapters, no sections, no page numbers');
    expect(prompt).not.toContain('Attach');
    await page.getByTestId('ask-close').click();
    await expect(offer(page)).toHaveText('Paste the answer');
    await offer(page).click();
    // The answer groups two and, unasked, writes sections for a third: those are not taken.
    await page.getByTestId('sections-text').fill(answer(['Harbour course', 'Harbour course', '-', '-'], '1 Made up\n  1 Not asked for\n'));
    await expect(page.getByTestId('answer-found')).toContainText('1 group, titles for 2 PDFs');
    await expect(page.getByTestId('sections-show')).toHaveText('Use this group');
    await page.getByTestId('sections-show').click();
    await expect(status(page)).toContainText('Added titles for 2 PDFs, 1 group.');
    await expect(named(page, 'Harbour course')).toHaveCount(1);
    expect(await names(named(page, 'Harbour course'))).toEqual(['talk_notes.pdf', 'sections.pdf']);
    // A group exists: nothing is offered any more.
    await expect(page.locator('#gain')).toBeHidden();
    await card(page, 'contents.pdf').click();
    await expect.poll(() => headings(page)).toBe(before);
    await page.getByTestId('all-pdfs').click();
    // Ungrouped, the offer stands there again.
    await named(page, 'Harbour course').getByTestId('ungroup').click();
    await expect(offer(page)).toHaveText('Add groups with AI');
  });

  test('goes when an answer says that each PDF stands alone, until PDFs are added', async ({ page }) => {
    await offer(page).click();
    await page.getByTestId('sections-text').fill(answer(['-', '-', '-', '-']));
    await expect(page.getByTestId('answer-found')).toContainText('No group: each PDF stands alone');
    await page.getByTestId('sections-show').click();
    await expect(status(page)).toContainText('No group added: the answer says that each PDF stands alone.');
    await expect(groups(page)).toHaveCount(0);
    await expect(page.locator('#gain')).toBeHidden();
    // "Undo" brings the question back, "Redo" takes it away again.
    await status(page).getByTestId('undo').click();
    await expect(offer(page)).toHaveText('Add groups with AI');
    await status(page).getByTestId('redo').click();
    await expect(page.locator('#gain')).toBeHidden();
    await pick(page, 'handout.pdf');
    await covered(page, 5);
    await expect(offer(page)).toHaveText('Add groups with AI');
    // One without a table of contents comes: both are asked for.
    await pick(page, 'pptx.pdf');
    await covered(page, 6);
    await expect(offer(page)).toHaveText('Add groups and sections with AI');
    await expect(page.locator('#gain p')).toBeVisible();
  });
});

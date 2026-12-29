/* Tags the reader adds while editing: by pointer, keyboard and touch, kept in the sections file, with the one "Undo". */
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { asFile, card, covered, group, open, pick, test } from './web-helpers.js';
import { done, line, undo } from './edit-helpers.js';

const save = (page: Page) => page.getByTestId('save-all');
/** The viewer shown: the page may keep others beside it, hidden, with the same controls. */
const shown = (page: Page) => page.locator('sectile-viewer:not([hidden])');
const thumbs = (page: Page) => shown(page).locator('.thumb');
const field = (page: Page) => shown(page).getByTestId('tag-field');
const typed = (page: Page) => shown(page).getByTestId('tag-typed');
const pickOf = (page: Page, key: string) => shown(page).locator(`.tag-offer[data-tag="${key}"] [data-testid="tag-pick"]`);
const chips = (page: Page) => shown(page).getByTestId('tag-chip');

/** The tags of every page, as the viewer's model has them. */
const tagsOfPages = (page: Page) => page.evaluate(() =>
  (document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model?.frames ?? []).map((frame) => frame.tags.join(' ')));

/** Opens the tag panel and begins tagging from its foot. */
async function startTagging(page: Page): Promise<void> {
  await shown(page).getByTestId('tags-toggle').click();
  await shown(page).getByTestId('tags-hand').click();
  await expect(field(page)).toBeVisible();
}

/** Presses a page low down: the field lies over the upper part of the pages under it, further down in wider fonts. */
async function pressLow(page: Page, at: number, modifier?: 'ControlOrMeta' | 'Shift'): Promise<void> {
  const { width, height } = (await thumbs(page).nth(at).boundingBox())!;
  await thumbs(page).nth(at).click({ position: { x: width / 2, y: height - 20 }, modifiers: modifier ? [modifier] : [] });
}

async function saved(page: Page): Promise<string> {
  const [download] = await Promise.all([page.waitForEvent('download'), save(page).click()]);
  return readFileSync(await download.path(), 'utf8');
}

test.beforeEach(async ({ page }) => {
  await open(page);
  await pick(page, 'plain.pdf');
  await covered(page, 1);
  await card(page, 'plain.pdf').click();
  await expect(thumbs(page)).toHaveCount(5);
});

test('a PDF without tags offers "Add tags", by hand, behind the tag button; pages selected get a tag, and the line says so with the one "Undo"', async ({ page }) => {
  await shown(page).getByTestId('tags-toggle').click();
  await expect(shown(page).getByTestId('tags-none')).toHaveText('No tags yet.');
  await expect(shown(page).getByTestId('tags-add')).toContainText('Add tags');
  await shown(page).getByTestId('tags-hand').click();
  await expect(shown(page).getByTestId('edit')).toContainText('Editing');
  await expect(typed(page)).toBeFocused();
  await expect(shown(page).getByTestId('tag-for')).toHaveText(/^\s*Select pages to tag them\.\s*Ctrl\+click or Space adds a page, Shift\+click a range\.\s*$/);
  await expect(shown(page).getByTestId('tag-pick')).toHaveCount(0);
  // A name without pages says what is missing and makes nothing.
  await typed(page).fill('Example');
  await page.keyboard.press('Enter');
  await expect(shown(page).getByTestId('tag-problem')).toHaveText('Select pages first.');
  await expect(undo(page)).toHaveAttribute('aria-disabled', 'true');
  // The tag panel gave way to the field.
  await expect(shown(page).getByTestId('tag-panel')).toHaveCount(0);
  await thumbs(page).nth(0).click();
  await pressLow(page, 2, 'ControlOrMeta');
  await expect(shown(page).getByTestId('tag-problem')).toHaveCount(0);
  await expect(shown(page).getByTestId('tag-for')).toContainText('2 pages selected');
  await page.evaluate(() => {
    document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.addEventListener('sectionsedit', (event) => { (window as unknown as { __told: unknown[] }).__told = [...((window as unknown as { __told?: unknown[] }).__told ?? []), (event as CustomEvent).detail]; });
  });
  await shown(page).getByTestId('tag-add').click();
  await expect(line(page)).toHaveText('Tagged 2 pages “Example”.');
  // The page is told: the tags as a list, and as lines of the sections file.
  expect(await page.evaluate(() => (window as unknown as { __told: unknown[] }).__told)).toEqual([{
    change: 'tags', name: 'plain.pdf', pages: 5, title: null, outline: null, tags: [{ name: 'Example', pages: [0, 2] }],
    text: 'sectile: 1\n\nfile: plain.pdf\npages: 5\ntag Example: 1, 3\n', undoable: 1,
  }]);
  await expect(page.locator('sectile-viewer:not([hidden])').getByRole('button', { name: 'Undo' })).toHaveCount(1);
  await expect.poll(() => tagsOfPages(page)).toEqual(['example', '', 'example', '', '']);
  await expect(pickOf(page, 'example')).toHaveAttribute('aria-checked', 'true');
  // The tag panel and the field never lie on each other: opening one closes the other.
  await shown(page).getByTestId('tags-toggle').click();
  await expect(shown(page).getByTestId('tag-panel')).toBeVisible();
  await expect(field(page)).toHaveCount(0);
  await shown(page).getByTestId('tags-toggle').click();
  await shown(page).getByTestId('edit-tag').click();
  // While editing every card shows the edge of its tags.
  await expect(page.locator('sectile-viewer:not([hidden]) [data-testid="pin-edge"]')).toHaveCount(2);
  await page.screenshot({ path: 'test-results/look-field.png' });
  await undo(page).click();
  await expect(line(page)).toHaveText('Undone: 2 pages are no longer tagged “Example”.');
  await expect.poll(() => tagsOfPages(page)).toEqual(['', '', '', '', '']);
});

test('by keyboard: T opens the field, Enter takes the first tag in use and never makes "ex" beside "Exercise", the arrows reach a new name, Escape closes', async ({ page }) => {
  await startTagging(page);
  await page.keyboard.press('Escape');
  await expect(field(page)).toHaveCount(0);
  await expect(shown(page).getByTestId('edit-tag')).toBeFocused();
  await thumbs(page).nth(0).click();
  await page.keyboard.press('t');
  await expect(typed(page)).toBeFocused();
  await page.keyboard.type('Exercise');
  await page.keyboard.press('Enter');
  await expect(line(page)).toHaveText('Tagged 1 page “Exercise”.');
  // The field stays for the next pages, empty again.
  await expect(typed(page)).toBeFocused();
  await expect(typed(page)).toHaveValue('');
  await thumbs(page).nth(1).click();
  await page.keyboard.press('t');
  await page.keyboard.type('ex');
  await expect(shown(page).locator('.tag-offer')).toHaveText([/^\s*Exercise/, /^\s*Add “ex”\s*$/]);
  await expect(shown(page).locator('.tag-offer.active')).toContainText('Exercise');
  await page.keyboard.press('Enter');
  await expect.poll(() => tagsOfPages(page)).toEqual(['exercise', 'exercise', '', '', '']);
  // The same name in other capitals is the same tag: no second one is offered.
  await page.keyboard.type('EXERCISE');
  await expect(shown(page).getByTestId('tag-add')).toHaveCount(0);
  await typed(page).fill('ex');
  await page.keyboard.press('ArrowDown');
  await expect(shown(page).locator('.tag-offer.active')).toContainText('Add “ex”');
  await page.keyboard.press('Enter');
  await expect.poll(() => tagsOfPages(page)).toEqual(['exercise', 'exercise ex', '', '', '']);
  // Space presses the box of the entry the arrows are on, while no name is typed.
  await pressLow(page, 2);
  await typed(page).focus();
  await page.keyboard.press('ArrowDown');
  await expect(shown(page).locator('.tag-offer.active')).toContainText('ex');
  await page.keyboard.press('Space');
  await expect.poll(() => tagsOfPages(page)).toEqual(['exercise', 'exercise ex', 'ex', '', '']);
  await undo(page).click();
  await page.keyboard.press('t');
  await page.keyboard.press('Escape');
  await expect(field(page)).toHaveCount(0);
  // Ctrl+Z takes back, one step at a time, and so does "Undo" after it.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(line(page)).toHaveText('Undone: 1 page is no longer tagged “ex”.');
  await undo(page).click();
  await undo(page).click();
  await expect.poll(() => tagsOfPages(page)).toEqual(['', '', '', '', '']);
  await expect(undo(page)).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  await expect(done(page)).toHaveCount(0);
});

test('the box of a tag says all, some or none of the selected; a press puts it on all, the next takes it off; a tag is renamed and removed from all pages', async ({ page }) => {
  await startTagging(page);
  await thumbs(page).nth(0).click();
  await typed(page).fill('Example');
  await page.keyboard.press('Enter');
  await thumbs(page).nth(1).click({ modifiers: ['ControlOrMeta'] });
  await expect(pickOf(page, 'example')).toHaveAttribute('aria-checked', 'mixed');
  await expect(pickOf(page, 'example')).toHaveAccessibleName('Example: on some selected');
  await pickOf(page, 'example').click();
  await expect(pickOf(page, 'example')).toHaveAttribute('aria-checked', 'true');
  await expect(line(page)).toHaveText('Tagged 1 page “Example”.');
  await pickOf(page, 'example').click();
  await expect(pickOf(page, 'example')).toHaveCount(0);
  await expect(line(page)).toHaveText('Took “Example” off 2 pages.');
  // A tag without a page is gone; "Undo" brings it back.
  await expect.poll(() => tagsOfPages(page)).toEqual(['', '', '', '', '']);
  await undo(page).click();
  await expect.poll(() => tagsOfPages(page)).toEqual(['example', 'example', '', '', '']);
  await page.keyboard.press('t');
  await shown(page).getByTestId('tag-more').click();
  await shown(page).getByTestId('tag-rename').click();
  await expect(shown(page).getByTestId('tag-name')).toBeFocused();
  await shown(page).getByTestId('tag-name').fill('Worked example');
  await page.keyboard.press('Enter');
  await expect(line(page)).toHaveText('“Example” is called “Worked example”.');
  await expect.poll(() => tagsOfPages(page)).toEqual(['worked-example', 'worked-example', '', '', '']);
  await shown(page).getByTestId('tag-more').click();
  await shown(page).getByTestId('tag-remove').click();
  await expect(line(page)).toHaveText('“Worked example” is removed from 2 pages.');
  await expect.poll(() => tagsOfPages(page)).toEqual(['', '', '', '', '']);
  await undo(page).click();
  await undo(page).click();
  await expect.poll(() => tagsOfPages(page)).toEqual(['example', 'example', '', '', '']);
});

test('the "…" of a tag is a menu: the focus goes to its first item, the arrows move, Escape closes with the focus on "…"', async ({ page }) => {
  await startTagging(page);
  await thumbs(page).nth(0).click();
  await typed(page).fill('Example');
  await page.keyboard.press('Enter');
  const more = shown(page).getByTestId('tag-more');
  await expect(more).toHaveAttribute('aria-haspopup', 'menu');
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  const menu = shown(page).getByRole('menu', { name: '“Example”' });
  await expect(menu.getByRole('menuitem')).toHaveText(['Rename', 'Remove from all pages']);
  await expect(shown(page).getByTestId('tag-rename')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(shown(page).getByTestId('tag-remove')).toBeFocused();
  // The arrows go round; Home and End reach the ends.
  await page.keyboard.press('ArrowDown');
  await expect(shown(page).getByTestId('tag-rename')).toBeFocused();
  await page.keyboard.press('End');
  await expect(shown(page).getByTestId('tag-remove')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(shown(page).getByTestId('tag-rename')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(shown(page).getByTestId('tag-remove')).toBeFocused();
  // Escape closes the menu only: editing goes on, and nothing was removed.
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(more).toBeFocused();
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(field(page)).toBeVisible();
  await expect.poll(() => tagsOfPages(page)).toEqual(['example', '', '', '', '']);
  // An item is pressed with Enter.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(shown(page).getByTestId('tag-name')).toBeFocused();
});

test('a search for a tag follows its new name and ends with the tag: the grid is not left empty', async ({ page }) => {
  await startTagging(page);
  await thumbs(page).nth(0).click();
  await typed(page).fill('Example');
  await page.keyboard.press('Enter');
  const search = shown(page).getByTestId('search');
  await search.fill('#example');
  await expect(thumbs(page)).toHaveCount(1);
  await shown(page).getByTestId('tag-more').click();
  await shown(page).getByTestId('tag-rename').click();
  await shown(page).getByTestId('tag-name').fill('Proof');
  await page.keyboard.press('Enter');
  await expect(search).toHaveValue('#proof');
  await expect(thumbs(page)).toHaveCount(1);
  await shown(page).getByTestId('tag-more').click();
  await shown(page).getByTestId('tag-remove').click();
  await expect(search).toHaveValue('');
  await expect(thumbs(page)).toHaveCount(5);
});

test('tags are work that "Save" keeps as lines of the sections file, and the file added again brings them back; the PDF keeps its own headings', async ({ page }) => {
  await expect(save(page)).toHaveAttribute('data-state', 'none');
  await startTagging(page);
  await thumbs(page).nth(0).click();
  await pressLow(page, 2, 'Shift');
  await typed(page).fill('Worked example');
  await page.keyboard.press('Enter');
  await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
  await done(page).click();
  // After "Done" the tags are there for reading: chips, search, and "Add tags" stands below them, quieter.
  await shown(page).getByTestId('tags-toggle').click();
  await expect(chips(page)).toHaveText([/Worked example\s*3/]);
  await expect(shown(page).getByTestId('tags-add')).toHaveClass(/calm/);
  await shown(page).getByTestId('search').fill('#worked-example');
  await expect(thumbs(page)).toHaveCount(3);
  await shown(page).getByTestId('search').fill('');
  // "All PDFs" acts at once beside the open tag panel.
  await expect(shown(page).getByTestId('tag-panel')).toBeVisible();
  await page.getByTestId('all-pdfs').click();
  const text = await saved(page);
  expect(text).toBe('sectile: 1\n\nfile: plain.pdf\npages: 5\ntag Worked example: 1-3\n');
  // A fresh page with the PDF and the file: the tags are back, and no sections are claimed.
  await open(page);
  await page.getByTestId('picker').setInputFiles([
    asFile('plain.pdf', readFileSync(new URL('../fixtures/out/plain.pdf', import.meta.url))), asFile('sectile.sections.txt', text, 'text/plain'),
  ]);
  await covered(page, 1);
  await expect(page.getByTestId('status')).toContainText('Tags for 1 PDF added.');
  await expect(page.getByTestId('status')).not.toContainText('Sections');
  await card(page, 'plain.pdf').click();
  await expect.poll(() => tagsOfPages(page)).toEqual(['worked-example', 'worked-example', 'worked-example', '', '']);
  expect(await page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.model!.headings.length)).toBe(0);
});

test('"With AI" in the line asks for sections; "Sections | Tags" in either dialog leads to the other', async ({ page }) => {
  const sections = shown(page).getByTestId('structure');
  const tags = shown(page).getByTestId('tag-ask');
  await shown(page).getByTestId('edit-tool').click();
  await shown(page).getByTestId('edit-ask').click();
  await shown(page).getByTestId('edit-ai-sections').click();
  await expect(sections).toHaveJSProperty('open', true);
  // Each dialog is called by what it is for, as the button that opened it; the switch leads to the other.
  await expect(sections.getByRole('heading')).toHaveText('Add sections with an assistant');
  await expect(sections.getByTestId('ask-sections')).toHaveAttribute('aria-pressed', 'true');
  await expect(sections.getByTestId('ask-tags')).toHaveAttribute('aria-pressed', 'false');
  await sections.getByTestId('ask-tags').click();
  await expect(tags).toBeVisible();
  await expect(sections).toHaveJSProperty('open', false);
  await expect(tags.getByRole('heading')).toHaveText('Add tags with an assistant');
  await expect(tags.getByTestId('ask-tags')).toHaveAttribute('aria-pressed', 'true');
  await expect(tags.getByTestId('ask-sections')).toHaveAttribute('aria-pressed', 'false');
  await tags.getByTestId('ask-sections').click();
  await expect(tags).toHaveCount(0);
  await expect(sections).toHaveJSProperty('open', true);
  // Back at the tags, the cross closes the dialog and editing goes on.
  await sections.getByTestId('ask-tags').click();
  await tags.getByTestId('tag-ask-close').click();
  await expect(tags).toHaveCount(0);
  await expect(sections).toHaveJSProperty('open', false);
  await expect(done(page)).toBeVisible();
});

test('pages selected while the tag field was used are selected no longer after "Done"; a selection made without it stays', async ({ page }) => {
  const selection = () => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.selection);
  await startTagging(page);
  await thumbs(page).nth(0).click();
  await pressLow(page, 2, 'ControlOrMeta');
  await typed(page).fill('Example');
  await page.keyboard.press('Enter');
  expect(await selection()).toBe('1, 3');
  await done(page).click();
  await expect.poll(selection).toBe('');
  await expect.poll(() => tagsOfPages(page)).toEqual(['example', '', 'example', '', '']);
  // Editing without the tag field: what is selected is the reader's own selection.
  await shown(page).getByTestId('edit-tool').click();
  await thumbs(page).nth(1).click();
  expect(await selection()).toBe('2');
  await done(page).click();
  await expect(done(page)).toHaveCount(0);
  expect(await selection()).toBe('2');
});

const ANSWER = '```\nsectile: 1\nfile: plain.pdf\npages: 5\ntag Example: 1, 3\ntag Exercise: 2-3\n```\n';

test.describe('asking an assistant', () => {
  test.beforeEach(async ({ page }) => {
    await startTagging(page);
    await thumbs(page).nth(1).click();
    await typed(page).fill('Example');
    await page.keyboard.press('Enter');
    // The tag field holds no way to the assistant: "With AI" in the line asks, and the field gives way to its menu.
    await expect(shown(page).getByTestId('edit-ask')).toHaveText('With AI');
    await shown(page).getByTestId('edit-ask').click();
    await expect(field(page)).toHaveCount(0);
    await shown(page).getByTestId('edit-ai-tags').click();
    await expect(shown(page).getByTestId('tag-ask')).toBeVisible();
    await expect(shown(page).getByTestId('tag-ask').getByRole('heading')).toHaveText('Add tags with an assistant');
  });

  test('the dialog says what happens and what is sent, in the sentences of the sections dialog, and that an answer may miss pages', async ({ page }) => {
    const dialog = shown(page).getByTestId('tag-ask');
    await expect(shown(page).getByTestId('tag-wanted')).toBeFocused();
    await expect(dialog).toContainText('An AI assistant writes them. The PDF is not changed. An answer adds tags and takes none away.');
    // What is wanted and what the assistant gets stand in the first step, where the prompt is made of them.
    await expect(shown(page).getByTestId('tag-step-1').getByTestId('tag-wanted')).toBeVisible();
    await expect(shown(page).getByTestId('tag-step-1').getByTestId('tag-carry-none')).toBeChecked();
    await expect(shown(page).getByTestId('tag-step-2')).toContainText('Paste it into an AI chat assistant you use');
    await expect(shown(page).getByTestId('tag-step-attach')).toHaveText('Attach the PDF there too. It is sent to the assistant and may leave your device.');
    await expect(shown(page).getByTestId('tag-may-miss')).toHaveText('An answer may miss pages. Add them by hand.');
    await expect(dialog).not.toContainText(/no service|does not leave/);
    // Without names the assistant proposes; with names it keeps to them. Tags in use are named either way.
    await expect(shown(page).getByTestId('tag-prompt')).toHaveValue(/Propose the tags yourself: 2 to 6/);
    await expect(shown(page).getByTestId('tag-prompt')).toHaveValue(/has these tags already: "Example"/);
    await shown(page).getByTestId('tag-wanted').fill('Definition, Exercise');
    await expect(shown(page).getByTestId('tag-prompt')).toHaveValue(/Use these tags and no others: "Definition", "Exercise"\./);
    await expect(shown(page).getByTestId('tag-prompt')).not.toHaveValue(/Propose the tags yourself/);
    // The first words of the pages go into the prompt on request, and the step says that they are sent.
    await expect(shown(page).getByTestId('tag-carry-text')).toBeEnabled();
    await shown(page).getByTestId('tag-carry-text').check();
    await expect(shown(page).getByTestId('tag-prompt')).toHaveValue(/\n1 Plain page 1\n2 Plain page 2\n/);
    await expect(shown(page).getByTestId('tag-step-attach')).toHaveText('Do not attach the PDF: the prompt holds what the assistant needs. That text is sent to the assistant and may leave your device.');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(shown(page).getByTestId('edit-ask')).toBeFocused();
  });

  test('a pasted answer stays when the dialog closes by Escape or a press beside it, until its tags are added', async ({ page }) => {
    const dialog = shown(page).getByTestId('tag-ask');
    const box = shown(page).getByTestId('tag-answer');
    const again = async () => {
      await shown(page).getByTestId('edit-ask').click();
      await shown(page).getByTestId('edit-ai-tags').click();
    };
    await box.fill(ANSWER);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await again();
    await expect(box).toHaveValue(ANSWER);
    // A press beside the dialog, on its backdrop.
    await page.mouse.click(5, 5);
    await expect(dialog).toHaveCount(0);
    await again();
    await expect(box).toHaveValue(ANSWER);
    await shown(page).getByTestId('tag-answer-add').click();
    await expect(line(page)).toHaveText('2 tags on 3 pages added.');
    // Added, it is not offered a second time.
    await again();
    await expect(box).toHaveValue('');
  });

  test('the prompt is copied; an answer is checked at once and adds its tags as one step, which takes nothing away', async ({ page, context, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    else await page.evaluate(() => { navigator.clipboard.writeText = async () => {}; });
    await shown(page).getByTestId('tag-prompt-copy').click();
    await expect(shown(page).getByTestId('tag-prompt-copy')).toHaveText('Copied');
    if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('plain.pdf: 5 pages');
    // What does not fit is said, and nothing of it can be added.
    await shown(page).getByTestId('tag-answer').fill('sectile: 1\nfile: plain.pdf\npages: 5\ntag Example: 9\n');
    await expect(shown(page).getByTestId('tag-answer-problems')).toContainText('9');
    await expect(shown(page).getByTestId('tag-answer-add')).toHaveCount(0);
    // Header lines alone are an answer too: no tags.
    await shown(page).getByTestId('tag-answer').fill('sectile: 1\nfile: plain.pdf\npages: 5\n');
    await expect(shown(page).getByTestId('tag-answer-fits')).toHaveText('The answer gives no tags: the assistant found no kind of page that comes back.');
    await expect(shown(page).getByTestId('tag-answer-add')).toHaveCount(0);
    await shown(page).getByTestId('tag-answer').fill(ANSWER);
    await expect(shown(page).getByTestId('tag-answer-fits')).toHaveText('2 tags on 3 pages: Example 2, Exercise 2');
    // As in the dialog for sections: what the answer gives and the button that takes it are one box.
    await expect(shown(page).locator('.tag-found').getByTestId('tag-answer-add')).toHaveText('Use these tags');
    await shown(page).getByTestId('tag-answer-add').click();
    await expect(shown(page).getByTestId('tag-ask')).toHaveCount(0);
    await expect(line(page)).toHaveText('2 tags on 3 pages added.');
    // The page tagged by hand keeps its tag.
    await expect.poll(() => tagsOfPages(page)).toEqual(['example', 'example exercise', 'example exercise', '', '']);
    await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
    await undo(page).click();
    await expect(line(page)).toHaveText('Undone: The 2 tags of the answer are gone again.');
    await expect.poll(() => tagsOfPages(page)).toEqual(['', 'example', '', '', '']);
  });
});

test.describe('a PDF with tags of its own', () => {
  test.beforeEach(async ({ page }) => {
    await page.getByTestId('all-pdfs').click();
    await pick(page, 'tags.pdf');
    await covered(page, 2);
    await card(page, 'tags.pdf').click();
    await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model?.tags.length)).toBe(5);
  });

  test('its tags are held: the reader adds pages to them and takes only those off again; a tag of the PDF keeps its name', async ({ page }) => {
    const carrying = (key: string) => page.evaluate((tag) => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.model!.frames.filter((frame) => frame.tags.includes(tag)).map((frame) => frame.index), key);
    const own = await carrying('grapnel');
    await shown(page).getByTestId('tags-toggle').click();
    await expect(shown(page).getByTestId('tags-add')).toHaveClass(/calm/);
    await shown(page).getByTestId('tags-hand').click();
    // Nothing of the PDF's own tags can be renamed or removed.
    await expect(shown(page).getByTestId('tag-more')).toHaveCount(0);
    // A page that has the tag from the PDF keeps it.
    await page.evaluate((at) => {
      const viewer = document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!;
      viewer.selection = viewer.model!.frames[at].name;
    }, own[0]);
    await expect(shown(page).getByTestId('tag-for')).toContainText('1 page selected');
    await expect(pickOf(page, 'grapnel')).toHaveAttribute('aria-checked', 'true');
    await expect(pickOf(page, 'grapnel')).toHaveAccessibleName(/from the PDF$/);
    await expect(pickOf(page, 'grapnel')).toHaveAttribute('aria-disabled', 'true');
    await pickOf(page, 'grapnel').click({ force: true });
    await expect(shown(page).getByTestId('tag-problem')).toContainText('comes from the PDF and stays on this');
    await expect(undo(page)).toHaveAttribute('aria-disabled', 'true');
    // Another page gets it under the PDF's name, whatever the capitals typed, and loses it again.
    await page.keyboard.press('Escape');
    await thumbs(page).nth(0).click();
    await page.keyboard.press('t');
    await typed(page).fill('GRAPNEL');
    await expect(shown(page).getByTestId('tag-add')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect.poll(() => carrying('grapnel')).toEqual([0, ...own]);
    await expect(shown(page).locator('.tag-offer[data-tag="grapnel"]')).toContainText('from the PDF and added');
    await expect(shown(page).locator('.tag-offer[data-tag="grapnel"] [data-testid="tag-more"]')).toHaveCount(1);
    await shown(page).locator('.tag-offer[data-tag="grapnel"] [data-testid="tag-more"]').click();
    await expect(shown(page).getByTestId('tag-rename')).toBeDisabled();
    await shown(page).getByTestId('tag-remove').click();
    await expect(line(page)).toContainText('Where the PDF brings it, it stays.');
    await expect.poll(() => carrying('grapnel')).toEqual(own);
  });
});

test.describe('a joined overview', () => {
  const OS = ['Offshore-Sailings-1-Networks.pdf', 'Offshore-Sailings-2-Storage.pdf'];

  test('one tag on pages of two PDFs is one step and one "Undo"; the file saved has a line for each PDF', async ({ page }) => {
    await page.getByTestId('all-pdfs').click();
    await pick(page, ...OS);
    await covered(page, 3);
    // The group taken is work of its own: saved first, so that only the tags count below.
    await group(page);
    await saved(page);
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model?.sources.length)).toBe(2);
    const first = await page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.model!.frames.findIndex((frame) => frame.source === 1));
    await thumbs(page).nth(0).click();
    await pressLow(page, first, 'ControlOrMeta');
    await shown(page).getByTestId('tags-toggle').click();
    await shown(page).getByTestId('tags-hand').click();
    await typed(page).fill('Overview');
    await page.keyboard.press('Enter');
    const tagged = () => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.model!.frames.filter((frame) => frame.tags.includes('overview')).map((frame) => frame.source));
    await expect.poll(tagged).toEqual([0, 1]);
    await undo(page).click();
    await expect.poll(tagged).toEqual([]);
    await expect(undo(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(save(page)).toHaveAttribute('data-state', 'saved');
    await page.keyboard.press('t');
    await typed(page).fill('Overview');
    await page.keyboard.press('Enter');
    await expect.poll(tagged).toEqual([0, 1]);
    await done(page).click();
    await page.getByTestId('all-pdfs').click();
    const text = await saved(page);
    expect(text.match(/^tag Overview: 1$/gm)).toHaveLength(2);
  });
});

test.describe('on touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 780 } });

  test('while editing a tap selects a page; after "Done" a tap enlarges it again; the field fits 390 px', async ({ page }) => {
    await shown(page).getByTestId('tags-toggle').tap();
    await shown(page).getByTestId('tags-hand').tap();
    await shown(page).getByTestId('edit-tag').tap();
    // The button for the assistant keeps its name, and the buttons of the line keep one row.
    await expect(shown(page).getByTestId('edit-ask')).toHaveText('With AI');
    const tops = await Promise.all(['edit-tag', 'edit-ask', 'edit-undo', 'edit-done'].map(async (id) => (await shown(page).getByTestId(id).boundingBox())!.y));
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(12);
    await thumbs(page).nth(0).tap();
    await thumbs(page).nth(1).tap();
    await expect(page.locator('sectile-lightbox dialog')).toBeHidden();
    await shown(page).getByTestId('edit-tag').tap();
    await expect(shown(page).getByTestId('tag-for')).toContainText('2 pages selected');
    await typed(page).fill('Example');
    await shown(page).getByTestId('tag-add').tap();
    await expect.poll(() => tagsOfPages(page)).toEqual(['example', 'example', '', '', '']);
    await expect(field(page)).toBeInViewport({ ratio: 1 });
    await expect(shown(page).getByTestId('tag-for')).toContainText('Tap a page to select it');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // The pages stay selected for a second tag; "Clear" begins with others.
    await shown(page).getByTestId('tag-clear').tap();
    await expect(shown(page).getByTestId('tag-for')).toContainText('Select pages to tag them.');
    await expect(shown(page).getByTestId('tag-for')).toContainText('To enlarge a page, press “Done” first.');
    await shown(page).getByTestId('edit-tag').tap();
    await thumbs(page).nth(0).tap();
    await thumbs(page).nth(1).tap();
    // A second tap takes a page out of the selection.
    await thumbs(page).nth(1).tap();
    await shown(page).getByTestId('edit-tag').tap();
    await expect(shown(page).getByTestId('tag-for')).toContainText('1 page selected');
    await shown(page).getByTestId('edit-tag').tap();
    await done(page).tap();
    await thumbs(page).nth(0).tap();
    await expect(page.locator('sectile-lightbox dialog')).toBeVisible();
  });
});

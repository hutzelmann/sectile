/* Sections through an AI assistant on the web page: the same steps in the list, in a lecture and in one PDF. */
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { asFile, card, covered, fixture, group, open, pick, test, viewer, withAI } from './web-helpers.js';

const block = (name: string, pages: number) => `file: ${name}\npages: ${pages}\n1 Start\n  1 First\n  2 Second\n3 End\n  3 Third\n`;
const answer = (...blocks: string[]) => `Here are the sections.\n\n\`\`\`\nsectile: 1\n${blocks.join('\n')}\`\`\`\n`;

const dialog = (page: Page) => page.getByTestId('ask-dialog');
const box = (page: Page) => page.getByTestId('sections-text');
/** The prompt the dialog holds. */
const prompt = (page: Page) => page.evaluate(() => document.querySelector('sectile-ask')!.prompt);
const sections = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model?.headings.filter((heading) => heading.children.length > 0 || heading.rank > 0).length ?? -1);

/** Presses Tab until the element has the focus. */
async function tabTo(page: Page, testId: string): Promise<void> {
  for (let i = 0; i < 40; i++) {
    if (await page.getByTestId(testId).evaluate((element) => element.matches(':focus')).catch(() => false)) return;
    await page.keyboard.press('Tab');
  }
  await expect(page.getByTestId(testId)).toBeFocused();
}

test('gives a PDF with a decomposed name the sections an answer writes composed', async ({ page }) => {
  // As macOS writes names (u and a combining mark), and as an assistant writes them.
  const onDisk = 'Ku\u0308stenkunde.pdf';
  const written = 'K\u00FCstenkunde.pdf';
  await open(page);
  await page.getByTestId('picker').setInputFiles([
    asFile(onDisk, readFileSync(fixture('plain.pdf'))),
    asFile('untitled-deck.pdf', readFileSync(fixture('untitled-deck.pdf'))),
  ]);
  await covered(page, 2);
  await page.getByTestId('ask-open').click();
  await box(page).fill(answer(block(written, 5), block('untitled-deck.pdf', 36)));
  await expect(page.getByTestId('answer-found')).toContainText('4 chapters for all 2 PDFs');
  await expect(page.getByTestId('sections-problems')).toHaveCount(0);
  await page.getByTestId('sections-show').click();
  await expect(page.getByTestId('status')).toContainText('Added sections for 2 PDFs, 1 group.');
  // Both have them: no card shows what every card would show; its name says it.
  await expect(page.getByTestId('card-sections')).toHaveCount(0);
  await expect(card(page, onDisk)).toHaveAccessibleName(/sections added/);
});

test.describe('in the list', () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page);
    await pick(page, 'plain.pdf', 'untitled-deck.pdf', 'talk_notes.pdf');
    await covered(page, 3);
  });

  test('is the one way in: no button of the old way in the header', async ({ page }) => {
    await expect(page.getByTestId('sections-prompt')).toHaveCount(0);
    await expect(page.locator('header button')).toHaveCount(0);
    // One bar on the heading's line holds what is done with all PDFs, and nothing of it stands elsewhere.
    await expect(page.locator('#list button:visible').filter({ hasText: /^(Remove all|Add PDFs|Save)$/ })).toHaveText(['Remove all', 'Add PDFs', 'Save']);
    await expect(page.locator('.bar button')).toHaveText(['Remove all', 'Add PDFs', 'Save']);
    // The reason first: talk_notes brings sections of its own, the two others do not. No group in the list: "yet".
    await expect(page.getByTestId('gain')).toHaveText(/^\s*2 of these 3 PDFs have no table of contents yet\.\s*Add groups/);
    await expect(page.getByTestId('ask-open')).toHaveText('Add groups and sections with AI');
  });

  test('leads by mouse from the prompt to the sections, with what came to keep or undo', async ({ page, browserName }) => {
    await page.getByTestId('ask-open').click();
    await expect(dialog(page)).toHaveJSProperty('open', true);
    await expect(page.getByTestId('step-1')).toHaveAttribute('aria-current', 'step');
    await expect(box(page)).toBeInViewport({ ratio: 1 });
    await page.getByTestId('prompt-copy').click();
    await expect(page.getByTestId('prompt-copy')).toHaveText('Copied');
    await expect(page.getByTestId('step-2')).toHaveAttribute('aria-current', 'step');
    // The prompt asks about the PDF that has sections too, and the step says so: all three are attached.
    await expect(page.getByTestId('step-attach')).toHaveText('Attach the 3 PDFs there too, also those that have sections: the assistant says what each is called. They are sent to the assistant and may leave your device.');
    if (browserName === 'chromium') {
      const text = await page.evaluate(() => navigator.clipboard.readText());
      // The PDFs with their names and page counts; of the one that has sections only its header lines are asked.
      for (const lines of ['file: plain.pdf\npages: 5\ntitle: …\ngroup: …\nkind: …', 'file: untitled-deck.pdf\npages: 36']) expect(text).toContain(lines);
      expect(text).toMatch(/^talk_notes\.pdf: .*; it has its sections: give its header lines only, no entries$/m);
      expect(text).not.toMatch(/^plain\.pdf: .*it has its sections/m);
      // Nothing says they belong together: the list shows them as separate PDFs.
      expect(text).toContain('I give you 3 PDFs: ');
    }
    // Gone to the assistant and back: the offer says where the visitor is, and the dialog is as left.
    await page.getByTestId('ask-close').click();
    await expect(page.getByTestId('ask-open')).toHaveText('Paste the answer');
    await expect(page.getByTestId('gain').locator('p')).toHaveText('You have copied the prompt for the assistant.');
    await page.getByTestId('ask-open').click();
    await expect(page.getByTestId('prompt-copy')).toHaveText('Copied');

    // A wrong answer: for other page counts. Nothing can be shown, and it says how to mend it.
    await box(page).fill(answer(block('plain.pdf', 7), block('untitled-deck.pdf', 30)));
    await expect(page.getByTestId('sections-show')).toHaveCount(0);
    await expect(page.getByTestId('ask-also')).toBeHidden();
    await expect(page.getByTestId('sections-problems')).toContainText('plain.pdf: The answer counts 7 pages; this PDF has 5.');
    await expect(page.getByTestId('mend-text')).toContainText('Please send the complete answer again');
    // A cut-off answer: what is whole can be shown, what is missing is named.
    await box(page).fill(answer(block('plain.pdf', 5)));
    await expect(page.getByTestId('answer-found')).toContainText('2 chapters for 1 of 2 PDFs');
    // Sections for one PDF change nothing else: nothing else is said.
    await expect(page.getByTestId('ask-also')).toBeHidden();
    await expect(page.getByTestId('sections-problems')).toContainText('untitled-deck.pdf: the answer has no sections for it.');
    // A good answer.
    await box(page).fill(answer(block('plain.pdf', 5), block('untitled-deck.pdf', 36)));
    await expect(page.getByTestId('sections-problems')).toHaveCount(0);
    await expect(page.getByTestId('answer-found')).toContainText('4 chapters for all 2 PDFs');
    // An answer for two PDFs makes them a group, also without a line that says so: said before it is used, and after.
    await expect(page.getByTestId('lecture')).toHaveCount(0);
    await expect(page.getByTestId('ask-also')).toHaveText('Using this answer also makes a group.');
    await page.getByTestId('sections-show').click();
    await expect(page.getByTestId('lecture')).toHaveCount(1);

    await expect(dialog(page)).toHaveJSProperty('open', false);
    // One short line says what came, with the way back and a cross: no second way to save, nothing to confirm.
    const note = page.getByTestId('status');
    await expect(note).toHaveText(/^Added sections for 2 PDFs, 1 group\.\s*Undo\s*$/);
    await expect(note.getByRole('button')).toHaveCount(2);
    await expect(note).toBeFocused();
    // Every PDF has sections now: in the place of the offer stands the quiet way to change them.
    await expect(page.getByTestId('ask-open')).toHaveText('Change sections');
    // Taken back as a whole, and brought again with one press.
    await page.getByTestId('undo').click();
    await expect(note).toHaveText(/^Undone\.\s*Redo\s*$/);
    await expect(page.getByTestId('redo')).toBeFocused();
    await expect(page.getByTestId('ask-open')).toHaveText('Add groups and sections with AI');
    await page.getByTestId('redo').click();
    await expect(page.getByTestId('undo')).toBeFocused();
    await expect(page.getByTestId('ask-open')).toHaveText('Change sections');
    // The cross closes the line, and the focus is on what the reader does next.
    await page.getByTestId('status-close').click();
    await expect(note).toBeEmpty();
    await expect(page.getByTestId('lecture-open')).toBeFocused();
    await card(page, 'plain.pdf').click();
    await expect.poll(() => sections(page)).toBeGreaterThan(1);
    await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
  });

  const RICH = answer(
    'file: plain.pdf\npages: 5\ntitle: Plain Notes\ngroup: -\nkind: handout\n',
    `${block('untitled-deck.pdf', 36).replace('pages: 36\n', 'pages: 36\ntitle: Tides\ngroup: Harbours\nkind: lecture\n')}`,
    'file: talk_notes.pdf\npages: 10\ntitle: Notes on Tides\ngroup: harbours\nkind: notes\n1 Not asked for\n  2 Nor this\n',
  );
  const harbours = (page: Page) => page.locator('[data-testid="lecture"]', { has: card(page, 'untitled-deck.pdf') });

  /** What the list shows of an answer with titles, groups and kinds. */
  async function namedAsSaid(page: Page): Promise<void> {
    // The PDFs of the same group words are one group, called by them as first written.
    await expect(harbours(page).getByRole('heading', { level: 2 })).toHaveText('Harbours');
    await expect(harbours(page).getByTestId('card')).toHaveCount(2);
    await expect(card(page, 'untitled-deck.pdf').locator('.meta')).toContainText('lecture · 36 pages');
    await expect(card(page, 'talk_notes.pdf').locator('.meta')).toContainText('notes · 10 pages');
    // The one that stands alone is called by its title, with its file name below.
    await expect(card(page, 'plain.pdf').locator('.label')).toHaveText('Plain Notes');
    await expect(card(page, 'plain.pdf').locator('.file')).toHaveText('plain.pdf');
    await expect(card(page, 'plain.pdf').locator('.meta')).toContainText('handout · 5 pages');
    await expect(card(page, 'plain.pdf')).toHaveAccessibleName(/^Plain Notes, plain\.pdf, handout, 5 pages/);
  }

  test('takes titles, groups and kinds from the answer, and saves all of it as one file that brings it back', async ({ page }) => {
    await expect(page.getByTestId('save-all')).toHaveAttribute('data-state', 'none');
    await page.getByTestId('ask-open').click();
    // Titles alone are an answer.
    await box(page).fill(answer('file: plain.pdf\npages: 5\ntitle: Plain Notes\n', 'file: untitled-deck.pdf\npages: 36\ntitle: Tides\n'));
    await expect(page.getByTestId('answer-found')).toContainText('Titles for 2 PDFs');
    await expect(page.getByTestId('sections-show')).toHaveText('Use these titles');
    await expect(page.getByTestId('sections-problems')).toHaveCount(0);
    // The titles are said above; that the two become a group is what else changes.
    await expect(page.getByTestId('ask-also')).toHaveText('Using this answer also makes a group.');
    await box(page).fill(RICH);
    await expect(page.getByTestId('sections-problems')).toHaveCount(0);
    await expect(page.getByTestId('sections-show')).toHaveText('Use these sections');
    // The chapters counted are not all: said before the button is pressed, and nothing is changed by saying it.
    await expect(page.getByTestId('answer-found')).toContainText('2 chapters for 1 of 2 PDFs');
    await expect(page.getByTestId('ask-also')).toHaveText('Using this answer also changes the names of 3 PDFs and makes a group.');
    await expect(card(page, 'plain.pdf').locator('.label')).toHaveText('plain.pdf');
    await expect(page.getByTestId('lecture')).toHaveCount(0);
    await expect(page.getByTestId('save-all')).toHaveAttribute('data-state', 'none');
    await page.getByTestId('sections-show').click();
    await expect(page.getByTestId('status')).toContainText('Added sections for 1 PDF, titles for 3 PDFs, 1 group.');
    await namedAsSaid(page);
    // Taken back as a whole: no group, no titles, no kinds. And brought again.
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('lecture')).toHaveCount(0);
    await expect(card(page, 'plain.pdf').locator('.label')).toHaveText('plain.pdf');
    await expect(page.getByTestId('save-all')).toHaveAttribute('data-state', 'none');
    await page.getByTestId('redo').click();
    await namedAsSaid(page);

    // All of it as one file: "Save" says that there is something not saved, and then that it is.
    await expect(page.getByTestId('save-all')).toHaveAttribute('data-state', 'unsaved');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('save-all').click()]);
    expect(download.suggestedFilename()).toBe('sectile.sections.txt');
    await expect(page.getByTestId('status')).toHaveText('Saved as “sectile.sections.txt”. Add it next time together with the PDFs.');
    await expect(page.getByTestId('save-all')).toHaveAttribute('data-state', 'saved');
    // Where the PDFs differ in it, a mark on the card says which has sections that are not in it.
    await expect(card(page, 'untitled-deck.pdf').getByTestId('card-sections')).toHaveAttribute('title', 'Sections added');
    await expect(card(page, 'untitled-deck.pdf')).toHaveAccessibleName(/sections added/);
    await expect(card(page, 'plain.pdf').getByTestId('card-sections')).toHaveCount(0);
    const saved = readFileSync(await download.path(), 'utf8');
    expect(saved).toContain('file: plain.pdf\npages: 5\ntitle: Plain Notes\ngroup: -\nkind: handout\n');
    expect(saved).toContain('file: untitled-deck.pdf\npages: 36\ntitle: Tides\ngroup: Harbours\nkind: lecture\n1 Start\n  1 First');
    // The PDF that has its sections keeps them: the entries nobody asked for were not taken.
    expect(saved).toContain('file: talk_notes.pdf\npages: 10\ntitle: Notes on Tides\ngroup: Harbours\nkind: notes\n\n');

    // A reload forgets; the file added with the PDFs brings it back.
    await page.reload();
    await page.getByTestId('picker').setInputFiles([
      ...['plain.pdf', 'untitled-deck.pdf', 'talk_notes.pdf'].map((name) => asFile(name, readFileSync(fixture(name)))), asFile('sectile.sections.txt', saved, 'text/plain'),
    ]);
    await covered(page, 3);
    await namedAsSaid(page);
    await card(page, 'talk_notes.pdf').click();
    await expect(page.getByRole('heading', { name: 'Part 1 of the notes' })).toBeVisible();
    await page.getByTestId('all-pdfs').click();
    await card(page, 'untitled-deck.pdf').click();
    await expect.poll(() => sections(page)).toBeGreaterThan(1);
  });
});

const REASONS = [
  // A bookmark for every page, all on one level: the viewer shows them as page titles, and no table of contents.
  { files: ['flat-deck.pdf'], says: 'This PDF has no table of contents yet.' },
  { files: ['plain.pdf', 'flat-deck.pdf'], says: 'These PDFs have no table of contents yet.' },
  { files: ['plain.pdf', 'talk_notes.pdf'], says: '“plain.pdf” has no table of contents yet.' },
  // With a group in the list "of their own": the group shows a table of contents that lists its PDFs.
  { files: ['Course_Chapter1.pdf', 'Course_Chapter2.pdf'], group: true, says: 'These PDFs have no table of contents of their own.' },
];

for (const { files, says, group: grouped } of REASONS) {
  test(`says why sections are offered: ${says}`, async ({ page }) => {
    await open(page);
    await pick(page, ...files);
    await covered(page, files.length);
    if (grouped) await group(page);
    await expect(page.getByTestId('gain').locator('p')).toHaveText(says);
  });
}

test('says "groups and sections" where the prompt asks which PDFs belong together, and the answer makes that group', async ({ page }) => {
  const button = page.getByTestId('ask-open');
  const several = dialog(page).locator('#ask-several');
  const names = ['plain.pdf', 'untitled-deck.pdf', 'flat-deck.pdf'];
  await open(page);
  await pick(page, names[0]);
  await covered(page, 1);
  await expect(button).toHaveText('Add sections with AI');
  await button.click();
  await expect(several).toBeHidden();
  expect(await prompt(page)).not.toContain('group:');
  await page.getByTestId('ask-close').click();
  await pick(page, ...names.slice(1));
  await covered(page, 3);
  await expect(button).toHaveText('Add groups and sections with AI');
  await button.click();
  await expect(several).toHaveText(', and says what each PDF is called and which belong together');
  expect(await prompt(page)).toContain('\ngroup: …');
  const grouped = (name: string, pages: number, group: string) => block(name, pages).replace(`pages: ${pages}\n`, `pages: ${pages}\ngroup: ${group}\n`);
  await box(page).fill(answer(grouped(names[0], 5, 'Tides'), grouped(names[1], 36, 'Tides'), grouped(names[2], 36, '-')));
  await expect(page.getByTestId('ask-also')).toHaveText('Using this answer also makes a group.');
  await page.getByTestId('sections-show').click();
  await expect(page.getByTestId('lecture')).toHaveCount(1);
  await expect(page.getByTestId('lecture').getByRole('heading')).toHaveText('Tides');
  await expect(page.getByTestId('lecture').getByTestId('card')).toHaveCount(2);
  await expect(card(page, names[2])).toBeVisible();
});

test('says "Add sections with AI", and asks for no groups, where all PDFs are one group', async ({ page }) => {
  await open(page);
  await pick(page, 'plain.pdf', 'untitled-deck.pdf', 'flat-deck.pdf');
  await covered(page, 3);
  await expect(page.getByTestId('ask-open')).toHaveText('Add groups and sections with AI');
  // The three share nothing in their names: the reader groups them by hand.
  await page.getByTestId('group-new').click();
  await page.keyboard.press('Enter');
  await page.getByTestId('group-pick').click();
  for (const box of await page.getByTestId('group-picker').locator('input[type="checkbox"]').all()) await box.check();
  await page.getByTestId('group-pick-add').click();
  await expect(page.getByTestId('ask-open')).toHaveText('Add sections with AI');
  await page.getByTestId('ask-open').click();
  await expect(dialog(page).locator('#ask-several')).toHaveText(', and says what each PDF is called');
  expect(await prompt(page)).not.toContain('group:');
});

test('offers sections for PDFs that form no group, once their first pages are read', async ({ page }) => {
  await open(page);
  await pick(page, 'thesis.pdf', 'untitled-deck.pdf');
  await covered(page, 2);
  await expect(page.getByTestId('lecture')).toHaveCount(0);
  await expect(page.getByTestId('ask-open')).toBeVisible();
  // PDFs that bring their sections have none to gain: no line says that something is missing, and only groups are offered, quietly.
  await page.getByTestId('remove-all').click();
  await pick(page, 'sections.pdf', 'groups.pdf');
  await covered(page, 2);
  await expect(page.getByTestId('gain').locator('p')).toBeHidden();
  await expect(page.getByTestId('ask-open')).toHaveText('Add groups with AI');
  // One such PDF alone is offered nothing.
  await page.getByTestId('remove-all').click();
  await pick(page, 'sections.pdf');
  await covered(page, 1);
  await expect(page.getByTestId('ask-open')).toBeHidden();
});

test('leads by keyboard through a lecture opened from the list', async ({ page }) => {
  await open(page);
  await pick(page, 'Module_1.pdf', 'Module_2.pdf');
  // By keys the group too: what the names suggest has the focus, then what opens the group.
  await expect(page.getByTestId('group-these')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('lecture-open')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(viewer(page)).toBeFocused();
  await expect(page.getByTestId('sections-add')).toHaveAccessibleName('Add sections');
  await page.evaluate(() => {
    navigator.clipboard.writeText = async (text) => { (window as unknown as { __copied: string }).__copied = text; };
  });
  await tabTo(page, 'sections-add');
  await page.keyboard.press('Enter');
  // The dialog opens on the two ways; the second leads to the step to do.
  await expect(page.getByTestId('way-hand')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('prompt-copy')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('prompt-copy')).toHaveText('Copied');
  const pages = await page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.model!.sources.map((source) => source.numPages));
  expect(await page.evaluate(() => (window as unknown as { __copied: string }).__copied)).toContain(`file: Module_2.pdf\npages: ${pages[1]}`);
  await tabTo(page, 'sections-text');
  await page.keyboard.insertText(answer(`file: Module_1.pdf\npages: ${pages[0]}\n1 Opening\n  1 Welcome\n`, `file: Module_2.pdf\npages: ${pages[1]}\n1 Closing\n  1 Goodbye\n`));
  await expect(page.getByTestId('answer-found')).toContainText('2 chapters for all 2 PDFs');
  await tabTo(page, 'sections-show');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('structure')).toBeHidden();
  await expect(page.getByTestId('note')).toContainText('2 chapters added to 2 PDFs.');
  await expect(page.locator('sectile-viewer:not([hidden]) .row.heading.rank-2').first()).toBeAttached();
  // The list keeps them for the next time the lecture is opened.
  await page.goBack();
  await page.getByTestId('lecture-open').click();
  await expect(page.locator('sectile-viewer:not([hidden]) .row.heading.rank-2').first()).toBeAttached();
});

test('leads by touch through one PDF on a phone, in a sheet as high as the screen', async ({ browser, browserName, baseURL }) => {
  test.skip(browserName !== 'chromium', 'Firefox has no mobile emulation');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await context.newPage();
  await open(page);
  await pick(page, 'plain.pdf');
  await page.getByTestId('open-only').tap();
  await expect(page.getByTestId('sections-add')).toHaveAccessibleName('Add sections');
  await page.getByTestId('sections-add').tap();
  const sheet = (await page.getByTestId('structure').boundingBox())!;
  expect([Math.round(sheet.width), Math.round(sheet.height)]).toEqual([390, 844]);
  await page.getByTestId('way-ai').tap();
  await page.getByTestId('prompt-copy').tap();
  await expect(page.getByTestId('step-2')).toHaveAttribute('aria-current', 'step');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('file: plain.pdf\npages: 5');
  // The box is in view under the steps, without scrolling.
  await expect(box(page)).toBeInViewport({ ratio: 1 });
  // A wrong answer: sections of another PDF. Then one without an entry, which a PDF this short may get. Then a good one.
  await box(page).fill(answer(block('other.pdf', 9), block('more.pdf', 3)));
  await expect(page.getByTestId('sections-problems')).toContainText('none for plain.pdf');
  await box(page).fill('sectile: 1\nfile: plain.pdf\npages: 5\n');
  await expect(page.getByTestId('answer-none')).toHaveText('The answer names no chapters or sections.');
  await expect(page.getByTestId('sections-problems')).toHaveCount(0);
  await expect(page.getByTestId('sections-show')).toHaveCount(0);
  await box(page).fill(answer(block('plain.pdf', 5)));
  await expect(page.getByTestId('answer-found')).toContainText('2 chapters for 5 pages');
  await page.getByTestId('sections-show').tap();
  await expect(page.getByTestId('structure')).toBeHidden();
  await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByTestId('note-action').tap();
  // Taken back: on a phone "Add sections" alone stands for what is missing.
  await expect(page.getByTestId('sections-add')).toHaveAccessibleName(/Add sections|Paste the answer/);
  await expect(page.getByTestId('toc-toggle')).toHaveCount(0);
  await context.close();
});

test('keeps the sections pasted in the viewer for when the PDF is opened again from the list', async ({ page }) => {
  await open(page);
  await pick(page, 'plain.pdf');
  await page.getByTestId('open-only').click();
  await page.getByTestId('sections-add').click();
  await withAI(page);
  await box(page).fill(answer(block('plain.pdf', 5)));
  await page.getByTestId('sections-show').click();
  await expect.poll(() => sections(page)).toBeGreaterThan(1);
  await page.getByTestId('all-pdfs').click();
  // The list knows of them: they can be changed from here, and "Save" says that they are not saved.
  await expect(page.getByTestId('ask-open')).toHaveText('Change sections');
  await expect(page.getByTestId('save-all')).toHaveAttribute('data-state', 'unsaved');
  await page.getByTestId('open-only').click();
  await expect.poll(() => sections(page)).toBeGreaterThan(1);
  await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
});

test('keeps what an answer pasted for one PDF holds for the others', async ({ page }) => {
  await open(page);
  await pick(page, 'plain.pdf', 'untitled-deck.pdf');
  await covered(page, 2);
  await card(page, 'plain.pdf').click();
  await page.getByTestId('sections-add').click();
  await withAI(page);
  await box(page).fill(answer(block('plain.pdf', 5), block('untitled-deck.pdf', 36)));
  await page.getByTestId('sections-show').click();
  await expect(page.getByTestId('status')).toHaveText('The answer holds sections for 1 other PDF: kept for it.');
  await page.getByTestId('all-pdfs').click();
  await card(page, 'untitled-deck.pdf').click();
  await expect.poll(() => sections(page)).toBeGreaterThan(1);
});

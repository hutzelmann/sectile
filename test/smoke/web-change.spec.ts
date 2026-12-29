/* Sections that were added can be changed or removed wherever they show: in the list, in one PDF and in a joined overview. */
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { card, covered, deckSelect, group, open, pick, test } from './web-helpers.js';

const block = (name: string, pages: number, chapter = 'Start') => `file: ${name}\npages: ${pages}\n1 ${chapter}\n  1 First\n  2 Second\n3 End\n  3 Third\n`;
const answer = (...blocks: string[]) => `\`\`\`\nsectile: 1\n${blocks.join('\n')}\`\`\`\n`;

const box = (page: Page) => page.getByTestId('sections-text');
const note = (page: Page) => page.getByTestId('status');
const menu = (page: Page, name: string) => page.locator('#shelves li', { has: card(page, name) }).getByTestId('move');
/** The chapters the viewer shows, by name. */
const chapters = (page: Page) => page.evaluate(() => {
  const model = document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model;
  const several = (model?.sources.length ?? 0) > 1;
  return model?.headings.filter((heading) => heading.rank === (several ? 2 : 1)).map((heading) => heading.title) ?? [];
});

/** In the viewer of the page, the way to another answer leads through editing: "Edit" in the toolbar, then "Ask an assistant" in the line. */
async function changeSections(page: Page): Promise<void> {
  const edit = page.locator('sectile-viewer:not([hidden])').getByTestId('edit-tool');
  if (await edit.getAttribute('aria-pressed') !== 'true') await edit.click();
  await page.getByTestId('edit-ask').click();
  await page.getByTestId('edit-ai-sections').click();
}

async function add(page: Page, text: string): Promise<void> {
  await page.getByTestId('ask-open').click();
  await box(page).fill(text);
  await page.getByTestId('sections-show').click();
}

test.describe('in the list', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await pick(page, 'plain.pdf', 'untitled-deck.pdf', 'talk_notes.pdf');
    await covered(page, 3);
    await add(page, answer(block('plain.pdf', 5), block('untitled-deck.pdf', 36)));
    await page.getByTestId('status-close').click();
  });

  test('the menu of a PDF changes its added sections; a PDF with its own bookmarks has no such entry', async ({ page }) => {
    await menu(page, 'talk_notes.pdf').click();
    await expect(page.locator('.move-menu [role="menuitem"]', { hasText: 'Change sections' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await menu(page, 'plain.pdf').click();
    await page.getByTestId('card-change').click();
    // The dialog says what a new answer does, before it is given, and asks for the sections of this PDF again.
    await expect(page.getByTestId('ask-dialog').getByRole('heading')).toHaveText('Change sections with an assistant');
    await expect(page.locator('#ask-change p')).toHaveText('plain.pdf: the sections were added here. A new answer replaces them: what you changed in them by hand is lost.');
    const prompt = await page.evaluate(() => document.querySelector('sectile-ask')!.prompt);
    expect(prompt).toContain('file: plain.pdf\npages: 5');
    expect(prompt).not.toContain('untitled-deck.pdf');
    expect(prompt).not.toContain('it has its sections');
    await box(page).fill(answer(block('plain.pdf', 5, 'Fresh')));
    await expect(page.getByTestId('sections-show')).toHaveText('Use these sections');
    await page.getByTestId('sections-show').click();
    await expect(note(page)).toHaveText(/^Sections of 1 PDF replaced\.\s*Undo\s*$/);
    await card(page, 'plain.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Fresh', 'End']);
    // Back in the list, "Undo" brings the sections of before, and "Redo" the new ones.
    await page.getByTestId('all-pdfs').click();
    await page.getByTestId('undo').click();
    await card(page, 'plain.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Start', 'End']);
    await page.getByTestId('all-pdfs').click();
    await page.getByTestId('redo').click();
    await card(page, 'plain.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Fresh', 'End']);
  });

  test('one quiet button changes them for all; an answer for one PDF leaves the others as they are', async ({ page }) => {
    const change = page.getByTestId('ask-open');
    await expect(change).toHaveText('Change sections');
    // It does not compete with what opens the PDFs.
    await expect(change).toHaveClass(/quiet/);
    await change.click();
    await expect(page.locator('#ask-change p')).toHaveText('2 PDFs: the sections were added here. A new answer replaces those of the PDFs it names: what you changed in them by hand is lost.');
    await box(page).fill(answer(block('untitled-deck.pdf', 36, 'Fresh')));
    await expect(page.getByTestId('answer-found')).toContainText('2 chapters for 1 of 2 PDFs');
    await expect(page.getByTestId('sections-problems')).toHaveCount(0);
    await page.getByTestId('sections-show').click();
    await expect(note(page)).toContainText('Sections of 1 PDF replaced.');
    await card(page, 'untitled-deck.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Fresh', 'End']);
    await page.getByTestId('all-pdfs').click();
    await card(page, 'plain.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Start', 'End']);
  });

  test('removes them from the same dialog, and brings them back with "Undo"', async ({ page }) => {
    await page.getByTestId('ask-open').click();
    await expect(page.getByTestId('ask-remove')).toHaveText('Remove the sections of all 2');
    await page.getByTestId('ask-remove').click();
    await expect(note(page)).toHaveText(/^Sections of 2 PDFs removed\.\s*Undo\s*$/);
    // Without sections again: the offer is back.
    await expect(page.getByTestId('ask-open')).toHaveText('Add groups and sections with AI');
    await card(page, 'plain.pdf').click();
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await page.getByTestId('all-pdfs').click();
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('ask-open')).toHaveText('Change sections');
    await card(page, 'plain.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Start', 'End']);
  });

  test('one PDF lost its sections: the offer is back for it, and the way to change stays beside it for the other; each button names its PDF', async ({ page }) => {
    await expect(page.getByTestId('ask-change')).toBeHidden();
    await menu(page, 'plain.pdf').click();
    await page.getByTestId('card-change').click();
    await page.getByTestId('ask-remove').click();
    await expect(page.getByTestId('ask-open')).toHaveText('Add sections for “plain.pdf”');
    await expect(page.getByTestId('gain').locator('p')).toHaveText('Not every PDF has a table of contents yet.');
    await expect(page.getByTestId('ask-change')).toBeVisible();
    await expect(page.getByTestId('ask-change')).toHaveText('Change sections of “untitled-deck.pdf”');
    // The offer says which PDF gains.
    await page.getByTestId('ask-open').click();
    await expect(page.getByTestId('ask-dialog').getByRole('heading')).toHaveText('Add sections with an assistant');
    await expect(page.locator('#ask-lead')).toHaveText('plain.pdf has no sections yet: it gets chapters, a table of contents, and sections you can collapse.');
    await page.getByTestId('ask-close').click();
    // The quiet button changes those of the PDF that still has them.
    await page.getByTestId('ask-change').click();
    await expect(page.getByTestId('ask-dialog').getByRole('heading')).toHaveText('Change sections with an assistant');
    await expect(page.locator('#ask-change p')).toHaveText('untitled-deck.pdf: the sections were added here. A new answer replaces them: what you changed in them by hand is lost.');
  });

  test('an answer that also names a PDF it was not asked about leaves the sections of that PDF', async ({ page }) => {
    await menu(page, 'plain.pdf').click();
    await page.getByTestId('card-change').click();
    await page.getByTestId('ask-remove').click();
    await page.getByTestId('ask-open').click();
    await box(page).fill(answer(block('plain.pdf', 5, 'Mine'), block('untitled-deck.pdf', 36, 'Fresh')));
    await page.getByTestId('sections-show').click();
    await card(page, 'plain.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Mine', 'End']);
    await page.getByTestId('all-pdfs').click();
    await card(page, 'untitled-deck.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Start', 'End']);
  });

  test('one PDF: "Edit" and the line of editing lead to changing and removing', async ({ page }) => {
    await card(page, 'plain.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Start', 'End']);
    // The list of PDFs behind the name leads to the list only: sections are changed with "Edit".
    await deckSelect(page).click();
    await expect(page.locator('.where-foot button')).toHaveText(['Back to all PDFs']);
    await page.keyboard.press('Escape');
    await changeSections(page);
    // Asked to change them: the steps are open, under what a new answer does.
    await expect(page.getByTestId('sections-replace')).toHaveText('A new answer replaces the sections shown: what you changed in them by hand is lost.');
    await box(page).fill(answer(block('plain.pdf', 5, 'Fresh')));
    await page.getByTestId('sections-show').click();
    await expect.poll(() => chapters(page)).toEqual(['Fresh', 'End']);
    // The same place afterwards: the PDF is still shown, with its contents.
    await expect(page.getByTestId('edit-ask')).toBeVisible();
    // Removed below the table of contents while editing, the list no longer knows of them.
    await page.getByTestId('edit-remove-sections').click();
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await page.getByTestId('all-pdfs').click();
    await expect(page.getByTestId('ask-open')).toHaveText('Add sections for “plain.pdf”');
    await card(page, 'plain.pdf').click();
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
  });

  test('an answer while editing is one step of the same "Undo": the line says it, and what was changed before comes back after it', async ({ page }) => {
    const shown = page.locator('sectile-viewer:not([hidden])');
    const line = shown.getByTestId('edit-said');
    await card(page, 'plain.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Start', 'End']);
    const rename = async () => {
      await shown.locator('.edit-entry', { hasText: 'Start' }).dblclick();
      await shown.getByTestId('edit-name').fill('Mine');
      await page.keyboard.press('Enter');
      await expect(line).toHaveText('“Start” is called “Mine”.');
    };
    // Where sections were there, the answer replaced them.
    const ask = async (said = '2 chapters replaced the sections.') => {
      await changeSections(page);
      await box(page).fill(answer(block('plain.pdf', 5, 'Fresh')));
      await page.getByTestId('sections-show').click();
      await expect(line).toHaveText(said);
    };
    await shown.getByTestId('edit-tool').click();
    await rename();
    await ask();
    await expect.poll(() => chapters(page)).toEqual(['Fresh', 'End']);
    // The line says what happened last, and holds the only "Undo" in view.
    await expect(shown.getByRole('button', { name: 'Undo' })).toHaveCount(1);
    await expect(shown.getByTestId('edit-undo')).toHaveAttribute('aria-disabled', 'false');
    await page.keyboard.press('Control+z');
    await expect.poll(() => chapters(page)).toEqual(['Mine', 'End']);
    await expect(line).toHaveText('Undone: The sections are as they were before.');
    await shown.getByTestId('edit-undo').click();
    await expect.poll(() => chapters(page)).toEqual(['Start', 'End']);
    await expect(line).toHaveText('Undone: “Mine” is called “Start” again.');
    // Removed through the dialog's place below the contents and asked for again: each is a step.
    await shown.getByTestId('edit-remove-sections').click();
    await expect(line).toHaveText('The sections are removed: the PDF shows its own headings.');
    await ask('2 chapters added.');
    await shown.getByTestId('edit-undo').click();
    await expect.poll(() => chapters(page)).toEqual([]);
    await shown.getByTestId('edit-undo').click();
    await expect.poll(() => chapters(page)).toEqual(['Start', 'End']);
    // The list follows each step: what it saves is what the viewer shows after an answer was taken back.
    await rename();
    await ask();
    await shown.getByTestId('edit-undo').click();
    await expect.poll(() => chapters(page)).toEqual(['Mine', 'End']);
    await page.getByTestId('all-pdfs').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('save-all').click()]);
    const text = readFileSync(await download.path(), 'utf8');
    expect(text).toContain('1 Mine');
    expect(text).not.toContain('Fresh');
  });

  test('asked to change the sections shown, the dialog begins with the steps: no result, and nothing to remove or save there', async ({ page }) => {
    await card(page, 'plain.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Start', 'End']);
    await changeSections(page);
    const dialog = page.getByTestId('structure');
    await expect(dialog.getByRole('heading')).toHaveText('Change sections with an assistant');
    await expect(page.getByTestId('step-1')).toBeVisible();
    // One line on what an answer does, the steps, and quietly where the sections are kept.
    await page.getByTestId('sections-kept').scrollIntoViewIfNeeded();
    const tops = await Promise.all(['sections-replace', 'step-1', 'sections-text', 'sections-kept'].map(async (id) => (await page.getByTestId(id).boundingBox())!.y));
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    await expect(page.getByTestId('sections-kept')).toHaveText('The sections shown were added or changed here. They are not in the PDF. “Save” in the list of your PDFs keeps them as a file.');
    await expect(dialog.locator('[data-testid="sections-result"], [data-testid="sections-change"], [data-testid="sections-remove"], [data-testid="sections-save"]')).toHaveCount(0);
    // Removing stands below the table of contents while editing.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('edit-remove-sections')).toHaveText('Remove sections');
  });
});

test('some PDFs without sections and some with added ones: each of the two buttons of the list says how many it is for', async ({ page }) => {
  await open(page);
  await pick(page, 'plain.pdf', 'untitled-deck.pdf', 'flat-deck.pdf', 'Module_1.pdf');
  await covered(page, 4);
  await expect(page.getByTestId('ask-open')).toHaveText('Add groups and sections with AI');
  await expect(page.getByTestId('ask-change')).toBeHidden();
  // An answer names its PDFs otherwise: the buttons call a single PDF by that name.
  await add(page, answer(`${block('plain.pdf', 5)}`.replace('pages: 5\n', 'pages: 5\ntitle: Salt Marshes\n')));
  await expect(page.getByTestId('ask-open')).toHaveText('Add sections for the 3 PDFs without them');
  await expect(page.getByTestId('ask-change')).toHaveText('Change sections of “Salt Marshes”');
  await page.getByTestId('status-close').click();
  await add(page, answer(block('untitled-deck.pdf', 36)));
  await expect(page.getByTestId('ask-open')).toHaveText('Add sections for the 2 PDFs without them');
  await expect(page.getByTestId('ask-change')).toHaveText('Change sections of the 2 PDFs that have them');
  // Each leads to its own dialog.
  await page.getByTestId('status-close').click();
  await page.getByTestId('ask-change').click();
  await expect(page.getByTestId('ask-dialog').getByRole('heading')).toHaveText('Change sections with an assistant');
  await page.getByTestId('ask-close').click();
  // With sections for all, one button is left and names nothing.
  await add(page, answer(block('flat-deck.pdf', 36), block('Module_1.pdf', 3)));
  await expect(page.getByTestId('ask-open')).toHaveText('Change sections');
  await expect(page.getByTestId('ask-change')).toBeHidden();
});

test('a joined overview: sections added for its PDFs are changed and removed there, and the list follows', async ({ page }) => {
  await open(page);
  await pick(page, 'Module_1.pdf', 'Module_2.pdf');
  await covered(page, 2);
  await add(page, answer(block('Module_1.pdf', 3), block('Module_2.pdf', 3)));
  await page.getByTestId('status-close').click();
  // The line of the list still offers to take the answer back.
  await add(page, answer(block('Module_1.pdf', 3, 'Again'), block('Module_2.pdf', 3)));
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('redo')).toBeVisible();
  await page.getByTestId('lecture-open').click();
  await expect.poll(() => chapters(page)).toEqual(['Start', 'End', 'Start', 'End']);
  // "Edit" and the line of editing lead to the same steps for all PDFs of the overview.
  await deckSelect(page).click();
  await expect(page.locator('.where-foot button')).toHaveText(['Back to all PDFs']);
  await page.keyboard.press('Escape');
  await changeSections(page);
  await expect(page.getByTestId('sections-replace')).toHaveText('A new answer replaces the added sections of the PDFs it names: what you changed in them by hand is lost.');
  await box(page).fill(answer(block('Module_2.pdf', 3, 'Fresh')));
  // The reader is at the second PDF, and stays there.
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 330 });
  await page.locator('sectile-viewer:not([hidden]) .edit-entry', { hasText: 'Volumes' }).click();
  const at = () => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.place?.slide ?? '');
  await expect.poll(at).not.toBe('1/1');
  const place = await at();
  await changeSections(page);
  await page.getByTestId('sections-show').click();
  await expect.poll(() => chapters(page)).toEqual(['Start', 'End', 'Fresh', 'End']);
  await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.place?.slide)).toBe(place);
  await page.setViewportSize({ width: 1280, height: 800 });
  // "Undo" in the line of the editing brings the sections of before; the answer given again stays.
  await expect(page.getByTestId('note-action')).toHaveCount(0);
  await page.getByTestId('edit-undo').click();
  await expect.poll(() => chapters(page)).toEqual(['Start', 'End', 'Start', 'End']);
  await changeSections(page);
  await page.getByTestId('sections-show').click();
  await expect.poll(() => chapters(page)).toEqual(['Start', 'End', 'Fresh', 'End']);
  // The list keeps the new sections for the next time, and says they are not saved. Its line about
  // the answer before is gone: taking that back would take the new sections with it.
  await page.goBack();
  await expect(page.getByTestId('redo')).toHaveCount(0);
  await expect(page.getByTestId('undo')).toHaveCount(0);
  await expect(page.getByTestId('save-all')).toHaveAttribute('data-state', 'unsaved');
  await page.getByTestId('lecture-open').click();
  await expect.poll(() => chapters(page)).toEqual(['Start', 'End', 'Fresh', 'End']);
  // Removed for all there: back in the list they are without sections again. The overview is
  // the one that was left; the table of contents that editing had opened closed with the editing.
  await expect(page.getByTestId('toc')).toBeHidden();
  await changeSections(page);
  await page.getByTestId('sections-remove').click();
  await expect(page.getByTestId('edit-said')).toHaveText('Sections removed from 2 PDFs.');
  await expect.poll(() => chapters(page)).toEqual([]);
  await page.goBack();
  // One group already: nothing is asked about what belongs together.
  await expect(page.getByTestId('ask-open')).toHaveText('Add sections with AI');
});

test('an answer pasted in an open overview names its PDFs and the whole at once', async ({ page }) => {
  await open(page);
  await pick(page, 'Module_1.pdf', 'Module_2.pdf');
  await covered(page, 2);
  await group(page);
  await page.getByTestId('lecture-open').click();
  const titles = page.locator('sectile-viewer:not([hidden]) .row.heading.rank-1');
  await expect(titles).toHaveCount(2);
  const before = await titles.allTextContents();
  await expect(deckSelect(page).locator('.where-name')).toHaveText('Module');
  await changeSections(page);
  const named = (name: string, title: string) => block(name, 3).replace('pages: 3\n', `pages: 3\ntitle: ${title}\n`);
  await box(page).fill(`\`\`\`\nsectile: 1\ntitle: Coastal Engineering\n\n${named('Module_1.pdf', 'Breakwaters')}\n${named('Module_2.pdf', 'Dredging')}\`\`\`\n`);
  await page.getByTestId('sections-show').click();
  // Not only when the overview is opened again: its headings and the name in the toolbar follow the answer.
  await expect(titles).toHaveText([/Breakwaters/, /Dredging/]);
  expect(await titles.allTextContents()).not.toEqual(before);
  await expect(deckSelect(page).locator('.where-name')).toHaveText('Coastal Engineering');
  await expect.poll(() => chapters(page)).toEqual(['Start', 'End', 'Start', 'End']);
  // The list calls them the same.
  await page.getByTestId('all-pdfs').click();
  await expect(card(page, 'Module_1.pdf').locator('.label')).toContainText('Breakwaters');
});

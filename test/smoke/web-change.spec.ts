/* Sections that were added can be changed or removed wherever they show: in the list, in one PDF and in a joined overview. */
import { expect, type Page } from '@playwright/test';
import { card, covered, deckSelect, open, pick, test } from './web-helpers.js';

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
    await expect(page.getByTestId('ask-dialog').getByRole('heading')).toHaveText('Change sections');
    await expect(page.locator('#ask-change p')).toHaveText('plain.pdf: the sections were added here. A new answer replaces them, with everything you changed in them.');
    const prompt = await page.evaluate(() => document.querySelector('sectile-ask')!.prompt);
    expect(prompt).toContain('file: plain.pdf\npages: 5');
    expect(prompt).not.toContain('untitled-deck.pdf');
    expect(prompt).not.toContain('it has its sections');
    await box(page).fill(answer(block('plain.pdf', 5, 'Fresh')));
    await expect(page.getByTestId('sections-show')).toHaveText('Replace the sections');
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
    await expect(page.locator('#ask-change p')).toHaveText('2 PDFs: the sections were added here. A new answer replaces those of the PDFs it names, with everything you changed in them.');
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
    await expect(page.getByTestId('ask-open')).toHaveText('Get sections with an AI assistant');
    await card(page, 'plain.pdf').click();
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await page.getByTestId('all-pdfs').click();
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('ask-open')).toHaveText('Change sections');
    await card(page, 'plain.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Start', 'End']);
  });

  test('one PDF lost its sections: the offer is back for it, and "Change sections" stays beside it for the other', async ({ page }) => {
    await expect(page.getByTestId('ask-change')).toBeHidden();
    await menu(page, 'plain.pdf').click();
    await page.getByTestId('card-change').click();
    await page.getByTestId('ask-remove').click();
    await expect(page.getByTestId('ask-open')).toHaveText('Get sections with an AI assistant');
    await expect(page.getByTestId('ask-change')).toBeVisible();
    await expect(page.getByTestId('ask-change')).toHaveText('Change sections');
    // The offer says which PDF gains.
    await page.getByTestId('ask-open').click();
    await expect(page.getByTestId('ask-dialog').getByRole('heading')).toHaveText('Add sections');
    await expect(page.locator('#ask-lead')).toHaveText('plain.pdf has no sections yet: it gets chapters, a table of contents, and sections you can collapse.');
    await page.getByTestId('ask-close').click();
    // The quiet button changes those of the PDF that still has them.
    await page.getByTestId('ask-change').click();
    await expect(page.getByTestId('ask-dialog').getByRole('heading')).toHaveText('Change sections');
    await expect(page.locator('#ask-change p')).toHaveText('untitled-deck.pdf: the sections were added here. A new answer replaces them, with everything you changed in them.');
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
    await expect(page.locator('.where-foot button')).toHaveText(['All PDFs: arrange and save']);
    await page.keyboard.press('Escape');
    await changeSections(page);
    // Asked to change them: the steps are open, under what a new answer does.
    await expect(page.getByTestId('sections-replace')).toHaveText('A new answer replaces these sections, with everything you changed in them.');
    await box(page).fill(answer(block('plain.pdf', 5, 'Fresh')));
    await page.getByTestId('sections-show').click();
    await expect.poll(() => chapters(page)).toEqual(['Fresh', 'End']);
    // The same place afterwards: the PDF is still shown, with its contents.
    await expect(page.getByTestId('edit-ask')).toBeVisible();
    // Removed there, the list no longer knows of them.
    await changeSections(page);
    await page.getByTestId('sections-remove').click();
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await page.keyboard.press('Escape');
    await page.getByTestId('all-pdfs').click();
    await expect(page.getByTestId('ask-open')).toHaveText('Get sections with an AI assistant');
    await card(page, 'plain.pdf').click();
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
  });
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
  await expect(page.locator('.where-foot button')).toHaveText(['All PDFs: arrange and save']);
  await page.keyboard.press('Escape');
  await changeSections(page);
  await expect(page.getByTestId('sections-replace')).toContainText('A new answer replaces those of the PDFs it names, with everything you changed in them.');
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
  // "Undo" there brings the sections of before; the answer given again stays.
  await page.getByTestId('note-action').click();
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
  // the one that was left, so its table of contents is still open.
  await expect(page.getByTestId('toc')).toBeVisible();
  await changeSections(page);
  await page.getByTestId('sections-remove').click();
  await expect(page.getByTestId('note')).toContainText('Sections removed from 2 PDFs.');
  await expect.poll(() => chapters(page)).toEqual([]);
  await page.goBack();
  await expect(page.getByTestId('ask-open')).toHaveText('Get sections with an AI assistant');
});

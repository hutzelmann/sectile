/* Sections through an AI assistant on the web page: the same steps in the list, in a lecture and in one PDF. */
import { expect, type Page } from '@playwright/test';
import { card, covered, open, pick, test, viewer } from './web-helpers.js';

const block = (name: string, pages: number) => `file: ${name}\npages: ${pages}\n1 Start\n  1 First\n  2 Second\n3 End\n  3 Third\n`;
const answer = (...blocks: string[]) => `Here are the sections.\n\n\`\`\`\nsectile: 1\n${blocks.join('\n')}\`\`\`\n`;

const dialog = (page: Page) => page.getByTestId('ask-dialog');
const box = (page: Page) => page.getByTestId('sections-text');
const sections = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer')?.model?.headings.filter((heading) => heading.children.length > 0 || heading.rank > 0).length ?? -1);

/** Presses Tab until the element has the focus. */
async function tabTo(page: Page, testId: string): Promise<void> {
  for (let i = 0; i < 40; i++) {
    if (await page.getByTestId(testId).evaluate((element) => element.matches(':focus')).catch(() => false)) return;
    await page.keyboard.press('Tab');
  }
  await expect(page.getByTestId(testId)).toBeFocused();
}

test.describe('in the list', () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page);
    await pick(page, 'plain.pdf', 'untitled-deck.pdf', 'talk_notes.pdf');
    await covered(page, 3);
  });

  test('is the one way in: no button of the old way in the header', async ({ page }) => {
    await expect(page.getByTestId('sections-prompt')).toHaveCount(0);
    await expect(page.locator('header button')).toHaveText(['Remove all']);
    await expect(page.getByTestId('add')).toHaveCount(1);
    await expect(page.getByTestId('gain')).toContainText('Chapters and sections for your PDFs');
    await expect(page.getByTestId('ask-open')).toHaveText('Get sections with an AI assistant');
  });

  test('leads by mouse from the prompt to the sections, with what came to keep or undo', async ({ page, browserName }) => {
    await page.getByTestId('ask-open').click();
    await expect(dialog(page)).toHaveJSProperty('open', true);
    await expect(page.getByTestId('step-1')).toHaveAttribute('aria-current', 'step');
    await expect(box(page)).toBeInViewport({ ratio: 1 });
    await page.getByTestId('prompt-copy').click();
    await expect(page.getByTestId('prompt-copy')).toHaveText('Copied');
    await expect(page.getByTestId('step-2')).toHaveAttribute('aria-current', 'step');
    if (browserName === 'chromium') {
      const text = await page.evaluate(() => navigator.clipboard.readText());
      // The PDFs without sections, with their names and page counts; the one that has some is left alone.
      for (const lines of ['file: plain.pdf\npages: 5', 'file: untitled-deck.pdf\npages: 36']) expect(text).toContain(lines);
      expect(text).not.toContain('talk_notes.pdf');
    }
    // Gone to the assistant and back: the offer says where the visitor is, and the dialog is as left.
    await page.getByTestId('ask-close').click();
    await expect(page.getByTestId('ask-open')).toHaveText('Paste the answer');
    await page.getByTestId('ask-open').click();
    await expect(page.getByTestId('prompt-copy')).toHaveText('Copied');

    // A wrong answer: for other page counts. Nothing can be shown, and it says how to mend it.
    await box(page).fill(answer(block('plain.pdf', 7), block('untitled-deck.pdf', 30)));
    await expect(page.getByTestId('sections-show')).toHaveCount(0);
    await expect(page.getByTestId('sections-problems')).toContainText('plain.pdf: These sections were made for 7 pages; this PDF has 5.');
    await expect(page.getByTestId('mend-text')).toContainText('Please send the complete answer again');
    // A cut-off answer: what is whole can be shown, what is missing is named.
    await box(page).fill(answer(block('plain.pdf', 5)));
    await expect(page.getByTestId('answer-found')).toContainText('2 chapters for 1 of 2 PDFs');
    await expect(page.getByTestId('sections-problems')).toContainText('untitled-deck.pdf: the answer has no sections for it.');
    // A good answer.
    await box(page).fill(answer(block('plain.pdf', 5), block('untitled-deck.pdf', 36)));
    await expect(page.getByTestId('sections-problems')).toHaveCount(0);
    await expect(page.getByTestId('answer-found')).toContainText('4 chapters for all 2 PDFs');
    await page.getByTestId('sections-show').click();

    await expect(dialog(page)).toHaveJSProperty('open', false);
    await expect(page.getByTestId('proposal')).toContainText('From the assistant: sections for 2 PDFs.');
    await expect(page.getByTestId('proposal-keep')).toBeFocused();
    await expect(page.getByTestId('gain')).toBeHidden();
    // Taken back as a whole, and brought again.
    await page.getByTestId('proposal-undo').click();
    await expect(page.getByTestId('proposal')).toBeHidden();
    await expect(page.getByTestId('ask-open')).toBeFocused();
    await page.getByTestId('ask-open').click();
    await box(page).fill(answer(block('plain.pdf', 5), block('untitled-deck.pdf', 36)));
    await page.getByTestId('sections-show').click();
    await page.getByTestId('proposal-keep').click();
    await expect(page.getByTestId('proposal')).toBeHidden();
    await card(page, 'plain.pdf').click();
    await expect.poll(() => sections(page)).toBeGreaterThan(1);
    await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
  });
});

test('leads by keyboard through a lecture opened from the list', async ({ page }) => {
  await open(page);
  await pick(page, 'Module_1.pdf', 'Module_2.pdf');
  await expect(page.getByTestId('lecture-open')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(viewer(page)).toBeFocused();
  await expect(page.getByTestId('sections-add')).toHaveText('Add sections');
  await page.evaluate(() => {
    navigator.clipboard.writeText = async (text) => { (window as unknown as { __copied: string }).__copied = text; };
  });
  await tabTo(page, 'sections-add');
  await page.keyboard.press('Enter');
  // The dialog opens on the step to do.
  await expect(page.getByTestId('prompt-copy')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('prompt-copy')).toHaveText('Copied');
  const pages = await page.evaluate(() => document.querySelector('sectile-viewer')!.model!.sources.map((source) => source.numPages));
  expect(await page.evaluate(() => (window as unknown as { __copied: string }).__copied)).toContain(`file: Module_2.pdf\npages: ${pages[1]}`);
  await tabTo(page, 'sections-text');
  await page.keyboard.insertText(answer(`file: Module_1.pdf\npages: ${pages[0]}\n1 Opening\n  1 Welcome\n`, `file: Module_2.pdf\npages: ${pages[1]}\n1 Closing\n  1 Goodbye\n`));
  await expect(page.getByTestId('answer-found')).toContainText('2 chapters for all 2 PDFs');
  await tabTo(page, 'sections-show');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('structure')).toBeHidden();
  await expect(page.getByTestId('note')).toContainText('2 chapters added to 2 PDFs.');
  await expect(page.locator('sectile-viewer .row.heading.rank-2').first()).toBeAttached();
  // The list keeps them for the next time the lecture is opened.
  await page.goBack();
  await page.getByTestId('lecture-open').click();
  await expect(page.locator('sectile-viewer .row.heading.rank-2').first()).toBeAttached();
});

test('leads by touch through one PDF on a phone, in a sheet as high as the screen', async ({ browser, browserName, baseURL }) => {
  test.skip(browserName !== 'chromium', 'Firefox has no mobile emulation');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await context.newPage();
  await open(page);
  await pick(page, 'plain.pdf');
  await page.getByTestId('open-only').tap();
  await expect(page.getByTestId('sections-add')).toHaveText('Add sections');
  await page.getByTestId('sections-add').tap();
  const sheet = (await page.getByTestId('structure').boundingBox())!;
  expect([Math.round(sheet.width), Math.round(sheet.height)]).toEqual([390, 844]);
  await page.getByTestId('prompt-copy').tap();
  await expect(page.getByTestId('step-2')).toHaveAttribute('aria-current', 'step');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('file: plain.pdf\npages: 5');
  // The box is in view under the steps, without scrolling.
  await expect(box(page)).toBeInViewport({ ratio: 1 });
  // A wrong answer: sections of another PDF. Then a cut-off one, without an entry. Then a good one.
  await box(page).fill(answer(block('other.pdf', 9), block('more.pdf', 3)));
  await expect(page.getByTestId('sections-problems')).toContainText('none for plain.pdf');
  await box(page).fill('sectile: 1\nfile: plain.pdf\npages: 5\n');
  await expect(page.getByTestId('sections-problems')).toContainText('No line of this text is an entry.');
  await expect(page.getByTestId('sections-show')).toHaveCount(0);
  await box(page).fill(answer(block('plain.pdf', 5)));
  await expect(page.getByTestId('answer-found')).toContainText('2 chapters for 5 pages');
  await page.getByTestId('sections-show').tap();
  await expect(page.getByTestId('structure')).toBeHidden();
  await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByTestId('note-action').tap();
  await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
  await context.close();
});

test('keeps what an answer pasted for one PDF holds for the others', async ({ page }) => {
  await open(page);
  await pick(page, 'plain.pdf', 'untitled-deck.pdf');
  await covered(page, 2);
  await card(page, 'plain.pdf').click();
  await page.getByTestId('sections-add').click();
  await box(page).fill(answer(block('plain.pdf', 5), block('untitled-deck.pdf', 36)));
  await page.getByTestId('sections-show').click();
  await expect(page.getByTestId('status')).toHaveText('The answer holds sections for 1 other PDF: kept for it.');
  await page.getByTestId('all-pdfs').click();
  await card(page, 'untitled-deck.pdf').click();
  await expect.poll(() => sections(page)).toBeGreaterThan(1);
});

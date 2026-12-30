/* The ways to the assistant for tags: from the tag panel, by hand or with AI, and from "With AI" in the line of editing. */
import { expect, type Page } from '@playwright/test';
import { done, line, startEditing } from './edit-helpers.js';
import { card, covered, group, open, pick, pickOpen, test } from './web-helpers.js';

const shown = (page: Page) => page.locator('sectile-viewer:not([hidden])');
const panel = (page: Page) => shown(page).getByTestId('tag-panel');
const add = (page: Page) => shown(page).getByTestId('tags-add');
const hand = (page: Page) => shown(page).getByTestId('tags-hand');
const ai = (page: Page) => shown(page).getByTestId('tags-ai');
const button = (page: Page) => shown(page).getByTestId('edit-ask');
const menu = (page: Page) => shown(page).getByTestId('edit-ai');
const sections = (page: Page) => shown(page).getByTestId('edit-ai-sections');
const tags = (page: Page) => shown(page).getByTestId('edit-ai-tags');
const dialog = (page: Page) => shown(page).getByTestId('tag-ask');
const tagCount = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.model!.tags.length);

const answer = (file: string, pages: number) => `sectile: 1\nfile: ${file}\npages: ${pages}\ntag Summary: 1-2\n`;

async function shownPdf(page: Page, file: string): Promise<void> {
  await open(page);
  await pickOpen(page, file);
  await expect(shown(page).locator('.tile').first()).toBeVisible();
}

/** Pastes an answer and takes it: the tags are there. */
async function paste(page: Page, text: string): Promise<void> {
  const before = await tagCount(page);
  await shown(page).getByTestId('tag-answer').fill(text);
  await shown(page).getByTestId('tag-answer-add').click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(line(page)).toContainText('added');
  await expect.poll(() => tagCount(page)).toBe(before + 1);
}

test('PDF without tags: two presses lead from the tag panel to the steps for tags, and the pasted answer tags the pages', async ({ page }) => {
  await shownPdf(page, 'plain.pdf');
  await shown(page).getByTestId('tags-toggle').click();
  await expect(shown(page).getByTestId('tags-none')).toHaveText('No tags yet.');
  await expect(add(page)).toContainText('Add tags');
  await expect(add(page)).not.toHaveClass(/calm/);
  await expect(hand(page)).toHaveText(/By hand\s*Select pages, then type a tag for them\./);
  await expect(ai(page)).toHaveText(/With AI\s*An assistant you choose proposes tags; the PDF, or text from it, is sent there\./);
  await ai(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(dialog(page).getByRole('heading')).toHaveText('Add tags with an assistant');
  await expect(shown(page).getByTestId('tag-wanted')).toBeFocused();
  await expect(done(page)).toBeVisible();
  await paste(page, answer('plain.pdf', 5));
});

test('PDF with tags of its own: "Add tags" stands below them, quieter, and leads the same way', async ({ page }) => {
  await shownPdf(page, 'tags.pdf');
  await shown(page).getByTestId('tags-toggle').click();
  await expect(shown(page).getByTestId('tag-chip')).toHaveCount(5);
  await expect(add(page)).toHaveClass(/calm/);
  await expect(hand(page)).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
  await ai(page).click();
  await expect(dialog(page)).toBeVisible();
  await paste(page, answer('tags.pdf', 90));
});

test('"With AI" in the line opens a menu of what an assistant writes; sections that the PDF brings are greyed with the reason', async ({ page }) => {
  await shownPdf(page, 'tags.pdf');
  await startEditing(page);
  await expect(button(page)).toHaveText('With AI');
  await button(page).click();
  await expect(menu(page)).toBeVisible();
  await expect(sections(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(sections(page)).toContainText('This PDF has sections of its own.');
  await sections(page).click({ force: true });
  await expect(menu(page)).toBeVisible();
  await expect(tags(page)).toContainText('Kinds of page, such as examples or exercises.');
  // A press beside it closes it.
  await shown(page).getByTestId('edit-said').click();
  await expect(menu(page)).toHaveCount(0);
  await button(page).click();
  await tags(page).click();
  await paste(page, answer('tags.pdf', 90));
});

test('by keyboard: the panel, the menu, its arrows and Escape', async ({ page }) => {
  await shownPdf(page, 'bare-deck.pdf');
  await shown(page).getByTestId('tags-toggle').focus();
  await page.keyboard.press('Enter');
  await hand(page).focus();
  await page.keyboard.press('Enter');
  await expect(shown(page).getByTestId('tag-typed')).toBeFocused();
  await expect(panel(page)).toHaveCount(0);
  await button(page).focus();
  await page.keyboard.press('Enter');
  await expect(sections(page)).toBeFocused();
  await expect(sections(page)).toContainText('Chapters and sections for the table of contents.');
  await page.keyboard.press('ArrowDown');
  await expect(tags(page)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(sections(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect(button(page)).toBeFocused();
  await expect(done(page)).toBeVisible();
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(shown(page).getByTestId('tag-wanted')).toBeFocused();
  await page.keyboard.press('Escape');
  // The browser gives the focus back at once, but says that the dialog closed a frame later, and the
  // viewer then puts the focus on the button: a menu opened in between would lose it.
  await expect(shown(page).getByTestId('tag-ask')).toHaveCount(0);
  await expect(button(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(shown(page).getByTestId('structure').locator('h2')).toHaveText('Add sections with an assistant');
});

test('a viewer that offers no sections: the button asks for tags at once, and says so', async ({ page }) => {
  await shownPdf(page, 'plain.pdf');
  await page.evaluate(() => { document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.missingFeatures = 'hide'; });
  await startEditing(page);
  await expect(button(page)).toHaveText('Tags with AI');
  await button(page).click();
  await expect(menu(page)).toHaveCount(0);
  await expect(dialog(page)).toBeVisible();
});

test('an overview of several PDFs: from the tag panel to the pasted answer', async ({ page }) => {
  await open(page);
  await pick(page, 'Module_1.pdf', 'Module_2.pdf');
  await covered(page, 2);
  await group(page);
  await page.getByTestId('lecture-open').click();
  await expect(shown(page).locator('.tile').first()).toBeVisible();
  await shown(page).getByTestId('tags-toggle').click();
  await ai(page).click();
  const pages = await page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.model!.sources.map((source) => source.numPages));
  await paste(page, `sectile: 1\nfile: Module_1.pdf\npages: ${pages[0]}\ntag Summary: 1\n\nfile: Module_2.pdf\npages: ${pages[1]}\ntag Summary: 1\n`);
});

test.describe('on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 780 } });

  test('both ways are in view one below the other; the line keeps one row and its menu stays on the screen', async ({ page }) => {
    await open(page);
    await pick(page, 'bare-deck.pdf');
    await covered(page, 1);
    await card(page, 'bare-deck.pdf').tap();
    await expect(shown(page).locator('.tile').first()).toBeVisible();
    await shown(page).getByTestId('tags-toggle').tap();
    for (const way of [hand(page), ai(page)]) await expect(way).toBeInViewport({ ratio: 1 });
    const [first, second] = [(await hand(page).boundingBox())!, (await ai(page).boundingBox())!];
    expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
    await ai(page).tap();
    await expect(dialog(page)).toBeVisible();
    await shown(page).getByTestId('tag-ask-close').tap();
    const tops = await Promise.all(['edit-tag', 'edit-here', 'edit-ask', 'edit-done', 'edit-undo'].map(async (id) => (await shown(page).getByTestId(id).boundingBox())!.y));
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(12);
    await button(page).tap();
    for (const item of [sections(page), tags(page)]) {
      await expect(item).toBeInViewport({ ratio: 1 });
      expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    }
    await tags(page).tap();
    await paste(page, answer('bare-deck.pdf', await page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.model!.numPages)));
  });
});

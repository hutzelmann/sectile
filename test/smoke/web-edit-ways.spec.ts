/* "Add sections" where a PDF has none: the dialog first offers both ways, by hand and with AI, each with what it takes. */
import { expect, type Page } from '@playwright/test';
import { done, edit, headings, levelButton, line, name, startEditing, tile } from './edit-helpers.js';
import { group, open, pick, pickOpen, test } from './web-helpers.js';

const shown = (page: Page) => page.locator('sectile-viewer:not([hidden])');
const add = (page: Page) => shown(page).getByTestId('sections-add');
const dialog = (page: Page) => shown(page).getByTestId('structure');
const hand = (page: Page) => shown(page).getByTestId('way-hand');
const ai = (page: Page) => shown(page).getByTestId('way-ai');
const back = (page: Page) => shown(page).getByTestId('ways-back');
const copy = (page: Page) => shown(page).getByTestId('prompt-copy');

async function bare(page: Page): Promise<void> {
  await open(page);
  await pickOpen(page, 'bare-deck.pdf');
  await expect(shown(page).locator('.tile').first()).toBeVisible();
}

test('"Add sections" says what is missing and offers both ways alike; "With AI" leads to the steps and back', async ({ page }) => {
  await bare(page);
  await add(page).focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page).locator('h2')).toHaveText('Add sections');
  await expect(shown(page).getByTestId('structure-lack')).toContainText('This PDF has no sections.');
  await expect(shown(page).getByTestId('structure-lack')).toContainText('With sections you get a table of contents');
  await expect(hand(page)).toHaveText(/By hand\s*Select a page, start a chapter or section there, type its name\. Good for a few headings\./);
  await expect(ai(page)).toHaveText(/With AI\s*You give a prompt to an assistant of your choice and paste its answer\. The PDF, or text from it, is sent there\. Good for many pages\./);
  // No prompt yet, and nothing that belongs to the assistant alone.
  await expect(copy(page)).toHaveCount(0);
  await expect(shown(page).getByTestId('ask-tags')).toHaveCount(0);
  // Of one rank: the same size and the same look.
  const looks = await Promise.all([hand(page), ai(page)].map((button) => button.evaluate((el) => { const style = getComputedStyle(el); return [style.backgroundColor, style.borderColor, style.fontWeight, Math.round(el.getBoundingClientRect().width)].join(); })));
  expect(looks[0]).toBe(looks[1]);
  // The keyboard stands on the first way; Tab leads to the second, Enter to the steps, on the step to do.
  await expect(hand(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(ai(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog(page).locator('h2')).toHaveText('Add sections with an assistant');
  await expect(copy(page)).toBeFocused();
  await expect(shown(page).getByTestId('ask-tags')).toBeVisible();
  await back(page).click();
  await expect(dialog(page).locator('h2')).toHaveText('Add sections');
  await expect(ai(page)).toBeFocused();
  await expect(copy(page)).toHaveCount(0);
  // Escape closes, with the focus back on the button; opened again, the choice is there again.
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(add(page)).toBeFocused();
  await add(page).click();
  await expect(hand(page)).toBeVisible();
});

test('"By hand" closes the dialog and begins editing at the first thing to do; the first chapter is started from there', async ({ page }) => {
  await bare(page);
  await add(page).click();
  await hand(page).click();
  await expect(dialog(page)).toBeHidden();
  await expect(edit(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(line(page)).toHaveText('Select a page, then press “Section here”: a chapter or section starts there.');
  // The keys stand on the first page: Space selects it, S starts a section there.
  await expect(tile(page, '1')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('s');
  await expect(name(page)).toBeFocused();
  await page.keyboard.type('Agenda');
  await page.keyboard.press('Enter');
  await expect.poll(() => headings(page)).toEqual(['1 Agenda']);
  // With sections there the button offers no ways any more.
  await done(page).click();
  await expect(add(page)).toHaveCount(0);
});

test('who has chosen is not asked again: a copied prompt waits for its answer, and "Sections" under "With AI" in the line leads to the steps at once', async ({ page }) => {
  await bare(page);
  await page.evaluate(() => { navigator.clipboard.writeText = async () => undefined; });
  await add(page).click();
  await ai(page).click();
  await copy(page).click();
  await page.keyboard.press('Escape');
  await expect(add(page)).toHaveText('Paste the answer');
  await add(page).click();
  await expect(shown(page).getByTestId('sections-text')).toBeVisible();
  await expect(hand(page)).toHaveCount(0);
  await expect(back(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  // From the line of editing: the assistant was chosen there.
  await page.reload();
  await pickOpen(page, 'bare-deck.pdf');
  await expect(shown(page).locator('.tile').first()).toBeVisible();
  await startEditing(page);
  await shown(page).getByTestId('edit-ask').click();
  await shown(page).getByTestId('edit-ai-sections').click();
  await expect(dialog(page).locator('h2')).toHaveText('Add sections with an assistant');
  await expect(copy(page)).toBeVisible();
  await expect(hand(page)).toHaveCount(0);
  await expect(back(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  // While editing, "Add sections" still offers both; by hand goes on where the reader is.
  await tile(page, '4').click();
  await add(page).click();
  await hand(page).click();
  await expect(line(page)).toHaveText('Press “Section here”: a chapter or section starts at the selected page.');
  await expect(levelButton(page)).toBeVisible();
});

test('the buttons that stand in for the contents and for folding offer both ways too', async ({ page }) => {
  await bare(page);
  for (const stand of ['toc-toggle', 'collapse-all']) {
    await shown(page).getByTestId(stand).click();
    await expect(hand(page)).toBeVisible();
    await expect(ai(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
  }
});

test('several PDFs without sections: both ways, and by hand a section starts in one of them', async ({ page }) => {
  await open(page);
  await pick(page, 'Module_1.pdf', 'Module_2.pdf');
  // Adding makes no group: the reader takes the one the names suggest.
  await group(page);
  await page.getByTestId('lecture-open').click();
  await expect(shown(page).locator('.tile').first()).toBeVisible();
  await add(page).click();
  await expect(shown(page).getByTestId('structure-lack')).toHaveText(/These PDFs have no sections\.\s*With sections you get a table of contents, and sections you can collapse\./);
  await ai(page).click();
  await expect(copy(page)).toBeVisible();
  await back(page).click();
  await hand(page).click();
  await expect(dialog(page)).toBeHidden();
  await expect(edit(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(line(page)).toContainText('Select a page');
});

test('on a phone both ways are in view, one below the other, and "By hand" leads to the pages', async ({ browser, browserName, baseURL }) => {
  test.skip(browserName !== 'chromium', 'Firefox has no mobile emulation');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL });
  const page = await context.newPage();
  await bare(page);
  await add(page).tap();
  for (const way of [hand(page), ai(page)]) await expect(way).toBeInViewport({ ratio: 1 });
  const [first, second] = [(await hand(page).boundingBox())!, (await ai(page).boundingBox())!];
  expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
  expect(first.height).toBeGreaterThanOrEqual(44);
  await hand(page).tap();
  await expect(dialog(page)).toBeHidden();
  await expect(line(page)).toHaveText('Select a page, then press “Section”: a chapter or section starts there.');
  await tile(page, '2').tap();
  await shown(page).getByTestId('edit-here').tap();
  await expect(name(page)).toBeFocused();
  await context.close();
});

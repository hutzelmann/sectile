import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { PdfFacts } from '../../src/core/features.js';
import { sectionsPrompt } from '../../src/core/prompt.js';
import { parseSections } from '../../src/core/sections.js';
import { cards, open, outlineFrom, sectionsText } from './sections-helpers.js';

/** The viewer's element, as far as these tests use it. */
interface Viewer extends Element {
  outline: unknown;
  model: { headings: unknown[] } | null;
  structureFacts: PdfFacts | null;
}

const headings = (page: Page) => page.evaluate(() => document.querySelector<Viewer>('sectile-viewer')!.model?.headings.length);

const give = (page: Page, outline: unknown) =>
  page.evaluate((items) => { document.querySelector<Viewer>('sectile-viewer')!.outline = items; }, outline);

test.describe('an outline given by the host', () => {
  test('takes the place of the bookmarks and can be taken away', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.evaluate(() => {
      const seen = window as unknown as { given: boolean[] };
      seen.given = [];
      document.addEventListener('outlinechange', (event) => seen.given.push((event as CustomEvent<{ given: boolean }>).detail.given));
    });
    await expect.poll(() => headings(page)).toBe(0);
    await give(page, outlineFrom('flat-deck', 'flat-deck.pdf', 36));
    await expect.poll(() => headings(page)).toBe(8);
    await expect(page.getByTestId('toc-toggle')).toBeVisible();
    await page.getByTestId('toc-toggle').click();
    await expect(page.getByTestId('toc').locator('.toc-entry.rank-1')).toHaveCount(4);
    await give(page, null);
    await expect.poll(() => headings(page)).toBe(0);
    await expect.poll(() => page.evaluate(() => (window as unknown as { given: boolean[] }).given)).toEqual([true, false]);
  });

  /**
   * The page with the PDF held back, so that the outline is changed before anything of it is
   * there; `release` lets it through. `said` is what `outlinechange` told so far.
   */
  async function held(page: Page): Promise<{ release: () => void; said: () => Promise<boolean[]> }> {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    // The page would give the sections file beside the PDF as an outline of its own.
    await page.route(/sections\.txt$/, (route) => route.fulfill({ status: 404 }));
    await page.route('**/flat-deck.pdf', async (route) => {
      await gate;
      await route.continue();
    });
    await page.addInitScript(() => {
      const seen = window as unknown as { given: boolean[]; ready: number };
      seen.given = [];
      seen.ready = 0;
      document.addEventListener('outlinechange', (event) => seen.given.push((event as CustomEvent<{ given: boolean }>).detail.given));
      document.addEventListener('ready', () => { seen.ready++; });
    });
    await page.goto('./?file=flat-deck.pdf');
    await page.waitForFunction(() => !!document.querySelector<Viewer>('sectile-viewer')?.shadowRoot);
    return { release, said: () => page.evaluate(() => (window as unknown as { given: boolean[] }).given) };
  }

  const ready = (page: Page) => expect.poll(() => page.evaluate(() => (window as unknown as { ready: number }).ready)).toBeGreaterThan(0);

  test('says once that it was taken away while the PDF was still loading', async ({ page }) => {
    const { release, said } = await held(page);
    await give(page, outlineFrom('flat-deck', 'flat-deck.pdf', 36));
    await give(page, null);
    release();
    await ready(page);
    await expect.poll(said).toEqual([false]);
    expect(await headings(page)).toBe(0);
  });

  test('says that it was taken away also where the PDF was loaded with it', async ({ page }) => {
    const { release, said } = await held(page);
    await give(page, outlineFrom('flat-deck', 'flat-deck.pdf', 36));
    release();
    await ready(page);
    await expect.poll(said).toEqual([true]);
    await give(page, null);
    await expect.poll(said).toEqual([true, false]);
    await expect.poll(() => headings(page)).toBe(0);
  });

  test('counts the facts of the PDF shown', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await expect.poll(() => page.evaluate(() => document.querySelector<Viewer>('sectile-viewer')!.structureFacts))
      .toMatchObject({ pages: 36, headings: 0, leaves: 36, linked: 0 });
  });

  test('leaves a slide without a title with its number alone', async ({ page }) => {
    await open(page, 'untitled-deck.pdf');
    await give(page, outlineFrom('untitled-deck', 'untitled-deck.pdf', 36));
    await expect(page.getByTestId('toc-toggle')).toBeVisible();
    await expect(cards(page).nth(4).locator('.label')).toHaveText('5');
    await expect(cards(page).nth(4).locator('.title')).toHaveText('');
  });
});

test.describe('what a PDF without sections shows in the toolbar', () => {
  const toc = (page: Page) => page.getByTestId('toc-toggle');
  const fold = (page: Page) => page.getByTestId('collapse-all');

  test('has both controls dimmed, reached with Tab (scenario: A PDF without sections)', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await expect(toc(page)).toHaveAccessibleName('Table of contents: not in this PDF. How to add it');
    await expect(fold(page)).toHaveAccessibleName('Folding sections: not in this PDF. How to add it');
    await expect(toc(page)).toBeEnabled();
    await toc(page).focus();
    for (let i = 0; i < 12 && !(await fold(page).evaluate((node) => node.matches(':focus'))); i++) await page.keyboard.press('Tab');
    await expect(fold(page)).toBeFocused();
    await toc(page).focus();
    await page.keyboard.press('Enter');
    await expect(toc(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(fold(page)).toHaveAttribute('aria-expanded', 'false');
  });

  test('has the usual controls with sections (scenario: A PDF with sections)', async ({ page }) => {
    await open(page, 'marp.pdf');
    await expect(toc(page)).toBeVisible();
    await expect(toc(page)).not.toHaveAttribute('data-missing');
    await expect(fold(page)).not.toHaveAttribute('data-missing');
  });

  test('has none with missing-features="hide"', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await expect(toc(page)).toBeVisible();
    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('missing-features', 'hide'));
    await expect(toc(page)).toHaveCount(0);
    await expect(fold(page)).toHaveCount(0);
  });

  test('has one way to them in a narrow viewer: "Add sections", without the controls marked as missing', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page, 'flat-deck.pdf');
    await expect(page.getByTestId('sections-add')).toBeVisible();
    await expect(toc(page)).toHaveCount(0);
    await expect(fold(page)).toHaveCount(0);
  });
});

test.describe('the panel about what is missing', () => {
  const panel = (page: Page) => page.getByTestId('structure');

  test('says what a PDF with flat bookmarks lacks (scenarios: Pressed, Flat bookmarks)', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    // The button in the accent says by its name what one gets; the dashed ones lead to the same place.
    await expect(page.getByTestId('sections-add')).toHaveAccessibleName('Add sections');
    await page.getByTestId('toc-toggle').click();
    await expect(panel(page)).toHaveAccessibleName('Add sections with an assistant');
    await expect(panel(page)).toHaveJSProperty('open', true);
    await expect(page.getByTestId('prompt-copy')).toBeFocused();
    await expect(panel(page)).toContainText('This PDF has no sections. It has a bookmark for every page, all on one level.');
    await expect(panel(page)).toContainText('a table of contents, a colour for each chapter, and sections you can collapse');
    await expect(page.getByTestId('toc')).toHaveCount(0);
    // The step to do stands out, and the box for the answer is in view without scrolling.
    await expect(page.getByTestId('step-1')).toHaveAttribute('aria-current', 'step');
    await expect(page.getByTestId('sections-text')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await page.getByTestId('sections-add').click();
    await expect(panel(page)).toHaveJSProperty('open', true);
  });

  test('closes with Escape and returns the focus (scenario: Escape)', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.getByTestId('collapse-all').click();
    await expect(page.getByTestId('prompt-copy')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel(page)).toBeHidden();
    await expect(page.getByTestId('collapse-all')).toBeFocused();
  });

  test('closes with a press beside it, and keeps what was typed', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.getByTestId('toc-toggle').click();
    await expect(panel(page)).toBeVisible();
    await page.getByTestId('sections-text').fill('1 Half an answer');
    await page.mouse.click(20, 700);
    await expect(panel(page)).toBeHidden();
    await page.getByTestId('sections-add').click();
    await expect(page.getByTestId('sections-text')).toHaveValue('1 Half an answer');
  });

  test('is not open and nothing is said by itself (scenario: Opening a PDF without anything)', async ({ page }) => {
    await open(page, 'bare-deck.pdf');
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await expect(page.getByTestId('collapse-all')).toHaveAttribute('data-missing');
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByTestId('note')).toBeHidden();
    await page.getByTestId('toc-toggle').click();
    await expect(panel(page)).toContainText('It has no bookmarks.');
  });

  test('leaves what else a PDF can carry to "About this PDF", which says nothing of sections (scenario: Only tags are missing)', async ({ page }) => {
    await open(page, 'marp.pdf');
    // Nothing about sections is missing: no button for them.
    await expect(page.getByTestId('sections-add')).toHaveCount(0);
    await page.getByTestId('info-toggle').click();
    const others = page.getByTestId('structure-others');
    await expect(others).not.toHaveAttribute('open');
    await others.locator('summary').click();
    await expect(others).toContainText('Tags');
    await expect(page.getByTestId('info')).not.toContainText(/no sections/i);
  });

  test('says nothing of sections in "About this PDF" where they are missing', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info')).toBeVisible();
    await expect(page.getByTestId('info')).not.toContainText(/sections: how|prompt/i);
    await expect(page.getByTestId('structure-line')).toHaveCount(0);
  });

  test('has no line with missing-features="hide"', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('missing-features', 'hide'));
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info')).toBeVisible();
    await expect(page.getByTestId('structure-others')).toHaveCount(0);
    await expect(page.getByTestId('sections-add')).toHaveCount(0);
  });
});

test.describe('the prompt in the panel', () => {
  const prompt = (page: Page) => page.getByTestId('prompt');
  const carries = (page: Page) => page.getByTestId('prompt-carries');

  async function panelOf(page: Page, file: string): Promise<void> {
    await open(page, file);
    await page.getByTestId('toc-toggle').click();
    // The prompt can be read before it is copied.
    await page.getByTestId('structure').getByText('Read the prompt').click();
    await expect(prompt(page)).toBeVisible();
  }

  const facts = (page: Page) => page.evaluate(() => document.querySelector<Viewer>('sectile-viewer')!.structureFacts);

  test('names the PDF and holds no text of its slides at first (scenarios: Generated, At first)', async ({ page }) => {
    await panelOf(page, 'flat-deck.pdf');
    await expect(page.getByTestId('carry-none')).toBeChecked();
    await expect(page.getByTestId('structure').locator('label', { has: page.getByTestId('carry-none') })).toContainText('Attach the PDF yourself Recommended');
    // The recommended choice needs no word about what the prompt holds; the other choices say it.
    await expect(carries(page)).toHaveCount(0);
    await expect(page.getByTestId('names-from')).toHaveCount(0);
    const text = await prompt(page).inputValue();
    expect(text).toContain('file: flat-deck.pdf\npages: 36');
    expect(text).toContain('36 bookmarks on one level');
    expect(text).toContain('the last page of flat-deck.pdf is 36');
    expect(text).toBe(sectionsPrompt([{ name: 'flat-deck.pdf', facts: (await facts(page))! }]));
  });

  test('copies what is shown, without a request (scenario: Copied)', async ({ page, context, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await panelOf(page, 'flat-deck.pdf');
    await expect(page.getByTestId('carry-text')).toBeEnabled();
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));
    await page.getByTestId('prompt-copy').click();
    // Confirmed on the button; the next step stands out, and the button in the toolbar leads back.
    await expect(page.getByTestId('prompt-copy')).toHaveText('Copied');
    await expect(page.getByTestId('step-2')).toHaveAttribute('aria-current', 'step');
    await expect(page.getByTestId('step-1')).toHaveClass(/done/);
    await expect(page.getByTestId('step-attach')).toContainText('It is sent to the assistant and may leave your device.');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('sections-add')).toHaveAccessibleName('Paste the answer');
    await page.getByTestId('sections-add').click();
    if (browserName === 'chromium') {
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await prompt(page).inputValue());
    }
    expect(requests).toEqual([]);
  });

  test('carries titles or first words only when chosen (scenario: Titles added)', async ({ page }) => {
    await panelOf(page, 'flat-deck.pdf');
    await page.getByTestId('carry-titles').check();
    await expect(carries(page)).toContainText('the titles of 36 pages');
    await expect(prompt(page)).toHaveValue(/You do not get the PDF/);
    await expect(page.getByTestId('step-attach')).toContainText('Do not attach the PDF: the prompt holds what the assistant needs. That text is sent to the assistant and may leave your device.');
    await page.getByTestId('carry-text').check();
    await expect(carries(page)).toContainText('the first words of 36 pages');
  });

  test('offers no titles where the PDF has none (scenario: No titles to add)', async ({ page }) => {
    // Its slides have heading lines: without reading them the PDF names no slide.
    await open(page, 'bare-deck.pdf');
    await page.evaluate(() => { (document.querySelector('sectile-viewer') as Viewer & { noReadTitles: boolean }).noReadTitles = true; });
    await expect(page.getByTestId('search-status')).toHaveText('');
    await page.getByTestId('toc-toggle').click();
    await expect(page.getByTestId('carry-text')).toBeVisible();
    await expect(page.getByTestId('carry-titles')).toHaveCount(0);
  });
});

test.describe('sections from a pasted text', () => {
  const panel = (page: Page) => page.getByTestId('structure');
  const box = (page: Page) => page.getByTestId('sections-text');

  /** Pastes a text; what fits is shown, and the dialog is opened again to look at what it says of it. */
  async function paste(page: Page, text: string, file = 'flat-deck.pdf', again = true): Promise<void> {
    await open(page, file);
    await page.getByTestId('toc-toggle').click();
    await box(page).fill(text);
    // Checked as it is pasted: only a text that fits can be shown.
    if (await page.getByTestId('sections-show').count() === 0) return;
    await page.getByTestId('sections-show').click();
    await expect(panel(page)).toBeHidden();
    if (again) await page.getByTestId('sections-add').click();
  }

  test('are checked as they are pasted and shown with one press (scenario: Shown at once)', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.getByTestId('toc-toggle').click();
    await box(page).fill(sectionsText('flat-deck'));
    await expect(page.getByTestId('answer-found')).toContainText('4 chapters, 4 sections for 36 pages');
    await expect(page.getByTestId('step-3')).toHaveAttribute('aria-current', 'step');
    // Nothing was copied here: the first two steps have no tick.
    await expect(page.getByTestId('step-1')).not.toHaveClass(/done/);
    await expect(page.getByTestId('step-2')).not.toHaveClass(/done/);
    await page.getByTestId('sections-show').click();
    // The dialog goes, the sections are there, and the button steps back.
    await expect(panel(page)).toBeHidden();
    await expect(page.getByTestId('note')).toContainText('4 chapters, 4 sections added.');
    await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
    await expect(page.getByTestId('sections-add')).toHaveAccessibleName('Sections');
    await page.getByTestId('sections-add').click();
    await expect(page.getByTestId('sections-result')).toHaveText('4 chapters, 4 sections; they name 32 of 36 pages.');
    await expect(panel(page)).toContainText('The sections shown come from the text you pasted.');
    await expect(page.getByTestId('sections-warnings')).toHaveCount(0);
    // Under the result, a button leads to the steps for another answer, which say what it replaces.
    await expect(page.getByTestId('sections-replace')).toHaveCount(0);
    await expect(page.getByTestId('sections-change')).toHaveText('Other sections with AI');
    await page.getByTestId('sections-change').click();
    await expect(page.getByTestId('sections-replace')).toHaveText('A new answer replaces the sections shown.');
    await expect(page.getByTestId('sections-result')).toHaveCount(0);
    await expect(box(page)).toBeVisible();
    // Without editing, the dialog is the one place that saves and removes them.
    await expect(page.getByTestId('sections-save')).toBeVisible();
    await expect(page.getByTestId('sections-remove')).toHaveText('Remove sections');
    await page.keyboard.press('Escape');
    // The table of contents has opened by itself: it is what was asked for.
    await expect(page.getByTestId('toc').locator('.toc-entry.rank-1')).toHaveCount(4);
  });

  test('say where many names repeat, with a request for better ones to copy (scenario: Names that repeat)', async ({ page, context, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page, 'repeats-deck.pdf');
    await page.getByTestId('toc-toggle').click();
    // What the assistant can do for the names is said with the choice made.
    await expect(page.getByTestId('names-from')).toHaveCount(0);
    await page.getByTestId('carry-titles').check();
    await expect(page.getByTestId('names-from')).toContainText('pages with the same title stay the same');
    await page.getByTestId('carry-none').check();
    await expect(page.getByTestId('names-from')).toHaveCount(0);
    const lines = ['1 Dough', '  1 Dough', '  2 Ingredients', '5 Kneading', '  5 Kneading', '  6 Kneading', '  7 Kneading', '10 Resting', '  10 Resting', '  11 Resting', '15 The oven', '  15 The oven', '  16 The oven', '  29 Questions'];
    await box(page).fill(`sectile: 1\nfile: repeats-deck.pdf\npages: 29\n${lines.join('\n')}\n`);
    await expect(page.getByTestId('answer-names')).toContainText('4 of 4 headings are named exactly like the first page below');
    await page.getByTestId('names-copy').click();
    await expect(page.getByTestId('names-copy')).toHaveText('Copied');
    if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Many names in your answer repeat.');
    // It does not stop them.
    await expect(page.getByTestId('sections-show')).toBeVisible();
  });

  test('warn of an answer that seems cut off, and show what there is', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.getByTestId('toc-toggle').click();
    await box(page).fill('```\nsectile: 1\nfile: flat-deck.pdf\npages: 36\n1 Start\n  1 First\n3 Next\n  3 Third\n  11 Exerc');
    await expect(page.getByTestId('answer-warnings')).toContainText('The last entry is page 11 of 36. The answer may be cut off.');
    await expect(page.getByTestId('sections-show')).toHaveText('Use these sections');
  });

  test('take a few entries on one level as headings, and refuse one per page', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.getByTestId('toc-toggle').click();
    await box(page).fill('sectile: 1\nfile: flat-deck.pdf\npages: 36\n1 Task 1\n9 Task 2\n20 Task 3\n');
    await expect(page.getByTestId('answer-found')).toContainText('3 chapters for 36 pages');
    await box(page).fill(`sectile: 1\nfile: flat-deck.pdf\npages: 36\n${Array.from({ length: 36 }, (_, i) => `${i + 1} Page ${i + 1}`).join('\n')}\n`);
    await expect(page.getByTestId('sections-problems')).toContainText('This text has no headings');
    await expect(page.getByTestId('answer-unread')).toBeVisible();
    await page.getByTestId('sections-text').fill('sectile: 1\nfile: flat-deck.pdf\npages: 36\n1 Task 1\n9 Task 2\n20 Task 3\n');
    await page.getByTestId('sections-show').click();
    await expect(page.getByTestId('toc').locator('.toc-entry.rank-1')).toHaveText([/Task 1/, /Task 2/, /Task 3/]);
  });

  test('are saved as a file of the sections format (scenario: Saved)', async ({ page }) => {
    await paste(page, sectionsText('flat-deck'));
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('sections-save').click()]);
    expect(download.suggestedFilename()).toBe('flat-deck.sections.txt');
    await expect(page.getByTestId('sections-saved')).toHaveText('Saved as “flat-deck.sections.txt”. Add it next time together with the PDF.');
    const saved = parseSections(readFileSync(await download.path(), 'utf8'));
    const pasted = parseSections(sectionsText('flat-deck'));
    expect(saved.files[0]).toMatchObject({ file: 'flat-deck.pdf', pages: 36 });
    expect(saved.files[0].lines.map(({ page: at, title }) => [at, title])).toEqual(pasted.files[0].lines.map(({ page: at, title }) => [at, title]));
  });

  test('are kept by the host page where it says so: with host-saves the dialog has no "Save as file" and says the page\'s sentence', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('host-saves', 'This page keeps them with the PDF.'));
    await page.getByTestId('toc-toggle').click();
    await box(page).fill(sectionsText('flat-deck'));
    await page.getByTestId('sections-show').click();
    await expect(page.getByTestId('note')).toContainText('added. This page keeps them with the PDF.');
    await expect(page.getByTestId('note')).not.toContainText('A reload forgets them');
    await page.getByTestId('sections-add').click();
    await expect(page.getByTestId('sections-kept')).toContainText('They are not in the PDF. This page keeps them with the PDF.');
    await expect(page.getByTestId('sections-save')).toHaveCount(0);
    await expect(page.getByTestId('sections-saved')).toHaveCount(0);
    await expect(page.getByTestId('sections-remove')).toBeVisible();
  });

  test('are taken back with one press (scenario: Undo)', async ({ page }) => {
    await paste(page, sectionsText('flat-deck'), 'flat-deck.pdf', false);
    await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
    await page.getByTestId('note-action').click();
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await expect(page.getByTestId('sections-add')).toHaveAccessibleName('Add sections');
    // The text is still there to be shown again.
    await page.getByTestId('sections-add').click();
    await expect(box(page)).toHaveValue(sectionsText('flat-deck'));
  });

  test('say how to mend a text that does not fit, to send to the assistant (scenario: Mend)', async ({ page, context, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await paste(page, sectionsText('flat-deck').replace('pages: 36', 'pages: 30'));
    await expect(page.getByTestId('sections-show')).toHaveCount(0);
    await expect(page.getByTestId('sections-problems')).toContainText('The answer counts 30 pages; this PDF has 36.');
    await expect(page.getByTestId('mend-text')).toContainText('Please send the complete answer again, corrected, in the same format.');
    // The button comes first; the sentence under it is cut after two lines, and whole in its tooltip.
    const mend = page.getByTestId('mend-text');
    expect(await mend.evaluate((quote) => quote.previousElementSibling?.getAttribute('data-testid'))).toBe('mend-copy');
    expect(await mend.getAttribute('title')).toBe(await mend.textContent());
    await expect(panel(page)).not.toContainText('To send to the assistant');
    await page.getByTestId('mend-copy').click();
    await expect(page.getByTestId('mend-copy')).toHaveText('Copied');
    if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('counts 30 pages');
    // Corrected in the box, it fits at once.
    await box(page).fill(sectionsText('flat-deck'));
    await expect(page.getByTestId('sections-problems')).toHaveCount(0);
    await expect(page.getByTestId('sections-show')).toBeVisible();
  });

  test('change nothing with a page that does not exist, and the text stays', async ({ page }) => {
    const lines = sectionsText('flat-deck').split('\n');
    lines[8] = lines[8].replace(/\d+/, '40');
    await paste(page, lines.join('\n'));
    await expect(page.getByTestId('sections-problems')).toContainText('Line 9: page 40, but the PDF has 36 pages.');
    await expect(box(page)).toHaveValue(lines.join('\n'));
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
  });

  test('say what looks wrong (scenario: A wrapper)', async ({ page }) => {
    const body = sectionsText('flat-deck').split('\n').filter((line) => /^\s*\d/.test(line)).map((line) => `  ${line}`);
    await paste(page, ['1 Everything', ...body].join('\n'));
    await expect(page.getByTestId('sections-warnings')).toContainText('One chapter holds nearly every page.');
  });

  test('can be removed, and are gone with another PDF (scenarios: Removed, Reload)', async ({ page }) => {
    await paste(page, sectionsText('flat-deck'));
    await page.getByTestId('sections-remove').click();
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await expect(box(page)).toHaveValue(sectionsText('flat-deck'));
    await page.getByTestId('sections-show').click();
    await page.getByTestId('sections-add').click();
    await expect(page.getByTestId('sections-result')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.evaluate(() => { document.querySelector('sectile-viewer')!.setAttribute('src', 'bare-deck.pdf'); });
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await page.getByTestId('toc-toggle').click();
    await expect(box(page)).toHaveValue('');
  });

  test('take the block with as many pages for a PDF of another name, and say so', async ({ page }) => {
    await paste(page, sectionsText('talk'), 'pptx.pdf');
    await expect(page.getByTestId('sections-note')).toHaveText('Taken from the sections for talk_part1.pdf, which has the same number of pages.');
  });

  test('take no block of other page counts', async ({ page }) => {
    await paste(page, sectionsText('talk'), 'bare-deck.pdf');
    await expect(page.getByTestId('sections-problems')).toContainText('none for bare-deck.pdf');
  });

  test('keep the reader\'s place and selection', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as { selection: string }).selection = '5-7'; });
    await page.getByTestId('toc-toggle').click();
    await box(page).fill(sectionsText('flat-deck'));
    await page.getByTestId('sections-show').click();
    await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
    expect(await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { selection: string }).selection)).toBe('5-7');
  });
});

test.describe('sections that no longer fit', () => {
  /** The fixture text with every page number one too low, as the numbers printed on slides are. */
  const printed = sectionsText('flat-deck').replace(/^([ \t]*)(\d+) /gm, (_, indent: string, at: string) => `${indent}${Math.max(1, Number(at) - 1)} `);

  async function paste(page: Page, file: string, text: string): Promise<void> {
    await open(page, file);
    await page.getByTestId('toc-toggle').click();
    await page.getByTestId('sections-text').fill(text);
    await page.getByTestId('sections-show').click();
  }
  /** The dialog again, where it says what it found of the sections shown. */
  const again = (page: Page) => page.getByTestId('sections-add').click();

  test('offers the shift where the numbers are printed ones (scenario: Printed numbers)', async ({ page }) => {
    await paste(page, 'flat-deck.pdf', printed);
    await expect(page.getByTestId('note')).toContainText('the titles stand 1 page further on');
    // Said in the place of the note about the answer: taking it back stays one press.
    await expect(page.getByTestId('note-action')).toHaveText('Undo');
    await again(page);
    await expect(page.getByTestId('sections-misfit')).toBeVisible();
    await page.getByTestId('sections-shift').click();
    await expect(page.getByTestId('sections-misfit')).toHaveCount(0);
    await expect(page.getByTestId('sections-result')).toBeVisible();
  });

  test('names the pages where a page was moved (scenario: A page was moved)', async ({ page }) => {
    await paste(page, 'flat-deck-moved.pdf', sectionsText('flat-deck').replace('flat-deck.pdf', 'flat-deck-moved.pdf'));
    await again(page);
    await expect(page.getByTestId('sections-misfit')).toContainText('titles are not on their pages (first: page 1');
    await expect(page.getByTestId('sections-shift')).toHaveCount(0);
  });

  test('the note about titles goes with the sections it speaks of', async ({ page }) => {
    await paste(page, 'flat-deck-moved.pdf', sectionsText('flat-deck').replace('flat-deck.pdf', 'flat-deck-moved.pdf'));
    await expect(page.getByTestId('note')).toContainText('titles are not on their pages');
    await again(page);
    await page.getByTestId('sections-remove').click();
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await expect(page.getByTestId('note')).toBeHidden();
  });

  test('speaks of one title in the singular', async ({ page }) => {
    await paste(page, 'flat-deck.pdf', 'sectile: 1\nfile: flat-deck.pdf\n2 A heading that stands nowhere\n');
    await again(page);
    await expect(page.getByTestId('sections-misfit')).toContainText('1 title is not on its page (first: page 2)');
  });

  test('says nothing of sections that fit (scenario: Fitting sections)', async ({ page }) => {
    await paste(page, 'flat-deck.pdf', sectionsText('flat-deck'));
    // Once all text is read, the note still says only what was added.
    await expect(page.getByTestId('search-status')).toHaveText('');
    await expect(page.getByTestId('note')).toHaveText(/^4 chapters, 4 sections added\. A reload forgets them unless you save them as a file\.\s*Undo\s*$/);
    // After "Undo" stands the cross that closes the note, which has no words.
    await expect(page.getByTestId('note-close')).toHaveAccessibleName('Close this message');
    await again(page);
    await expect(page.getByTestId('sections-result')).toBeVisible();
    await expect(page.getByTestId('sections-misfit')).toHaveCount(0);
  });

  test('the note that offers "Undo" stays until it is closed, and the next note takes its place; a note without goes by itself', async ({ page }) => {
    await page.clock.install();
    await paste(page, 'flat-deck.pdf', sectionsText('flat-deck'));
    await expect(page.getByTestId('note-action')).toHaveText('Undo');
    await page.clock.fastForward(60_000);
    await expect(page.getByTestId('note')).toContainText('4 chapters, 4 sections added.');
    await page.getByTestId('note-close').click();
    await expect(page.getByTestId('note')).toBeHidden();
    // Offered again, the next thing said stands in its place, without its button, and goes after a few seconds.
    await paste(page, 'flat-deck.pdf', sectionsText('flat-deck'));
    await expect(page.getByTestId('note-action')).toBeVisible();
    await page.evaluate(() => document.querySelector('sectile-viewer')!.notify('Said next.'));
    await expect(page.getByTestId('note')).toHaveText('Said next.');
    await expect(page.getByTestId('note-action')).toHaveCount(0);
    await page.clock.fastForward(6000);
    await expect(page.getByTestId('note')).toBeHidden();
  });
});

test.describe('sections of the PDF that look wrong', () => {
  test('are said behind a quiet button and can be replaced (scenario: A wrapper in the file)', async ({ page }) => {
    await open(page, 'wrapped-deck.pdf');
    await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
    await expect(page.getByTestId('sections-add')).toHaveAccessibleName('Sections');
    await page.getByTestId('sections-add').click();
    await expect(page.getByTestId('sections-warnings')).toContainText('One chapter holds nearly every page.');
    await expect(page.getByTestId('prompt-copy')).toBeVisible();
    await page.getByTestId('sections-text').fill(sectionsText('flat-deck').replace('flat-deck.pdf', 'wrapped-deck.pdf'));
    await page.getByTestId('sections-show').click();
    await page.getByTestId('sections-add').click();
    await expect(page.getByTestId('sections-result')).toContainText('4 chapters');
  });

  test('are not suspected where they are in order', async ({ page }) => {
    await open(page, 'marp.pdf');
    await expect(page.getByTestId('toc-toggle')).toBeVisible();
    await expect(page.getByTestId('sections-add')).toHaveCount(0);
  });

  test('leave the search panel without "headings stay" where there are none', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.getByTestId('search-options').click();
    await expect(page.getByTestId('search-panel').getByRole('radio')).toHaveCount(2);
    await expect(page.getByTestId('unmatched-headings')).toHaveCount(0);
  });
});

test.describe('a sections file beside the PDF', () => {
  test('is shown with its sections, to be removed (scenario: Packed with sections)', async ({ page }) => {
    await open(page, 'flat-deck.pdf', true);
    await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
    await page.getByTestId('sections-add').click();
    await expect(page.getByTestId('sections-result')).toContainText('4 chapters');
    await page.getByTestId('sections-remove').click();
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
  });

  test('says nothing where there is none (scenario: No file)', async ({ page }) => {
    const missing: string[] = [];
    page.on('response', (response) => { if (response.status() === 404) missing.push(response.url()); });
    await open(page, 'bare-deck.pdf', true);
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await expect.poll(() => missing.map((url) => url.split('/').pop())).toEqual(['bare-deck.sections.txt', 'sections.txt']);
    await expect(page.getByTestId('note')).toBeHidden();
  });

  test('of the folder serves each PDF it names', async ({ page }) => {
    await page.route(/\/sections\.txt$/, (route) => route.fulfill({ body: sectionsText('talk') }));
    for (const [file, last] of [['talk_part1.pdf', 12], ['talk_part2.pdf', 9]] as const) {
      await page.goto(`./?file=${file}`);
      await expect(cards(page).first()).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.querySelector<Viewer>('sectile-viewer')!.model!.headings.length)).toBeGreaterThan(1);
      await expect(page.getByTestId('toc-toggle'), `${file}, ${last} pages`).not.toHaveAttribute('data-missing');
    }
  });
});

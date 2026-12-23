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

  test('has one control in a narrow viewer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page, 'flat-deck.pdf');
    await expect(toc(page)).toBeVisible();
    await expect(fold(page)).toHaveCount(0);
  });
});

test.describe('the panel about what is missing', () => {
  const panel = (page: Page) => page.getByTestId('structure');

  test('says what a PDF with flat bookmarks lacks (scenarios: Pressed, Flat bookmarks)', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.getByTestId('toc-toggle').click();
    await expect(panel(page)).toBeFocused();
    await expect(panel(page)).toHaveAccessibleName('Sections for this PDF');
    await expect(panel(page)).toContainText('This PDF has no sections. It has a bookmark for every slide, all on one level.');
    await expect(panel(page)).toContainText('a table of contents, a colour for each chapter, sections that fold, and numbers per chapter');
    await expect(page.getByTestId('toc')).toHaveCount(0);
    await expect(page.getByTestId('structure-others')).not.toHaveAttribute('open');
  });

  test('closes with Escape and returns the focus (scenario: Escape)', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.getByTestId('collapse-all').click();
    await expect(panel(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel(page)).toBeHidden();
    await expect(page.getByTestId('collapse-all')).toBeFocused();
  });

  test('closes with a press in the grid', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.getByTestId('toc-toggle').click();
    await expect(panel(page)).toBeVisible();
    await page.mouse.click(20, 700);
    await expect(panel(page)).toBeHidden();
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

  test('is reached from "About this PDF", also when only other things are missing (scenario: Only tags are missing)', async ({ page }) => {
    await open(page, 'marp.pdf');
    await page.getByTestId('info-toggle').click();
    const line = page.getByTestId('structure-line');
    await expect(line).toHaveText('More this PDF could show');
    await line.click();
    await expect(page.getByTestId('info')).toHaveCount(0);
    await expect(panel(page)).toContainText('Tags');
    await expect(panel(page)).not.toContainText('no sections');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('info-toggle')).toBeFocused();
  });

  test('has no line with missing-features="hide"', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('missing-features', 'hide'));
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info')).toBeVisible();
    await expect(page.getByTestId('structure-line')).toHaveCount(0);
  });
});

test.describe('the prompt in the panel', () => {
  const prompt = (page: Page) => page.getByTestId('prompt');
  const carries = (page: Page) => page.getByTestId('prompt-carries');

  async function panelOf(page: Page, file: string): Promise<void> {
    await open(page, file);
    await page.getByTestId('toc-toggle').click();
    await expect(prompt(page)).toBeVisible();
  }

  const facts = (page: Page) => page.evaluate(() => document.querySelector<Viewer>('sectile-viewer')!.structureFacts);

  test('names the PDF and holds no text of its slides at first (scenarios: Generated, At first)', async ({ page }) => {
    await panelOf(page, 'flat-deck.pdf');
    await expect(page.getByTestId('carry-none')).toBeChecked();
    await expect(carries(page)).toHaveText('The prompt contains the file name and no text of the slides.');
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
    await expect(page.getByTestId('note')).toHaveText('Copied');
    if (browserName === 'chromium') {
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await prompt(page).inputValue());
    }
    expect(requests).toEqual([]);
  });

  test('carries titles or first words only when chosen (scenario: Titles added)', async ({ page }) => {
    await panelOf(page, 'flat-deck.pdf');
    await page.getByTestId('carry-titles').check();
    await expect(carries(page)).toContainText('the titles of 36 slides');
    await expect(prompt(page)).toHaveValue(/You do not get the PDF/);
    await page.getByTestId('carry-text').check();
    await expect(carries(page)).toContainText('the first words of 36 slides');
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

  async function paste(page: Page, text: string, file = 'flat-deck.pdf'): Promise<void> {
    await open(page, file);
    await page.getByTestId('toc-toggle').click();
    await box(page).fill(text);
    await page.getByTestId('sections-show').click();
  }

  test('are shown at once (scenario: Shown at once)', async ({ page }) => {
    await paste(page, sectionsText('flat-deck'));
    await expect(page.getByTestId('sections-result')).toHaveText('4 chapters, 4 sections, 32 of 36 slides with a title.');
    await expect(panel(page)).toContainText('These sections come from the text you pasted.');
    await expect(page.getByTestId('sections-warnings')).toHaveCount(0);
    await page.getByTestId('toc-toggle').click();
    await expect(page.getByTestId('toc').locator('.toc-entry.rank-1')).toHaveCount(4);
  });

  test('are saved as a file of the sections format (scenario: Saved)', async ({ page }) => {
    await paste(page, sectionsText('flat-deck'));
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('sections-save').click()]);
    expect(download.suggestedFilename()).toBe('flat-deck.sections.txt');
    const saved = parseSections(readFileSync(await download.path(), 'utf8'));
    const pasted = parseSections(sectionsText('flat-deck'));
    expect(saved.files[0]).toMatchObject({ file: 'flat-deck.pdf', pages: 36 });
    expect(saved.files[0].lines.map(({ page: at, title }) => [at, title])).toEqual(pasted.files[0].lines.map(({ page: at, title }) => [at, title]));
  });

  test('keep the focus in the panel, so that Escape closes it', async ({ page }) => {
    await paste(page, sectionsText('flat-deck'));
    await expect(panel(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel(page)).toBeHidden();
  });

  test('give way to "About this PDF"', async ({ page }) => {
    await paste(page, sectionsText('flat-deck'));
    await page.getByTestId('info-toggle').click();
    await expect(panel(page)).toBeHidden();
    await expect(page.getByTestId('info')).toBeVisible();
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
    await expect(page.getByTestId('sections-warnings')).toContainText('One chapter holds nearly every slide.');
  });

  test('can be removed, and are gone with another PDF (scenarios: Removed, Reload)', async ({ page }) => {
    await paste(page, sectionsText('flat-deck'));
    await page.getByTestId('sections-remove').click();
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
    await expect(box(page)).toHaveValue(sectionsText('flat-deck'));
    await page.getByTestId('sections-show').click();
    await expect(page.getByTestId('sections-result')).toBeVisible();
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
    await expect(page.getByTestId('sections-result')).toBeVisible();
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

  test('offers the shift where the numbers are printed ones (scenario: Printed numbers)', async ({ page }) => {
    await paste(page, 'flat-deck.pdf', printed);
    await expect(page.getByTestId('note')).toContainText('the titles stand 1 page further on');
    await expect(page.getByTestId('sections-misfit')).toBeVisible();
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('structure-line')).toHaveText('Sections may not fit this PDF');
    await page.getByTestId('structure-line').click();
    await page.getByTestId('sections-shift').click();
    await expect(page.getByTestId('sections-misfit')).toHaveCount(0);
    await expect(page.getByTestId('sections-result')).toBeVisible();
  });

  test('names the pages where a page was moved (scenario: A page was moved)', async ({ page }) => {
    await paste(page, 'flat-deck-moved.pdf', sectionsText('flat-deck').replace('flat-deck.pdf', 'flat-deck-moved.pdf'));
    await expect(page.getByTestId('sections-misfit')).toContainText('slide titles are not on their pages (first: page 1');
    await expect(page.getByTestId('sections-shift')).toHaveCount(0);
  });

  test('speaks of one title in the singular', async ({ page }) => {
    await paste(page, 'flat-deck.pdf', 'sectile: 1\nfile: flat-deck.pdf\n2 A heading that stands nowhere\n');
    await expect(page.getByTestId('sections-misfit')).toContainText('1 slide title is not on its page (first: page 2)');
  });

  test('says nothing of sections that fit (scenario: Fitting sections)', async ({ page }) => {
    await paste(page, 'flat-deck.pdf', sectionsText('flat-deck'));
    await expect(page.getByTestId('sections-result')).toBeVisible();
    await expect(page.getByTestId('sections-misfit')).toHaveCount(0);
    await expect(page.getByTestId('note')).toBeHidden();
  });
});

test.describe('sections of the PDF that look wrong', () => {
  test('are said in "About this PDF" and can be replaced (scenario: A wrapper in the file)', async ({ page }) => {
    await open(page, 'wrapped-deck.pdf');
    await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('structure-line')).toHaveText('Sections look odd');
    await page.getByTestId('structure-line').click();
    await expect(page.getByTestId('sections-warnings')).toContainText('One chapter holds nearly every slide.');
    await expect(page.getByTestId('prompt')).toBeVisible();
    await page.getByTestId('sections-text').fill(sectionsText('flat-deck').replace('flat-deck.pdf', 'wrapped-deck.pdf'));
    await page.getByTestId('sections-show').click();
    await expect(page.getByTestId('sections-result')).toContainText('4 chapters');
  });

  test('are not suspected where they are in order', async ({ page }) => {
    await open(page, 'marp.pdf');
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('structure-line')).not.toHaveText('Sections look odd');
  });

  test('are missed by the search switch where there are none', async ({ page }) => {
    await open(page, 'flat-deck.pdf');
    await page.getByTestId('search-options').click();
    await expect(page.getByTestId('search-panel')).toContainText('(this PDF has no sections)');
  });
});

test.describe('a sections file beside the PDF', () => {
  test('is shown with its sections, to be removed (scenario: Packed with sections)', async ({ page }) => {
    await open(page, 'flat-deck.pdf', true);
    await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
    await page.getByTestId('info-toggle').click();
    await page.getByTestId('structure-line').click();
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

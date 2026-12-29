/* Several PDFs as one overview. */
import { expect, test, type Page } from '@playwright/test';
import { installChanges, installMarks } from './extensions.js';
import { dialog, heading, lightboxLabel, openDeck, textRead } from './viewer-helpers.js';
import { group, open as openPage, pick } from './web-helpers.js';

const CHAPTERS = ['Networks', 'Storage', 'Passages', 'Backups'];
const chapter = (name: string): string => `Offshore-Sailings-${CHAPTERS.indexOf(name) + 1}-${name}.pdf`;
const address = (pdfs: string[], rest = ''): string => `lecture.html?${pdfs.map((pdf) => `pdf=${pdf}`).join('&')}${rest}`;

const open = (page: Page, names: string[], rest = ''): Promise<void> => openDeck(page, address(names.map(chapter), rest));

test.describe('a lecture of several PDFs', () => {
  test('shows each PDF as a chapter with its sections below', async ({ page }) => {
    await open(page, ['Networks', 'Storage']);
    await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer')!.model!.frames.length)).toBe(29);
    await expect(heading(page, 'Networks')).toHaveCount(1);
    await expect(heading(page, 'Storage')).toBeAttached();
    await page.getByTestId('toc-toggle').click();
    const entries = page.locator('.toc-entry');
    await expect(entries.filter({ hasText: 'Storage' })).toHaveCount(1);
    await expect(entries.filter({ hasText: 'Networks' })).toHaveCount(1);
    await expect(entries.filter({ hasText: 'File systems' })).toHaveCount(1);
  });

  test('names a slide after its PDF and finds it by the address', async ({ page }) => {
    await open(page, ['Networks', 'Storage'], '#p=2/7');
    await expect(page.locator('.tile.marked')).toBeInViewport();
    await expect(page.locator('.tile.marked .title')).toHaveText('Journals');
  });

  test('is shown without a PDF that cannot be opened, which is named', async ({ page }) => {
    await openDeck(page, address([chapter('Networks'), 'missing.pdf', chapter('Storage')]));
    await expect(page.getByTestId('note')).toHaveText('1 of 3 PDFs could not be opened: missing.pdf');
    expect(await page.evaluate(() => document.querySelector('sectile-viewer')!.model!.frames.length)).toBe(29);
  });

  test('is not shown when none can be opened', async ({ page }) => {
    await page.goto(address(['missing.pdf', 'gone.pdf']));
    await expect(page.getByRole('alert')).toContainText('This PDF could not be shown.');
  });

  test('is one PDF when the list holds one', async ({ page }) => {
    await open(page, ['Storage']);
    await expect(heading(page, 'Disks')).toBeAttached();
    const found = await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer')!;
      return { headings: viewer.model!.chapters.length, sources: viewer.model!.sources.map((source) => source.key), names: viewer.model!.frames[6].name };
    });
    expect(found.sources).toEqual(['2']);
    expect(found.names).toBe('7');
  });

  test('loads nothing anew for an equal list', async ({ page }) => {
    await open(page, ['Networks', 'Storage']);
    const same = await page.evaluate(async () => {
      const viewer = document.querySelector('sectile-viewer')!;
      const model = viewer.model;
      viewer.sources = viewer.sources!.map((source) => ({ ...source }));
      await viewer.updateComplete;
      return viewer.model === model;
    });
    expect(same).toBe(true);
  });
});

test.describe('across the PDFs of a lecture', () => {
  test.beforeEach(async ({ page }) => {
    await open(page, CHAPTERS);
  });

  test('a search finds slides of several PDFs', async ({ page }) => {
    await textRead(page);
    await page.getByRole('searchbox').fill('example');
    await expect(page.getByTestId('search-status')).toHaveText('3 of 50');
    await expect(page.locator('.tile')).toHaveCount(3);
    await expect(page.locator('.row.heading.rank-1')).toHaveText(['Networks', 'Storage', 'Passages']);
  });

  test('the large view goes on from one PDF into the next', async ({ page }) => {
    await page.evaluate(() => document.querySelector('sectile-viewer')!.open('1/16'));
    await expect(lightboxLabel(page)).toHaveText('16');
    await page.keyboard.press('ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('1');
    await expect(page.getByTestId('lightbox-path')).toContainText('Storage');
    // The page drawn is that of the second PDF, not the first page of the deck.
    await expect(page.getByTestId('lightbox-text')).toContainText('Point one about storage');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('lightbox-text')).toContainText('Summary of Networks');
    await expect(dialog(page)).toBeVisible();
  });

  test('folding everything leaves one row per PDF', async ({ page }) => {
    await page.getByTestId('collapse-all').click();
    await page.getByTestId('collapse-all').click();
    await expect(page.locator('.row.heading')).toHaveText(CHAPTERS);
  });

  test('a card says which PDF it is of', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Networks, page 1: Networks' })).toBeVisible();
  });
});

test('no comparison with an earlier version is offered for a lecture', async ({ page }) => {
  await open(page, ['Networks', 'Storage']);
  await installChanges(page);
  await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as { base: string }).base = 'deck.pdf'; });
  await expect(page.getByTestId('changes-toggle')).toHaveCount(0);
  expect(await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { changes: unknown }).changes)).toBeNull();
});

test.describe('downloading a lecture', () => {
  test('offers each PDF as it is', async ({ page }) => {
    await open(page, CHAPTERS);
    await page.getByTestId('download').click();
    const links = page.getByTestId('downloads').getByRole('link');
    await expect(links).toHaveText(CHAPTERS.map(chapter));
    await expect(links.first()).toHaveAttribute('download', chapter('Networks'));
    await expect(links.first()).toHaveAttribute('href', new RegExp(`/${chapter('Networks')}$`));
    // The list takes the focus as every panel of the toolbar does, and its first PDF comes next.
    await expect(page.getByTestId('downloads')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(links.first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('downloads')).toHaveCount(0);
    await expect(page.getByTestId('download')).toBeFocused();
  });

  test('is not offered where the host hides downloads', async ({ page }) => {
    await open(page, ['Networks', 'Storage']);
    await page.evaluate(() => { document.querySelector('sectile-viewer')!.noDownload = true; });
    await expect(page.getByTestId('download')).toHaveCount(0);
  });
});

test('cards of another page format have the same box, their slide whole inside it', async ({ page }) => {
  await openDeck(page, address([chapter('Networks'), 'Offshore-Sailings-5-Wide.pdf']));
  await page.evaluate(() => document.querySelector('sectile-viewer')!.goTo('5/2'));
  const wide = page.locator('.tile[data-frame="17"] canvas.preview[data-ready]');
  await expect(wide).toBeVisible();
  const boxes = await page.evaluate(() => {
    const box = (frame: number) => {
      const canvas = document.querySelector('sectile-viewer')!.shadowRoot!.querySelector<HTMLCanvasElement>(`.tile[data-frame="${frame}"] canvas.preview`)!;
      const { width, height } = canvas.getBoundingClientRect();
      return { width, height, shape: canvas.width / canvas.height, fit: getComputedStyle(canvas).objectFit };
    };
    return [box(15), box(17)];
  });
  expect(boxes[1].width).toBeCloseTo(boxes[0].width, 0);
  expect(boxes[1].height).toBeCloseTo(boxes[0].height, 0);
  // Drawn whole: its own shape, 4 to 3, fitted into the box.
  expect(boxes[1].fit).toBe('contain');
  expect(boxes[1].shape).toBeCloseTo(4 / 3, 1);
  expect(boxes[1].height * boxes[1].shape).toBeLessThan(boxes[1].width);
});

test('a PDF of a lecture takes the previews kept when it was shown alone', async ({ page }) => {
  const count = () => page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { previews: { held: number; kept: number } }).previews);
  const alone = chapter('Networks');
  await page.goto(`kept.html?file=${alone}&key=lecture-${alone}`);
  await expect.poll(async () => (await count()).held).toBeGreaterThanOrEqual(16);
  await page.waitForTimeout(500);
  await page.goto(address([chapter('Storage'), alone], '&keep'));
  await expect.poll(async () => (await count()).held).toBeGreaterThanOrEqual(29);
  expect((await count()).kept).toBe(16);
});

test('each PDF of a lecture has its titles read by its own header and footer', async ({ page }) => {
  await openDeck(page, address(['headed-deck.pdf', 'headed-deck-other.pdf']));
  await textRead(page);
  await expect(page.locator('.tile[data-frame="1"] .title')).toHaveText('The layer model');
  await page.evaluate(() => document.querySelector('sectile-viewer')!.goTo('headed-deck-other/2'));
  await expect(page.locator('.tile[data-frame="15"] .title')).toHaveText('The layer model');
  for (const title of await page.locator('.tile .title').allTextContents()) expect(title).not.toMatch(/in Practice|for Beginners|^Page /);
});

test.describe('a lecture and missing sections', () => {
  test('are not mentioned where a PDF has sections', async ({ page }) => {
    await openDeck(page, address([chapter('Networks'), 'Offshore-Sailings-5-Wide.pdf']));
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info')).toBeVisible();
    await expect(page.getByTestId('info-no-sections')).toHaveCount(0);
  });

  test('are added for all PDFs at once in the same steps, and taken back with one press', async ({ page }) => {
    await openDeck(page, address(['Offshore-Sailings-5-Wide.pdf', 'untitled-deck.pdf']));
    // Contents and folding work on the PDFs themselves; the button with words says what is missing.
    await expect(page.getByTestId('toc-toggle')).not.toHaveAttribute('data-missing');
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info')).not.toContainText(/sections\./);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('sections-add')).toHaveAccessibleName('Add sections');
    await page.getByTestId('sections-add').click();
    await page.evaluate(() => {
      navigator.clipboard.writeText = async (text) => { (window as unknown as { __copied: string }).__copied = text; };
    });
    await page.getByTestId('prompt-copy').click();
    await expect(page.getByTestId('prompt-copy')).toHaveText('Copied');
    await expect(page.getByTestId('step-attach')).toContainText('Attach the 2 PDFs there too. They are sent to the assistant and may leave your device.');
    const copied = await page.evaluate(() => (window as unknown as { __copied: string }).__copied);
    expect(copied).toContain('Offshore-Sailings-5-Wide.pdf');
    expect(copied).toContain('untitled-deck.pdf');
    const pages = await page.evaluate(() => document.querySelector('sectile-viewer')!.model!.sources.map((source) => source.numPages));
    const block = (name: string, count: number) => `file: ${name}\npages: ${count}\n1 Opening\n  1 Welcome\n  2 Plan\n`;
    // Cut off after the first PDF: what is there can be shown, and the rest is named.
    await page.getByTestId('sections-text').fill(`sectile: 1\n${block('Offshore-Sailings-5-Wide.pdf', pages[0])}`);
    await expect(page.getByTestId('answer-found')).toContainText('1 chapter for 1 of 2 PDFs');
    await expect(page.getByTestId('sections-problems')).toContainText('untitled-deck.pdf: the answer has no sections for it.');
    await page.getByTestId('sections-text').fill(`sectile: 1\n${block('Offshore-Sailings-5-Wide.pdf', pages[0])}\n${block('untitled-deck.pdf', pages[1])}`);
    await expect(page.getByTestId('answer-found')).toContainText('2 chapters for all 2 PDFs');
    await page.getByTestId('sections-show').click();
    await expect(page.getByTestId('structure')).toBeHidden();
    await expect(page.getByTestId('note')).toContainText('2 chapters added to 2 PDFs.');
    await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer')!.model?.headings.filter((heading) => heading.rank > 1).length)).toBeGreaterThan(0);
    // They were added: the button steps back to a quiet "Sections", which leads to changing them.
    await expect(page.getByTestId('sections-add')).toHaveAccessibleName('Sections');
    await page.getByTestId('note-action').click();
    await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer')!.model?.headings.filter((heading) => heading.rank > 1).length)).toBe(0);
    await expect(page.getByTestId('sections-add')).toHaveAccessibleName('Add sections');
  });

  test('added for all PDFs, they are changed and removed from the foot of the table of contents', async ({ page }) => {
    await openDeck(page, address(['Offshore-Sailings-5-Wide.pdf', 'untitled-deck.pdf']));
    const pages = await page.evaluate(() => document.querySelector('sectile-viewer')!.model!.sources.map((source) => source.numPages));
    // The chapters the answers name, as the viewer shows them; what else a PDF makes a heading of is left out.
    const titles = () => page.evaluate(() => document.querySelector('sectile-viewer')!.model?.headings.map((heading) => heading.title).filter((title) => ['Opening', 'Second thoughts'].includes(title)) ?? null);
    const block = (name: string, count: number, chapter: string) => `file: ${name}\npages: ${count}\n1 ${chapter}\n  1 Welcome\n  2 Plan\n`;
    // No sections were added yet: nothing to change.
    await page.getByTestId('toc-toggle').click();
    await expect(page.getByTestId('toc-sections')).toHaveCount(0);
    await page.getByTestId('sections-add').click();
    await page.getByTestId('sections-text').fill(`sectile: 1\n${block('Offshore-Sailings-5-Wide.pdf', pages[0], 'Opening')}\n${block('untitled-deck.pdf', pages[1], 'Opening')}`);
    await page.getByTestId('sections-show').click();
    await expect.poll(titles).toEqual(['Opening', 'Opening']);
    // Where the reader sees the sections, the way to change them; the dialog says what a new answer does.
    await expect(page.getByTestId('toc-sections')).toHaveText('Change sections');
    // A viewer without the editing extension has nothing of it: no "Edit", no handles, no line.
    await expect(page.locator('[data-testid="edit-tool"], .edit-more, .edit-at-heading, [data-testid="edit"]')).toHaveCount(0);
    await page.getByTestId('toc-sections').click();
    await expect(page.getByTestId('structure').getByRole('heading')).toHaveText('Change sections with an assistant');
    // What a new answer does comes first; that the sections were added, and the way to remove them, come quietly after the steps.
    await expect(page.getByTestId('sections-replace')).toHaveText('A new answer replaces the added sections of the PDFs it names.');
    await expect(page.getByTestId('structure')).toContainText('The sections of these PDFs were added; they are not in the PDFs.');
    await page.getByTestId('sections-remove').scrollIntoViewIfNeeded();
    const tops = await Promise.all(['sections-replace', 'sections-text', 'sections-remove'].map(async (id) => (await page.getByTestId(id).boundingBox())!.y));
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    // The prompt asks for the sections of both again.
    expect(await page.getByTestId('prompt').inputValue()).toMatch(/^untitled-deck\.pdf: \d+ pages$/m);
    // An answer for one of them replaces its sections; the other keeps its own, and is no problem.
    await page.getByTestId('sections-text').fill(`sectile: 1\n${block('untitled-deck.pdf', pages[1], 'Second thoughts')}`);
    await expect(page.getByTestId('answer-found')).toContainText('1 chapter for 1 of 2 PDFs');
    await expect(page.getByTestId('sections-problems')).toHaveCount(0);
    await page.getByTestId('sections-show').click();
    await expect.poll(titles).toEqual(['Opening', 'Second thoughts']);
    // Undo brings the sections of before, not none.
    await page.getByTestId('note-action').click();
    await expect.poll(titles).toEqual(['Opening', 'Opening']);
    // Removed for all with one press, from the same place, and brought back with one.
    await page.getByTestId('toc-sections').click();
    await page.getByTestId('sections-remove').click();
    await expect(page.getByTestId('note')).toContainText('Sections removed from 2 PDFs.');
    await expect.poll(titles).toEqual([]);
    await expect(page.getByTestId('sections-add')).toHaveAccessibleName('Add sections');
    await page.getByTestId('note-action').click();
    await expect.poll(titles).toEqual(['Opening', 'Opening']);
    await expect(page.getByTestId('toc-sections')).toBeVisible();
  });
});

test.describe('selection, marks and presenting in a lecture', () => {
  test.beforeEach(async ({ page }) => {
    await open(page, ['Networks', 'Storage']);
  });

  test('a range of slides reaches across two PDFs', async ({ page }) => {
    const selected = await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer')!;
      viewer.selection = '1/15-2/2';
      return viewer.selection;
    });
    expect(selected).toBe('1/15-2/2');
    await expect(page.locator('.tile.selected')).toHaveCount(4);
  });

  test('"Copy" and Ctrl+C name each PDF with its own page numbers; what the host page gets stays the range (scenario: Copying from several PDFs)', async ({ page }) => {
    await page.evaluate(() => {
      navigator.clipboard.writeText = async (text) => { (window as unknown as { __copied: string }).__copied = text; };
      document.querySelector('sectile-viewer')!.selection = '1/3, 1/7, 2/2';
    });
    const copied = () => page.evaluate(() => (window as unknown as { __copied: string }).__copied);
    await page.getByTestId('selection-toggle').click();
    await expect(page.getByTestId('selection-text')).toHaveText('Networks: 3, 7 · Storage: 2');
    await page.getByTestId('selection-copy').click();
    await expect(page.getByTestId('note')).toHaveText('Copied the page numbers: Networks: 3, 7 · Storage: 2');
    expect(await copied()).toBe('Networks: 3, 7 · Storage: 2');
    // By the keys, from the pages: a range ends with its PDF.
    await page.evaluate(() => { const viewer = document.querySelector('sectile-viewer')!; viewer.selection = '1/15-2/2'; viewer.focus(); });
    await page.keyboard.press('Control+c');
    await expect.poll(copied).toBe('Networks: 15, 16 · Storage: 1, 2');
    expect(await page.evaluate(() => document.querySelector('sectile-viewer')!.selection)).toBe('1/15-2/2');
  });

  test('a mark lies on the slide its name says, of that PDF alone', async ({ page }) => {
    await installMarks(page);
    await page.evaluate(() => {
      (document.querySelector('sectile-viewer') as unknown as { marks: unknown }).marks = [{ id: 1, label: '2/7', kind: 'open' }];
    });
    await page.evaluate(() => document.querySelector('sectile-viewer')!.goTo('2/7'));
    await expect(page.locator('.tile[data-marks]')).toHaveCount(1);
    await expect(page.locator('.tile[data-marks]')).toHaveAttribute('data-frame', '22');
  });

  test('the presentation goes on into the next PDF', async ({ page }) => {
    await page.evaluate(() => document.querySelector('sectile-viewer')!.open('1/16'));
    await page.getByTestId('lightbox-present').click();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('sectile-lightbox .slide > canvas[data-sharp="true"]')).toBeVisible();
    await page.getByTestId('present-leave').click();
    await expect(lightboxLabel(page)).toHaveText('1');
    await expect(page.getByTestId('lightbox-path')).toContainText('Storage');
  });
});

test.describe('PDFs of a lecture with one title between them', () => {
  for (const [names, expected] of [
    [['Course_Chapter1.pdf', 'Course_Chapter2.pdf'], ['Chapter 1', 'Chapter 2']],
    [['Module_1.pdf', 'Module_2.pdf'], ['Slipways', 'Volumes']],
  ]) {
    test(`are called on their cards in the list as they are headed: ${expected.join(', ')}`, async ({ page }) => {
      await openPage(page);
      await pick(page, ...names);
      await group(page);
      await page.getByTestId('lecture-open').click();
      await expect.poll(() => headings(page).catch(() => [])).toEqual(expected);
      await page.getByTestId('all-pdfs').click();
      await expect(page.getByTestId('lecture').locator('.label')).toHaveText(expected);
    });
  }

  const headings = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer')!.model!.chapters.map((chapter) => chapter.title));

  test('are headed by their file names', async ({ page }) => {
    await openDeck(page, address(['Course_Chapter1.pdf', 'Course_Chapter2.pdf']));
    expect(await headings(page)).toEqual(['Chapter 1', 'Chapter 2']);
    await expect(heading(page, 'Chapter 2')).toBeAttached();
  });

  test('are headed by the titles of their first pages where those differ', async ({ page }) => {
    await openDeck(page, address(['Module_1.pdf', 'Module_2.pdf']));
    expect(await headings(page)).toEqual(['Slipways', 'Volumes']);
  });
});

test('a typed number is a slide of the PDF looked at, and a full name one of any', async ({ page }) => {
  await open(page, ['Networks', 'Storage']);
  await page.evaluate(() => document.querySelector('sectile-viewer')!.open('2/1'));
  await page.keyboard.type('3');
  await page.keyboard.press('Enter');
  await expect(lightboxLabel(page)).toHaveText('3');
  await expect(page.getByTestId('lightbox-path')).toContainText('Storage');
  await page.keyboard.type('1/5');
  await page.keyboard.press('Enter');
  await expect(lightboxLabel(page)).toHaveText('5');
  await expect(page.getByTestId('lightbox-path')).toContainText('Networks');
});

test('a viewer in a page of its own leaves the history of that page alone', async ({ page }) => {
  await open(page, ['Networks']);
  const length = await page.evaluate(() => history.length);
  await page.evaluate(() => document.querySelector('sectile-viewer')!.open('1'));
  await expect(page.locator('sectile-lightbox dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [history.length, history.state])).toEqual([length, null]);
});

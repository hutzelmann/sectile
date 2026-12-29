import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { chooseAfter } from './chooser.js';
import { asFile, card, cards, covered, fixture, open, pick, pickOpen, removeCard, shown, status, TALK, test, treePdfs, viewer } from './web-helpers.js';

test.describe('the list', () => {
  test.beforeEach(({ page }) => open(page));

  test('counts a page that builds up in steps once, on the card, in the tab and in the overview (scenario: Pages built up in steps)', async ({ page }) => {
    await pick(page, 'deck.pdf');
    await covered(page, 1);
    // The file has 90 pages: 54 are shown, each with its steps.
    await expect(card(page, 'deck.pdf').locator('.meta')).toHaveText('54 pages');
    await expect(card(page, 'deck.pdf')).toHaveAccessibleName(/, 54 pages, /);
    await card(page, 'deck.pdf').click();
    await shown(page, 'deck.pdf');
    await expect(page).toHaveTitle(/ - 54 pages - sectile$/);
    await viewer(page).getByTestId('info-toggle').click();
    await expect(viewer(page).getByTestId('info-table').locator('thead')).toHaveText(/Pages\s*With all steps/);
    await expect(viewer(page).getByTestId('info-table').locator('tfoot')).toHaveText(/54\s*90\s*$/);
  });

  test('shows a card with first page, pages and size for each PDF (scenario: Several PDFs)', async ({ page }) => {
    await pick(page, ...TALK);
    await covered(page, 3);
    await expect(cards(page)).toHaveCount(3);
    // One line of facts; the size of the file is in the tooltip and in the name of the card.
    await expect(card(page, 'talk_part1.pdf').locator('.meta')).toHaveText('12 pages');
    await expect(card(page, 'talk_part1.pdf')).toHaveAttribute('title', /^talk_part1\.pdf · \d+\skB$/);
    await expect(card(page, 'talk_part1.pdf')).toHaveAccessibleName(/12 pages, \d+\skB/);
    await expect(card(page, 'talk_part2.pdf').locator('.meta')).toHaveText('9 pages');
    await expect(card(page, 'plain.pdf').locator('.meta')).toHaveText('5 pages');
    // The list itself shows what came, and says once when all is read: no note repeats it.
    await expect(status(page)).toHaveText('');
    await expect(page.getByTestId('ready')).toHaveText('All 3 PDFs are ready.');
    // A portrait first page (plain.pdf) stays in the box that a slide fills.
    const shapes = await page.locator('.cover').evaluateAll((all) => all.map((one) => {
      const { width, height } = one.getBoundingClientRect();
      return Math.round((width / height) * 10);
    }));
    expect(new Set(shapes)).toEqual(new Set([18]));
    // The first page stands in the middle of its frame, with equal room on both sides.
    const room = await card(page, 'plain.pdf').locator('.cover canvas').evaluate((canvas: HTMLCanvasElement) => {
      const box = canvas.getBoundingClientRect();
      const frame = canvas.parentElement!.getBoundingClientRect();
      return [Math.round(box.left - frame.left), Math.round(frame.right - box.right), Math.round(box.top - frame.top), Math.round(frame.bottom - box.bottom)];
    });
    // But for the hairline below the frame.
    expect(Math.abs(room[0] - room[1])).toBeLessThanOrEqual(1);
    expect(Math.abs(room[2] - room[3])).toBeLessThanOrEqual(1);
    // The picture reaches the card's edges: the style of other buttons does not pad the card.
    expect(await cards(page).first().evaluate((one) => getComputedStyle(one).paddingLeft)).toBe('0px');
  });

  test('puts the files of one course on a shelf (scenario: Files of one course)', async ({ page }) => {
    await pick(page, ...TALK);
    // Two PDFs that differ in a running number stand together under what they share, and one press groups them.
    const talk = page.getByTestId('shelf').first();
    await expect(talk.getByRole('heading', { level: 2 })).toHaveText('talk');
    await expect(talk.getByTestId('group-these')).toHaveText('Group these 2 PDFs');
    // Both talks are titled "Presentation": their cards say what heads them, their first titles.
    await expect(talk.locator('.label')).toHaveText(['Harbour Timetables', 'Fair-tide Defaults']);
    await expect(page.getByTestId('shelf')).toHaveCount(2);
    const other = page.getByTestId('shelf').last();
    await expect(other.getByRole('heading', { level: 2 })).toHaveText('Other PDFs');
    await expect(other.locator('.label')).toHaveText(['plain.pdf']);
  });

  test('adds more with "Add PDFs" (scenario: Adding in the list with the picker)', async ({ page }) => {
    await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
    await expect(cards(page)).toHaveCount(2);
    await chooseAfter(page, () => page.getByTestId('add').click(), fixture('plain.pdf'));
    await expect(cards(page)).toHaveCount(3);
    await expect(card(page, 'plain.pdf')).toBeFocused();
    // Added later, nothing opens either, and the list says when the new one is read.
    await expect(page.getByTestId('ready')).toHaveText('All 3 PDFs are ready.');
    await expect(viewer(page)).toHaveCount(0);
    await expect(card(page, 'plain.pdf')).toBeFocused();
  });
});

test.describe('files that are not added', () => {
  test.beforeEach(({ page }) => open(page));

  test('names a text file and adds the PDF given with it (scenarios: A text file, Announcement)', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles([
      asFile('a.pdf', readFileSync(fixture('talk_part1.pdf'))),
      asFile('b.pdf', readFileSync(fixture('talk_part2.pdf'))),
      asFile('notes.txt', 'hello', 'text/plain'),
    ]);
    await expect(status(page)).toHaveText('2 PDFs added. Not added: notes.txt (not a PDF).');
    await expect(status(page)).toHaveRole('status');
    await expect(cards(page)).toHaveCount(2);
    const refused = page.getByRole('region', { name: 'Files not added' });
    await expect(refused.getByRole('listitem')).toHaveText(['notes.txt (not a PDF)']);
    await page.getByTestId('refused-dismiss').click();
    await expect(page.getByTestId('refused')).toBeHidden();
  });

  test('judges a file by its content, not its name (scenario: A text file named .pdf)', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles(asFile('fake.pdf', 'hello'));
    await expect(status(page)).toHaveText('No PDF added. Not added: fake.pdf (not a PDF).');
    await expect(cards(page)).toHaveCount(0);
    await expect(page.getByTestId('choose')).toBeVisible();
  });

  test('shows the note for a while, longer while the pointer is on it', async ({ page }) => {
    await page.clock.install();
    await page.getByTestId('picker').setInputFiles(asFile('fake.pdf', 'hello'));
    await expect(status(page)).not.toBeEmpty();
    await status(page).hover();
    await page.clock.fastForward(10000);
    await expect(status(page)).not.toBeEmpty();
    await page.mouse.move(0, 0);
    await page.clock.fastForward(10000);
    await expect(status(page)).toBeEmpty();
  });
});

test.describe('PDFs that cannot be read', () => {
  test.beforeEach(({ page }) => open(page));
  const problem = (page: Page) => page.getByTestId('card-problem');

  test('says that a PDF needs a password, and has no way to open it (scenario: A protected PDF)', async ({ page }) => {
    await pick(page, 'locked.pdf', 'talk_part1.pdf');
    await expect(problem(page)).toContainText('locked.pdf needs a password. sectile cannot open protected PDFs.');
    // The line above the list and the card say which file cannot be opened: the note does not say it again.
    await expect(status(page)).toHaveText('1 PDF added.');
    await expect(problem(page).getByRole('button')).toHaveCount(0);
    await expect(card(page, 'locked.pdf')).toHaveCount(0);
    await expect(card(page, 'talk_part1.pdf')).toBeVisible();
    // The one that can be opened is what "Open" stands for (scenario: One cannot be opened).
    await expect(page.getByTestId('ready')).toHaveText('1 of 2 PDFs is ready. 1 cannot be opened: see its card.');
    await expect(page.getByTestId('open-only')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(treePdfs(page)).toHaveText(['talk_part1.pdf']);
  });

  test('says that a PDF is damaged (scenario: A damaged PDF)', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles(asFile('cut.pdf', readFileSync(fixture('small.pdf')).subarray(0, 1500)));
    await expect(problem(page)).toContainText('cut.pdf is damaged or incomplete.');
  });

  test('shows the list, not an empty viewer, for the only file (scenario: Only one file, and it is unreadable)', async ({ page }) => {
    await pick(page, 'locked.pdf');
    await expect(problem(page)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your PDFs' })).toBeVisible();
    await expect(page.getByTestId('ready')).toHaveText('This PDF cannot be opened: see its card.');
    await expect(page.getByTestId('open-only')).toBeHidden();
    await expect(viewer(page)).toHaveCount(0);
  });
});

test.describe('same name, same file', () => {
  test.beforeEach(({ page }) => open(page));

  test('keeps two versions with one name and tells them apart (scenario: Two versions with one name)', async ({ page }) => {
    const version = (name: string) => asFile('small.pdf', readFileSync(fixture(name)));
    await page.getByTestId('picker').setInputFiles(version('small.pdf'));
    await expect(card(page, 'small.pdf')).not.toContainText(/\d{4}/);
    await page.getByTestId('picker').setInputFiles(version('plain.pdf'));
    await expect(cards(page)).toHaveCount(2);
    for (const name of ['small.pdf', 'small (2).pdf']) {
      await expect(card(page, name).locator('.meta')).toContainText(String(new Date().getFullYear()));
    }
  });

  test('takes the same file once (scenario: The same file twice)', async ({ page }) => {
    await pick(page, 'talk_part1.pdf', 'plain.pdf');
    await expect(cards(page)).toHaveCount(2);
    await pick(page, 'talk_part1.pdf');
    await expect(status(page)).toHaveText('No PDF added. Not added: talk_part1.pdf (already in the list).');
    await expect(cards(page)).toHaveCount(2);
    await expect(page.getByTestId('refused')).toContainText('talk_part1.pdf (already in the list)');
  });
});

test.describe('removing', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await pick(page, ...TALK);
    await covered(page, 3);
  });
  const names = (page: Page) => cards(page).evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.name));

  test('removes one and offers to undo it (scenarios: Remove one, Undo)', async ({ page }) => {
    // The note calls the PDF what its card calls it.
    await expect(card(page, 'talk_part1.pdf').locator('.label')).toHaveText('Harbour Timetables');
    await removeCard(page, 'talk_part1.pdf');
    await expect(cards(page)).toHaveCount(2);
    await expect(status(page)).toContainText('Removed Harbour Timetables.');
    await expect(card(page, 'talk_part2.pdf')).toBeFocused();
    await page.getByTestId('undo').click();
    expect(await names(page)).toEqual(TALK);
    await expect(card(page, 'talk_part1.pdf')).toBeFocused();
    await covered(page, 3);
    await card(page, 'talk_part1.pdf').click();
    await shown(page, 'talk_part1.pdf');
  });

  test('offers the undo over a PDF opened meanwhile, and after PDFs are added', async ({ page }) => {
    await page.clock.install();
    await removeCard(page, 'plain.pdf');
    await expect(page.getByTestId('add')).toBeFocused();
    await page.clock.fastForward(20000);
    await card(page, 'talk_part1.pdf').click();
    await expect(page.getByTestId('undo')).toBeHidden();
    await page.getByTestId('all-pdfs').click();
    await expect(page.getByTestId('undo')).toBeVisible();
    await pick(page, 'talk_notes.pdf');
    await expect(cards(page)).toHaveCount(3);
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(4);
    await expect(card(page, 'plain.pdf')).toBeVisible();
    await expect(page.getByTestId('undo')).toHaveCount(0);
  });

  test('takes all away and can bring them back (scenario: Remove all)', async ({ page }) => {
    await page.getByTestId('remove-all').click();
    await expect(page.getByRole('heading', { name: 'Large PDFs at a glance' })).toBeVisible();
    await expect(page.getByTestId('choose')).toBeFocused();
    await expect(status(page)).toContainText('Removed 3 PDFs.');
    await page.getByTestId('undo').click();
    expect(await names(page)).toEqual(TALK);
  });
});

/**
 * Drags files over an element of the page, as a browser does: a scratch input makes the `File`s,
 * which go into a `DataTransfer`.
 */
async function drag(page: Page, types: string[], names: string[], target = 'body'): Promise<boolean[]> {
  await page.evaluate(() => {
    const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true, id: 'scratch' });
    document.body.append(input);
  });
  await page.locator('#scratch').setInputFiles(names.map(fixture));
  return page.locator(target).first().evaluate((element, types) => {
    const input = document.querySelector<HTMLInputElement>('#scratch')!;
    const data = new DataTransfer();
    for (const file of input.files!) data.items.add(file);
    input.remove();
    // True where the page took the event.
    return types.map((type) => !element.dispatchEvent(
      new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true, composed: true })));
  }, types);
}

const DROP = ['dragenter', 'dragover', 'drop'];

test.describe('dropping files', () => {
  test.beforeEach(({ page }) => open(page));

  test('takes PDFs dropped on the empty page (scenario: Drop on the empty page)', async ({ page }) => {
    expect(await drag(page, DROP, ['talk_part1.pdf', 'talk_part2.pdf'])).toEqual([true, true, true]);
    await expect(cards(page)).toHaveCount(2);
    await expect(page.getByTestId('veil')).toBeHidden();
  });

  test('shows that a drop adds them, until the drag leaves (scenario: Feedback while dragging)', async ({ page }) => {
    await drag(page, ['dragenter'], ['plain.pdf']);
    await expect(page.getByTestId('veil')).toBeVisible();
    await expect(page.getByTestId('veil')).toHaveText('Drop to add to the list');
    // On the empty page the area the files go to says it, above the veil.
    await expect(page.getByTestId('drop-now')).toBeVisible();
    await expect(page.getByTestId('veil').locator('p')).toBeHidden();
    await expect(page.getByTestId('choose')).toBeHidden();
    expect(await page.getByTestId('drop').evaluate((area) => {
      const box = area.getBoundingClientRect();
      return area.contains(document.elementFromPoint(box.x + box.width / 2, box.y + 8));
    })).toBe(true);
    await drag(page, ['dragleave'], ['plain.pdf']);
    await expect(page.getByTestId('veil')).toBeHidden();
    await expect(page.getByTestId('drop-now')).toBeHidden();
    await expect(page.getByTestId('choose')).toBeVisible();
  });

  test('says it on the veil itself where the list is shown', async ({ page }) => {
    await pick(page, 'talk_part1.pdf', 'plain.pdf');
    await expect(cards(page)).toHaveCount(2);
    await drag(page, ['dragenter'], ['plain.pdf']);
    await expect(page.getByTestId('veil').locator('p')).toBeVisible();
    await expect(page.getByTestId('veil').locator('p')).toHaveText('Drop to add to the list');
  });

  test('opens the picker from anywhere in the area, once', async ({ page }) => {
    let opened = 0;
    page.on('filechooser', () => { opened += 1; });
    await page.getByTestId('drop').click({ position: { x: 12, y: 12 } });
    await page.getByTestId('choose').click();
    await expect.poll(() => opened).toBe(2);
  });

  test('takes a drop onto the slides (scenario: Drop over the open viewer)', async ({ page }) => {
    await pickOpen(page, 'talk_part1.pdf');
    await shown(page, 'talk_part1.pdf');
    const address = page.url();
    expect(await drag(page, DROP, ['plain.pdf'], 'sectile-viewer:not([hidden]) canvas.preview')).toEqual([true, true, true]);
    await expect(treePdfs(page)).toHaveText(['plain.pdf', 'talk_part1.pdf']);
    await shown(page, 'talk_part1.pdf');
    expect(page.url()).toBe(address);
  });

  test('shows nothing for dragged text (scenario: Dragging text)', async ({ page }) => {
    const taken = await page.evaluate(() => ['dragenter', 'dragover'].map((type) => {
      const data = new DataTransfer();
      data.setData('text/plain', 'words');
      return !document.body.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }));
    }));
    expect(taken).toEqual([false, false]);
    await expect(page.getByTestId('veil')).toBeHidden();
  });

  test('takes pasted files', async ({ page }) => {
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.items.add(new File(['hello'], 'clip.txt', { type: 'text/plain' }));
      // Firefox drops the files from a `ClipboardEvent` made by a script: a plain event carries them.
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: data });
      document.body.dispatchEvent(event);
    });
    await expect(status(page)).toHaveText('No PDF added. Not added: clip.txt (not a PDF).');
  });

  test('searches a dropped folder to any depth (a real drag, through the browser\'s protocol)', async ({ page, browserName }, info) => {
    test.skip(browserName !== 'chromium', 'only Chromium can be given a folder to drop');
    const folder = info.outputPath('course');
    mkdirSync(join(folder, 'week1', 'deeper'), { recursive: true });
    copyFileSync(fixture('talk_part1.pdf'), join(folder, 'week1', 'talk_part1.pdf'));
    copyFileSync(fixture('talk_part2.pdf'), join(folder, 'week1', 'deeper', 'talk_part2.pdf'));
    writeFileSync(join(folder, 'week1', 'notes.txt'), 'hello');
    const session = await page.context().newCDPSession(page);
    const data = { items: [], files: [folder, fixture('plain.pdf')], dragOperationsMask: 1 };
    for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
      await session.send('Input.dispatchDragEvent', { type, x: 400, y: 300, data });
    }
    await expect(status(page)).toHaveText('3 PDFs added. 1 other file in the folder was ignored.');
    await expect(cards(page)).toHaveCount(3);
    await expect(page.getByTestId('veil')).toBeHidden();
  });
});

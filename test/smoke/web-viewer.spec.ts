import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { chooseAfter } from './chooser.js';
import { fixture, asFile, TALK, card, cards, status, open, pick, pickOpen, covered, group, test, viewer, deckSelect, choose, shown, treeAll, treeChosen, treePdfs, treeGroups } from './web-helpers.js';

/** Keeps the names of the slides and the sections of each PDF the viewer shows. */
async function recordSlides(page: Page): Promise<void> {
  await page.addInitScript(() => {
    for (const type of ['loaded', 'ready']) {
      document.addEventListener(type, (event) => {
        const { model } = (event as CustomEvent).detail;
        (window as unknown as { __slides: string[] }).__slides = model.frames.map((frame: { label: string }) => frame.label);
      });
    }
  });
}

const slides = (page: Page) => page.evaluate(() => (window as unknown as { __slides?: string[] }).__slides);

const numbers = (count: number) => Array.from({ length: count }, (_, i) => String(i + 1));

test.describe('one PDF in the viewer', () => {
  test.beforeEach(async ({ page }) => {
    await recordSlides(page);
    await open(page);
  });

  for (const name of ['talk_part1.pdf', 'crs-handout.pdf']) {
    test(`shows the only PDF chosen in the list, and Enter opens it: ${name} (scenario: One PDF)`, async ({ page }) => {
      await pick(page, name);
      await expect(page.getByTestId('ready')).toHaveText('1 PDF is ready.');
      await expect(cards(page)).toHaveCount(1);
      await expect(viewer(page)).toHaveCount(0);
      await expect(page.getByTestId('open-only')).toBeFocused();
      // It stays there: nothing opens by itself a moment later.
      await page.waitForTimeout(500);
      await expect(viewer(page)).toHaveCount(0);
      await page.keyboard.press('Enter');
      await shown(page, name);
      await expect(cards(page)).toHaveCount(0);
    });
  }

  test('shows one bookmark per page as slides 1 to 12 (scenario: One bookmark per page, no page labels)', async ({ page }) => {
    await pickOpen(page, 'talk_part1.pdf');
    await shown(page, 'talk_part1.pdf');
    await expect.poll(() => slides(page)).toEqual(numbers(12));
    await page.getByTestId('all-pdfs').click();
    await expect(card(page, 'talk_part1.pdf')).toContainText('12 pages');
  });

  test('names a PDF without a title by its file (scenario: No bookmarks, no labels, no title)', async ({ page }) => {
    await pickOpen(page, 'plain.pdf');
    await shown(page, 'plain.pdf');
    await expect.poll(() => slides(page)).toEqual(numbers(5));
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info-name')).toHaveText('plain.pdf');
    await expect(page.getByTestId('download')).toHaveCount(0);
  });

  test('tells two files of one title apart by name (scenario: The same title in two files)', async ({ page }) => {
    await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
    await covered(page, 2);
    await group(page);
    await card(page, 'talk_part2.pdf').click();
    await shown(page, 'talk_part2.pdf');
    await expect(treeAll(page)).toHaveText(['talk', 'Harbour Timetables', 'Fair-tide Defaults']);
    await expect(treeGroups(page)).toHaveAttribute('data-group', 'talk');
  });

  test('shows bookmarks of two levels as headings (scenario: More bookmarks than pages, in two levels)', async ({ page }) => {
    await pickOpen(page, 'talk_notes.pdf');
    await shown(page, 'talk_notes.pdf');
    await expect(page.getByRole('heading', { name: 'Part 1 of the notes' })).toBeVisible();
    await page.getByTestId('all-pdfs').click();
    await expect(card(page, 'talk_notes.pdf')).toContainText('10 pages');
  });

  test('switches between PDFs in the toolbar (scenario: Switching in the toolbar)', async ({ page }) => {
    await pick(page, ...TALK);
    await covered(page, 3);
    await group(page);
    await card(page, 'talk_part1.pdf').click();
    await shown(page, 'talk_part1.pdf');
    await choose(page, 'talk_part2.pdf');
    await shown(page, 'talk_part2.pdf');
    await expect.poll(() => slides(page)).toEqual(numbers(9));
    await expect(treeChosen(page)).toHaveText('Fair-tide Defaults');
  });

  test('a press beside what is open follows one rule in the page and in the viewer (scenario: On the toolbar)', async ({ page }) => {
    await pick(page, 'deck.pdf', 'plain.pdf');
    await covered(page, 2);
    await card(page, 'deck.pdf').click();
    await shown(page, 'deck.pdf');
    const tree = page.getByTestId('deck-tree');
    const info = viewer(page).getByTestId('info');
    // The page's list of PDFs is open: a button of the viewer that opens a panel acts, and the list closes.
    await deckSelect(page).click();
    await expect(tree).toBeVisible();
    await viewer(page).getByTestId('info-toggle').click();
    await expect(tree).toBeHidden();
    await expect(info).toBeVisible();
    // A panel of the viewer is open: the page's button that opens the list acts, in a wide viewer beside it.
    await deckSelect(page).click();
    await expect(tree).toBeVisible();
    await expect(info).toBeVisible();
    // Any other control of the toolbar acts as well, and the list closes: the sections fold with that press.
    const fold = viewer(page).getByTestId('collapse-all');
    const step = (await fold.getAttribute('data-step'))!;
    await fold.click();
    await expect(tree).toBeHidden();
    await expect(fold).not.toHaveAttribute('data-step', step);
    await expect(info).toBeVisible();
    // "All PDFs" beside the open list and the open panel leads to the list of all PDFs at once.
    await deckSelect(page).click();
    await expect(tree).toBeVisible();
    await page.getByTestId('all-pdfs').click();
    await expect(card(page, 'deck.pdf')).toBeVisible();
  });

  test('a press in the open list of PDFs is not lost when another PDF is read meanwhile', async ({ page }) => {
    await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
    await covered(page, 2);
    await card(page, 'talk_part1.pdf').click();
    await shown(page, 'talk_part1.pdf');
    await deckSelect(page).click();
    const choice = page.locator('[data-testid="deck-tree"] [data-name="talk_part2.pdf"]');
    await choice.hover();
    await page.mouse.down();
    // Between the press and its release a PDF is added and its first page read: both used to
    // draw the list anew, and the release then met another button than the press.
    await page.getByTestId('picker').setInputFiles(fixture('plain.pdf'));
    await expect(status(page)).toContainText('1 PDF added');
    await page.waitForFunction(async () => (await import(String('./state.js')) as { state: { entries: { probed: boolean }[] } }).state.entries.every((entry) => entry.probed));
    await page.mouse.up();
    await shown(page, 'talk_part2.pdf');
    // Opened again, the list holds the PDF that came.
    await deckSelect(page).click();
    await expect(page.locator('[data-testid="deck-tree"] [data-name="plain.pdf"]')).toBeVisible();
  });

  test('returns to a PDF at the slide where it was left (scenario: Back to a PDF)', async ({ page }) => {
    await pick(page, 'deck.pdf', 'plain.pdf');
    await card(page, 'deck.pdf').click();
    await shown(page, 'deck.pdf');
    const slide = () => viewer(page).evaluate((el: HTMLElement) => (el as unknown as { place: { slide: string } | null }).place?.slide);
    await viewer(page).evaluate((el: HTMLElement) => (el as unknown as { goTo(label: string): void }).goTo('3:05'));
    await expect.poll(slide).not.toBe('1');
    // The scroll has come to rest.
    let left = await slide();
    await expect.poll(async () => { const before = left; left = await slide(); return left === before; }).toBe(true);
    await choose(page, 'plain.pdf');
    await shown(page, 'plain.pdf');
    await choose(page, 'deck.pdf');
    await shown(page, 'deck.pdf');
    await expect.poll(slide).toBe(left);
  });

  test('goes back to the list, the address unchanged (scenario: Back from a PDF)', async ({ page }) => {
    await pick(page, ...TALK);
    const address = page.url();
    await card(page, 'talk_part2.pdf').click();
    await shown(page, 'talk_part2.pdf');
    expect(page.url()).toBe(address);
    await page.goBack();
    await expect(cards(page)).toHaveCount(3);
    await expect(card(page, 'talk_part2.pdf')).toBeFocused();
    await expect(viewer(page)).toHaveCount(0);
    expect(page.url()).toBe(address);
    await page.goForward();
    await shown(page, 'talk_part2.pdf');
    await page.getByTestId('all-pdfs').click();
    await expect(card(page, 'talk_part2.pdf')).toBeFocused();
  });

  test('goes back from the only PDF to the list with its card (scenario: Back from the only PDF)', async ({ page }) => {
    const address = page.url();
    await pickOpen(page, 'talk_part1.pdf');
    await shown(page, 'talk_part1.pdf');
    await page.goBack();
    await expect(card(page, 'talk_part1.pdf')).toBeFocused();
    await expect(viewer(page)).toHaveCount(0);
    expect(page.url()).toBe(address);
    await card(page, 'talk_part1.pdf').click();
    await shown(page, 'talk_part1.pdf');
  });

  test('shows one viewer at a time for seven PDFs (scenario: Seven PDFs)', async ({ page }) => {
    const names = ['talk_part1.pdf', 'talk_part2.pdf', 'talk_notes.pdf', 'plain.pdf', 'small.pdf', 'groups.pdf', 'sheet.pdf'];
    await page.evaluate(() => {
      const w = window as unknown as { __most: number };
      w.__most = 0;
      // Those kept for later are hidden: at no moment two are shown.
      new MutationObserver(() => { w.__most = Math.max(w.__most, document.querySelectorAll('sectile-viewer:not([hidden])').length); })
        .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    });
    await pick(page, ...names);
    await covered(page, 7);
    await card(page, names[0]).click();
    for (const name of names) {
      await choose(page, name);
      await shown(page, name);
    }
    expect(await page.evaluate(() => (window as unknown as { __most: number }).__most)).toBe(1);
  });
});

/** Invented names that differ only late, or not at all in what their shelves call them. */
const LATE = [
  '20240101 Test XYZ_Lab-Work.pdf', '20240101 Test XYZ_Lab-Work with answers.pdf',
  '20250101 Test XYZ_Lab-Work.pdf', '20250101 Test XYZ_Lab-Work with answers.pdf',
];

/** Gives four different PDFs under those names and opens one with answers. */
async function openLate(page: Page): Promise<void> {
  const contents = ['talk_part1.pdf', 'talk_part2.pdf', 'plain.pdf', 'small.pdf'];
  await page.getByTestId('picker').setInputFiles(LATE.map((name, i) => asFile(name, readFileSync(fixture(contents[i])))));
  await card(page, LATE[3]).click();
  await shown(page, LATE[3]);
}

/** Whether the closed list shows its whole text. */
const fits = (page: Page) => deckSelect(page).locator('.where-name').evaluate((element) => element.scrollWidth <= element.clientWidth);

test.describe('names that differ only late', () => {
  test('are told apart by what differs, under their shelf, also closed (scenario: Names that differ late)', async ({ page }) => {
    await open(page);
    await openLate(page);
    await expect(treeGroups(page)).toHaveCount(2);
    expect(await treeGroups(page).evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.group)))
      .toEqual(['20240101 Test XYZ_Lab-Work', '20250101 Test XYZ_Lab-Work']);
    const texts = await treePdfs(page).allTextContents();
    expect(new Set(texts).size).toBe(4);
    expect(texts[1]).toBe('With answers · 20240101 Test XYZ_Lab-Work');
    await expect(treeChosen(page)).toHaveText('With answers · 20250101 Test XYZ_Lab-Work');
    await expect(deckSelect(page)).toHaveAttribute('title', LATE[3]);
    expect(await fits(page)).toBe(true);
  });

  test('are whole in the closed list at phone width (scenario: Names that differ late on a phone)', async ({ browser, browserName, baseURL }) => {
    test.skip(browserName !== 'chromium', 'Firefox has no mobile emulation');
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL });
    const page = await context.newPage();
    await open(page);
    await openLate(page);
    await expect(treeChosen(page)).toHaveText('With answers · 20250101 Test XYZ_Lab-Work');
    expect(await fits(page)).toBe(true);
    // It fills the first row between "All PDFs" and "Add PDFs", and is no taller than they are.
    const box = (await deckSelect(page).boundingBox())!;
    expect(box.width).toBeGreaterThan(270);
    expect(box.height).toBeLessThanOrEqual(40);
    expect(await deckSelect(page).locator('.where-name').evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: test.info().outputPath('phone.png') });
    await context.close();
  });
});

test.describe('adding while a PDF is open', () => {
  test.beforeEach(({ page }) => open(page));

  test('keeps the PDF shown and offers the new one (scenario: Adding while a PDF is open)', async ({ page }) => {
    await pickOpen(page, 'talk_part1.pdf');
    await shown(page, 'talk_part1.pdf');
    await expect(deckSelect(page)).toBeHidden();
    // The page's own button style stays out of the toolbar: the icons are drawn.
    for (const id of ['all-pdfs', 'deck-add']) {
      const icon = (await page.getByTestId(id).locator('svg').boundingBox())!;
      // Beside the word of a button Firefox measures a fraction below the whole pixel.
      expect([icon.width, icon.height].map(Math.round)).toEqual([18, 18]);
    }
    await chooseAfter(page, () => page.getByTestId('deck-add').click(), fixture('plain.pdf'));
    // Said by the viewer's note, with where the PDF is: the page's own line shows nothing beside it.
    await expect(page.locator('sectile-viewer:not([hidden])').getByTestId('note')).toHaveText('1 PDF added to the list: All PDFs.');
    await expect(status(page)).toBeHidden();
    await expect(treePdfs(page)).toHaveText(['plain.pdf', 'talk_part1.pdf']);
    await expect(deckSelect(page)).toBeVisible();
    await shown(page, 'talk_part1.pdf');
  });
});

test.describe('the history of the browser', () => {
  test.beforeEach(({ page }) => open(page));

  test('learns no file name from the address or the state (scenario: No name in the address or the state)', async ({ page }) => {
    const address = page.url();
    const traces = async () => {
      const found = await page.evaluate(() => ({ state: history.state as unknown }));
      expect(JSON.stringify(found.state)).toMatch(/^(null|\{"deck":\d+\})$/);
      expect(page.url()).toBe(address);
    };
    await traces();
    await pickOpen(page, 'talk_part1.pdf');
    await shown(page, 'talk_part1.pdf');
    await traces();
    await page.getByTestId('all-pdfs').click();
    await traces();
    await pick(page, 'plain.pdf');
    await expect(cards(page)).toHaveCount(2);
    await card(page, 'plain.pdf').click();
    await shown(page, 'plain.pdf');
    await traces();
    await choose(page, 'talk_part1.pdf');
    await shown(page, 'talk_part1.pdf');
    await traces();
    await page.getByTestId('all-pdfs').click();
    await page.getByTestId('remove-all').click();
    await traces();
    // The tab is plain again once nothing is there.
    await expect(page).toHaveTitle('sectile');
  });
});

test.describe('the PDF.js worker', () => {
  /** Whether a part of a canvas, given in points of the fixture's page from its top left, has a colour. */
  const pixel = (page: Page, canvas: string, x: number, y: number) => page.locator(canvas).first()
    .evaluate((element, [x, y]) => {
      const { width, height } = element as HTMLCanvasElement;
      const data = (element as HTMLCanvasElement).getContext('2d')!
        .getImageData(Math.round((x / 453.5) * width), Math.round((y / 255.1) * height), 1, 1).data;
      return [data[0], data[1], data[2]];
    }, [x, y]);
  const near = (red: number, green: number, blue: number) => (colour: number[]) =>
    colour.every((value, i) => Math.abs(value - [red, green, blue][i]) < 60);

  test('inherits the page\'s policy, and decoders and fonts still load (scenario: Policy in the worker)', async ({ page, context, browserName, errors, baseURL }) => {
    const workers: string[] = [];
    const requests: string[] = [];
    const outside: string[] = [];
    page.on('worker', (worker) => workers.push(worker.url()));
    context.on('request', (request) => {
      requests.push(request.url());
      // Every request over the network that is not to the page's own server.
      if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL!)) outside.push(request.url());
    });
    // Should the policy fail, the request still does not leave the machine.
    await context.route('https://example.org/**', (route) => route.abort());
    await open(page);
    // Two files, so that the covers are read before any viewer exists.
    await pick(page, 'decoders.pdf', 'plain.pdf');
    await covered(page, 2);
    const cover = '[data-name="decoders.pdf"] canvas';
    const check = async (canvas: string) => {
      // JPEG 2000: a gradient from red to blue. JBIG2: black.
      await expect.poll(async () => near(128, 0, 128)(await pixel(page, canvas, 85, 90))).toBe(true);
      expect(near(0, 0, 0)(await pixel(page, canvas, 225, 90))).toBe(true);
    };
    await check(cover);
    await card(page, 'decoders.pdf').click();
    await shown(page, 'decoders.pdf');
    await check('sectile-viewer:not([hidden]) canvas.preview[data-ready]');

    expect(workers.length).toBeGreaterThanOrEqual(3);
    expect(workers.filter((url) => !url.startsWith('blob:'))).toEqual([]);
    for (const file of ['wasm/openjpeg.wasm', 'wasm/jbig2.wasm', 'standard_fonts/FoxitDingbats.pfb']) {
      expect(requests.some((url) => url.endsWith(`/sectile/${file}`)), file).toBe(true);
    }
    expect(requests.filter((url) => url.includes('nowasm'))).toEqual([]);
    const inside = page.workers().at(-1)!;
    expect(await inside.evaluate(() => fetch('https://example.org/').then(() => 'sent', () => 'refused'))).toBe('refused');
    expect(outside).toEqual([]);
    // Firefox reports the refusal made on purpose as an error of the page.
    if (browserName === 'firefox') {
      for (const text of errors) expect(text).toContain('example.org');
      errors.length = 0;
    }
  });
});

test.describe('the tree behind the name of what is open', () => {
  test('shows each group above its PDFs with counts, and leads to the list; sections are reached with "Edit"', async ({ page }) => {
    await open(page);
    await pick(page, 'Module_1.pdf', 'Module_2.pdf', 'untitled-deck.pdf', 'marp.pdf');
    await covered(page, 4);
    await group(page);
    await card(page, 'untitled-deck.pdf').click();
    await shown(page, 'untitled-deck.pdf');
    // The button is named by what is open, not by what it is.
    await expect(deckSelect(page)).toHaveText('untitled-deck.pdf');
    await expect(deckSelect(page)).toHaveAttribute('aria-expanded', 'false');
    await deckSelect(page).click();
    await expect(deckSelect(page)).toHaveAttribute('aria-expanded', 'true');
    const tree = page.getByTestId('deck-tree');
    await expect(tree.locator('.where-whole')).toHaveText('Module2 PDFs');
    await expect(tree.locator('[data-name="untitled-deck.pdf"]')).toHaveAttribute('aria-current', 'true');
    await expect(tree.locator('[data-name="untitled-deck.pdf"] small')).toHaveText('no sections');
    await expect(tree.locator('[data-name="marp.pdf"] small')).toHaveText(/^\d+ sections$/);
    // The foot: the way to arrange. Sections of what is shown are added with "Edit" in the toolbar.
    await expect(tree.locator('.where-foot button')).toHaveText(['Back to all PDFs']);
    await expect(page.getByTestId('tree-sections')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(tree).toBeHidden();
    const viewer = page.locator('sectile-viewer:not([hidden])');
    await viewer.getByTestId('edit-tool').click();
    await viewer.getByTestId('edit-ask').click();
    await viewer.getByTestId('edit-ai-sections').click();
    await expect(page.getByTestId('structure')).toHaveJSProperty('open', true);
    await page.getByTestId('sections-text').fill('sectile: 1\nfile: untitled-deck.pdf\npages: 36\n1 Start\n  1 First\n20 End\n  20 Last\n');
    await page.getByTestId('sections-show').click();
    // With sections there, the viewer keeps its quiet button back: "Ask an assistant" in the line of editing leads to them.
    await expect(page.getByTestId('sections-add')).toHaveCount(0);
    await deckSelect(page).click();
    await expect(tree.locator('[data-name="untitled-deck.pdf"] small')).toHaveText(/^[1-9]\d* sections$/);
    await expect(tree.locator('.where-foot button')).toHaveText(['Back to all PDFs']);
    await page.keyboard.press('Escape');
    if (await viewer.getByTestId('edit-tool').getAttribute('aria-pressed') !== 'true') await viewer.getByTestId('edit-tool').click();
    await viewer.getByTestId('edit-ask').click();
    await viewer.getByTestId('edit-ai-sections').click();
    await expect(page.getByTestId('sections-replace')).toBeVisible();
    await page.keyboard.press('Escape');
    // They are removed below the table of contents, not in the dialog.
    await expect(viewer.getByTestId('edit-remove-sections')).toHaveText('Remove sections');
    await deckSelect(page).click();
    await page.getByTestId('tree-arrange').click();
    await expect(card(page, 'untitled-deck.pdf')).toBeFocused();
  });

  test('closes with a press beside it, and holds long names and its foot at 320 px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page);
    const long = ['Einfuehrung-in-die-Gartenbaukunde-und-Bodenpflegegrundlagen-1-Grundbegriffe.pdf', 'Einfuehrung-in-die-Gartenbaukunde-und-Bodenpflegegrundlagen-2-Kompostierungsverfahren.pdf'];
    await page.getByTestId('picker').setInputFiles(long.map((name, i) => asFile(name, readFileSync(fixture(`Module_${i + 1}.pdf`)))));
    await covered(page, 2);
    await group(page);
    await page.getByTestId('lecture-open').click();
    await expect(page.locator('sectile-viewer:not([hidden]) canvas.preview[data-ready]').first()).toBeVisible();
    await deckSelect(page).click();
    const panel = (await page.getByTestId('deck-tree').boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(320);
    for (const button of await page.locator('.where-foot button').all()) {
      const box = (await button.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(panel.x);
      expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width);
      await expect(button).toBeInViewport({ ratio: 1 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.mouse.click(160, 620);
    await expect(page.getByTestId('deck-tree')).toBeHidden();
  });

  /** A PDF of several open, its list of PDFs open over it; the second page of the first row, clear of that list. */
  async function besideTree(page: Page) {
    await open(page);
    await pick(page, ...TALK);
    await covered(page, 3);
    await card(page, 'plain.pdf').click();
    await shown(page, 'plain.pdf');
    await deckSelect(page).click();
    await expect(page.getByTestId('deck-tree')).toBeVisible();
    return viewer(page).locator('.tile').last();
  }

  test('a click beside it closes it and does nothing else: the page under the pointer is not selected', async ({ page }) => {
    const tile = await besideTree(page);
    await tile.locator('.thumb').click();
    await expect(page.getByTestId('deck-tree')).toBeHidden();
    await expect(viewer(page).locator('.tile.selected')).toHaveCount(0);
    // The next click is the reader's own.
    await tile.locator('.thumb').click();
    await expect(tile).toHaveClass(/selected/);
    // Its own button closes it; what a control of the toolbar does beside it is in "On the toolbar".
    await deckSelect(page).click();
    await deckSelect(page).click();
    await expect(page.getByTestId('deck-tree')).toBeHidden();
  });

  test.describe('by touch', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('a tap beside it closes it and does nothing else: the page under the finger is not enlarged', async ({ page }) => {
      const tile = await besideTree(page);
      await tile.locator('.thumb').tap();
      await expect(page.getByTestId('deck-tree')).toBeHidden();
      await expect(page.locator('sectile-lightbox dialog[open]')).toHaveCount(0);
      await tile.locator('.thumb').tap();
      await expect(page.locator('sectile-lightbox dialog[open]')).toBeVisible();
    });
  });
});

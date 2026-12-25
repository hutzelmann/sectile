import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { chooseAfter } from './chooser.js';
import { fixture, asFile, TALK, card, cards, status, open, pick, pickOpen, covered, test, viewer, deckSelect, choose, shown } from './web-helpers.js';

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
    await card(page, 'talk_part2.pdf').click();
    await shown(page, 'talk_part2.pdf');
    await expect(deckSelect(page).locator('option')).toHaveText(['talk part: all 2 PDFs', 'Harbour Timetables', 'Fair-tide Defaults']);
    await expect(deckSelect(page).locator('optgroup')).toHaveAttribute('label', 'talk part');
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
    await card(page, 'talk_part1.pdf').click();
    await shown(page, 'talk_part1.pdf');
    await choose(page, 'talk_part2.pdf');
    await shown(page, 'talk_part2.pdf');
    await expect.poll(() => slides(page)).toEqual(numbers(9));
    await expect(deckSelect(page).locator('option:checked')).toHaveText('Fair-tide Defaults');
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

  test('holds one viewer at a time for seven PDFs (scenario: Seven PDFs)', async ({ page }) => {
    const names = ['talk_part1.pdf', 'talk_part2.pdf', 'talk_notes.pdf', 'plain.pdf', 'small.pdf', 'groups.pdf', 'sheet.pdf'];
    await page.evaluate(() => {
      const w = window as unknown as { __most: number };
      w.__most = 0;
      new MutationObserver(() => { w.__most = Math.max(w.__most, document.querySelectorAll('sectile-viewer').length); })
        .observe(document.body, { childList: true, subtree: true });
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
const fits = (page: Page) => deckSelect(page).evaluate((element: HTMLSelectElement) => {
  const style = getComputedStyle(element);
  const context = document.createElement('canvas').getContext('2d')!;
  context.font = `${style.fontSize} ${style.fontFamily}`;
  // The arrow of the list takes some of the width.
  return context.measureText(element.selectedOptions[0].text).width + 24 <= element.clientWidth;
});

test.describe('names that differ only late', () => {
  test('are told apart by what differs, under their shelf, also closed (scenario: Names that differ late)', async ({ page }) => {
    await open(page);
    await openLate(page);
    await expect(deckSelect(page).locator('optgroup')).toHaveCount(2);
    expect(await deckSelect(page).locator('optgroup').evaluateAll((all) => all.map((one) => (one as HTMLOptGroupElement).label)))
      .toEqual(['20240101 Test XYZ_Lab-Work', '20250101 Test XYZ_Lab-Work']);
    const texts = await deckSelect(page).locator('option').allTextContents();
    expect(new Set(texts).size).toBe(4);
    expect(texts[1]).toBe('With answers · 20240101 Test XYZ_Lab-Work');
    await expect(deckSelect(page).locator('option:checked')).toHaveText('With answers · 20250101 Test XYZ_Lab-Work');
    await expect(deckSelect(page)).toHaveAttribute('title', LATE[3]);
    expect(await fits(page)).toBe(true);
  });

  test('are whole in the closed list at phone width (scenario: Names that differ late on a phone)', async ({ browser, browserName, baseURL }) => {
    test.skip(browserName !== 'chromium', 'Firefox has no mobile emulation');
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL });
    const page = await context.newPage();
    await open(page);
    await openLate(page);
    await expect(deckSelect(page).locator('option:checked')).toHaveText('With answers · 20250101 Test XYZ_Lab-Work');
    expect(await fits(page)).toBe(true);
    expect((await deckSelect(page).boundingBox())!.width).toBeGreaterThan(300);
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
      expect([icon.width, icon.height]).toEqual([18, 18]);
    }
    await chooseAfter(page, () => page.getByTestId('deck-add').click(), fixture('plain.pdf'));
    await expect(status(page)).toHaveText('1 PDF added.');
    await expect(deckSelect(page).locator('option')).toHaveText(['plain.pdf', 'talk_part1.pdf']);
    await expect(deckSelect(page)).toBeVisible();
    await shown(page, 'talk_part1.pdf');
  });
});

test.describe('the history of the browser', () => {
  test.beforeEach(({ page }) => open(page));

  test('never learns a file name: title, address and state name no PDF (scenario: No name in the history)', async ({ page }) => {
    await page.evaluate(() => {
      const w = window as unknown as { __titles: string[] };
      w.__titles = [document.title];
      new MutationObserver(() => w.__titles.push(document.title)).observe(document.head, { childList: true, characterData: true, subtree: true });
    });
    const address = page.url();
    const traces = async () => {
      const found = await page.evaluate(() => ({ title: document.title, state: history.state as unknown }));
      expect(found.title).toBe('sectile');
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
    expect(await page.evaluate(() => [...new Set((window as unknown as { __titles: string[] }).__titles)])).toEqual(['sectile']);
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

  test('inherits the page\'s policy, and decoders and fonts still load (scenario: Policy in the worker)', async ({ page, context, browserName, errors }) => {
    const workers: string[] = [];
    const requests: string[] = [];
    const outside: string[] = [];
    page.on('worker', (worker) => workers.push(worker.url()));
    context.on('request', (request) => {
      requests.push(request.url());
      if (request.url().includes('example.org')) outside.push(request.url());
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
    await check('sectile-viewer canvas.preview[data-ready]');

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
      expect(errors.filter((text) => !text.includes('example.org'))).toEqual([]);
      errors.length = 0;
    }
  });
});

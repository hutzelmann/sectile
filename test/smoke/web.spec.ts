import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test as base, type Locator, type Page } from '@playwright/test';

const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name === 'locked.pdf' ? 'static' : 'out'}/${name}`, import.meta.url));
/** A file as the picker gives it, under any name. */
const asFile = (name: string, content: string | Buffer, mimeType = 'application/pdf') =>
  ({ name, mimeType, buffer: Buffer.from(content) });

/** The three PDFs of the normal case: two parts of a talk with one bookmark per page, and one with nothing. */
const TALK = ['talk_part1.pdf', 'talk_part2.pdf', 'plain.pdf'];

const card = (page: Page, name: string) => page.locator(`[data-testid="card"][data-name="${name}"]`);
const cards = (page: Page) => page.getByTestId('card');
const status = (page: Page) => page.getByTestId('status');

async function open(page: Page): Promise<void> {
  await page.goto('./sectile/');
}

/** Gives files to the page through its picker. */
async function pick(page: Page, ...names: string[]): Promise<void> {
  await page.getByTestId('picker').setInputFiles(names.map(fixture));
}

/** Waits until every card has its first page. */
async function covered(page: Page, count: number): Promise<void> {
  await expect(page.locator('[data-testid="card"] canvas')).toHaveCount(count, { timeout: 20000 });
}

/**
 * Every test of the web page: no console error, and nothing that trips its policy. A test that
 * trips it on purpose empties both lists.
 */
const test = base.extend<{ errors: string[]; violations: string[] }>({
  errors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }],
  violations: [async ({ page }, use) => {
    const violations: string[] = [];
    await page.exposeFunction('__violation', (what: string) => violations.push(what));
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        (window as unknown as { __violation(what: string): void }).__violation(`${event.violatedDirective} ${event.blockedURI}`);
      });
    });
    await use(violations);
    expect(violations).toEqual([]);
  }, { auto: true }],
});

test.describe('the page under /sectile/', () => {
  test('says what it does, and asks for nothing outside its folder (scenario: First visit)', async ({ page }) => {
    const paths: string[] = [];
    page.on('request', (request) => paths.push(new URL(request.url()).pathname));
    await page.goto('./sectile/');
    await expect(page.getByRole('heading', { level: 1, name: 'Large PDFs at a glance' })).toBeVisible();
    await expect(page.getByTestId('choose')).toHaveText('Choose PDFs');
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('choose')).toBeFocused();
    await expect(page.getByText('Nothing is uploaded.')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(paths.filter((path) => !path.startsWith('/sectile/'))).toEqual([]);
    expect(paths).toContain('/sectile/sectile.js');
  });
});

test.describe('the list', () => {
  test.beforeEach(({ page }) => open(page));

  test('shows a card with first page, pages and size for each PDF (scenario: Several PDFs)', async ({ page }) => {
    await pick(page, ...TALK);
    await covered(page, 3);
    await expect(cards(page)).toHaveCount(3);
    await expect(card(page, 'talk_part1.pdf')).toContainText(/12 pages · \d+\skB/);
    await expect(card(page, 'talk_part2.pdf')).toContainText(/9 pages · /);
    await expect(card(page, 'plain.pdf')).toContainText(/5 pages · /);
    await expect(status(page)).toHaveText('3 PDFs added.');
    // A portrait first page (plain.pdf) stays in the box that a slide fills.
    const heights = await page.locator('.cover').evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().height)));
    expect(new Set(heights).size).toBe(1);
    // The picture reaches the card's edges: the style of other buttons does not pad the card.
    expect(await cards(page).first().evaluate((one) => getComputedStyle(one).paddingLeft)).toBe('0px');
  });

  test('puts the files of one course on a shelf (scenario: Files of one course)', async ({ page }) => {
    await pick(page, ...TALK);
    await expect(page.getByTestId('shelf')).toHaveCount(2);
    const talk = page.getByTestId('shelf').first();
    await expect(talk.getByRole('heading', { level: 2 })).toHaveText('talk');
    await expect(talk.locator('.label')).toHaveText(['Part1', 'Part2']);
    const other = page.getByTestId('shelf').last();
    await expect(other.getByRole('heading', { level: 2 })).toHaveText('Other PDFs');
    await expect(other.locator('.label')).toHaveText(['plain.pdf']);
  });

  test('adds more with "Add PDFs" (scenario: Adding in the list with the picker)', async ({ page }) => {
    await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
    await expect(cards(page)).toHaveCount(2);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByTestId('add').click()]);
    await chooser.setFiles(fixture('plain.pdf'));
    await expect(cards(page)).toHaveCount(3);
    await expect(card(page, 'plain.pdf')).toBeFocused();
  });
});

const viewer = (page: Page) => page.locator('sectile-viewer');
const previews = (page: Page) => page.locator('sectile-viewer canvas.preview[data-ready]');
const deckSelect = (page: Page) => page.getByTestId('deck-select');
/** Chooses a PDF in the toolbar's list by its file name. */
async function choose(page: Page, name: string): Promise<void> {
  const value = await deckSelect(page).locator(`option[data-name="${name}"]`).getAttribute('value');
  await deckSelect(page).selectOption(value!);
}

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

async function shown(page: Page, name: string): Promise<void> {
  await expect(page.locator('#deck-title')).toHaveText(name);
  await expect(previews(page).first()).toBeVisible();
  await expect(viewer(page)).toHaveCount(1);
}

test.describe('one PDF in the viewer', () => {
  test.beforeEach(async ({ page }) => {
    await recordSlides(page);
    await open(page);
  });

  for (const name of ['talk_part1.pdf', 'crs-handout.pdf']) {
    test(`opens the only PDF chosen at once: ${name} (scenario: One PDF)`, async ({ page }) => {
      await pick(page, name);
      await shown(page, name);
      await expect(cards(page)).toHaveCount(0);
    });
  }

  test('shows one bookmark per page as slides 1 to 12 (scenario: One bookmark per page, no page labels)', async ({ page }) => {
    await pick(page, 'talk_part1.pdf');
    await shown(page, 'talk_part1.pdf');
    await expect.poll(() => slides(page)).toEqual(numbers(12));
    await page.getByTestId('all-pdfs').click();
    await expect(card(page, 'talk_part1.pdf')).toContainText('12 pages');
  });

  test('names a PDF without a title by its file (scenario: No bookmarks, no labels, no title)', async ({ page }) => {
    await pick(page, 'plain.pdf');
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
    await expect(deckSelect(page).locator('option')).toHaveText(['Part1', 'Part2']);
    await expect(deckSelect(page).locator('optgroup')).toHaveAttribute('label', 'talk');
  });

  test('shows bookmarks of two levels as headings (scenario: More bookmarks than pages, in two levels)', async ({ page }) => {
    await pick(page, 'talk_notes.pdf');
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
    await expect(deckSelect(page).locator('option:checked')).toHaveText('Part2');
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
    await pick(page, 'talk_part1.pdf');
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
    await pick(page, 'talk_part1.pdf');
    await shown(page, 'talk_part1.pdf');
    await expect(deckSelect(page)).toBeHidden();
    // The page's own button style stays out of the toolbar: the icons are drawn.
    for (const id of ['all-pdfs', 'deck-add']) {
      const icon = (await page.getByTestId(id).locator('svg').boundingBox())!;
      expect([icon.width, icon.height]).toEqual([18, 18]);
    }
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByTestId('deck-add').click()]);
    await chooser.setFiles(fixture('plain.pdf'));
    await expect(status(page)).toHaveText('1 PDF added.');
    await expect(deckSelect(page).locator('option')).toHaveText(['Part1', 'plain.pdf']);
    await expect(deckSelect(page)).toBeVisible();
    await shown(page, 'talk_part1.pdf');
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
    await expect(problem(page).getByRole('button')).toHaveCount(0);
    await expect(card(page, 'locked.pdf')).toHaveCount(0);
    await expect(card(page, 'talk_part1.pdf')).toBeVisible();
    await card(page, 'talk_part1.pdf').click();
    await expect(deckSelect(page).locator('option')).toHaveText(['Part1']);
  });

  test('says that a PDF is damaged (scenario: A damaged PDF)', async ({ page }) => {
    await page.getByTestId('picker').setInputFiles(asFile('cut.pdf', readFileSync(fixture('small.pdf')).subarray(0, 1500)));
    await expect(problem(page)).toContainText('cut.pdf is damaged or incomplete.');
  });

  test('shows the list, not an empty viewer, for the only file (scenario: Only one file, and it is unreadable)', async ({ page }) => {
    await pick(page, 'locked.pdf');
    await expect(problem(page)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your PDFs' })).toBeVisible();
    await expect(viewer(page)).toHaveCount(0);
  });
});

test.describe('same name, same file', () => {
  test.beforeEach(({ page }) => open(page));

  test('keeps two versions with one name and tells them apart (scenario: Two versions with one name)', async ({ page }) => {
    const version = (name: string) => asFile('small.pdf', readFileSync(fixture(name)));
    await page.getByTestId('picker').setInputFiles(version('small.pdf'));
    await shown(page, 'small.pdf');
    await page.getByTestId('all-pdfs').click();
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
    await expect(status(page)).toHaveText('No PDF added. Not added: talk_part1.pdf (already open).');
    await expect(cards(page)).toHaveCount(2);
    await expect(page.getByTestId('refused')).toContainText('talk_part1.pdf (already open)');
  });
});

test.describe('removing', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await pick(page, ...TALK);
    await covered(page, 3);
  });
  const names = (page: Page) => cards(page).evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.name));
  const remove = (page: Page, name: string) => page.getByRole('button', { name: `Remove ${name}`, exact: true });

  test('removes one and offers to undo it (scenarios: Remove one, Undo)', async ({ page }) => {
    await remove(page, 'talk_part1.pdf').click();
    await expect(cards(page)).toHaveCount(2);
    await expect(status(page)).toContainText('Removed talk_part1.pdf.');
    await expect(card(page, 'talk_part2.pdf')).toBeFocused();
    await page.getByTestId('undo').click();
    expect(await names(page)).toEqual(TALK);
    await expect(card(page, 'talk_part1.pdf')).toBeFocused();
    await covered(page, 3);
    await card(page, 'talk_part1.pdf').click();
    await shown(page, 'talk_part1.pdf');
  });

  test('offers the undo until the collection changes', async ({ page }) => {
    await page.clock.install();
    await remove(page, 'plain.pdf').click();
    await expect(page.getByTestId('add')).toBeFocused();
    await page.clock.fastForward(20000);
    await card(page, 'talk_part1.pdf').click();
    await expect(page.getByTestId('undo')).toBeHidden();
    await page.getByTestId('all-pdfs').click();
    await expect(page.getByTestId('undo')).toBeVisible();
    await pick(page, 'talk_notes.pdf');
    await expect(cards(page)).toHaveCount(3);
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
    await expect(page.getByTestId('veil')).toHaveText('Drop to add PDFs');
    await drag(page, ['dragleave'], ['plain.pdf']);
    await expect(page.getByTestId('veil')).toBeHidden();
  });

  test('takes a drop onto the slides (scenario: Drop over the open viewer)', async ({ page }) => {
    await pick(page, 'talk_part1.pdf');
    await shown(page, 'talk_part1.pdf');
    const address = page.url();
    expect(await drag(page, DROP, ['plain.pdf'], 'sectile-viewer canvas.preview')).toEqual([true, true, true]);
    await expect(deckSelect(page).locator('option')).toHaveText(['Part1', 'plain.pdf']);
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

test.describe('keyboard, names and focus', () => {
  test.beforeEach(({ page }) => open(page));

  /** Presses Tab until the element has the focus. */
  async function tabTo(page: Page, target: Locator, key = 'Tab'): Promise<void> {
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate((element) => element === document.activeElement)) return;
      await page.keyboard.press(key);
    }
    await expect(target).toBeFocused();
  }

  test('does everything with the keyboard alone (scenario: Keyboard only)', async ({ page }) => {
    await tabTo(page, page.getByTestId('choose'));
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
    await chooser.setFiles(TALK.map(fixture));
    await covered(page, 3);
    await tabTo(page, card(page, 'talk_part2.pdf'));
    await page.keyboard.press('Space');
    await shown(page, 'talk_part2.pdf');
    await tabTo(page, deckSelect(page), 'Shift+Tab');
    await page.keyboard.press('ArrowDown');
    await shown(page, 'plain.pdf');
    await tabTo(page, page.getByTestId('all-pdfs'), 'Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(card(page, 'plain.pdf')).toBeFocused();
    await tabTo(page, page.getByRole('button', { name: 'Remove plain.pdf' }));
    await page.keyboard.press('Enter');
    await expect(cards(page)).toHaveCount(2);
    await tabTo(page, page.getByTestId('undo'));
    await page.keyboard.press('Enter');
    await expect(cards(page)).toHaveCount(3);
    await expect(card(page, 'plain.pdf')).toBeFocused();
  });

  test('names cards and buttons by what they act on (scenario: Names)', async ({ page }) => {
    await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
    await covered(page, 2);
    await expect(page.getByRole('button', { name: /^Part1, 12 pages, \d+\skB$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove talk_part1.pdf' })).toBeVisible();
    const box = (await page.getByTestId('remove').first().boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your PDFs');
  });

  test('puts the focus into the viewer, so its keys work (scenario: Focus after opening)', async ({ page }) => {
    await pick(page, ...TALK);
    await card(page, 'talk_part1.pdf').click();
    await shown(page, 'talk_part1.pdf');
    await expect(viewer(page)).toBeFocused();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('talk_part1.pdf');
    await page.keyboard.press('/');
    await expect(page.getByTestId('search')).toBeFocused();
  });
});

test.describe('phone', () => {
  test('has no hint to drag, opens with the picker and lays the cards in one column (scenario: Phone)', async ({ browser, browserName, baseURL }) => {
    test.skip(browserName !== 'chromium', 'Firefox has no mobile emulation');
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL });
    const page = await context.newPage();
    await open(page);
    await expect(page.getByTestId('choose')).toBeVisible();
    await expect(page.getByTestId('drag-hint')).toBeHidden();
    await pick(page, 'talk_part1.pdf');
    await shown(page, 'talk_part1.pdf');
    // The back gesture of a phone: the list, and nothing is lost.
    await page.goBack();
    await expect(card(page, 'talk_part1.pdf')).toBeVisible();
    await card(page, 'talk_part1.pdf').tap();
    await shown(page, 'talk_part1.pdf');
    await page.getByTestId('all-pdfs').tap();
    await pick(page, 'talk_part2.pdf', 'plain.pdf');
    await expect(cards(page)).toHaveCount(3);
    const boxes = await cards(page).evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON() as DOMRect));
    expect(new Set(boxes.map((box) => Math.round(box.x))).size).toBe(1);
    expect(boxes[0].width).toBeGreaterThan(300);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await context.close();
  });
});

test.describe('nothing leaves the browser', () => {
  test('asks only its own folder, and sends nothing (scenario: Requests while using the page)', async ({ page, context, baseURL }) => {
    const requests: { url: string; body: string | null }[] = [];
    context.on('request', (request) => requests.push({ url: request.url(), body: request.postData() }));
    await open(page);
    await pick(page, ...TALK);
    await covered(page, 3);
    await card(page, 'talk_part1.pdf').click();
    await shown(page, 'talk_part1.pdf');
    await viewer(page).evaluate((element) => (element as unknown as { search(query: string): void }).search('page'));
    await expect(page.getByTestId('search-status')).toContainText('of 12');
    await choose(page, 'plain.pdf');
    await shown(page, 'plain.pdf');
    await page.getByTestId('all-pdfs').click();
    await page.getByRole('button', { name: 'Remove plain.pdf' }).click();
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(3);
    await page.waitForLoadState('networkidle');

    const own = `${baseURL}sectile/`;
    expect(requests.map(({ url }) => url).filter((url) => !/^(blob|data):/.test(url) && !url.startsWith(own))).toEqual([]);
    expect(requests.filter(({ body }) => body !== null)).toEqual([]);
    expect(requests.map(({ url }) => url)).toContain(`${own}pdf.worker.js`);
  });

  test('has the browser refuse a request to another host (scenario: Policy)', async ({ page, context, errors, violations }) => {
    const outside: string[] = [];
    context.on('request', (request) => { if (request.url().includes('example.org')) outside.push(request.url()); });
    // Should the policy fail, the request still does not leave the machine.
    await context.route('https://example.org/**', (route) => route.abort());
    await open(page);
    expect(await page.evaluate(() => fetch('https://example.org/').then(() => 'sent', () => 'refused'))).toBe('refused');
    await expect.poll(() => violations).toEqual([expect.stringMatching(/^connect-src https:\/\/example\.org/)]);
    expect(outside).toEqual([]);
    violations.length = 0;
    errors.length = 0;
  });
});

test.describe('nothing is kept', () => {
  /** The reader's settings the viewer keeps: numbers and switches that name no PDF. */
  const SETTINGS = ['sectile.zoom', 'sectile.zoom-fills', 'sectile.minimap', 'sectile.selection', 'sectile.changes'];

  test('starts empty after a reload and has stored nothing of the PDFs (scenarios: Reload, Storage)', async ({ page }) => {
    await open(page);
    await pick(page, ...TALK);
    await covered(page, 3);
    await card(page, 'talk_part1.pdf').click();
    await shown(page, 'talk_part1.pdf');
    // Everything that makes the viewer remember something: search, zoom, the map, a selection.
    await expect(page.getByTestId('search-status')).toHaveText('');
    await page.getByTestId('search').fill('talk');
    await expect(page.getByTestId('search-status')).toContainText('of 12');
    await page.getByTestId('search').fill('');
    await page.getByTestId('zoom-in').click();
    await page.getByTestId('minimap-toggle').click();
    await page.locator('sectile-viewer .tile[data-label="2"]').click();
    await page.getByTestId('selection-toggle').click();
    // Writes to a store would be behind the previews.
    await page.waitForTimeout(1000);
    await page.reload();

    await expect(page.getByTestId('choose')).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
    await expect(viewer(page)).toHaveCount(0);
    await expect(page).toHaveTitle('sectile');
    await expect(page.locator('body')).not.toContainText(/talk_part|plain\.pdf/);
    const kept = await page.evaluate(async () => ({
      local: Object.entries(window.localStorage),
      session: Object.entries(window.sessionStorage),
      databases: (await indexedDB.databases()).map((database) => database.name),
      caches: await caches.keys(),
      cookies: document.cookie,
      state: history.state as unknown,
    }));
    expect(kept.local.length).toBeGreaterThan(0);
    for (const [name, value] of kept.local) {
      expect(SETTINGS).toContain(name);
      expect(value).toMatch(/^\d+(\.\d+)?$/);
    }
    expect(kept).toMatchObject({ session: [], databases: [], caches: [], cookies: '', state: null });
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
    await pick(page, 'talk_part1.pdf');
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

/* The toolbar at all widths, with the controls a host page puts at its start. */
import { expect, test as plain, type Page } from '@playwright/test';
import { openDeck } from './viewer-helpers.js';
import { open, openOnly, pick, test, viewer } from './web-helpers.js';

/** The reader switched "Words on buttons" on at an earlier visit. */
const asked = (page: Page) => page.addInitScript(() => window.localStorage.setItem('sectile.button-words', '1'));

/** Pairs of toolbar controls that lie on one another, and controls outside the window. */
const faults = (page: Page) => page.evaluate(() => {
  const bar = document.querySelector('sectile-viewer')!.shadowRoot!.querySelector('.bar')!;
  const items = [...bar.querySelectorAll('button, input, .search'), ...bar.querySelector('slot')!.assignedElements()]
    .filter((item) => (item.matches('.search') || !item.closest('.search')) && !item.matches('.crumb') && item.getClientRects().length > 0)
    .map((item) => ({ name: item.getAttribute('data-testid') ?? item.getAttribute('aria-label') ?? item.className, box: item.getBoundingClientRect() }));
  const over = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5
    && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
  return items.flatMap((a, i) => [
    ...(a.box.right > window.innerWidth + 0.5 ? [`${a.name} outside`] : []),
    ...items.slice(i + 1).filter((b) => over(a.box, b.box)).map((b) => `${a.name} on ${b.name}`),
  ]);
});

for (const [text, words] of [[100, false], [200, false], [100, true], [200, true]] as const) {
  test(`has no control on another at any width, with text at ${text} %${words ? ' and words on the buttons' : ''}`, async ({ page }) => {
    if (words) await asked(page);
    await open(page);
    await pick(page, 'talk_part1.pdf', 'headed-deck.pdf');
    await page.locator('.card').last().click();
    await expect(viewer(page).locator('canvas.preview[data-ready]').first()).toBeVisible();
    if (text !== 100) {
      // As a browser that enlarges text alone does: the sizes given in pixels grow too.
      await page.evaluate((size) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(`.bar, .bar * { font-size: ${size}px !important }`);
        const root = document.querySelector('sectile-viewer')!.shadowRoot!;
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
        document.head.insertAdjacentHTML('beforeend', `<style>select, html { font-size: ${size}px !important }</style>`);
      }, 26);
    }
    for (const width of [320, 390, 560, 639, 640, 660, 700, 720, 760, 800, 900, 1100, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(() => faults(page), { message: `at ${width} px` }).toEqual([]);
    }
  });
}

/** What the bar measures: the words that show, its rows, the search box and the section in view. */
const measured = (page: Page) => page.evaluate(() => {
  const viewer = document.querySelector('sectile-viewer:not([hidden])')!;
  const bar = viewer.shadowRoot!.querySelector<HTMLElement>('.bar')!;
  const width = (selector: string) => Math.round(bar.querySelector<HTMLElement>(selector)?.getBoundingClientRect().width ?? 0);
  const name = bar.querySelector<HTMLElement>('.doc-title, .path > .crumb');
  const shown = (item: Element) => item.getClientRects().length > 0;
  // The buttons of the line, the viewer's and the page's; not those of the search box, the zoom control and the list of PDFs.
  const buttons = [...bar.querySelectorAll<HTMLElement>('.tool'), ...viewer.querySelectorAll<HTMLElement>(':scope > button, :scope > a')]
    .filter((button) => shown(button) && !button.closest('.zoom'));
  const wordsOf = (button: HTMLElement) => [...button.querySelectorAll<HTMLElement>('.word, .tool-word')];
  return {
    words: buttons.flatMap(wordsOf).filter(shown).map((word) => word.textContent),
    // Every button that has a word, whether it shows or not.
    worded: buttons.flatMap(wordsOf).map((word) => word.textContent),
    // A button that shows letters: none does without words, but for a number.
    lettered: buttons.filter((button) => /\p{L}/u.test(button.innerText)).length,
    unnamed: buttons.filter((button) => !button.getAttribute('aria-label') || !button.title).map((button) => button.outerHTML.slice(0, 80)),
    height: bar.offsetHeight,
    rows: bar.hasAttribute('data-tight') || bar.offsetHeight > 60 ? 2 : 1,
    fits: bar.scrollWidth <= bar.clientWidth + 1,
    search: width('.search'),
    where: width('.where'),
    cut: name ? name.scrollWidth > name.clientWidth : false,
  };
});

/** Waits until the words are as the width allows, and returns what is measured then. */
async function settled(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.waitForFunction((to) => document.querySelector('sectile-viewer:not([hidden])')!.clientWidth === to, width);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  // A name the page fills in later is measured a frame after it: the line must come to fit, at once or then.
  await expect.poll(async () => (await measured(page)).fits, { message: `at ${width} px` }).toBe(true);
  return measured(page);
}

const cases: { name: string; files: string[]; open: string; after?: (page: Page) => Promise<void> }[] = [
  { name: 'one PDF without sections', files: ['plain.pdf'], open: 'plain.pdf' },
  { name: 'one PDF with sections', files: ['deck.pdf'], open: 'deck.pdf' },
  { name: 'several PDFs', files: ['talk_part1.pdf', 'talk_part2.pdf', 'deck.pdf'], open: 'talk_part1.pdf' },
  { name: 'one PDF while editing', files: ['deck.pdf'], open: 'deck.pdf',
    after: async (page) => { await viewer(page).getByTestId('edit-tool').click(); await expect(viewer(page).getByTestId('edit-done')).toBeVisible(); } },
];

async function shownOnPage(page: Page, { files, open: opened, after }: typeof cases[number]) {
  await open(page);
  await pick(page, ...files);
  if (files.length === 1) await openOnly(page);
  else await page.locator(`[data-testid="card"][data-name="${opened}"]`).click();
  await expect(viewer(page).locator('canvas.preview[data-ready]').first()).toBeVisible();
  // The headings follow the pages, and with them the buttons for them.
  if (opened === 'deck.pdf') await expect(viewer(page).getByTestId('toc-toggle')).toBeVisible();
  await after?.(page);
}

test.describe('the buttons of the line with the page\'s own', () => {
  test.use({ viewport: { width: 1600, height: 800 } });

  for (const one of cases) {
    test(`${one.name}: no word by default, each with a name and a tooltip (scenario: No word by default)`, async ({ page }) => {
      await shownOnPage(page, one);
      for (const width of [1600, 1280, 900, 390]) {
        const bar = await settled(page, width);
        expect(bar, `at ${width} px`).toMatchObject({ words: [], lettered: 0, unnamed: [], fits: true });
      }
    });

    test(`${one.name}: switched on, all words or none, and on one row only (scenario: All or none)`, async ({ page }) => {
      await asked(page);
      await shownOnPage(page, one);
      const seen = new Set<boolean>();
      for (const width of [1800, 1700, 1600, 1500, 1400, 1300, 1200, 1000, 900, 640, 390]) {
        const bar = await settled(page, width);
        const all = bar.words.length > 0;
        seen.add(all);
        expect(bar.words, `at ${width} px`).toEqual(all ? bar.worded : []);
        if (all) expect(bar, `at ${width} px`).toMatchObject({ rows: 1, fits: true });
        if (all) expect(bar.search, `at ${width} px`).toBeGreaterThanOrEqual(180);
        expect(bar.unnamed).toEqual([]);
      }
      expect(seen).toEqual(new Set([true, false]));
      expect((await settled(page, 1800)).words).toEqual(expect.arrayContaining(['All PDFs', 'Add PDFs', 'About', 'Settings', 'Edit']));
      expect((await settled(page, 390)).words).toEqual([]);
    });
  }

  test('stand in their order, which is the order read, and stay where they are while a page is selected or the headings are edited (scenarios: From the left, Nothing moves)', async ({ page }) => {
    await shownOnPage(page, cases[1]);
    /** The controls of the line as they stand: the page's, then the viewer's in the order of the document. */
    const line = () => page.evaluate(() => {
      const shown = document.querySelector('sectile-viewer:not([hidden])')!;
      const items = [...shown.querySelectorAll(':scope > [slot]'), ...shown.shadowRoot!.querySelector('.bar')!.children];
      return items.filter((item) => item.tagName !== 'SLOT' && item.getClientRects().length > 0)
        .map((item) => ({ name: (item as HTMLElement).dataset.testid ?? item.classList[0], left: Math.round(item.getBoundingClientRect().left) }))
        .filter(({ name }) => name !== 'divider');
    });
    const before = await line();
    expect(before.map(({ name }) => name)).toEqual(['all-pdfs', 'deck-add', 'toc-toggle', 'edit-tool', 'where', 'search', 'tags-toggle', 'zoom',
      'collapse-all', 'overlays-toggle', 'info-toggle', 'settings-toggle']);
    expect([...before].sort((a, b) => a.left - b.left)).toEqual(before);
    await viewer(page).evaluate((shown) => { (shown as unknown as { selection: string }).selection = '1'; });
    await expect(viewer(page).getByTestId('selection-toggle')).toBeVisible();
    expect(await line()).toEqual(before);
    await viewer(page).getByTestId('edit-tool').click();
    await expect(viewer(page).getByTestId('edit-done')).toBeVisible();
    expect(await line()).toEqual(before);
  });

  test('at 1280 px the search box and the zoom slider give their room to the words, and the box says the count short (scenario: Room from the search box and the slider)', async ({ page }) => {
    await asked(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await shownOnPage(page, cases[1]);
    await expect.poll(async () => (await measured(page)).words).toContain('All PDFs');
    expect(await measured(page)).toMatchObject({ rows: 1, fits: true });
    expect((await measured(page)).search).toBeGreaterThanOrEqual(180);
    await expect(viewer(page).getByTestId('zoom-slider')).toBeHidden();
    await expect(viewer(page).getByTestId('zoom-in')).toBeVisible();
    await viewer(page).getByTestId('search').fill('anchorage');
    await expect(viewer(page).getByTestId('search-status')).toHaveText(/^\d+\/\d+$/);
    // Room for the typed words stays beside the count and the buttons.
    expect(await viewer(page).getByTestId('search').evaluate((input) => input.getBoundingClientRect().width
      - parseFloat(getComputedStyle(input).paddingLeft) - parseFloat(getComputedStyle(input).paddingRight))).toBeGreaterThanOrEqual(36);
    // In a wide window the box says it again, and the slider is back.
    await page.setViewportSize({ width: 1800, height: 800 });
    await expect(viewer(page).getByTestId('search-status')).toContainText(/\d+ of \d+/);
    await expect(viewer(page).getByTestId('zoom-slider')).toBeVisible();
  });

  test('before the words go, the buttons with them stand closer, the page\'s too (scenario: Closer before none)', async ({ page }) => {
    await asked(page);
    await shownOnPage(page, cases[1]);
    const spacing = () => page.evaluate(() => {
      const shown = document.querySelector('sectile-viewer:not([hidden])')!;
      const own = shown.shadowRoot!.querySelector('[data-testid="info-toggle"]')!;
      const pages = shown.querySelector('[data-testid="all-pdfs"]')!;
      return { snug: shown.hasAttribute('data-snug'), paddings: [own, pages].map((button) => getComputedStyle(button).paddingLeft) };
    });
    await settled(page, 1800);
    const wide = await spacing();
    expect(wide).toEqual({ snug: false, paddings: ['10px', '10px'] });
    // Which width that is depends on the fonts: it is looked for.
    let narrowest = wide;
    for (let width = 1400; (await settled(page, width)).words.length > 0; width -= 8) narrowest = await spacing();
    expect(narrowest).toEqual({ snug: true, paddings: ['7px', '7px'] });
    expect((await spacing()).snug).toBe(false);
  });

  test('the switch shows and hides the words at once, the page\'s too, without a change of height, also in a PDF opened next (scenario: Switched)', async ({ page }) => {
    await shownOnPage(page, cases[1]);
    const before = await measured(page);
    await viewer(page).getByTestId('settings-toggle').click();
    await viewer(page).getByRole('switch', { name: 'Words on buttons' }).click();
    await expect.poll(async () => (await measured(page)).words).toContain('All PDFs');
    expect((await measured(page)).height).toBe(before.height);
    await viewer(page).getByTestId('all-pdfs').click();
    await pick(page, 'plain.pdf');
    await page.locator('[data-testid="card"][data-name="plain.pdf"]').click();
    await expect.poll(async () => (await measured(page)).words).toContain('All PDFs');
    await viewer(page).getByTestId('settings-toggle').click();
    await viewer(page).getByRole('switch', { name: 'Words on buttons' }).click();
    await expect.poll(async () => (await measured(page)).words).toEqual([]);
    await viewer(page).getByTestId('all-pdfs').click();
    await page.locator('[data-testid="card"][data-name="deck.pdf"]').click();
    await expect.poll(async () => (await measured(page)).words).toEqual([]);
  });
});

plain.describe('the words of the buttons in the viewer alone', () => {
  const words = async (page: Page) => (await measured(page)).words;
  plain('a narrow viewer has neither the map nor its switch; the map switched on comes back with the width (scenarios: Narrow viewer, Wide again)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openDeck(page);
    const map = page.getByTestId('minimap');
    const button = page.getByTestId('set-map');
    await page.getByTestId('settings-toggle').click();
    const row = () => page.evaluate(() => { const box = document.querySelector('sectile-viewer')!.shadowRoot!.querySelector('.sheet')!.getBoundingClientRect(); return Math.round(box.width); });
    await expect(map).toBeVisible();
    const wide = await row();
    for (const [width, there] of [[639, 0], [640, 1], [390, 0]] as const) {
      await page.setViewportSize({ width, height: 800 });
      await expect(button).toHaveCount(there);
      await expect(page.getByTestId('set-buttonWords')).toHaveCount(there);
      await expect(map).toHaveCount(there);
    }
    // The pages have the whole width, and no key is said to do anything with a map.
    await expect.poll(row).toBeGreaterThan(390 - 30);
    await page.getByTestId('info-toggle').click();
    expect(await page.getByTestId('keys-help').evaluate((help) => help.textContent)).not.toMatch(/\bmap\b/i);
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(map).toBeVisible();
    await page.getByTestId('settings-toggle').click();
    await expect(button).toHaveAttribute('aria-checked', 'true');
    await expect.poll(row).toBe(wide);
    // Switched off, it stays off through a narrow viewer; switched on by the host page it is drawn only in a wide one.
    await button.click();
    await page.setViewportSize({ width: 390, height: 800 });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(button).toHaveAttribute('aria-checked', 'false');
    await expect(map).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('minimap', 'on'));
    await expect(map).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(map).toBeVisible();
  });

  plain('are measured anew when a control of the host page changes its size (scenario: Controls of a host page)', async ({ page }) => {
    await asked(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await openDeck(page);
    await page.evaluate(() => {
      const button = Object.assign(document.createElement('button'), { slot: 'toolbar-start', textContent: 'Here', title: 'Here', ariaLabel: 'Here' });
      document.querySelector('sectile-viewer')!.append(button);
    });
    await expect.poll(async () => (await words(page)).length).toBeGreaterThan(0);
    const control = page.locator('sectile-viewer > button');
    // A name filled in later, as a list of what is open has: the words go, and come back with the room.
    await control.evaluate((button) => { button.style.width = '600px'; });
    await expect.poll(() => words(page)).toEqual([]);
    await control.evaluate((button) => { button.style.width = ''; });
    await expect.poll(async () => (await words(page)).length).toBeGreaterThan(0);
  });

  plain('where the words have no room, Settings says so under the switch (scenario: No room)', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 800 });
    await openDeck(page);
    const sentence = page.getByTestId('settings').getByText('The window is too narrow for them now.');
    await page.getByTestId('settings-toggle').click();
    await expect(sentence).toHaveCount(0);
    await page.getByTestId('set-buttonWords').click();
    await expect(sentence).toBeVisible();
    expect(await words(page)).toEqual([]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(async () => (await words(page)).length).toBeGreaterThan(0);
    await expect(sentence).toHaveCount(0);
    await page.setViewportSize({ width: 900, height: 800 });
    await expect(sentence).toBeVisible();
    await page.getByTestId('set-buttonWords').click();
    await expect(sentence).toHaveCount(0);
  });

  plain('are all there or none, the same while the reader scrolls (scenario: Steady while scrolling)', async ({ page }) => {
    await asked(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await openDeck(page);
    const all = ['Contents', 'Fold', 'Steps', 'Download', 'About', 'Settings'];
    await expect.poll(() => words(page)).toEqual(all);
    expect(await measured(page)).toMatchObject({ rows: 1, fits: true });
    expect((await measured(page)).where).toBeGreaterThanOrEqual(120);
    await expect(page.getByTestId('overlays-toggle')).toHaveAccessibleName('Show every overlay step');
    const crumbs = page.getByTestId('crumbs');
    const first = await crumbs.innerText();
    await page.locator('.scroller').evaluate((scroller) => { scroller.scrollTop = scroller.scrollHeight; });
    await expect(crumbs).not.toHaveText(first);
    expect(await words(page)).toEqual(all);
    await expect(page.locator('sectile-viewer')).toHaveAttribute('data-words', '');
    await page.setViewportSize({ width: 700, height: 800 });
    await expect.poll(() => words(page)).toEqual([]);
    await expect(page.locator('sectile-viewer')).not.toHaveAttribute('data-words');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(() => words(page)).toEqual(all);
  });

  plain('the section in view shows its whole path where that fits, else its last heading alone, with the path in the tooltip', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 800 });
    await openDeck(page);
    const crumbs = page.getByTestId('crumbs');
    /** The headings of the path that show, and whether the last one is cut and ends in dots. */
    const shown = () => crumbs.evaluate((nav) => {
      const box = nav.getBoundingClientRect();
      const all = [...nav.querySelectorAll<HTMLElement>('.crumb')];
      const last = all[all.length - 1];
      return {
        names: all.filter((crumb) => { const at = crumb.getBoundingClientRect(); return at.top >= box.top - 1 && at.bottom <= box.bottom + 1 && at.right <= box.right + 1; }).map((crumb) => crumb.textContent),
        cut: last.scrollWidth > last.clientWidth && getComputedStyle(last).textOverflow === 'ellipsis',
        height: Math.round(box.height),
      };
    });
    // Down to a section three headings deep.
    await page.locator('.scroller').evaluate((scroller) => { scroller.scrollTop = 0.6 * (scroller.scrollHeight - scroller.clientHeight); });
    await expect(crumbs.locator('.crumb')).toHaveCount(3);
    const path = await crumbs.locator('.crumb').allTextContents();
    const { height } = await shown();
    // Short of room: the innermost heading alone and whole; the others are there for a screen reader, and in the tooltip.
    expect(await shown()).toEqual({ names: [path[2]], cut: false, height });
    await expect(crumbs).toHaveAttribute('title', path.join(' › '));
    await expect(crumbs.getByRole('button')).toHaveText(path);
    // The keyboard on a heading above shows it.
    await crumbs.locator('.crumb').last().focus();
    await page.keyboard.press('Shift+Tab');
    await expect(crumbs.locator('.crumb').nth(1)).toBeFocused();
    expect((await shown()).names).toContain(path[1]);
    await page.locator('.scroller').focus();
    // Room for all of it: the whole path, on the same one row.
    await page.setViewportSize({ width: 1700, height: 800 });
    await expect.poll(shown).toEqual({ names: path, cut: false, height });
    // Not even room for the last heading: that alone, ending in dots.
    await page.setViewportSize({ width: 1000, height: 800 });
    await crumbs.evaluate((nav) => { nav.style.maxWidth = '40px'; });
    expect(await shown()).toEqual({ names: [path[2]], cut: true, height });
  });

  plain('the fold button says what the next press does, and nothing after it moves', async ({ page }) => {
    await asked(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await openDeck(page);
    const fold = page.getByTestId('collapse-all');
    const map = page.getByTestId('overlays-toggle');
    const left = (await map.boundingBox())!.x;
    for (const [word, name] of [['Fold', 'Fold sections into piles'], ['Collapse', 'Collapse all sections'], ['Expand', 'Expand all sections'], ['Fold', 'Fold sections into piles']]) {
      await expect(fold.locator('.word')).toHaveText(word);
      await expect(fold).toHaveAccessibleName(name);
      expect((await map.boundingBox())!.x).toBe(left);
      await fold.click();
    }
  });

  plain('the tag button says "Tags", beside its number while tags are in use', async ({ page }) => {
    await asked(page);
    await page.setViewportSize({ width: 1440, height: 800 });
    await openDeck(page, './?file=tags.pdf');
    const tags = page.getByTestId('tags-toggle');
    await expect(tags.locator('.word')).toBeVisible();
    await expect(tags.locator('.word')).toHaveText('Tags');
    await tags.click();
    await page.locator('[data-testid="tag-panel"] .facet-main').first().click();
    await expect(page.getByTestId('tags-count')).toHaveText('1');
    await expect(tags.locator('.word')).toBeVisible();
    await expect(tags).toHaveAccessibleName('Tags: 1 in use');
  });
});

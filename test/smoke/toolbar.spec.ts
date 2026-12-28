/* The toolbar at all widths, with the controls a host page puts at its start. */
import { expect, test as plain, type Page } from '@playwright/test';
import { openDeck } from './viewer-helpers.js';
import { open, pick, test, viewer } from './web-helpers.js';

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

for (const text of [100, 200]) {
  test(`has no control on another at any width, with text at ${text} %`, async ({ page }) => {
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
  const bar = document.querySelector('sectile-viewer:not([hidden])')!.shadowRoot!.querySelector<HTMLElement>('.bar')!;
  const width = (selector: string) => Math.round(bar.querySelector<HTMLElement>(selector)?.getBoundingClientRect().width ?? 0);
  const name = bar.querySelector<HTMLElement>('.doc-title, .path > .crumb');
  return {
    words: [...bar.querySelectorAll<HTMLElement>('.tool span:not(.count)')].filter((word) => word.getClientRects().length > 0).map((word) => word.textContent),
    rows: bar.hasAttribute('data-tight') || bar.offsetHeight > 60 ? 2 : 1,
    fits: bar.scrollWidth <= bar.clientWidth + 1,
    search: width('.search'),
    where: width('.where'),
    cut: name ? name.scrollWidth > name.clientWidth : false,
  };
});

test.describe('the bar with the page\'s own buttons at 1280 px', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  const cases: { name: string; files: string[]; open: string; after?: (page: Page) => Promise<void> }[] = [
    { name: 'one PDF', files: ['headed-deck.pdf'], open: 'headed-deck.pdf' },
    { name: 'several PDFs', files: ['talk_part1.pdf', 'talk_part2.pdf', 'headed-deck.pdf'], open: 'talk_part1.pdf' },
    { name: 'one PDF while editing', files: ['headed-deck.pdf'], open: 'headed-deck.pdf',
      after: async (page) => { await viewer(page).getByTestId('edit-tool').click(); await expect(viewer(page).getByTestId('edit-done')).toBeVisible(); } },
    { name: 'a PDF with "Add sections"', files: ['plain.pdf'], open: 'plain.pdf',
      after: (page) => expect(viewer(page).getByTestId('sections-add')).toHaveText('Add sections') },
  ];
  for (const { name, files, open: opened, after } of cases) {
    test(`${name}: one row, and no word of a tool takes room from the search box or the name of what is open`, async ({ page }) => {
      await open(page);
      await pick(page, ...files);
      await page.locator(`[data-testid="card"][data-name="${opened}"]`).click();
      await expect(viewer(page).locator('canvas.preview[data-ready]').first()).toBeVisible();
      await after?.(page);
      await expect.poll(() => faults(page)).toEqual([]);
      const bar = await measured(page);
      expect(bar).toMatchObject({ rows: 1, fits: true, cut: false });
      // The words of the tools show only where the search box is whole and the section in view keeps 120 px.
      const tools = bar.words.filter((word) => ['Tags', 'Fold', 'Collapse', 'Expand', 'Map', 'Steps', 'About'].includes(word!));
      expect(tools.length === 0 || (bar.search === 300 && bar.where >= 120), JSON.stringify(bar)).toBe(true);
      // In a wide window they come.
      await page.setViewportSize({ width: 1700, height: 800 });
      await expect.poll(async () => (await measured(page)).words).toEqual(expect.arrayContaining(['Map', 'About']));
      expect(await measured(page)).toMatchObject({ rows: 1, fits: true, search: 300 });
    });
  }
});

plain.describe('the words of the tools in the viewer alone', () => {
  const words = async (page: Page) => (await measured(page)).words;

  plain('a narrow viewer has neither the map nor its button; the map switched on comes back with the width (scenarios: Narrow viewer, Wide again)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openDeck(page);
    const map = page.getByTestId('minimap');
    const button = page.getByTestId('minimap-toggle');
    const row = () => page.evaluate(() => { const box = document.querySelector('sectile-viewer')!.shadowRoot!.querySelector('.sheet')!.getBoundingClientRect(); return Math.round(box.width); });
    await expect(map).toBeVisible();
    const wide = await row();
    for (const [width, there] of [[639, 0], [640, 1], [390, 0]] as const) {
      await page.setViewportSize({ width, height: 800 });
      await expect(button).toHaveCount(there);
      await expect(map).toHaveCount(there);
    }
    // The pages have the whole width, and no key is said to do anything with a map.
    await expect.poll(row).toBeGreaterThan(390 - 30);
    await page.getByTestId('info-toggle').click();
    expect(await page.getByTestId('keys-help').evaluate((help) => help.textContent)).not.toMatch(/\bmap\b/i);
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(map).toBeVisible();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(row).toBe(wide);
    // Switched off, it stays off through a narrow viewer; switched on by the host page it is drawn only in a wide one.
    await button.click();
    await page.setViewportSize({ width: 390, height: 800 });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect(map).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('minimap', 'on'));
    await expect(map).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(map).toBeVisible();
  });

  plain('show at 1280 px, go one by one before the search box and the section in view get narrow, and "Contents" after them', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openDeck(page);
    await expect.poll(() => words(page)).toEqual(['Contents', 'Fold', 'Map', 'Steps', 'About']);
    expect(await measured(page)).toMatchObject({ rows: 1, fits: true, search: 300 });
    expect((await measured(page)).where).toBeGreaterThanOrEqual(120);
    // The accessible names stay the long ones.
    await expect(page.getByTestId('minimap-toggle')).toHaveAccessibleName('Map of the PDF');
    await expect(page.getByTestId('overlays-toggle')).toHaveAccessibleName('Show every overlay step');
    await expect(page.getByTestId('info-toggle')).toHaveAccessibleName('About this PDF');

    // Less room: as many as fit, "About" the first to go and "Fold" the last, and the search box whole; "Contents" stays until the bar is short.
    for (const [width, shown] of [[1130, ['Fold', 'Map', 'Steps']], [1070, ['Fold', 'Map']], [1040, ['Fold']], [1000, []]] as const) {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(() => words(page), { message: `at ${width} px` }).toEqual(['Contents', ...shown]);
      expect(await measured(page)).toMatchObject({ rows: 1, search: 300 });
      expect((await measured(page)).where).toBeGreaterThanOrEqual(120);
    }
    // The room decides, not the name that stands in it: scrolling to a section of another name changes no word.
    await page.setViewportSize({ width: 1130, height: 800 });
    await expect.poll(() => words(page)).toEqual(['Contents', 'Fold', 'Map', 'Steps']);
    const crumbs = page.getByTestId('crumbs');
    const first = await crumbs.innerText();
    await page.locator('.scroller').evaluate((scroller) => { scroller.scrollTop = scroller.scrollHeight; });
    await expect(crumbs).not.toHaveText(first);
    expect(await words(page)).toEqual(['Contents', 'Fold', 'Map', 'Steps']);
    await page.setViewportSize({ width: 700, height: 800 });
    await expect.poll(() => words(page)).toEqual([]);
    // A phone has none.
    await page.setViewportSize({ width: 390, height: 800 });
    await expect.poll(() => words(page)).toEqual([]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(() => words(page)).toEqual(['Contents', 'Fold', 'Map', 'Steps', 'About']);
  });

  plain('the section in view shows its whole path where that fits, else its last heading alone, with the path in the tooltip', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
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
    await page.setViewportSize({ width: 1280, height: 800 });
    await crumbs.evaluate((nav) => { nav.style.maxWidth = '40px'; });
    expect(await shown()).toEqual({ names: [path[2]], cut: true, height });
  });

  plain('the fold button says what the next press does, and nothing after it moves', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openDeck(page);
    const fold = page.getByTestId('collapse-all');
    const map = page.getByTestId('minimap-toggle');
    const left = (await map.boundingBox())!.x;
    for (const [word, name] of [['Fold', 'Fold sections into piles'], ['Collapse', 'Collapse all sections'], ['Expand', 'Expand all sections'], ['Fold', 'Fold sections into piles']]) {
      await expect(fold.locator('.word')).toHaveText(word);
      await expect(fold).toHaveAccessibleName(name);
      expect((await map.boundingBox())!.x).toBe(left);
      await fold.click();
    }
  });

  plain('the tag button says "Tags", beside its number while tags are in use', async ({ page }) => {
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
    // With less room "Tags" and "About" go before the three that change the grid.
    await page.setViewportSize({ width: 1160, height: 800 });
    await expect.poll(async () => (await measured(page)).words).toEqual(['Contents', 'Fold', 'Map', 'Steps']);
  });
});

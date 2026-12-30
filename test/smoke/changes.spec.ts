import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { installChanges, recordedFile } from './extensions.js';

interface Changes {
  counts: Record<'same' | 'changed' | 'added' | 'moved' | 'removed', number>;
  changed: string[];
  added: string[];
  moved: string[];
  removed: { label: string; title: string | null; after: string | null }[];
  base: string;
  complete: boolean;
  mostlyChanged: boolean;
}
type Viewer = HTMLElement & {
  base: string | null; selection: string; changes: Changes | null;
  reload(url?: string): Promise<boolean>; goTo(label: string): boolean; setZoom(width: number): void; search(query: string): void;
};

/** Opens the standalone page and waits until the grid shows previews and all headings. */
async function openDeck(page: Page, path = './'): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __ready?: number; __changes?: unknown[] };
    document.addEventListener('ready', () => { w.__ready = (w.__ready ?? 0) + 1; });
    document.addEventListener('changes', (event) => { (w.__changes ??= []).push((event as CustomEvent).detail); });
  });
  await page.goto(path);
  await installChanges(page);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
}

/**
 * A browser in which the reader opened the selection panel before: it is closed until then.
 * A choice stored since (a test hides the panel) is left alone.
 */
async function withSelectionPanel(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (window.localStorage.getItem('sectile.selection') === null) window.localStorage.setItem('sectile.selection', '1');
  });
}

const tile = (page: Page, label: string): Locator => page.locator(`.tile[data-label="${label}"]`);
const viewerDo = <T>(page: Page, fn: (viewer: Viewer, arg: string) => T, arg = ''): Promise<T> =>
  page.evaluate(([source, value]) => {
    const run = new Function(`return (${source})`)() as (viewer: unknown, arg: string) => T;
    return run(document.querySelector('sectile-viewer'), value);
  }, [fn.toString(), arg] as const);

/** Sets `base` and waits until the comparison is done. */
async function compareWith(page: Page, base: string): Promise<Changes> {
  await viewerDo(page, (viewer, url) => { viewer.base = url; }, base);
  return finished(page, base);
}

/** The result of the last finished comparison with this base. */
async function finished(page: Page, base: string): Promise<Changes> {
  await expect.poll(() => viewerDo(page, (viewer, url) => viewer.changes?.complete === true && viewer.changes.base === url, base)).toBe(true);
  return (await viewerDo(page, (viewer) => viewer.changes))!;
}

const flagged = (page: Page) => page.locator('.tile[data-change]')
  .evaluateAll((tiles) => tiles.map((t) => `${t.getAttribute('data-label')} ${t.getAttribute('data-change')}`));
const goTo = (page: Page, label: string) => viewerDo(page, (viewer, l) => viewer.goTo(l), label);

test.describe('changes against an earlier version', () => {
  // deck-v2.pdf against deck.pdf: 0:04 has more text, 2:06 a new picture, 1:04 is new,
  // 3:07 moved (was 3:12), the old 3:04 is gone. Labels after 1:04 and in chapter 3 shifted.

  test('shows nothing and loads nothing without a base', async ({ page }) => {
    const pdfs: string[] = [];
    page.on('request', (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.endsWith('.pdf')) pdfs.push(pathname);
    });
    await openDeck(page, './?file=deck-v2.pdf');
    await expect(page.getByTestId('search-status')).toHaveText('');
    await expect(page.getByTestId('changes')).toBeHidden();
    expect(await flagged(page)).toEqual([]);
    expect(await viewerDo(page, (viewer) => viewer.changes)).toBeNull();
    expect([...new Set(pdfs)]).toEqual(['/deck-v2.pdf']);
  });

  test('counts and flags changed, new and moved slides, by content and not by label', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    const changes = await compareWith(page, 'deck.pdf');
    expect(changes).toEqual({
      counts: { same: 50, changed: 2, added: 1, moved: 1, removed: 1 },
      changed: ['0:04', '2:06'], added: ['1:04'], moved: ['3:07'],
      removed: [{ label: '3:04', title: 'Anchorage Models 3.1.3', after: '3:03' }],
      base: 'deck.pdf', complete: true, mostlyChanged: false,
    });
    // The event told the same, once.
    const events = await page.evaluate(() => (window as unknown as { __changes: Changes[] }).__changes);
    expect(events).toEqual([changes]);

    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
    await expect(page.getByTestId('count-added')).toHaveText('1 new');
    await expect(page.getByTestId('count-moved')).toHaveText('1 moved');
    await expect(page.getByTestId('count-removed')).toHaveText('1 removed');

    await expect(tile(page, '0:04')).toHaveAttribute('data-change', 'changed');
    await expect(tile(page, '0:04').getByTestId('change-chip')).toHaveText('changed');
    await expect(tile(page, '0:03').getByTestId('change-chip')).toHaveCount(0);
    // A strip along the top edge, no ring: rings mean selection and links.
    const strip = await tile(page, '0:04').evaluate((el) => {
      const before = getComputedStyle(el, '::before');
      return { height: before.height, colour: before.backgroundColor, ring: getComputedStyle(el).boxShadow };
    });
    expect(strip.height).toBe('4px');
    expect(strip.colour).toBe('rgb(148, 98, 0)');
    const plainRing = await tile(page, '0:03').evaluate((el) => getComputedStyle(el).boxShadow);
    expect(strip.ring).toBe(plainRing);

    await goTo(page, '1:04');
    await expect(tile(page, '1:04').getByTestId('change-chip')).toHaveText('new');
    // The slides after the inserted one have new labels and are not flagged.
    for (const label of ['1:03', '1:05', '1:06']) await expect(tile(page, label)).not.toHaveAttribute('data-change');
    await goTo(page, '2:06');
    await expect(tile(page, '2:06').getByTestId('change-chip')).toHaveText('changed');
    await goTo(page, '3:07');
    await expect(tile(page, '3:07').getByTestId('change-chip')).toHaveText('moved');
    await expect(tile(page, '3:06')).not.toHaveAttribute('data-change');
  });

  test('lets the host page put words before the counts', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    await compareWith(page, 'deck.pdf');
    await page.evaluate(() => {
      const words = document.createElement('span');
      words.slot = 'changes-start';
      words.id = 'words';
      words.textContent = 'Changes';
      document.querySelector('sectile-viewer')!.append(words);
    });
    const words = (await page.locator('#words').boundingBox())!;
    const count = (await page.getByTestId('count-changed').boundingBox())!;
    expect(words.x + words.width).toBeLessThan(count.x);
    expect(Math.abs((words.y + words.height / 2) - (count.y + count.height / 2))).toBeLessThanOrEqual(2);
  });

  test('shows a dot instead of the word on small cards', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    await viewerDo(page, (viewer) => viewer.setZoom(90));
    await compareWith(page, 'deck.pdf');
    const chip = tile(page, '0:04').getByTestId('change-chip');
    await expect(chip).toBeVisible();
    expect((await chip.boundingBox())!.width).toBeLessThanOrEqual(9);
  });

  test('filters to the changes, together with the search', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    await compareWith(page, 'deck.pdf');
    await viewerDo(page, (viewer) => viewer.setZoom(120));
    await page.getByTestId('changes-only').click();
    await expect(page.getByTestId('changes-only')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.tile')).toHaveCount(4);
    expect(await flagged(page)).toEqual(['0:04 changed', '1:04 added', '2:06 changed', '3:07 moved']);
    // The search narrows further.
    await viewerDo(page, (viewer) => viewer.search('inserted'));
    await expect(page.locator('.tile')).toHaveCount(1);
    await expect(page.getByTestId('search-status')).toHaveText('1 of 54');
    await viewerDo(page, (viewer) => viewer.search('keelboat'));
    await expect(page.locator('.tile')).toHaveCount(0);
    await viewerDo(page, (viewer) => viewer.search(''));
    await expect(page.locator('.tile')).toHaveCount(4);
    // Going to a slide that did not change lifts the filter.
    await goTo(page, '0:02');
    await expect(page.getByTestId('changes-only')).toHaveAttribute('aria-pressed', 'false');
    await expect(tile(page, '0:02')).toBeVisible();
  });

  test('steps through the changes and selects them all', async ({ page }) => {
    await withSelectionPanel(page);
    await openDeck(page, './?file=deck-v2.pdf');
    await compareWith(page, 'deck.pdf');
    const marked = () => page.locator('.tile.marked').evaluateAll((tiles) => tiles.map((t) => t.getAttribute('data-label')));
    await page.getByTestId('change-next').click();
    await expect.poll(marked).toEqual(['0:04']);
    await page.getByTestId('change-next').click();
    await expect.poll(marked).toEqual(['1:04']);
    await page.getByTestId('change-next').click();
    await page.getByTestId('change-next').click();
    await expect.poll(marked).toEqual(['3:07']);
    // Round and round.
    await page.getByTestId('change-next').click();
    await expect.poll(marked).toEqual(['0:04']);
    await page.getByTestId('change-prev').click();
    await expect.poll(marked).toEqual(['3:07']);

    await page.getByTestId('changes-select').click();
    await expect(page.getByTestId('selection-text')).toHaveText('0:04, 1:04, 2:06, 3:07');
    // The changes bar lies under the toolbar, above the grid and its selection panel.
    const bar = (await page.getByTestId('changes').boundingBox())!;
    const selection = (await page.getByTestId('selection').boundingBox())!;
    expect(bar.y + bar.height).toBeLessThanOrEqual(selection.y);
    // The toolbar button carries the number of changes and hides the bar; the flags stay.
    await expect(page.getByTestId('changes-toggle')).toHaveText('5');
    await page.getByTestId('changes-toggle').click();
    await expect(page.getByTestId('changes')).toBeHidden();
    await expect(page.getByTestId('changes-toggle')).toHaveAttribute('aria-expanded', 'false');
    await goTo(page, '0:04');
    await expect(tile(page, '0:04')).toHaveAttribute('data-change', 'changed');
    await page.getByTestId('changes-toggle').click();
    await expect(page.getByTestId('changes')).toBeVisible();
  });

  test('lists the removed slides and goes to where one stood', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    await compareWith(page, 'deck.pdf');
    await expect(page.getByTestId('removed-list')).toHaveCount(0);
    await page.getByTestId('count-removed').click();
    const list = page.getByTestId('removed-list');
    await expect(list.locator('li')).toHaveCount(1);
    await expect(list.locator('li')).toContainText('3:04');
    await expect(list.locator('li')).toContainText('Anchorage Models 3.1.3');
    // No card stands for it in the grid.
    await expect(page.locator('.tile', { hasText: 'Anchorage Models 3.1.3' })).toHaveCount(0);
    await list.getByRole('button', { name: 'after 3:03' }).click();
    await expect(list).toHaveCount(0);
    await expect(tile(page, '3:03')).toBeVisible();
    await expect(tile(page, '3:03')).toHaveClass(/marked/);
    // Escape closes it too.
    await page.getByTestId('count-removed').click();
    await expect(page.getByTestId('removed-list')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('removed-list')).toHaveCount(0);
  });

  test('draws the changes into the map, below the selection', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    const colours = () => page.locator('sectile-minimap canvas').evaluate((c: HTMLCanvasElement) => {
      const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
      let amber = 0;
      let pink = 0;
      let cyan = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
        if (r > 120 && g > 70 && g < r - 30 && b < 40) amber++;
        if (r > 170 && g < 80 && b > 60 && b < 130) pink++;
        if (r < 40 && g > 90 && b > 110 && b < 160) cyan++;
      }
      return { amber, pink, cyan };
    });
    expect(await colours()).toEqual({ amber: 0, pink: 0, cyan: 0 });
    await compareWith(page, 'deck.pdf');
    const drawn = await colours();
    expect(drawn.amber).toBeGreaterThan(20);
    expect(drawn.pink).toBeGreaterThan(10);
    expect(drawn.cyan).toBeGreaterThan(10);
    // A selected slide is drawn as selected, whatever changed on it.
    await viewerDo(page, (viewer) => { viewer.selection = '1:04, 3:07'; });
    await expect.poll(async () => (await colours()).pink).toBe(0);
    expect((await colours()).cyan).toBe(0);
    expect((await colours()).amber).toBe(drawn.amber);
  });

  test('shows a changed slide before and after in the lightbox', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    await compareWith(page, 'deck.pdf');
    const sharp = page.locator('sectile-lightbox canvas[data-sharp="true"]');
    const picture = () => page.locator('sectile-lightbox canvas[role="img"]').evaluate((c: HTMLCanvasElement) => c.toDataURL());
    const version = page.getByTestId('lightbox-version');

    await tile(page, '0:04').locator('.thumb').dblclick();
    await expect(sharp).toBeVisible();
    await expect(version).toHaveText('After · now');
    await expect(page.getByTestId('lightbox-after')).toHaveAttribute('aria-pressed', 'true');
    const after = await picture();

    await page.keyboard.press('b');
    await expect(version).toHaveText('Before · was 0:04');
    await expect(page.getByTestId('lightbox-before')).toHaveAttribute('aria-pressed', 'true');
    await expect(sharp).toBeVisible();
    const before = await picture();
    expect(before).not.toBe(after);

    await page.getByTestId('lightbox-after').click();
    await expect(version).toHaveText('After · now');
    await expect(sharp).toBeVisible();
    expect(await picture()).toBe(after);

    // The next slide opens in its current version; an unchanged slide has no switch.
    await page.getByTestId('lightbox-before').click();
    await expect(version).toHaveText('Before · was 0:04');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('lightbox-label')).toHaveText('0:05');
    await expect(page.getByTestId('lightbox-versions')).toHaveCount(0);
    await page.keyboard.press('b');
    await expect(version).toHaveCount(0);
    await page.keyboard.press('Escape');

    // A new slide has no earlier version; a moved one with equal content needs none.
    await goTo(page, '1:04');
    await tile(page, '1:04').locator('.thumb').dblclick();
    await expect(page.getByTestId('lightbox-label')).toHaveText('1:04');
    await expect(page.getByTestId('lightbox-versions')).toHaveCount(0);
  });

  test('dims what did not change until S or the button turns that off, and again on the next visit', async ({ page }) => {
    const veil = page.getByTestId('lightbox-spot');
    const button = page.getByTestId('lightbox-spotlight');
    const open = async () => {
      await openDeck(page, './?file=deck-v2.pdf');
      await compareWith(page, 'deck.pdf');
      await tile(page, '0:04').locator('.thumb').dblclick();
      await expect(veil).toHaveAttribute('data-lit', '');
      await expect(button).toHaveAttribute('aria-pressed', 'true');
    };
    await open();
    await page.keyboard.press('s');
    await expect(veil).not.toHaveAttribute('data-lit', '');
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await button.click();
    await expect(veil).toHaveAttribute('data-lit', '');
    await page.keyboard.press('s');
    await expect(veil).not.toHaveAttribute('data-lit', '');
    await open();
  });

  test('offers no dimming for a page where the result dims neither version', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    // The recorded result, but with most of every page lit, as difftych says of a page drawn anew.
    const result = readFileSync(recordedFile('deck.pdf', 'deck-v2.pdf'), 'utf8').replaceAll('"dimmed"', '"mostly-lit"');
    await page.route('**/recorded-difftych?*', (route) => route.fulfill({ body: result, contentType: 'application/json' }));
    await compareWith(page, 'deck.pdf');
    await tile(page, '0:04').locator('.thumb').dblclick();
    await expect(page.getByTestId('lightbox-versions')).toBeVisible();
    await expect(page.getByTestId('lightbox-spotlight')).toHaveCount(0);
    await page.keyboard.press('s');
    await page.keyboard.press('b');
    await expect(page.getByTestId('lightbox-version')).toHaveText('Before · was 0:04');
    await expect(page.getByTestId('lightbox-spotlight')).toHaveCount(0);
    await expect(page.getByTestId('lightbox-spot')).toHaveCount(0);
  });

  /** The recorded result with these notes on the changed page `0:04`, page 8 of both versions. */
  async function withNotes(page: Page, notes: unknown[]): Promise<void> {
    const result = JSON.parse(readFileSync(recordedFile('deck.pdf', 'deck-v2.pdf'), 'utf8')) as { pages: { after: number; notes: unknown[] }[] };
    result.pages.find((pair) => pair.after === 8)!.notes = notes;
    await openDeck(page, './?file=deck-v2.pdf');
    // After the recorded results are served: the later route is asked first.
    await page.route('**/recorded-difftych?*', (route) => route.fulfill({ json: result }));
    await compareWith(page, 'deck.pdf');
    await tile(page, '0:04').locator('.thumb').dblclick();
  }
  const moved = (to: number[], from: number[]) =>
    ({ code: 'moved-to-page', text: `content went to page ${to.join(', ')}`, other_pages: { before: to, after: from } });

  for (const width of [1280, 390]) {
    test(`keeps the label of a changed page to one line, at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 760 });
      const version = page.getByTestId('lightbox-version');
      const height = async () => (await version.boundingBox())!.height;
      await withNotes(page, []);
      await expect(version).toHaveText('After · now');
      await expect(version).not.toHaveAttribute('title');
      const plain = await height();

      const grown = (size: string) => ({ code: 'frame-grown', text: `a frame changed its size with its content: ${size} × 24.3 pt → 190.0 × 30.0 pt` });
      await withNotes(page, [
        moved([10], [1]), { code: 'reflowed', text: 'the lines of a text break at other places' },
        grown('186.5'), grown('120.0'), grown('99.1'), grown('80.2'),
      ]);
      const told = /^After · now · content to 0:05 · content from 1$/;
      await expect(version).toHaveText(told);
      await expect(version).toHaveAttribute('title', 'the lines of a text break at other places\na frame changed its size with its content');
      expect(await height()).toBe(plain);
      expect((await version.boundingBox())!.width).toBeLessThanOrEqual((await page.locator('sectile-lightbox .slide').boundingBox())!.width);
      await page.keyboard.press('b');
      await expect(version).toHaveText(/^Before · was 0:04 · content to 0:05 · content from 1$/);
      expect(await height()).toBe(plain);
      // With the dimming off there are no remarks.
      await page.keyboard.press('s');
      await expect(version).toHaveText('Before · was 0:04');
      await expect(version).not.toHaveAttribute('title');
    });
  }

  test('leaves moved content out of the label when it stayed on the page', async ({ page }) => {
    await withNotes(page, [moved([8], [])]);
    await expect(page.getByTestId('lightbox-version')).toHaveText('After · now');
    await expect(page.getByTestId('lightbox-version')).toHaveAttribute('title', 'content moved between steps of this page');
  });

  test('reports no change between two builds that differ only in metadata', async ({ page }) => {
    await openDeck(page, './?file=deck-meta.pdf');
    const changes = await compareWith(page, 'deck.pdf');
    expect(changes.counts).toEqual({ same: 54, changed: 0, added: 0, moved: 0, removed: 0 });
    await expect(page.getByTestId('changes-summary')).toHaveText('No changes');
    await expect(page.getByTestId('changes-only')).toHaveCount(0);
    expect(await flagged(page)).toEqual([]);
  });

  test('holds the flags back when most of the deck changed', async ({ page }) => {
    // handout.pdf holds 20 of the 54 slides: against it, 34 are new.
    await openDeck(page);
    const changes = await compareWith(page, 'handout.pdf');
    expect(changes.counts.added).toBeGreaterThan(54 / 3);
    expect(changes.mostlyChanged).toBe(true);
    await expect(page.getByTestId('mostly-changed')).toHaveText('Most of this deck changed:');
    await expect(page.getByTestId('count-added')).toHaveText(`${changes.counts.added} new`);
    expect(await flagged(page)).toEqual([]);
    const map = () => page.locator('sectile-minimap canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
    const calm = await map();
    // The filter still finds them, and there the flags tell new from changed.
    await page.getByTestId('changes-only').click();
    await expect.poll(async () => (await flagged(page)).length).toBeGreaterThan(0);
    expect(await map()).not.toBe(calm);
  });

  test('says when the earlier version cannot be read, and recovers', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    await expect(page.getByTestId('search-status')).toHaveText('');
    await viewerDo(page, (viewer) => { viewer.base = 'missing.pdf'; });
    await expect(page.getByTestId('changes-summary')).toHaveText('The earlier version could not be read.');
    await expect(page.locator('.tile').first()).toBeVisible();
    const changes = await compareWith(page, 'deck.pdf');
    expect(changes.counts.changed).toBe(2);
    await viewerDo(page, (viewer) => { viewer.base = null; });
    await expect(page.getByTestId('changes')).toBeHidden();
    expect(await flagged(page)).toEqual([]);
  });
});

test.describe('reloading in place', () => {
  /** Watches the grid from frame to frame while something happens. */
  const startWatching = (page: Page) => page.evaluate(() => {
    const root = document.querySelector('sectile-viewer')!.shadowRoot!;
    const seen = { fewestTiles: Infinity, fewestReady: Infinity, loading: false, stop: false };
    (window as unknown as { __seen: typeof seen }).__seen = seen;
    const look = () => {
      seen.fewestTiles = Math.min(seen.fewestTiles, root.querySelectorAll('.tile').length);
      seen.fewestReady = Math.min(seen.fewestReady, root.querySelectorAll('canvas.preview[data-ready]').length);
      if (root.querySelector('.message')) seen.loading = true;
      if (!seen.stop) requestAnimationFrame(look);
    };
    look();
  });
  const stopWatching = (page: Page) => page.evaluate(() => {
    const seen = (window as unknown as { __seen: { fewestTiles: number; fewestReady: number; loading: boolean; stop: boolean } }).__seen;
    seen.stop = true;
    return { fewestTiles: seen.fewestTiles, fewestReady: seen.fewestReady, loading: seen.loading };
  });
  const top = async (locator: Locator) => Math.round((await locator.boundingBox())!.y);

  test('keeps the slides that lie in piles in their piles', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('collapse-all').click();
    const pile = page.locator('.stub.own[aria-label^="2. Organization part 2:"]');
    await expect(pile).toBeVisible();
    expect(await viewerDo(page, (viewer) => viewer.reload('deck-v2.pdf'))).toBe(true);
    await expect(pile).toBeVisible();
    await expect(tile(page, '0:06')).toHaveCount(0);
    // Everything that was in a pile still is: the next step folds the sections.
    await expect(page.getByTestId('collapse-all')).toHaveAttribute('aria-label', 'Collapse all sections');
  });

  test('keeps zoom, place, selection and folded sections, and never blanks the grid', async ({ page }) => {
    await withSelectionPanel(page);
    await openDeck(page);
    await expect(page.getByTestId('search-status')).toHaveText('');
    await viewerDo(page, (viewer) => viewer.setZoom(170));
    await page.getByRole('heading', { name: '1. Organization part 1', exact: true }).getByRole('button').click();
    await goTo(page, '2:07');
    await viewerDo(page, (viewer) => { viewer.selection = '2:06-2:08, 3:12'; });
    await expect(tile(page, '2:07')).toBeVisible();
    await expect(page.locator('canvas.preview:not([data-ready])')).toHaveCount(0);
    const before = {
      width: (await tile(page, '2:07').boundingBox())!.width,
      top: await top(tile(page, '2:07')),
      tiles: await page.locator('.tile').count(),
    };

    await startWatching(page);
    expect(await viewerDo(page, (viewer) => viewer.reload('deck-v2.pdf'))).toBe(true);
    // The selection follows the slides: 3:12 moved and is now 3:07.
    await expect(page.getByTestId('selection-text')).toHaveText('2:06-2:08, 3:07');
    const seen = await stopWatching(page);
    // The old grid stayed until the new one was there: no empty grid, no "Loading".
    expect(seen.fewestTiles).toBeGreaterThanOrEqual(Math.min(before.tiles, 8));
    expect(seen.fewestReady).toBeGreaterThan(0);
    expect(seen.loading).toBe(false);

    // Same zoom, and the slide that was in view stands where it stood.
    expect((await tile(page, '2:07').boundingBox())!.width).toBe(before.width);
    expect(Math.abs(await top(tile(page, '2:07')) - before.top)).toBeLessThanOrEqual(1);
    // The new version is shown: the inserted slide exists, the folded section is still folded.
    expect(await goTo(page, '1:04')).toBe(true);
    await expect(tile(page, '1:04').locator('.title')).toHaveText('An Inserted Slide');
    await goTo(page, '0:01');
    await expect(page.getByRole('heading', { name: '1. Organization part 1', exact: true }).getByRole('button'))
      .toHaveAttribute('aria-expanded', 'false');
    await expect(tile(page, '0:04')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __ready: number }).__ready)).toBe(2);
  });

  test('keeps the search and its result', async ({ page }) => {
    await openDeck(page);
    await expect(page.getByTestId('search-status')).toHaveText('');
    await viewerDo(page, (viewer) => viewer.search('keelboat'));
    await expect(page.locator('.tile')).toHaveCount(1);
    await startWatching(page);
    expect(await viewerDo(page, (viewer) => viewer.reload('deck-v2.pdf'))).toBe(true);
    await expect(page.getByTestId('search')).toHaveValue('keelboat');
    await expect(page.getByTestId('search-status')).toHaveText('1 of 54');
    await expect(page.locator('.tile')).toHaveCount(1);
    expect((await stopWatching(page)).fewestTiles).toBe(1);
    // Text that only the new version has is found once it is read.
    await viewerDo(page, (viewer) => viewer.search('"zero tide"'));
    await expect(page.locator('.tile')).toHaveCount(1);
    await expect(tile(page, '1:04')).toBeVisible();
  });

  test('keeps the lightbox on its slide', async ({ page }) => {
    await openDeck(page);
    await goTo(page, '3:12');
    await tile(page, '3:12').locator('.thumb').dblclick();
    await expect(page.getByTestId('lightbox-label')).toHaveText('3:12');
    expect(await viewerDo(page, (viewer) => viewer.reload('deck-v2.pdf'))).toBe(true);
    // The slide moved; the lightbox follows it.
    await expect(page.getByTestId('lightbox-label')).toHaveText('3:07');
    await expect(page.getByTestId('lightbox-path')).toContainText('Tidal Boundaries 3.3.3');
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
  });

  test('keeps the old version when the new one is broken, and takes a good one later', async ({ page }) => {
    await openDeck(page);
    await viewerDo(page, (viewer) => { viewer.selection = '0:03'; });
    for (const broken of ['cut.pdf', 'missing.pdf', 'page.js']) {
      expect(await viewerDo(page, (viewer, url) => viewer.reload(url), broken)).toBe(false);
      await expect(page.getByTestId('note')).toHaveText('The new version could not be read. The last one stays.');
      await expect(tile(page, '0:03')).toHaveClass(/selected/);
      await expect(page.locator('.message')).toHaveCount(0);
    }
    expect(await viewerDo(page, (viewer) => viewer.reload('deck-v2.pdf'))).toBe(true);
    await expect(tile(page, '0:04').locator('canvas.preview[data-ready]')).toBeVisible();
    await expect(tile(page, '0:03')).toHaveClass(/selected/);
  });

  test('does not flag slides whose citations were renumbered (scenario: Citation renumbered)', async ({ page }) => {
    // 0:10 cites "Reed (1953) [41]" and 0:12 lists "[41] H. G. Reed" and "[42] P. Goodwind";
    // the second version reads [42] and [43].
    await openDeck(page, './?file=deck-v2.pdf');
    const changes = await compareWith(page, 'deck.pdf');
    expect(changes.complete).toBe(true);
    expect(changes.changed).not.toContain('0:10');
    expect(changes.changed).not.toContain('0:12');
    await goTo(page, '0:10');
    await expect(tile(page, '0:10')).toBeVisible();
    await expect(tile(page, '0:10')).not.toHaveAttribute('data-change');
    await expect(tile(page, '0:12')).not.toHaveAttribute('data-change');
  });

  test('compares with the version shown before without loading it again', async ({ page }) => {
    const loads: string[] = [];
    page.on('request', (request) => {
      // The first request for a PDF carries no range, or the range from its start.
      const range = request.headers().range;
      const { pathname } = new URL(request.url());
      if (pathname.endsWith('.pdf') && (!range || range.startsWith('bytes=0-'))) loads.push(pathname);
    });
    await openDeck(page);
    await expect(page.getByTestId('search-status')).toHaveText('');
    expect(await viewerDo(page, (viewer) => viewer.reload('deck-v2.pdf'))).toBe(true);
    const changes = await compareWith(page, 'deck.pdf');
    expect(changes.counts).toEqual({ same: 50, changed: 2, added: 1, moved: 1, removed: 1 });
    expect(loads.filter((path) => path === '/deck.pdf').length).toBe(1);
    // The next version: the flags are worked out anew, the earlier version stays the same.
    expect(await viewerDo(page, (viewer) => viewer.reload('deck-meta.pdf'))).toBe(true);
    await expect.poll(() => viewerDo(page, (viewer) => viewer.changes?.counts.changed ?? -1)).toBe(0);
    const again = await finished(page, 'deck.pdf');
    expect(again.counts).toEqual({ same: 54, changed: 0, added: 0, moved: 0, removed: 0 });
    expect(loads.filter((path) => path === '/deck.pdf').length).toBe(1);
  });

  test('compares a deck with itself without reading it twice', async ({ page }) => {
    await openDeck(page);
    const changes = await compareWith(page, 'deck.pdf');
    expect(changes.counts).toEqual({ same: 54, changed: 0, added: 0, moved: 0, removed: 0 });
    await expect(page.getByTestId('changes-summary')).toHaveText('No changes');
  });
});

test.describe('previews across a rebuild', () => {
  interface Previews { rendered: number; carried: number; confirmed: number; replaced: number; waiting: number }
  const previews = (page: Page) => page.evaluate(() =>
    (document.querySelector('sectile-viewer') as unknown as { previews: Previews }).previews);
  /** A digest of the pixels of a slide's preview in the grid. */
  const pixelsOf = (page: Page, label: string) => tile(page, label).locator('canvas.preview[data-ready]')
    .evaluate(async (canvas: HTMLCanvasElement) => {
      const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
      const digest = await crypto.subtle.digest('SHA-256', data);
      return `${canvas.width}x${canvas.height}:${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
    });
  const checked = (page: Page) => expect.poll(async () => (await previews(page)).waiting, { timeout: 30000 }).toBe(0);
  const settled = (page: Page) => expect(page.locator('canvas.preview:not([data-ready])')).toHaveCount(0);

  test('swaps at once, the old previews standing in (scenarios: No wait for previews, Old preview stands in)', async ({ page }) => {
    await openDeck(page);
    await goTo(page, '2:07');
    await settled(page);
    const before = await pixelsOf(page, '2:07');
    // Read in the same task as the swap: no rendering of the new version can have finished.
    const right = await page.evaluate(async () => {
      const viewer = document.querySelector('sectile-viewer') as unknown as HTMLElement & {
        reload(url: string): Promise<boolean>; updateComplete: Promise<boolean>; previews: Previews;
      };
      const ok = await viewer.reload('deck-v2.pdf');
      await viewer.updateComplete;
      const root = viewer.shadowRoot!;
      const canvas = root.querySelector<HTMLCanvasElement>('.tile[data-label="2:07"] canvas.preview');
      const data = canvas?.dataset.ready ? canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data : null;
      const digest = data ? await crypto.subtle.digest('SHA-256', data) : null;
      return {
        ok, previews: { ...viewer.previews },
        pixels: digest ? `${canvas!.width}x${canvas!.height}:${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')}` : null,
      };
    });
    expect(right.ok).toBe(true);
    expect(right.previews.rendered).toBe(0);
    expect(right.previews.carried).toBeGreaterThan(0);
    expect(right.pixels).toBe(before);
    expect(await goTo(page, '1:04')).toBe(true);
    await expect(tile(page, '1:04').locator('canvas.preview[data-ready]')).toBeVisible();
  });

  test('confirms every preview of a version that looks the same (scenario: Unchanged version)', async ({ page }) => {
    await openDeck(page);
    await settled(page);
    expect(await viewerDo(page, (viewer) => viewer.reload('deck-meta.pdf'))).toBe(true);
    await checked(page);
    const counts = await previews(page);
    expect(counts.carried).toBeGreaterThan(0);
    expect(counts.replaced).toBe(0);
    expect(counts.confirmed).toBe(counts.carried);
  });

  test('replaces the preview of a changed slide in place and keeps its neighbours (scenarios: Changed slide, Counts add up)', async ({ page }) => {
    await openDeck(page);
    // 2:06 has a new picture in the second version; 2:05 and 2:07 are the same.
    await goTo(page, '2:06');
    await settled(page);
    const before = { changed: await pixelsOf(page, '2:06'), left: await pixelsOf(page, '2:05'), right: await pixelsOf(page, '2:07') };
    expect(await viewerDo(page, (viewer) => viewer.reload('deck-v2.pdf'))).toBe(true);
    await expect.poll(() => pixelsOf(page, '2:06'), { timeout: 10000 }).not.toBe(before.changed);
    await checked(page);
    expect(await pixelsOf(page, '2:05')).toBe(before.left);
    expect(await pixelsOf(page, '2:07')).toBe(before.right);
    const counts = await previews(page);
    expect(counts.replaced).toBeGreaterThan(0);
    expect(counts.confirmed + counts.replaced).toBe(counts.carried);
  });

  test('checks a slide scrolled into view before those out of view (scenario: Scrolled into view)', async ({ page }) => {
    await openDeck(page);
    await settled(page);
    // Every preview is made ahead, so that all of them are carried over.
    await expect.poll(async () => (await previews(page)).rendered, { timeout: 30000 }).toBeGreaterThanOrEqual(54);
    await goTo(page, '2:06');
    await settled(page);
    const before = await tile(page, '2:06').locator('canvas.preview').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
    await goTo(page, '0:01');
    await settled(page);
    // Reloaded at the top, then straight to the changed slide; wait for its new picture.
    const waiting = await page.evaluate(async (old) => {
      const viewer = document.querySelector('sectile-viewer') as unknown as HTMLElement & {
        reload(url: string): Promise<boolean>; goTo(label: string): boolean; previews: Previews;
      };
      await viewer.reload('deck-v2.pdf');
      viewer.goTo('2:06');
      for (;;) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const canvas = viewer.shadowRoot!.querySelector<HTMLCanvasElement>('.tile[data-label="2:06"] canvas.preview');
        if (canvas?.dataset.ready && canvas.toDataURL() !== old) return viewer.previews.waiting;
      }
    }, before);
    expect(waiting).toBeGreaterThan(0);
  });

  test('says in the bar how many slides are still checked, and marks no slide (scenarios: Checking, Done)', async ({ page }) => {
    await openDeck(page);
    await expect(page.getByTestId('search-status')).toHaveText('');
    await settled(page);
    const classes = await tile(page, '0:03').getAttribute('class');
    const statuses: string[] = await page.evaluate(async () => {
      const viewer = document.querySelector('sectile-viewer') as unknown as HTMLElement & {
        reload(url: string): Promise<boolean>; updateComplete: Promise<boolean>;
      };
      await viewer.reload('deck-meta.pdf');
      await viewer.updateComplete;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      return [viewer.shadowRoot!.querySelector('[data-testid="search-status"]')!.textContent ?? ''];
    });
    expect(statuses[0]).toMatch(/checking \d+/);
    expect(await tile(page, '0:03').getAttribute('class')).toBe(classes);
    await checked(page);
    await expect(page.getByTestId('search-status')).toHaveText('', { timeout: 20000 });
  });
});

test.describe('the comparison as an extension', () => {
  test('flags the changed slides for any page that installs it (scenario: Installed by any page)', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    await compareWith(page, 'deck.pdf');
    await expect(tile(page, '0:04').getByTestId('change-chip')).toHaveText('changed');
    await expect(page.getByTestId('count-added')).toHaveText('1 new');
  });

  test('loads no second PDF and gives no members where no page installs it (scenario: Not installed)', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => { asked.push(request.url()); });
    await page.goto('./?file=deck-v2.pdf');
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    const members = await page.locator('sectile-viewer').evaluate((viewer) =>
      ['base', 'baseCacheKey', 'changes', 'changesOnly'].filter((name) => name in viewer));
    expect(members).toEqual([]);
    expect([...new Set(asked.map((url) => new URL(url).pathname.split('/').pop()!).filter((name) => name.endsWith('.pdf')))]).toEqual(['deck-v2.pdf']);
  });


  test('compares nothing and loads nothing without a result to show (scenario: No result brought)', async ({ page }) => {
    const pdfs: string[] = [];
    page.on('request', (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.endsWith('.pdf')) pdfs.push(pathname);
    });
    await page.goto('./?file=deck-v2.pdf');
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    const result = await page.evaluate(async () => {
      const source = './watch.js';
      const { changes } = await import(source) as { changes(): { base: string; result: unknown } };
      const viewer = document.querySelector('sectile-viewer') as unknown as { use<T>(extension: T): T };
      const compare = viewer.use(changes());
      compare.base = 'deck.pdf';
      await new Promise((done) => setTimeout(done, 500));
      return compare.result;
    });
    expect(result).toBeNull();
    await expect(page.getByTestId('changes')).toBeHidden();
    await expect(page.getByTestId('changes-toggle')).toHaveCount(0);
    expect([...new Set(pdfs)]).toEqual(['/deck-v2.pdf']);
  });
});

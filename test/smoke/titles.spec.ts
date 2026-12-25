import { expect, test, type Page } from '@playwright/test';
import { installChanges } from './extensions.js';
import { card, open as openWeb, pick } from './web-helpers.js';

// Titles read from the slides, on headed-deck.pdf: a deck without bookmarks whose pages 1 to 10
// and 14 carry a heading line, pages 11 and 12 none that is certain, and page 13 no text.
// (openspec/specs/slide-titles)

type Viewer = HTMLElement & {
  model: { frames: { title: string | null }[] } | null;
  noReadTitles: boolean; base: string | null; outline: unknown;
  changes: { complete: boolean; counts: unknown; removed: { label: string }[] } | null;
  search(query: string): void; setZoom(zoom: number): void; reload(url?: string): Promise<boolean>;
};
type Flags = Window & { __ready?: number; __select?: unknown; __copied?: string };

const tile = (page: Page, label: string) => page.locator(`.tile[data-label="${label}"]`);
const title = (page: Page, label: string) => tile(page, label).locator('.title');
const viewerDo = <T>(page: Page, fn: (viewer: Viewer, arg: string) => T, arg = ''): Promise<T> =>
  page.evaluate(([source, value]) => {
    const run = new Function(`return (${source})`)() as (viewer: unknown, arg: string) => T;
    return run(document.querySelector('sectile-viewer'), value);
  }, [fn.toString(), arg] as const);

async function open(page: Page, path = './?file=headed-deck.pdf'): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as Flags;
    document.addEventListener('ready', () => { w.__ready = (w.__ready ?? 0) + 1; });
    document.addEventListener('select', (event) => { w.__select = (event as CustomEvent).detail; });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { w.__copied = text; } } });
  });
  await page.goto(path);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as Flags).__ready ?? 0)).toBeGreaterThan(0);
}

/** The text of all slides is read: the titles are there. */
const named = (page: Page) => expect(title(page, '4')).toHaveText('Addresses');

/** Loads the deck again without read titles. */
async function switchOff(page: Page): Promise<void> {
  const before = await page.evaluate(() => (window as unknown as Flags).__ready!);
  await viewerDo(page, (viewer) => { viewer.noReadTitles = true; });
  await expect.poll(() => page.evaluate(() => (window as unknown as Flags).__ready!)).toBeGreaterThan(before);
  await expect(page.getByTestId('search-status')).toHaveText('');
  await expect(tile(page, '4').locator('canvas.preview[data-ready]')).toBeVisible();
}

test.describe('titles read from the slides', () => {
  test('name the cards (scenario: A deck without bookmarks)', async ({ page }) => {
    await open(page);
    await named(page);
    await expect(tile(page, '4').locator('.thumb')).toHaveAttribute('aria-label', 'Slide 4: Addresses');
    await expect(tile(page, '4').locator('.thumb')).toHaveAttribute('title', 'Addresses');
    await expect(title(page, '3')).toHaveText('Frames, packets and addresses');
    for (const label of ['11', '12', '13']) await expect(title(page, label)).toHaveText('');
  });

  test('arrive without moving a card (scenario: Arriving)', async ({ page }) => {
    // Every painted frame from the first cards on: where cards 1, 8 and 14 lie.
    await page.addInitScript(() => {
      const seen = { places: new Set<string>(), unnamed: false };
      (window as unknown as { __seen: typeof seen }).__seen = seen;
      const look = () => {
        const root = document.querySelector('sectile-viewer')?.shadowRoot;
        const tiles = [0, 7, 13].map((i) => root?.querySelector(`.tile[data-frame="${i}"]`));
        if (tiles.every(Boolean)) {
          seen.places.add(JSON.stringify(tiles.map((t) => {
            const { x, y, width, height } = t!.getBoundingClientRect();
            return [x, y, width, height];
          })));
          if (!root!.querySelector('.tile[data-frame="3"] .title')?.textContent) seen.unnamed = true;
        }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await open(page);
    await named(page);
    await page.waitForTimeout(300);
    const seen = await page.evaluate(() => {
      const { places, unnamed } = (window as unknown as { __seen: { places: Set<string>; unnamed: boolean } }).__seen;
      return { places: [...places], unnamed };
    });
    expect(seen.unnamed).toBe(true);
    expect(seen.places).toHaveLength(1);
  });

  test('can be switched off, and cards then have the low caption (scenario: Switched off)', async ({ page }) => {
    await open(page);
    await named(page);
    await expect(tile(page, '4').locator('.caption')).toHaveCSS('height', '32px');
    await switchOff(page);
    await expect(tile(page, '4').locator('.caption')).toHaveCSS('height', '26px');
    expect((await page.locator('.tile .title').allTextContents()).join('')).toBe('');
  });

  test('give way to bookmarks (scenario: A bookmark wins)', async ({ page }) => {
    await open(page, './?file=pptx.pdf');
    await expect(page.getByTestId('search-status')).toHaveText('');
    const titles = await viewerDo(page, (viewer) => viewer.model!.frames.map((frame) => frame.title ?? ''));
    // Every second bookmark is a placeholder, "Slide number 2": the heading read stands there.
    const own = titles.filter((title) => !title.startsWith('Slide number'));
    expect(own.length).toBeGreaterThan(1);
    const shown = page.locator('.tile .title');
    await expect(shown).toHaveCount(titles.length);
    await expect(shown.filter({ hasText: /^Slide number/ })).toHaveCount(0);
    for (const [i, title] of titles.entries()) await expect(shown.nth(i)).toHaveText(title.startsWith('Slide number') ? /\p{L}{3}/u : title);
  });

  test('stand under the headings of a sections list (scenario: A sections list with headings only)', async ({ page }) => {
    await open(page);
    await named(page);
    await viewerDo(page, (viewer) => {
      viewer.outline = [
        { title: 'Networks', page: 1, children: [{ title: 'Layers', page: 2, children: [] }] },
        { title: 'Storage', page: 11, children: [{ title: 'Disks', page: 11, children: [] }] },
      ];
    });
    await expect(page.locator('.heading-text', { hasText: 'Networks' }).first()).toBeVisible();
    await expect(title(page, '4')).toHaveText('Addresses');
  });

  test('stay through a reload', async ({ page }) => {
    await open(page);
    await named(page);
    expect(await viewerDo(page, (viewer) => viewer.reload('headed-deck-v2.pdf'))).toBe(true);
    await named(page);
    // Slide 5 has the same title, so the caption of 6 does not say it again.
    await expect(tile(page, '6').locator('.thumb')).toHaveAttribute('title', 'A rigging example');
    await expect(tile(page, '14')).toHaveCount(0);
  });

  test('name the slide in the large view and in the select event', async ({ page }) => {
    await open(page);
    await named(page);
    await tile(page, '4').locator('.thumb').dblclick();
    await expect(page.getByTestId('lightbox-path')).toHaveText('Addresses');
    expect(await page.evaluate(() => (window as unknown as Flags).__select)).toMatchObject({ title: null, readTitle: 'Addresses' });
  });

  test('are found by the search, and counted in About this PDF', async ({ page }) => {
    await open(page);
    await named(page);
    await viewerDo(page, (viewer) => viewer.search('"packets and addresses"'));
    await expect(page.locator('.tile')).toHaveCount(1);
    await expect(tile(page, '3')).toBeVisible();
    await viewerDo(page, (viewer) => viewer.search(''));
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info-read-titles')).toHaveText('Titles read from the slides: 11 of 14');
  });
});

/** Compares with the first version and gives all that the reader is shown of it. */
async function compared(page: Page) {
  await viewerDo(page, (viewer) => { viewer.base = 'headed-deck.pdf'; });
  await expect.poll(() => viewerDo(page, (viewer) => viewer.changes?.complete), { timeout: 20000 }).toBe(true);
  // Most of this small deck counts as changed; its cards carry marks only under "Only changes".
  await page.getByTestId('changes-only').click();
  await expect(page.locator('.tile[data-change]').first()).toBeVisible();
  const marks = await page.locator('.tile[data-change]')
    .evaluateAll((tiles) => tiles.map((t) => `${t.getAttribute('data-label')} ${t.getAttribute('data-change')}`));
  await page.getByTestId('count-removed').click();
  const removed = await page.locator('.removed-title').allTextContents();
  await page.getByTestId('count-removed').click();
  await page.getByTestId('changes-only').click();
  const counts = await viewerDo(page, (viewer) => viewer.changes!.counts);
  return { marks, removed, counts };
}

/** The link the button on the card of slide 4 copies. */
async function linkOf4(page: Page): Promise<string> {
  await tile(page, '4').hover();
  await tile(page, '4').getByRole('button', { name: 'Copy link to slide 4' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as Flags).__copied)).toBeTruthy();
  return page.evaluate(() => (window as unknown as Flags).__copied!);
}

test.describe('what read titles do not change', () => {
  test('the comparison and the list of removed slides (scenario: Compared)', async ({ page }) => {
    await open(page, './?file=headed-deck-v2.pdf');
    await installChanges(page);
    await named(page);
    const withTitles = await compared(page);
    expect(withTitles.removed.length).toBeGreaterThan(0);
    expect(new Set(withTitles.removed)).toEqual(new Set(['Untitled slide']));
    expect(await viewerDo(page, (viewer) => viewer.model!.frames[3].title)).toBeNull();
    await viewerDo(page, (viewer) => { viewer.base = null; });
    await switchOff(page);
    expect(await compared(page)).toEqual(withTitles);
    expect(await viewerDo(page, (viewer) => viewer.model!.frames[3].title)).toBeNull();
  });

  test('the link to a slide (scenario: A link)', async ({ page }) => {
    await open(page);
    await named(page);
    const withTitles = await linkOf4(page);
    expect(withTitles).toMatch(/\?file=headed-deck\.pdf#p=4$/);
    await switchOff(page);
    await page.evaluate(() => { delete (window as unknown as Flags).__copied; });
    expect(await linkOf4(page)).toBe(withTitles);
  });
});

test('go into the sections prompt where bookmarks name no slide (scenario: A deck without bookmarks)', async ({ page }) => {
  await open(page);
  await named(page);
  await page.getByTestId('toc-toggle').click();
  await page.getByTestId('carry-titles').check();
  await expect(page.getByTestId('prompt-carries'))
    .toHaveText('The prompt contains the titles of 11 slides, read from the slides. Whoever gets the prompt gets that text.');
  const prompt = await page.getByTestId('prompt').inputValue();
  const lines = prompt.slice(prompt.indexOf('\nThe pages\n') + '\nThe pages\n'.length).trimEnd().split('\n');
  // One line for every slide; the three without a title hold their number alone.
  expect(lines).toHaveLength(14);
  expect(lines[3]).toBe('4 Addresses');
  expect(lines.slice(10, 13)).toEqual(['11', '12', '13']);
});

test('the web page stores no title (scenario: nothing kept)', async ({ page }) => {
  await openWeb(page);
  await pick(page, 'headed-deck.pdf');
  const slide = tile(page, '4');
  await expect(slide.or(card(page, 'headed-deck.pdf')).first()).toBeVisible();
  if (!await slide.isVisible()) await card(page, 'headed-deck.pdf').click();
  await named(page);
  // Writes to a store would be behind the previews.
  await page.waitForTimeout(1000);
  await page.reload();
  await expect(page.getByTestId('choose')).toBeVisible();
  const kept = await page.evaluate(async () => ({
    everything: JSON.stringify([Object.entries(window.localStorage), Object.entries(window.sessionStorage), document.cookie, history.state]),
    databases: (await indexedDB.databases()).map((database) => database.name),
    caches: await caches.keys(),
  }));
  expect(kept.everything).not.toMatch(/Addresses|headed/);
  expect(kept.databases).toEqual([]);
  expect(kept.caches).toEqual([]);
});

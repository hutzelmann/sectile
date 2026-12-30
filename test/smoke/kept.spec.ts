import { expect, test, type Page } from '@playwright/test';
import { keptFacts, keptHeads } from './store.js';

interface Counts { held: number; rendered: number; kept: number; frames: number }

const counts = (page: Page) => page.evaluate(() => {
  const viewer = document.querySelector('sectile-viewer') as unknown as {
    previews: { held: number; rendered: number; kept: number }; model: { frames: unknown[] } | null;
  };
  return { ...viewer.previews, frames: viewer.model?.frames.length ?? -1 } as Counts;
});

/** Pictures in the store of this browser profile. */
const keptPictures = (page: Page) => page.evaluate(() => new Promise<number>((resolve) => {
  const request = indexedDB.open('sectile-kept');
  request.onsuccess = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains('pictures')) return resolve(0);
    const count = db.transaction('pictures').objectStore('pictures').count();
    count.onsuccess = () => { db.close(); resolve(count.result); };
  };
  request.onerror = () => resolve(-1);
}));

const readings = (page: Page) => page.evaluate(() =>
  (document.querySelector('sectile-viewer') as unknown as { readings: { read: number; kept: number; pictures: number; keptPictures: number } }).readings);
const searchReady = (page: Page) => expect(page.getByTestId('search-status')).toHaveText('', { timeout: 20000 });
const changesOf = (page: Page) => page.evaluate(() =>
  (document.querySelector('sectile-viewer') as unknown as { changes: { counts: Record<string, number>; complete: boolean } | null }).changes);

/** A digest of the pixels of a slide's preview in the grid. */
const pixelsOf = (page: Page, label: string) => page.locator(`sectile-viewer .tile[data-label="${label}"] canvas.preview[data-ready]`)
  .evaluate(async (canvas: HTMLCanvasElement) => {
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    const digest = await crypto.subtle.digest('SHA-256', data);
    return `${canvas.width}x${canvas.height}:${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  });

/** Opens a PDF and waits until every slide has its preview. */
async function openAll(page: Page, url: string): Promise<Counts> {
  await page.goto(url);
  await expect(page.locator('sectile-viewer canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(async () => { const c = await counts(page); return c.frames > 0 && c.held >= c.frames; }, { timeout: 20000 }).toBe(true);
  return counts(page);
}

test.describe('kept renderings', () => {
  test('keeps nothing without a key', async ({ page }) => {
    await openAll(page, './index.html?file=deck.pdf');
    await page.waitForTimeout(500);
    const names = await page.evaluate(async () => (await indexedDB.databases()).map((db) => db.name));
    expect(names).not.toContain('sectile-kept');
  });

  test('takes the previews from the store on a second visit, pixel for pixel', async ({ page }) => {
    const first = await openAll(page, './kept.html?file=deck.pdf&key=A');
    expect(first.rendered).toBe(first.held);
    expect(first.kept).toBe(0);
    // Written to the store in the background.
    await expect.poll(() => keptPictures(page), { timeout: 10000 }).toBe(first.rendered);
    const before = await pixelsOf(page, '0:02');

    const second = await openAll(page, './kept.html?file=deck.pdf&key=A');
    expect(second.rendered).toBe(0);
    expect(second.kept).toBe(second.frames);
    expect(await pixelsOf(page, '0:02')).toBe(before);
  });

  test('takes text and links from the store on a second visit', async ({ page }) => {
    await openAll(page, './kept.html?file=deck.pdf&key=A');
    await searchReady(page);
    const first = await readings(page);
    expect(first.read).toBe(90);
    expect(first.kept).toBe(0);
    await expect.poll(async () => (await keptFacts(page, 'A')).texts, { timeout: 10000 }).toBe(90);

    await openAll(page, './kept.html?file=deck.pdf&key=A');
    await searchReady(page);
    expect(await readings(page)).toMatchObject({ read: 0, kept: 90 });
    await page.getByTestId('search').fill('"tickets expire"');
    await expect(page.getByTestId('search-status')).toHaveText('1 of 54');
    await expect(page.locator('sectile-viewer .tile[data-label="2:03"]')).toBeVisible();
  });

  test('completes a record that has text and no lines, and keeps the rest', async ({ page }) => {
    await openAll(page, './kept.html?file=deck.pdf&key=A');
    await searchReady(page);
    await expect.poll(async () => (await keptFacts(page, 'A')).texts, { timeout: 10000 }).toBe(90);
    await expect.poll(() => keptHeads(page, 'A'), { timeout: 10000 }).toBe(90);
    // As a record of an earlier version: without lines.
    await page.evaluate(() => new Promise<void>((resolve) => {
      const request = indexedDB.open('sectile-kept');
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('facts', 'readwrite');
        const store = transaction.objectStore('facts');
        const get = store.get('A');
        get.onsuccess = () => {
          const { heads: _heads, ...record } = get.result as Record<string, unknown>;
          store.put(record);
        };
        transaction.oncomplete = () => { db.close(); resolve(); };
      };
    }));
    expect(await keptHeads(page, 'A')).toBe(0);

    await openAll(page, './kept.html?file=deck.pdf&key=A');
    await searchReady(page);
    expect((await readings(page)).read).toBe(90);
    await expect.poll(() => keptHeads(page, 'A'), { timeout: 10000 }).toBe(90);
    expect((await keptFacts(page, 'A')).texts).toBe(90);

    await openAll(page, './kept.html?file=deck.pdf&key=A');
    await searchReady(page);
    expect(await readings(page)).toMatchObject({ read: 0, kept: 90 });
  });

  test('compares at once with what is kept of both versions', async ({ page }) => {
    const url = './kept.html?file=deck-v2.pdf&key=B&base=deck.pdf&basekey=A';
    await openAll(page, url);
    await expect.poll(async () => (await changesOf(page))?.complete, { timeout: 30000 }).toBe(true);
    const first = await readings(page);
    expect(first.read).toBeGreaterThan(0);
    expect(first.pictures).toBeGreaterThan(0);
    await expect.poll(async () => [(await keptFacts(page, 'A')).pictures > 0, (await keptFacts(page, 'B')).pictures > 0], { timeout: 10000 })
      .toEqual([true, true]);

    await openAll(page, url);
    await expect.poll(async () => (await changesOf(page))?.complete, { timeout: 30000 }).toBe(true);
    expect(await readings(page)).toMatchObject({ read: 0, pictures: 0 });
    expect((await changesOf(page))!.counts).toMatchObject({ changed: 2, added: 1, moved: 1, removed: 1 });
    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
  });

  test('keeps the previews confirmed after a reload under the new key (scenario: Reopened after a build)', async ({ page }) => {
    const first = await openAll(page, './kept.html?file=deck.pdf&key=A');
    await expect.poll(() => keptPictures(page), { timeout: 10000 }).toBe(first.rendered);
    // A rebuild: the host names the new content and reloads.
    const frames = await page.evaluate(async () => {
      const viewer = document.querySelector('sectile-viewer') as unknown as {
        cacheKey: string; reload(url: string): Promise<boolean>; model: { frames: unknown[] };
      };
      viewer.cacheKey = 'B';
      await viewer.reload('deck-v2.pdf');
      return viewer.model.frames.length;
    });
    await expect.poll(async () => {
      const c = await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as {
        previews: { held: number; waiting: number; carried: number; confirmed: number };
      }).previews);
      return c.waiting === 0 && c.held >= frames && c.carried > 0 && c.confirmed > 0;
    }, { timeout: 30000 }).toBe(true);
    await expect.poll(() => keptPictures(page), { timeout: 10000 }).toBeGreaterThanOrEqual(first.rendered + frames);

    const again = await openAll(page, './kept.html?file=deck-v2.pdf&key=B');
    expect(again.rendered).toBe(0);
    expect(again.kept).toBe(again.frames);
  });

  test('renders anew under another key', async ({ page }) => {
    const first = await openAll(page, './kept.html?file=deck.pdf&key=A');
    await expect.poll(() => keptPictures(page), { timeout: 10000 }).toBe(first.rendered);
    const other = await openAll(page, './kept.html?file=deck-v2.pdf&key=B');
    expect(other.kept).toBe(0);
    expect(other.rendered).toBe(other.held);
  });

  test('shows the pages when the storage of the browser does not answer (scenario: Storage that does not answer)', async ({ page }) => {
    // As an open that never ends, which browsers have been seen to do: neither success nor error.
    await page.addInitScript(() => { IDBFactory.prototype.open = () => ({}) as IDBOpenDBRequest; });
    const { held, rendered, kept } = await openAll(page, './kept.html?file=deck.pdf&key=A');
    expect([rendered, kept]).toEqual([held, 0]);
    await searchReady(page);
    expect(await readings(page)).toMatchObject({ read: 90, kept: 0 });
  });

  test('takes up a storage that answers late', async ({ page }) => {
    // The open ends only when the test lets it.
    await page.addInitScript(() => {
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (this: IDBFactory, name: string, version?: number) {
        const request = open.call(this, name, version);
        // The test's own looks name no version.
        if (version === undefined) return request;
        const late = { get result() { return request.result; }, get error() { return request.error; } } as Record<string, unknown>;
        request.onupgradeneeded = (event) => (late.onupgradeneeded as (e: Event) => void)?.(event);
        const answered = new Promise<void>((resolve) => { request.onsuccess = () => resolve(); });
        const allowed = new Promise<void>((resolve) => { Object.assign(window, { answer: resolve }); });
        void Promise.all([answered, allowed]).then(() => (late.onsuccess as () => void)());
        return late as unknown as IDBOpenDBRequest;
      };
    });
    await openAll(page, './kept.html?file=deck.pdf&key=A');
    await page.evaluate(() => (window as unknown as { answer(): void }).answer());
    // What is opened from now on is kept.
    await page.evaluate(async () => {
      const viewer = document.querySelector('sectile-viewer') as unknown as { cacheKey: string; reload(url: string): Promise<boolean> };
      viewer.cacheKey = 'B';
      await viewer.reload('deck-v2.pdf');
    });
    await expect.poll(async () => (await keptFacts(page, 'B')).texts, { timeout: 10000 }).toBe(90);
  });
});

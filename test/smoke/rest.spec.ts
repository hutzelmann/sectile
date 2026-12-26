/* The element at rest while its page hides it, and several PDFs that are called otherwise. */
import { expect, test, type Page } from '@playwright/test';
import { openDeck } from './viewer-helpers.js';

const PDFS = ['1-Networks', '2-Storage', '3-Passages', '4-Backups'].map((part) => `Offshore-Sailings-${part}.pdf`);
const address = `lecture.html?${PDFS.map((pdf) => `pdf=${pdf}`).join('&')}`;

/** What the viewer did and where it stands. */
const stateOf = (page: Page) => page.evaluate(() => {
  const viewer = document.querySelector('sectile-viewer')!;
  const root = viewer.shadowRoot!;
  return {
    drawn: viewer.previews.rendered, read: viewer.readings.read, reading: root.querySelector('[data-testid="search-status"]')?.textContent ?? '',
    top: Math.round(root.querySelector('.scroller')!.scrollTop), slide: viewer.place?.slide ?? null, selection: viewer.selection,
  };
});

/** Waits until every preview is made and all text is read. */
async function done(page: Page) {
  let last = '';
  let times = 0;
  await expect.poll(async () => {
    const now = await stateOf(page);
    times = !/reading/i.test(now.reading) && JSON.stringify(now) === last ? times + 1 : 0;
    last = JSON.stringify(now);
    return times >= 3;
  }, { intervals: [250], timeout: 30000 }).toBe(true);
  return stateOf(page);
}

test('paused: hidden without a box and shown again, the grid stands where it stood and no preview is made again (scenario: Hidden and shown)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await openDeck(page, address);
  await done(page);
  await page.evaluate(() => {
    const viewer = document.querySelector('sectile-viewer')!;
    viewer.selection = '2/3';
    viewer.shadowRoot!.querySelector('.scroller')!.scrollTop = 500;
  });
  const before = await done(page);
  expect(before.top).toBe(500);
  await page.evaluate(() => {
    const viewer = document.querySelector('sectile-viewer')!;
    viewer.paused = true;
    viewer.style.display = 'none';
  });
  // The window changes its size meanwhile: the element takes no notice.
  await page.setViewportSize({ width: 1000, height: 500 });
  await page.waitForTimeout(400);
  await page.setViewportSize({ width: 1280, height: 420 });
  expect(await page.evaluate(() => { const viewer = document.querySelector('sectile-viewer')!; return [viewer.paused, viewer.previews.rendered]; })).toEqual([true, before.drawn]);
  await page.evaluate(() => {
    const viewer = document.querySelector('sectile-viewer')!;
    viewer.style.display = '';
    viewer.paused = false;
  });
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  expect(await done(page)).toEqual(before);
});

test('paused while previews are made and text is read: both stop, and go on afterwards', async ({ page }) => {
  await page.goto(address);
  await page.waitForFunction(() => (document.querySelector('sectile-viewer')?.previews.rendered ?? 0) > 0);
  await page.evaluate(() => { document.querySelector('sectile-viewer')!.paused = true; });
  await page.waitForTimeout(600);
  const counts = () => page.evaluate(() => { const viewer = document.querySelector('sectile-viewer')!; return [viewer.previews.rendered, viewer.readings.read]; });
  const resting = await counts();
  expect(resting[0]).toBeLessThan(50);
  await page.waitForTimeout(1200);
  expect(await counts()).toEqual(resting);
  await page.evaluate(() => { document.querySelector('sectile-viewer')!.paused = false; });
  const after = await done(page);
  expect(after.drawn).toBeGreaterThan(resting[0]);
  expect(after.read).toBe(50);
});

test('several PDFs under another title and other names: shown in place, nothing drawn again (scenario: Another title of the whole)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await openDeck(page, address);
  await done(page);
  await page.evaluate(() => {
    const viewer = document.querySelector('sectile-viewer')!;
    viewer.selection = '2/3';
    viewer.shadowRoot!.querySelector('.scroller')!.scrollTop = 500;
    (window as unknown as { __events: string[] }).__events = [];
    for (const type of ['loaded', 'ready']) viewer.addEventListener(type, () => (window as unknown as { __events: string[] }).__events.push(type));
  });
  const before = await done(page);
  await page.evaluate(() => { document.querySelector('sectile-viewer')!.deckTitle = 'Distributed Systems'; });
  await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer')!.model?.title)).toBe('Distributed Systems');
  expect(await page.evaluate(() => (window as unknown as { __events: string[] }).__events)).toEqual(['loaded', 'ready']);
  expect(await done(page)).toEqual(before);
  // Other titles and an outline for the same PDFs under the same keys.
  await page.evaluate(() => {
    const viewer = document.querySelector('sectile-viewer')!;
    viewer.sources = viewer.sources!.map((source, i) => (i === 1
      ? { ...source, title: 'Keeping data', outline: [{ title: 'All of it', page: 0, children: [] }] } : source));
  });
  await expect(page.locator('.row.heading.rank-1', { hasText: 'Keeping data' })).toBeAttached();
  await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer')!.model!.headings.some((heading) => heading.title === 'All of it'))).toBe(true);
  const after = await done(page);
  expect([after.drawn, after.read, after.selection]).toEqual([before.drawn, before.read, before.selection]);
  // The same list given again does nothing at all.
  await page.evaluate(() => {
    const viewer = document.querySelector('sectile-viewer')!;
    (window as unknown as { __events: string[] }).__events = [];
    viewer.sources = [...viewer.sources!];
  });
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => (window as unknown as { __events: string[] }).__events)).toEqual([]);
});

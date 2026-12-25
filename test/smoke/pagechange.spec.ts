/* The `pagechange` event and the property `current`: the page shown enlarged or presented. */
import { expect, test, type Page } from '@playwright/test';
import type { ShownPage } from '../../src/viewer/extension.js';
import { openDeck, tile } from './viewer-helpers.js';

interface Seen { detail: ShownPage | null; bubbles: boolean; composed: boolean; cancelable: boolean }
type Recording = Window & { __pages: Seen[] };

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Recording;
    w.__pages = [];
    document.addEventListener('pagechange', (event) => {
      const { detail, bubbles, composed, cancelable } = event as CustomEvent;
      w.__pages.push({ detail, bubbles, composed, cancelable });
    });
  });
});

const events = (page: Page): Promise<Seen[]> => page.evaluate(() => (window as unknown as Recording).__pages);
const current = (page: Page): Promise<ShownPage | null> => page.evaluate(() => document.querySelector('sectile-viewer')!.current);

/** Waits for the update in which an event would be fired, and what follows it. */
const settled = (page: Page): Promise<void> => page.evaluate(async () => {
  const viewer = document.querySelector('sectile-viewer')!;
  await new Promise((resolve) => setTimeout(resolve, 100));
  await viewer.updateComplete;
});

/** What `action` fired, each as "label step mode" or null. */
async function fired(page: Page, action: () => Promise<unknown>): Promise<(string | null)[]> {
  const before = (await events(page)).length;
  await action();
  await settled(page);
  return (await events(page)).slice(before).map(({ detail }) => detail && `${detail.pageLabel} ${detail.step} ${detail.mode}`);
}

const open = (page: Page, label: string, step?: number): Promise<boolean> =>
  page.evaluate(([l, s]) => document.querySelector('sectile-viewer')!.open(l as string, s as number | undefined), [label, step] as const);

const textRead = (page: Page): Promise<void> => expect(page.getByTestId('search-status')).toHaveText('');

test('tells what a page opened in the large view is', async ({ page }) => {
  await openDeck(page);
  await textRead(page);
  expect(await current(page)).toBeNull();
  expect(await events(page)).toEqual([]);
  await tile(page, '0:03').locator('.thumb').dblclick();
  await settled(page);
  const expected = await page.evaluate(() => {
    const model = document.querySelector('sectile-viewer')!.model!;
    const frame = model.frames.find((each) => each.label === '0:03')!;
    return {
      frameIndex: frame.index, step: 2, pageIndex: frame.pages[2], pageLabel: '0:03', number: '0:03',
      title: 'Anchorage Models 0.1.2', readTitle: 'Anchorage Models 0.1.2',
      source: { index: 0, name: 'deck.pdf', title: model.title, page: frame.pages[2] },
      headings: ['0. Organization', '1. Organization part 1'], mode: 'large' as const,
    };
  });
  expect(await events(page)).toEqual([{ detail: expected, bubbles: true, composed: true, cancelable: false }]);
  expect(await current(page)).toEqual(expected);
});

test('fires once for each move and for closing, not for redraws', async ({ page }) => {
  await openDeck(page);
  await textRead(page);
  expect(await fired(page, () => open(page, '0:03', 0))).toEqual(['0:03 0 large']);
  expect(await fired(page, () => page.keyboard.press('ArrowRight'))).toEqual(['0:03 1 large']);
  expect(await fired(page, () => page.getByRole('button', { name: 'Next' }).click())).toEqual(['0:03 2 large']);
  expect(await fired(page, () => page.keyboard.press('ArrowRight'))).toEqual(['0:04 0 large']);
  expect(await fired(page, async () => {
    await page.keyboard.type('1:02');
    await page.keyboard.press('Enter');
  })).toEqual(['1:02 0 large']);
  // A link on the page.
  expect(await fired(page, () => page.getByTitle('Go to linked slide').click())).toEqual([expect.stringMatching(/^3:01 \d large$/)]);
  expect(await fired(page, () => open(page, '3:01'))).toEqual([]);
  // Redraws: another size, the zoom of the grid, an update of the element.
  expect(await fired(page, () => page.setViewportSize({ width: 800, height: 600 }))).toEqual([]);
  expect(await fired(page, () => page.evaluate(() => {
    const viewer = document.querySelector('sectile-viewer')!;
    viewer.setZoom(300);
    viewer.requestUpdate();
  }))).toEqual([]);
  expect(await fired(page, () => page.keyboard.press('Escape'))).toEqual([null]);
  expect(await current(page)).toBeNull();
  expect(await fired(page, () => page.evaluate(() => document.querySelector('sectile-viewer')!.close()))).toEqual([]);
});

test('follows deep links, a host that closes on Back, and the removal of the element', async ({ page }) => {
  await openDeck(page);
  await textRead(page);
  await page.evaluate(() => {
    const viewer = document.querySelector('sectile-viewer')!;
    history.pushState({}, '');
    window.addEventListener('popstate', () => viewer.close());
  });
  expect(await fired(page, () => open(page, '0:02'))).toEqual(['0:02 0 large']);
  expect(await fired(page, () => page.evaluate(() => history.back()))).toEqual([null]);
  await open(page, '0:02');
  await settled(page);
  // Removed, the element says so to those who listen on it; its document no longer hears it.
  const removed = await page.evaluate(async () => {
    const viewer = document.querySelector('sectile-viewer')!;
    const heard: unknown[] = [];
    viewer.addEventListener('pagechange', (event) => heard.push((event as CustomEvent).detail));
    viewer.remove();
    await viewer.updateComplete;
    return { heard, current: viewer.current };
  });
  expect(removed).toEqual({ heard: [null], current: null });
});

test('tells a switch between the large view and the presentation', async ({ page }) => {
  await openDeck(page);
  await textRead(page);
  await open(page, '0:02');
  await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
  expect(await fired(page, async () => {
    await page.keyboard.press('f');
    await expect.poll(async () => (await current(page))?.mode).toBe('presentation');
  })).toEqual(['0:02 0 presentation']);
  expect(await fired(page, () => page.keyboard.press('ArrowRight'))).toEqual(['0:03 0 presentation']);
  expect(await fired(page, () => page.evaluate(() => document.exitFullscreen()))).toEqual(['0:03 0 large']);
  await page.keyboard.press('f');
  await expect.poll(async () => (await current(page))?.mode).toBe('presentation');
  // Closed while presented: nothing is shown, told once.
  expect(await fired(page, () => page.evaluate(() => document.querySelector('sectile-viewer')!.close()))).toEqual([null]);
});

test('says nothing of a page the host kept closed', async ({ page }) => {
  await openDeck(page);
  await page.evaluate(() => document.addEventListener('select', (event) => event.preventDefault()));
  expect(await fired(page, () => tile(page, '0:02').locator('.thumb').dblclick())).toEqual([]);
});

test('fires again when the title read from the page arrives', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('loaded', (event) => {
      (event.target as HTMLElement & { open(label: string): boolean }).open('0:03');
    }, { once: true });
  });
  await openDeck(page);
  await textRead(page);
  await expect.poll(async () => (await events(page)).at(-1)?.detail?.readTitle).toBe('Anchorage Models 0.1.2');
  const seen = await events(page);
  expect(seen[0].detail!.readTitle).toBeNull();
  expect(seen.at(-1)!.detail).toEqual(await current(page));
});

test('fires after a reload only where what is shown changed', async ({ page }) => {
  await openDeck(page);
  await textRead(page);
  const reload = () => page.evaluate(() => document.querySelector('sectile-viewer')!.reload('deck-v2.pdf'));
  // A slide was added before 2:02: the same page, at another index.
  await open(page, '2:02');
  await settled(page);
  const before = (await current(page))!;
  expect(await fired(page, async () => {
    expect(await reload()).toBe(true);
    await textRead(page);
  })).toEqual([]);
  expect(await current(page)).toEqual({ ...before, pageIndex: before.pageIndex + 1, frameIndex: before.frameIndex + 1, source: { ...before.source, page: before.source.page + 1 } });
  // The next move counts from there.
  expect(await fired(page, () => page.keyboard.press('ArrowRight'))).toEqual([expect.stringMatching(/^2:03 /)]);
});

test('fires after a reload where the number of the page shown changed', async ({ page }) => {
  await openDeck(page);
  await textRead(page);
  await open(page, '3:12');
  await settled(page);
  expect(await fired(page, async () => {
    await page.evaluate(() => document.querySelector('sectile-viewer')!.reload('deck-v2.pdf'));
    await textRead(page);
  })).toEqual([expect.stringMatching(/^3:07 /)]);
});

test('names the PDF of several that the page is in', async ({ page }) => {
  const pdfs = ['Offshore-Sailings-1-Networks.pdf', 'Offshore-Sailings-2-Storage.pdf'];
  await openDeck(page, `lecture.html?${pdfs.map((pdf) => `pdf=${pdf}`).join('&')}`);
  await textRead(page);
  await open(page, '2/7');
  await settled(page);
  const shown = (await current(page))!;
  const firstPage = await page.evaluate(() => document.querySelector('sectile-viewer')!.model!.sources[1].firstPage);
  expect(shown).toMatchObject({
    pageLabel: '7', number: '7', source: { index: 1, name: pdfs[1], title: 'Storage', page: shown.pageIndex - firstPage },
  });
  expect(shown.headings[0]).toBe('Storage');
});

test('gives extensions the same', async ({ page }) => {
  await openDeck(page);
  await textRead(page);
  const seen = await page.evaluate(async () => {
    const viewer = document.querySelector('sectile-viewer')!;
    let context: { current: ShownPage | null } | null = null;
    viewer.use({ id: 'probe', setup: (given) => { context = given; } });
    const before = context!.current;
    viewer.open('0:02');
    return { before, open: context!.current, element: viewer.current };
  });
  expect(seen.before).toBeNull();
  expect(seen.open?.pageLabel).toBe('0:02');
  expect(seen.open).toEqual(seen.element);
});

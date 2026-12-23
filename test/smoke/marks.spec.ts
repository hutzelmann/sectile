import { expect, test, type Locator, type Page } from '@playwright/test';
import { installChanges, installMarks } from './extensions.js';

// Marks a host page lays over slides (openspec/changes/marks). The fixture deck: chapter c has
// its title slide c:01 and twelve slides c:02 to c:13; the second slide of each section has
// three steps (1:03, 2:07, ...), the fourth two. The fixture of groups: 1.1 Docking Principles
// holds 1:02-1:05 and the groups Economy of movements (1:06-1:07), Lengthy group name (1:08-1:09)
// and Open decks (1:10-1:11); 1.3 Summary holds 1:27-1:32.

interface Mark { id: string | number; label: string; kind: string; text?: string; step?: number }
interface MarkKind { kind: string; name?: string; tone?: string; style?: string; hidden?: boolean }
type Viewer = HTMLElement & {
  marks: Mark[] | null; markKinds: MarkKind[] | null; hiddenMarkKinds: string[]; unplacedMarks: Mark[] | null;
  marksIn(range: string): Mark[]; base: string | null; selection: string; place: { slide: string; fraction?: number; offset?: number } | null;
  previews: { rendered: number }; reload(url?: string): Promise<boolean>; open(label: string, step?: number): boolean;
  setZoom(zoom: number | { columns: number }): void; search(query: string): void; goTo(label: string): boolean;
  changes: { complete: boolean } | null; updateComplete: Promise<boolean>;
};

const legend: MarkKind[] = [
  { kind: 'open', name: 'open', tone: 'warning' },
  { kind: 'work', name: 'in work', tone: 'info' },
  { kind: 'later', name: 'later', tone: 'neutral' },
];

/** Opens the standalone page and waits until the grid shows previews and all headings. */
async function openDeck(page: Page, path = './'): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __ready?: number; __mark?: unknown[]; __kinds?: unknown[]; __selection?: unknown[] };
    document.addEventListener('ready', () => { w.__ready = (w.__ready ?? 0) + 1; });
    document.addEventListener('mark', (event) => { (w.__mark ??= []).push((event as CustomEvent).detail); });
    document.addEventListener('markkinds', (event) => { (w.__kinds ??= []).push((event as CustomEvent).detail); });
    document.addEventListener('selectionchange', (event) => { (w.__selection ??= []).push((event as CustomEvent).detail); });
  });
  await page.goto(path);
  await installMarks(page);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
}

const viewerDo = <T>(page: Page, fn: (viewer: Viewer, arg: string) => T, arg = ''): Promise<T> =>
  page.evaluate(async ([source, value]) => {
    const run = new Function(`return (${source})`)() as (viewer: unknown, arg: string) => T;
    const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
    const result = await run(viewer, value);
    await viewer.updateComplete;
    return result;
  }, [fn.toString(), arg] as const);

/** Sets marks and, when given, the legend. */
const setMarks = (page: Page, marks: Mark[] | null, kinds?: MarkKind[] | null) =>
  viewerDo(page, (viewer, json) => {
    const { marks: m, kinds: k } = JSON.parse(json) as { marks: Mark[] | null; kinds?: MarkKind[] | null };
    if (k !== undefined) viewer.markKinds = k;
    viewer.marks = m;
  }, JSON.stringify({ marks, kinds }));

const events = <T>(page: Page, name: '__mark' | '__kinds' | '__selection') =>
  page.evaluate((key) => ((window as unknown as Record<string, unknown[]>)[key] ?? []) as T[], name);

const tile = (page: Page, label: string): Locator => page.locator(`.tile[data-label="${label}"]`);
const tag = (page: Page, label: string): Locator => tile(page, label).getByTestId('mark-tag');
const kindSwitch = (page: Page, kind: string): Locator => page.locator(`[data-testid="mark-kind"][data-kind="${kind}"]`);
const markedTiles = (page: Page) => page.locator('.tile[data-marks]')
  .evaluateAll((tiles) => tiles.map((t) => `${t.getAttribute('data-label')}/${t.getAttribute('data-step')} ${t.getAttribute('data-marks')}`));

/** Scrolls the grid to the top and waits for the next frame. */
async function toTop(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const viewer = document.querySelector('sectile-viewer') as unknown as Viewer & { shadowRoot: ShadowRoot };
    (viewer.shadowRoot.querySelector('.scroller') as HTMLElement).scrollTop = 0;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    await viewer.updateComplete;
  });
}

/** Pixels of the map near a colour. */
const mapPixels = (page: Page, rgb: [number, number, number], tolerance = 8) => page.locator('sectile-minimap canvas').evaluate((c: HTMLCanvasElement, [r0, g0, b0, t]) => {
  const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (Math.abs(data[i] - r0) < t && Math.abs(data[i + 1] - g0) < t && Math.abs(data[i + 2] - b0) < t) n++;
  }
  return n;
}, [...rgb, tolerance]);
const WARNING: [number, number, number] = [0xb3, 0x59, 0x00];
const NEUTRAL: [number, number, number] = [0x5c, 0x67, 0x73];

test.describe('marks of the host page', () => {
  test('without marks, nothing changes, pixel for pixel, and nothing is requested', async ({ page }) => {
    await openDeck(page);
    await expect(page.getByTestId('search-status')).toHaveText('');
    await expect(page.locator('canvas.preview:not([data-ready])')).toHaveCount(0);
    const viewer = page.locator('sectile-viewer');
    const before = await viewer.screenshot({ animations: 'disabled' });
    await expect(page.getByTestId('marks')).toHaveCount(0);
    await expect(page.getByTestId('changes-toggle')).toHaveCount(0);
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));
    await setMarks(page, [{ id: 1, label: '0:03', kind: 'open' }], legend);
    await expect(tile(page, '0:03').getByTestId('mark-strip')).toHaveCount(1);
    await expect(page.getByTestId('marks')).toBeVisible();
    await setMarks(page, null);
    await expect(page.getByTestId('marks')).toHaveCount(0);
    await expect(page.getByTestId('changes-toggle')).toHaveCount(0);
    await expect(page.getByTestId('mark-strip')).toHaveCount(0);
    const after = await viewer.screenshot({ animations: 'disabled' });
    expect(after.equals(before)).toBe(true);
    expect(requests).toEqual([]);
  });

  test('several marks on one slide: a strip in segments and one tag', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [
      { id: 'a', label: '1:03', kind: 'later' }, { id: 'b', label: '1:03', kind: 'open', text: 'Figure too small' },
      { id: 'c', label: '1:03', kind: 'later' },
    ], legend);
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as Viewer).goTo('1:03'));
    const strip = tile(page, '1:03').getByTestId('mark-strip');
    await expect(strip.locator('i')).toHaveCount(2);
    expect(await strip.locator('i').evaluateAll((items) => items.map((i) => i.getAttribute('data-kind')))).toEqual(['open', 'later']);
    await expect(tag(page, '1:03')).toHaveText('open +2');
    // Its slide names its marks, and the tag is a button of the card.
    const title = await tile(page, '1:03').locator('.title').textContent();
    await expect(tile(page, '1:03').locator('.thumb')).toHaveAttribute('aria-label', `Slide 1:03: ${title}, 1 open, 2 later`);
    expect(await tag(page, '1:03').evaluate((el) => el.tagName)).toBe('BUTTON');
    // The strip is on the left edge, as high as the picture; the ring is that of any card.
    const [strip0, thumb] = [await strip.boundingBox(), await tile(page, '1:03').locator('.thumb').boundingBox()];
    expect(Math.abs(strip0!.x - thumb!.x)).toBeLessThan(1.5);
    expect(strip0!.width).toBeLessThanOrEqual(4.5);
    expect(Math.abs(strip0!.height - thumb!.height)).toBeLessThan(1.5);
    // The slide reached by goTo has a ring of its own: reach no slide.
    await viewerDo(page, (viewer) => { viewer.selection = '0:02'; });
    await viewerDo(page, (viewer) => { viewer.selection = ''; });
    await page.mouse.move(0, 0);
    const ring = (label: string) => tile(page, label).evaluate((el) => getComputedStyle(el).boxShadow);
    // The ring of the slide reached fades out.
    await expect.poll(async () => (await ring('1:03')) === (await ring('1:02'))).toBe(true);
    const colour = await strip.locator('i').first().evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(colour).toBe('rgb(179, 89, 0)');
  });

  test('a kind without legend is named by itself, in the neutral tone', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [{ id: 1, label: '0:03', kind: 'idea' }]);
    await expect(tag(page, '0:03')).toHaveText('idea');
    await expect(tag(page, '0:03')).toHaveClass(/tone-neutral/);
  });

  test('marks set before the PDF is read show once it is', async ({ page }) => {
    await page.addInitScript(() => {
      void customElements.whenDefined('sectile-viewer').then(() => {
        const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
        viewer.marks = [{ id: 1, label: '0:03', kind: 'open' }];
      });
    });
    await openDeck(page);
    await expect(tag(page, '0:03')).toHaveText('open');
  });

  test('a small card carries a ring and its strip', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [{ id: 1, label: '0:03', kind: 'open' }], legend);
    await viewerDo(page, (viewer) => viewer.setZoom(100));
    await expect(tile(page, '0:03')).toHaveClass(/small/);
    const box = (await tag(page, '0:03').boundingBox())!;
    expect(box.width).toBeLessThan(12);
    expect(await tag(page, '0:03').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    await expect(tile(page, '0:03').getByTestId('mark-strip')).toHaveCount(1);
  });

  test('marks and change flags on one card, in one bar', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    await setMarks(page, [{ id: 1, label: '0:04', kind: 'open' }], legend);
    await installChanges(page);
    await viewerDo(page, (viewer) => { viewer.base = 'deck.pdf'; });
    await expect.poll(() => viewerDo(page, (viewer) => viewer.changes?.complete === true)).toBe(true);
    await expect(tile(page, '0:04')).toHaveAttribute('data-change', 'changed');
    await expect(tile(page, '0:04')).toHaveAttribute('data-marks', 'open');
    await expect(tile(page, '0:04').getByTestId('change-chip')).toHaveText('changed');
    await expect(tag(page, '0:04')).toHaveText('open');
    // One bar, two named groups, each with its own filter.
    const bar = page.getByTestId('changes');
    await expect(bar).toHaveAttribute('aria-label', 'Changes and marks');
    const changes = bar.getByRole('group', { name: 'Changes against the earlier version' });
    const marks = bar.getByRole('group', { name: 'Marks' });
    await expect(changes.getByTestId('changes-only')).toBeVisible();
    await expect(marks.getByTestId('marks-only')).toBeVisible();
    await expect(changes.getByTestId('marks-only')).toHaveCount(0);
    expect(await page.locator('.changes').count()).toBe(1);
    // Side by side on a wide viewer, with the line between them.
    const [a, b] = [(await changes.boundingBox())!, (await marks.boundingBox())!];
    expect(Math.abs(a.y - b.y)).toBeLessThan(4);
    await expect(marks).not.toHaveAttribute('data-wrapped', '');
    // The map: the slide half in the mark's tone, half in the change colour.
    await expect.poll(() => mapPixels(page, WARNING)).toBeGreaterThan(2);
  });

  test('on a narrow viewer the marks start a line of their own, inside the viewer', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await openDeck(page, './?file=deck-v2.pdf');
    await setMarks(page, [{ id: 1, label: '0:04', kind: 'open' }, { id: 2, label: '0:05', kind: 'later' }], legend);
    await installChanges(page);
    await viewerDo(page, (viewer) => { viewer.base = 'deck.pdf'; });
    await expect.poll(() => viewerDo(page, (viewer) => viewer.changes?.complete === true)).toBe(true);
    const changes = page.getByTestId('changes-group');
    const marks = page.getByTestId('marks');
    const [a, b] = [(await changes.boundingBox())!, (await marks.boundingBox())!];
    expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
    await expect(marks).toHaveAttribute('data-wrapped', '');
    const host = (await page.locator('sectile-viewer').boundingBox())!;
    const boxes = await page.getByTestId('changes').locator('button').evaluateAll((buttons) =>
      buttons.map((button) => { const r = button.getBoundingClientRect(); return { left: r.left, right: r.right }; }));
    expect(boxes.length).toBeGreaterThan(5);
    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(host.x - 0.5);
      expect(box.right).toBeLessThanOrEqual(host.x + host.width + 0.5);
    }
  });

  test('draws marks into the map, below the selection', async ({ page }) => {
    await openDeck(page);
    expect(await mapPixels(page, WARNING)).toBe(0);
    await setMarks(page, [{ id: 1, label: '1:03', kind: 'open' }, { id: 2, label: '2:06', kind: 'later' }], legend);
    await expect.poll(() => mapPixels(page, WARNING)).toBeGreaterThan(2);
    expect(await mapPixels(page, NEUTRAL)).toBeGreaterThan(2);
    await viewerDo(page, (viewer) => { viewer.selection = '1:03'; });
    await expect.poll(() => mapPixels(page, WARNING)).toBe(0);
  });

  test('the bar counts per kind, and kinds are switched by reader and host', async ({ page }) => {
    await openDeck(page);
    const later = Array.from({ length: 12 }, (_, i) => ({ id: `L${i}`, label: `2:${String(i + 2).padStart(2, '0')}`, kind: 'later' }));
    await setMarks(page, [{ id: 'o1', label: '1:03', kind: 'open' }, { id: 'o2', label: '1:05', kind: 'open' }, ...later],
      legend.map((kind) => (kind.kind === 'later' ? { ...kind, hidden: true } : kind)));
    await expect(kindSwitch(page, 'open')).toHaveText('2 open');
    await expect(kindSwitch(page, 'open')).toHaveAttribute('aria-pressed', 'true');
    await expect(kindSwitch(page, 'later')).toHaveText('12 later');
    await expect(kindSwitch(page, 'later')).toHaveAttribute('aria-pressed', 'false');
    await expect(kindSwitch(page, 'work')).toHaveCount(0);
    await expect(page.getByTestId('marks-count')).toHaveText('2');
    await expect(page.locator('.tile[data-marks~="later"]')).toHaveCount(0);
    // The legend switched "later" off at the first meeting, and said so.
    expect(await events(page, '__kinds')).toEqual([{ hidden: ['later'] }]);
    // The reader switches it on.
    await kindSwitch(page, 'later').click();
    await expect(page.getByTestId('marks-count')).toHaveText('14');
    expect(await events(page, '__kinds')).toEqual([{ hidden: ['later'] }, { hidden: [] }]);
    expect(await viewerDo(page, (viewer) => viewer.hiddenMarkKinds)).toEqual([]);
    await viewerDo(page, (viewer) => viewer.goTo('2:02'));
    await expect(tile(page, '2:02')).toHaveAttribute('data-marks', 'later');
    // The host sets the legend again with each update: the reader's switch stands.
    await setMarks(page, [{ id: 'o1', label: '1:03', kind: 'open' }, ...later],
      legend.map((kind) => (kind.kind === 'later' ? { ...kind, hidden: true } : kind)));
    await expect(page.getByTestId('marks-count')).toHaveText('13');
    // The host switches "open" off.
    await viewerDo(page, (viewer) => { viewer.hiddenMarkKinds = ['open']; });
    expect((await events(page, '__kinds')).at(-1)).toEqual({ hidden: ['open'] });
    await expect(page.locator('.tile[data-marks~="open"]')).toHaveCount(0);
    await expect(page.getByTestId('marks-count')).toHaveText('12');
  });

  test('the last mark resolved: the bar stays and says so, the grid does not move', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [{ id: 1, label: '1:03', kind: 'open' }], legend);
    await viewerDo(page, (viewer) => viewer.goTo('2:02'));
    await page.waitForTimeout(300);
    const place = await viewerDo(page, (viewer) => viewer.place);
    await setMarks(page, []);
    await expect(page.getByTestId('marks-none')).toHaveText('No marks');
    expect(await viewerDo(page, (viewer) => viewer.place)).toEqual(place);
  });

  test('only marked, next mark, select', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [{ id: 1, label: '1:03', kind: 'open' }, { id: 2, label: '2:06', kind: 'later' }], legend);
    await page.getByTestId('marks-only').click();
    await expect(page.locator('.tile')).toHaveCount(2);
    expect(await page.locator('.tile').evaluateAll((tiles) => tiles.map((t) => t.getAttribute('data-label')))).toEqual(['1:03', '2:06']);
    await viewerDo(page, (viewer) => viewer.search('2:06'));
    await expect(page.locator('.tile')).toHaveCount(1);
    await viewerDo(page, (viewer) => viewer.search(''));
    await page.getByTestId('marks-only').click();
    await page.getByTestId('marks-select').click();
    expect(await viewerDo(page, (viewer) => viewer.selection)).toBe('1:03, 2:06');
    // Stepping goes round, from the top.
    await toTop(page);
    await page.getByTestId('mark-next').click();
    await expect(page.locator('.tile.marked')).toHaveAttribute('data-label', '1:03');
    await page.getByTestId('mark-next').click();
    await expect(page.locator('.tile.marked')).toHaveAttribute('data-label', '2:06');
    await page.getByTestId('mark-next').click();
    await expect(page.locator('.tile.marked')).toHaveAttribute('data-label', '1:03');
    await page.getByTestId('mark-prev').click();
    await expect(page.locator('.tile.marked')).toHaveAttribute('data-label', '2:06');
    await expect(page.getByTestId('mark-prev')).toBeFocused();
  });

  test('marks in piles, folders and folded headings, and the next mark opens its pile', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await setMarks(page, [
      { id: 1, label: '1:10', kind: 'open' }, { id: 2, label: '1:11', kind: 'open' }, { id: 3, label: '1:02', kind: 'later' },
      { id: 4, label: '1:30', kind: 'work' },
    ], legend);
    await page.getByTestId('collapse-all').click();
    const pile = page.locator('.stub.in-folder[aria-label^="Open decks:"]');
    await expect(pile.getByTestId('pile-marks')).toHaveText('2');
    await expect(pile).toHaveAttribute('aria-label', /2 marks: 2 open$/);
    await expect(pile.getByTestId('mark-strip')).toHaveCount(1);
    const tab = page.locator('.folder-tab', { has: page.getByRole('button', { name: /^1\.1 Docking Principles/ }) });
    await expect(tab.getByTestId('folder-marks')).toHaveText('3');
    await expect(tab.getByRole('button')).toHaveAttribute('aria-label', '1.1 Docking Principles, 3 marks: 2 open, 1 later');
    // The map outlines the pile in the tone of its marks.
    await expect.poll(() => mapPixels(page, WARNING, 40)).toBeGreaterThan(0);
    // All sections folded: the chapter's heading row counts all its marks.
    await page.getByTestId('collapse-all').click();
    const chapter = page.locator('.row.heading', { has: page.getByRole('button', { name: /^1\. Principles/ }) });
    await expect(chapter.getByTestId('heading-marks')).toHaveText('4');
    // Open everything again, fold into piles, and step to the first mark: its pile opens.
    await page.getByTestId('collapse-all').click();
    await page.getByTestId('collapse-all').click();
    await toTop(page);
    await page.getByTestId('mark-next').click();
    await expect(page.locator('.tile.marked')).toHaveAttribute('data-label', '1:02');
    await page.getByTestId('mark-next').click();
    await expect(page.locator('.tile.marked')).toHaveAttribute('data-label', '1:10');
  });

  test('a mark is activated by click: the event, and its default', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [{ id: 'D-12', label: '1:03', kind: 'open', text: 'Figure too small' }], legend);
    await viewerDo(page, (viewer) => viewer.goTo('1:03'));
    await tag(page, '1:03').click();
    expect(await events(page, '__mark')).toEqual([{ id: 'D-12', label: '1:03', step: null, kind: 'open', tone: 'warning', text: 'Figure too small' }]);
    await expect(page.locator('.tile.marked')).toHaveAttribute('data-label', '1:03');
  });

  test('cancelled, the event leaves the grid as it is', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [{ id: 'D-12', label: '1:03', kind: 'open' }], legend);
    await viewerDo(page, (viewer) => viewer.goTo('1:03'));
    await viewerDo(page, (viewer) => { viewer.selection = '0:02'; });
    await expect(page.locator('.tile.marked')).toHaveCount(0);
    await page.evaluate(() => document.addEventListener('mark', (event) => event.preventDefault()));
    // The grid has come to rest at the slide gone to.
    let last = '';
    await expect.poll(async () => {
      const before = last;
      last = JSON.stringify(await viewerDo(page, (viewer) => viewer.place));
      return last === before;
    }, { intervals: [200] }).toBe(true);
    const place = await viewerDo(page, (viewer) => viewer.place);
    await tag(page, '1:03').click();
    expect(await events(page, '__mark')).toHaveLength(1);
    await page.waitForTimeout(200);
    await expect(page.locator('.tile.marked')).toHaveCount(0);
    expect(await viewerDo(page, (viewer) => viewer.place)).toEqual(place);
  });

  test('several marks open a list, by keyboard; Esc gives focus back to the tag', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [
      { id: 'a', label: '1:03', kind: 'open', text: 'First' }, { id: 'b', label: '1:03', kind: 'later', text: 'Second' },
      { id: 'c', label: '1:03', kind: 'later', text: 'Third', step: 1 },
    ], legend);
    await viewerDo(page, (viewer) => viewer.goTo('1:03'));
    await tag(page, '1:03').focus();
    await page.keyboard.press('Enter');
    const entries = page.getByTestId('mark-list').getByTestId('mark-entry');
    await expect(entries).toHaveCount(3);
    await expect(entries.first()).toBeFocused();
    await expect(entries.nth(2)).toContainText('step 2 of 3');
    await expect(tag(page, '1:03')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('mark-list')).toHaveCount(0);
    await expect(tag(page, '1:03')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(entries.first()).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    expect(await events(page, '__mark')).toEqual([{ id: 'b', label: '1:03', step: null, kind: 'later', tone: 'neutral', text: 'Second' }]);
    await expect(page.getByTestId('mark-list')).toHaveCount(0);
  });

  test('marks on an overlay step: collapsed, expanded, in the lightbox, in the event and the range', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [
      { id: 's', label: '1:03', kind: 'open', step: 1, text: 'On the second step' }, { id: 'w', label: '1:03', kind: 'later' },
      { id: 'x', label: '1:03', kind: 'open', step: 5 },
    ], legend);
    await viewerDo(page, (viewer) => viewer.goTo('1:03'));
    // Collapsed: the step mark counts for its slide.
    await expect(tile(page, '1:03').getByTestId('mark-strip').locator('i')).toHaveCount(2);
    await expect(tag(page, '1:03')).toHaveText('open +1');
    // A step the slide does not have: no place.
    expect((await viewerDo(page, (viewer) => viewer.unplacedMarks))!.map((m) => m.id)).toEqual(['x']);
    // Expanded: the step mark on its step's tile only, the slide mark on all three.
    await page.getByTestId('overlays-toggle').click();
    await viewerDo(page, (viewer) => viewer.goTo('1:03'));
    await expect(tile(page, '1:03')).toHaveCount(3);
    expect((await markedTiles(page)).filter((t) => t.startsWith('1:03'))).toEqual(['1:03/0 later', '1:03/1 open later', '1:03/2 later']);
    await page.getByTestId('overlays-toggle').click();
    // The lightbox: the step mark only on its step, the step counter marks it.
    await viewerDo(page, (viewer) => viewer.open('1:03', 0));
    const lightboxMarks = page.getByTestId('lightbox-mark');
    await expect(lightboxMarks).toHaveText(['later']);
    await expect(page.getByTestId('lightbox-mark-steps')).toHaveAttribute('aria-label', 'Steps with marks: 2');
    await page.keyboard.press('ArrowRight');
    await expect(lightboxMarks).toHaveText(['open', 'later']);
    await lightboxMarks.first().click();
    expect(await events(page, '__mark')).toEqual([{ id: 's', label: '1:03', step: 1, kind: 'open', tone: 'warning', text: 'On the second step' }]);
    // In the lightbox the default changes nothing: it stays open on that step.
    await expect(page.getByTestId('lightbox-label')).toHaveText('1:03');
    await page.keyboard.press('ArrowRight');
    await expect(lightboxMarks).toHaveText(['later']);
    expect((await viewerDo(page, (viewer) => viewer.marksIn('1:03'))).map((m) => [m.id, m.step])).toEqual([['w', undefined], ['s', 1]]);
  });

  test('marks without a place are listed and counted', async ({ page }) => {
    await openDeck(page);
    expect(await viewerDo(page, (viewer) => viewer.unplacedMarks)).toBeNull();
    await setMarks(page, [{ id: 1, label: '1:03', kind: 'open' }, { id: 2, label: '9:99', kind: 'open' }, { id: 3, label: '9:99', kind: 'later' }], legend);
    expect((await viewerDo(page, (viewer) => viewer.unplacedMarks))!.map((m) => m.id)).toEqual([2, 3]);
    await expect(page.getByTestId('marks-unplaced')).toHaveText('2 not in this PDF');
    await expect(page.getByTestId('marks-unplaced')).toHaveAttribute('title', 'Not in this PDF: 9:99');
  });

  test('the marks of a range and of the selection, hidden kinds included', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [
      { id: 'b', label: '2:06', kind: 'later' }, { id: 'a', label: '1:03', kind: 'open' }, { id: 'c', label: '2:06', kind: 'open' },
    ], legend.map((kind) => (kind.kind === 'later' ? { ...kind, hidden: true } : kind)));
    expect((await viewerDo(page, (viewer) => viewer.marksIn('1:01-2:06'))).map((m) => m.id)).toEqual(['a', 'b', 'c']);
    expect(await viewerDo(page, (viewer) => viewer.marksIn('0:02'))).toEqual([]);
    await viewerDo(page, (viewer) => viewer.goTo('2:06'));
    await tile(page, '2:06').locator('.thumb').click();
    const detail = (await events<{ text: string }>(page, '__selection')).at(-1)!;
    expect(detail.text).toBe('2:06');
    // The event carries the range; the marks on it are asked for.
    expect('marks' in detail).toBe(false);
    expect((await viewerDo(page, (viewer, range) => viewer.marksIn(range), detail.text)).map((m) => m.id)).toEqual(['b', 'c']);
  });

  test('setting marks again keeps the view and renders no preview again', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [{ id: 1, label: '1:03', kind: 'open' }], legend);
    await viewerDo(page, (viewer) => viewer.setZoom(180));
    await viewerDo(page, (viewer) => viewer.goTo('2:05'));
    await viewerDo(page, (viewer) => { viewer.selection = '2:05-2:07'; });
    await viewerDo(page, (viewer) => viewer.search('OR 2:05 OR 2:06 OR 2:07 OR 1:03 OR 3:02'));
    await page.waitForTimeout(500);
    const state = () => viewerDo(page, (viewer) => ({
      place: viewer.place, selection: viewer.selection, rendered: viewer.previews.rendered,
      query: ((viewer as unknown as { shadowRoot: ShadowRoot }).shadowRoot.querySelector('input[type="search"]') as HTMLInputElement).value,
    }));
    // The previews made ahead in the background are done: their number stands still.
    let rendered = -1;
    await expect.poll(async () => {
      const last = rendered;
      rendered = (await state()).rendered;
      return rendered === last;
    }, { intervals: [400], timeout: 20000 }).toBe(true);
    const before = await state();
    await setMarks(page, [{ id: 1, label: '2:06', kind: 'later' }, { id: 2, label: '2:05', kind: 'open' }], legend);
    await expect(tile(page, '2:06')).toHaveAttribute('data-marks', 'later');
    await page.waitForTimeout(300);
    expect(await state()).toEqual(before);
  });

  test('marks stay through reload and are placed on the new version by label', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    // deck-v2 has a slide 1:14 that deck.pdf has not.
    await setMarks(page, [{ id: 1, label: '1:05', kind: 'open' }, { id: 2, label: '1:14', kind: 'open' }], legend);
    expect(await viewerDo(page, (viewer) => viewer.unplacedMarks)).toEqual([]);
    expect(await viewerDo(page, (viewer) => viewer.reload('deck.pdf'))).toBe(true);
    await viewerDo(page, (viewer) => viewer.goTo('1:05'));
    await expect(tile(page, '1:05')).toHaveAttribute('data-marks', 'open');
    expect((await viewerDo(page, (viewer) => viewer.unplacedMarks))!.map((m) => m.id)).toEqual([2]);
  });
});

// A kind drawn as hatched (openspec/changes/hatched-marks).
test.describe('hatched kinds', () => {
  const hatchLegend: MarkKind[] = [
    { kind: 'open', name: 'open', tone: 'warning', style: 'hatch' },
    { kind: 'work', name: 'in work', tone: 'info', style: 'hatch' },
    { kind: 'later', name: 'later', tone: 'neutral', style: 'fancy' },
    { kind: 'idea', name: 'idea', tone: 'success' },
  ];
  const hatch = (page: Page, label: string): Locator => tile(page, label).getByTestId('mark-hatch');

  test('a hatched card: stripes over the picture, the name in the middle, strip and tag kept, clicks go through', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [{ id: 1, label: '1:03', kind: 'work' }], hatchLegend);
    await viewerDo(page, (viewer) => viewer.goTo('1:03'));
    await expect(hatch(page, '1:03')).toHaveCount(1);
    const name = hatch(page, '1:03').locator('.mark-hatch-name');
    await expect(name).toHaveText('in work');
    expect(await name.evaluate((el) => getComputedStyle(el).textTransform)).toBe('uppercase');
    expect(await name.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(59, 91, 219)');
    expect(await hatch(page, '1:03').evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('repeating-linear-gradient');
    // As large as the picture, the name in its middle.
    const [box, thumb, pill] = [await hatch(page, '1:03').boundingBox(), await tile(page, '1:03').locator('.thumb').boundingBox(), await name.boundingBox()];
    for (const key of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(box![key] - thumb![key])).toBeLessThan(1.5);
    expect(Math.abs(pill!.x + pill!.width / 2 - (thumb!.x + thumb!.width / 2))).toBeLessThan(1.5);
    expect(Math.abs(pill!.y + pill!.height / 2 - (thumb!.y + thumb!.height / 2))).toBeLessThan(1.5);
    await expect(tile(page, '1:03').getByTestId('mark-strip')).toHaveCount(1);
    await expect(tag(page, '1:03')).toHaveText('in work');
    // A click on the name goes to the picture and selects the slide.
    await page.mouse.click(pill!.x + pill!.width / 2, pill!.y + pill!.height / 2);
    expect(await viewerDo(page, (viewer) => viewer.selection)).toBe('1:03');
  });

  test('without style, or an unknown one, no stripes; a switched off kind does not hatch', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [{ id: 1, label: '0:03', kind: 'later' }, { id: 2, label: '0:04', kind: 'idea' }, { id: 3, label: '0:05', kind: 'work' }], hatchLegend);
    await expect(tag(page, '0:03')).toHaveText('later');
    await expect(tag(page, '0:04')).toHaveText('idea');
    await expect(hatch(page, '0:03')).toHaveCount(0);
    await expect(hatch(page, '0:04')).toHaveCount(0);
    await expect(hatch(page, '0:05')).toHaveCount(1);
    await viewerDo(page, (viewer) => { viewer.hiddenMarkKinds = ['work']; });
    await expect(hatch(page, '0:05')).toHaveCount(0);
  });

  test('of two hatched kinds, the one earlier in the legend names the card', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [{ id: 1, label: '0:03', kind: 'work' }, { id: 2, label: '0:03', kind: 'later' }, { id: 3, label: '0:03', kind: 'open' }], hatchLegend);
    await expect(hatch(page, '0:03')).toHaveAttribute('data-kind', 'open');
    await expect(hatch(page, '0:03').locator('.mark-hatch-name')).toHaveText('open');
    await expect(hatch(page, '0:03')).toHaveClass(/tone-warning/);
  });

  test('a small card keeps the stripes, without the name', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [{ id: 1, label: '0:03', kind: 'work' }], hatchLegend);
    await viewerDo(page, (viewer) => viewer.setZoom(100));
    await expect(tile(page, '0:03')).toHaveClass(/small/);
    await expect(hatch(page, '0:03')).toHaveCount(1);
    await expect(hatch(page, '0:03').locator('.mark-hatch-name')).toHaveCount(0);
  });

  test('a mark on a step hatches that step only', async ({ page }) => {
    await openDeck(page);
    await setMarks(page, [{ id: 1, label: '1:03', kind: 'work', step: 1 }], hatchLegend);
    await viewerDo(page, (viewer) => viewer.goTo('1:03'));
    await expect(hatch(page, '1:03')).toHaveCount(1);
    await page.getByTestId('overlays-toggle').click();
    await viewerDo(page, (viewer) => viewer.goTo('1:03'));
    await expect(tile(page, '1:03')).toHaveCount(3);
    const hatched = await page.locator('.tile[data-label="1:03"]:has([data-testid="mark-hatch"])')
      .evaluateAll((tiles) => tiles.map((t) => t.getAttribute('data-step')));
    expect(hatched).toEqual(['1']);
  });
});

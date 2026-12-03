import { expect, test, type Locator, type Page } from '@playwright/test';

/** Opens the standalone page and waits until the grid shows previews and all headings. */
async function openDeck(page: Page, path = './'): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('ready', () => { (window as unknown as Record<string, unknown>).__ready = true; });
  });
  await page.goto(path);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
}

interface Viewer {
  setZoom(zoom: number | { columns: number }): void;
  place: { slide: string; fraction?: number; offset?: number } | null;
  overlays: string;
  updateComplete: Promise<boolean>;
}

const tile = (page: Page, label: string): Locator => page.locator(`.tile[data-label="${label}"]`);
const heading = (page: Page, name: string): Locator => page.getByRole('heading', { name, exact: true });
/** The row of tiles that holds this slide. */
const rowOf = (page: Page, label: string): Locator => page.locator('.row.tiles', { has: tile(page, label) });

/** Tiles per row, filling it exactly. */
async function columns(page: Page, count: number): Promise<void> {
  await page.evaluate(async (n) => {
    const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
    viewer.setZoom({ columns: n });
    await viewer.updateComplete;
  }, count);
}

/** Scrolls so that the row of this slide is the first below the top. */
async function show(page: Page, label: string): Promise<void> {
  await page.evaluate(async (slide) => {
    const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
    viewer.place = { slide, fraction: 0, offset: 80 };
    await viewer.updateComplete;
  }, label);
  await expect(tile(page, label).first()).toBeVisible();
}

/** Headings and slides of a row in the order of the page. */
const order = (row: Locator): Promise<string[]> => row.evaluate((el) => [...el.children].flatMap((child) => {
  if (/^H[1-6]$/.test(child.tagName)) return [`${child.tagName.toLowerCase()}:${child.querySelector('button')?.getAttribute('aria-label')}`];
  if (child.matches('.tile')) return [child.getAttribute('data-label') ?? ''];
  if (child.matches('.stub')) return ['stub'];
  if (child.matches('.ghost')) return ['placeholder'];
  return [];
}));

/** What the number after a name shows; '' when it shows none. */
const countOf = (name: Locator): Promise<string> => name.locator('button').evaluate((button) => {
  const after = getComputedStyle(button, '::after');
  return after.display === 'none' ? '' : after.content.replace(/"/g, '');
});

test.describe('names of groups', () => {
  test('makes a group a heading above its slides, in the order of the page (scenario: Section with groups)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    await expect(page.locator('h2', { hasText: '3. Introduction part 3' })).toBeVisible();
    await expect(page.locator('h3', { hasText: 'Topic 1' })).toBeVisible();
    await expect(heading(page, 'Topic 2')).toBeVisible();
    // Five tiles per row at the start: both groups in one row, each name before its own two slides.
    expect(await order(rowOf(page, '1:10'))).toEqual(['h3:Topic 1', '1:10', '1:11', 'h3:Topic 2', '1:12', '1:13']);
    // The name stands above its first slide, in the lane; the section keeps a row of its own.
    const name = (await heading(page, 'Topic 2').boundingBox())!;
    const first = (await tile(page, '1:12').boundingBox())!;
    expect(Math.abs(name.x - first.x)).toBeLessThan(1);
    expect(name.y + name.height).toBeLessThanOrEqual(first.y + 0.5);
    const section = (await page.locator('h2', { hasText: '3. Introduction part 3' }).boundingBox())!;
    expect(section.y + section.height).toBeLessThanOrEqual(name.y + 0.5);
  });

  test('shows the number of slides after the name (scenario: Group of two slides)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    expect(await countOf(heading(page, 'Topic 1'))).toBe('2');
    await expect(page.getByRole('button', { name: 'Topic 1', exact: true })).toBeVisible();
    // The section above counts the slides of its groups.
    expect(await countOf(page.locator('h2', { hasText: '3. Introduction part 3' }))).toBe('4');
  });

  test.describe('in a narrow viewer', () => {
    test.use({ viewport: { width: 390, height: 800 } });

    test('drops the number above one small tile (scenario: Name over one small tile)', async ({ page }) => {
      await openDeck(page);
      // Every step a tile: "Topic 1" has four tiles, "Topic 2" three. At five per row the
      // first row of "Topic 2" holds one of them.
      await page.evaluate(async () => {
        const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
        viewer.overlays = 'expand';
        await viewer.updateComplete;
      });
      await columns(page, 5);
      await show(page, '1:10');
      expect(await order(rowOf(page, '1:10'))).toEqual(['h3:Topic 1', '1:10', '1:11', '1:11', '1:11', 'h3:Topic 2', '1:12']);
      const narrow = (await heading(page, 'Topic 2').boundingBox())!;
      expect(narrow.width).toBeLessThan(120);
      expect(await countOf(heading(page, 'Topic 2'))).toBe('');
      expect(await countOf(heading(page, 'Topic 1'))).toBe('2');
      // Zoomed out as far as possible, two small tiles are still narrower than 120 px.
      await page.evaluate(async () => {
        const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
        viewer.setZoom(1);
        await viewer.updateComplete;
      });
      await show(page, '1:10');
      expect((await heading(page, 'Topic 2').boundingBox())!.width).toBeLessThan(120);
      expect(await countOf(heading(page, 'Topic 2'))).toBe('');
    });
  });

  test('cuts a long name off above its slides (scenario: Long name)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 8);
    const long = 'Lengthy group name / one that has to wrap twice';
    const name = heading(page, long);
    await expect(name).toBeVisible();
    const text = await name.locator('.heading-text').evaluate((el) => ({
      cut: el.scrollWidth > el.clientWidth, overflow: getComputedStyle(el).textOverflow, lines: el.getClientRects().length,
    }));
    expect(text).toEqual({ cut: true, overflow: 'ellipsis', lines: 1 });
    await expect(name.locator('button')).toHaveAttribute('title', long);
    // It ends above the second slide of the group and does not run into the next group.
    const box = (await name.boundingBox())!;
    const second = (await tile(page, '1:09').boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(second.x + second.width + 0.5);
    // The row is no taller for it than the next row with a lane.
    const heights = await page.locator('.row.tiles').evaluateAll((rows) =>
      rows.filter((row) => row.querySelector('h3')).map((row) => row.getBoundingClientRect().height));
    expect(heights.length).toBeGreaterThan(1);
    expect(new Set(heights).size).toBe(1);
  });

  test('repeats the name after a line break, not as a heading (scenario: Name repeated after a line break)', async ({ page }) => {
    await openDeck(page);
    await columns(page, 3);
    await show(page, '1:10');
    expect(await order(rowOf(page, '1:10'))).toEqual(['h3:Topic 1', '1:10', '1:11', 'h3:Topic 2', '1:12']);
    expect(await order(rowOf(page, '1:13'))).toEqual(['1:13']);
    const again = rowOf(page, '1:13').locator('.group-name.again');
    await expect(again).toHaveText('↳ Topic 2');
    await expect(again).toHaveAttribute('aria-hidden', 'true');
    const box = (await again.boundingBox())!;
    const slide = (await tile(page, '1:13').boundingBox())!;
    expect(Math.abs(box.x - slide.x)).toBeLessThan(1);
    expect(box.y + box.height).toBeLessThanOrEqual(slide.y + 0.5);
    await expect(page.locator('h3', { hasText: 'Topic 2' })).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Topic 2' })).toHaveCount(1);
  });

  test('gives rows without a group no lane (scenario: Row without a group)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await show(page, '1:27');
    const rows = await Promise.all(['1:27', '1:32', '1:12'].map((label) => rowOf(page, label).evaluate((row) => ({
      lane: parseFloat(getComputedStyle(row).paddingTop), top: row.getBoundingClientRect().top,
      gap: parseFloat(getComputedStyle(row).columnGap), tile: row.querySelector('.tile')!.getBoundingClientRect().height,
    }))));
    // The six slides of "1.3 Summary": two rows, a tile and a gap apart.
    expect(rows[0].lane).toBe(0);
    expect(rows[1].lane).toBe(0);
    expect(rows[1].top - rows[0].top).toBeCloseTo(rows[0].tile + rows[0].gap, 1);
    // A row with groups has one.
    expect(rows[2].lane).toBe(26);
  });

  test('names the group of the first slide in the heading bar and keeps the place of a slide', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await show(page, '1:14');
    await page.evaluate(async () => {
      const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
      viewer.place = { slide: '1:17', fraction: 0.5, offset: 0 };
      await viewer.updateComplete;
    });
    await expect(page.getByTestId('crumbs')).toHaveText(/1\. Principles\s*›\s*1\.2 Case Studies\s*›\s*A long case study/);
    // Zooming keeps the slide at the top in view.
    await columns(page, 4);
    await expect(tile(page, '1:17')).toBeVisible();
  });
});

interface TrayBox {
  left: number; right: number; top: number; bottom: number;
  /** Corner radii: top left, top right, bottom right, bottom left. */
  radius: string[];
  colour: string;
  joined: boolean;
  /** The piece that joins it to the part above: its height and its left edge on the page. */
  joinHeight: number;
  joinLeft: number;
}

/** The parts of the tray of a group that are in the page, by its name, from top to bottom. */
const trays = (page: Page, name: string): Promise<TrayBox[]> => page.evaluate((title) => {
  const viewer = document.querySelector('sectile-viewer') as unknown as { _model: { headings: { id: number; title: string }[] }; shadowRoot: ShadowRoot };
  const id = viewer._model.headings.find((heading) => heading.title === title)!.id;
  const out: TrayBox[] = [];
  for (const tray of viewer.shadowRoot.querySelectorAll<HTMLElement>(`.tray[data-tray="${id}"]`)) {
    const box = tray.getBoundingClientRect();
    const style = getComputedStyle(tray);
    const before = getComputedStyle(tray, '::before');
    const joined = tray.classList.contains('joined');
    out.push({
      left: box.left, right: box.right, top: box.top, bottom: box.bottom,
      radius: [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius],
      colour: style.backgroundColor, joined,
      joinHeight: joined ? parseFloat(before.height) : 0, joinLeft: joined ? box.left + parseFloat(before.left) : 0,
    });
  }
  return out.sort((a, b) => a.top - b.top);
}, name);

const box = async (locator: Locator) => {
  const b = (await locator.boundingBox())!;
  return { left: b.x, right: b.x + b.width, top: b.y, bottom: b.y + b.height };
};
/** The chapter background behind this slide, without its spine at the left. */
const band = (page: Page) => page.locator('.band').first().evaluate((el) => {
  const b = el.getBoundingClientRect();
  return { left: b.left + parseFloat(getComputedStyle(el).borderLeftWidth), right: b.right };
});

test.describe('trays of groups', () => {
  test('puts each group on a surface of its own (scenario: Two groups)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    const [one] = await trays(page, 'Topic 1');
    const [two] = await trays(page, 'Topic 2');
    expect(await trays(page, 'Topic 1')).toHaveLength(1);
    // Name and both slides stand on the tray.
    for (const [tray, name, labels] of [[one, 'Topic 1', ['1:10', '1:11']], [two, 'Topic 2', ['1:12', '1:13']]] as const) {
      for (const inner of [await box(heading(page, name)), ...await Promise.all(labels.map((label) => box(tile(page, label))))]) {
        expect(inner.left).toBeGreaterThanOrEqual(tray.left);
        expect(inner.right).toBeLessThanOrEqual(tray.right);
        expect(inner.top).toBeGreaterThanOrEqual(tray.top - 0.5);
        expect(inner.bottom).toBeLessThanOrEqual(tray.bottom);
      }
      expect(tray.radius).toEqual(['6px', '6px', '6px', '6px']);
    }
    // A strip of the chapter's background between the two; the tray is lighter than it.
    expect(two.left - one.right).toBeGreaterThanOrEqual(2);
    expect(one.colour).toBe('rgba(255, 255, 255, 0.7)');
  });

  test('leaves the slides of the section itself without one (scenario: A section\'s own slides)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    const all = await page.locator('.tray').evaluateAll((els) => els.map((el) => {
      const b = el.getBoundingClientRect();
      return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
    }));
    expect(all.length).toBeGreaterThan(0);
    const under = (inner: { left: number; right: number; top: number; bottom: number }) =>
      all.filter((t) => t.left < inner.right && t.right > inner.left && t.top < inner.bottom && t.bottom > inner.top).length;
    // Four slides of "1.1 Docking Principles", then the first of "Economy of movements" in the same row.
    expect(await order(rowOf(page, '1:02'))).toEqual(['1:02', '1:03', '1:04', '1:05', 'h3:Economy of movements', '1:06']);
    for (const label of ['1:02', '1:03', '1:04', '1:05']) expect(under(await box(tile(page, label)))).toBe(0);
    expect(under(await box(tile(page, '1:06')))).toBe(1);
    // The chapter's title slide and the six slides of "1.3 Summary" have none either.
    expect(under(await box(tile(page, '1:01')))).toBe(0);
  });

  test('takes its colour from the host page (scenario: Colour from the host page)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    await page.evaluate(() => (document.querySelector('sectile-viewer') as HTMLElement).style.setProperty('--sectile-tray', 'rgb(250, 240, 200)'));
    for (const name of ['Topic 1', 'Topic 2']) expect((await trays(page, name))[0].colour).toBe('rgb(250, 240, 200)');
  });

  test('is cut square at a line break, in line with the slides (scenario: Group of two at a line break)', async ({ page }) => {
    await openDeck(page);
    await columns(page, 3);
    await show(page, '1:10');
    const parts = await trays(page, 'Topic 2');
    expect(parts).toHaveLength(2);
    const [start] = await trays(page, 'Topic 1');
    const last = await box(tile(page, '1:12'));
    const next = await box(tile(page, '1:13'));
    const reach = (await box(tile(page, '1:10'))).left - start.left;
    expect(reach).toBe(9); // three eighths of the 24 px between slides
    // Behind 1:12 it ends as far beyond the slide as any tray, square there; behind 1:13 it
    // begins as far before the slide, square there. It does not run on to the edge.
    expect(parts[0].right - last.right).toBeCloseTo(reach, 1);
    expect(parts[0].radius).toEqual(['6px', '0px', '0px', '6px']);
    expect(next.left - parts[1].left).toBeCloseTo(reach, 1);
    expect(parts[1].radius).toEqual(['0px', '6px', '6px', '0px']);
    expect(parts[1].right - next.right).toBeCloseTo(reach, 1);
    const edges = await band(page);
    expect(edges.right - parts[0].right).toBeGreaterThan(8);
    expect(parts[1].left - edges.left).toBeGreaterThan(4);
    // In line with the tray of the group above it at the left.
    expect(parts[1].left).toBeCloseTo(start.left, 1);
    // The two parts do not stand above each other: nothing joins them.
    expect(parts.map((part) => part.joined)).toEqual([false, false]);
    expect(parts[1].top).toBeGreaterThan(parts[0].bottom);
    expect(parts[1].right).toBeLessThan(parts[0].left);
  });

  test('is one shape over several rows (scenario: Group over three rows)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await show(page, '1:12');
    expect(await order(rowOf(page, '1:12'))).toEqual(['h3:Warm-up', '1:12', '1:13', 'h3:A long case study', '1:14', '1:15', '1:16']);
    expect(await order(rowOf(page, '1:17'))).toEqual(['1:17', '1:18', '1:19', '1:20', '1:21']);
    expect(await order(rowOf(page, '1:22'))).toEqual(['1:22', '1:23', '1:24', '1:25', 'h3:Wrap-up', '1:26']);
    const parts = await trays(page, 'A long case study');
    expect(parts).toHaveLength(3);
    expect(parts.map((part) => part.joined)).toEqual([false, true, true]);
    const reach = (await box(tile(page, '1:14'))).left - parts[0].left;
    expect(reach).toBe(6);
    // Each row from its first slide to its last, the same distance beyond both.
    for (const [part, from, to] of [[parts[0], '1:14', '1:16'], [parts[1], '1:17', '1:21'], [parts[2], '1:22', '1:25']] as const) {
      expect((await box(tile(page, from))).left - part.left).toBeCloseTo(reach, 1);
      expect(part.right - (await box(tile(page, to))).right).toBeCloseTo(reach, 1);
    }
    // The join to the first row begins where the first row begins; to the second, at the left end.
    expect(parts[1].joinLeft).toBeCloseTo(parts[0].left, 1);
    expect(parts[2].joinLeft).toBeCloseTo(parts[2].left, 1);
    // No strip of the chapter's background between its rows.
    for (const i of [1, 2]) {
      expect(parts[i].top).toBeGreaterThan(parts[i - 1].bottom);
      expect(parts[i].joinHeight).toBeCloseTo(parts[i].top - parts[i - 1].bottom, 1);
    }
    // Rounded only where the group begins and ends.
    expect(parts[0].radius).toEqual(['6px', '0px', '0px', '0px']);
    expect(parts[1].radius).toEqual(['0px', '0px', '0px', '0px']);
    expect(parts[2].radius).toEqual(['0px', '0px', '6px', '0px']);
    expect(parts[2].right).toBeLessThan((await box(tile(page, '1:26'))).left);
  });

  test('leaves the same strip between trays across and down (scenario: Strips across and down)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    // "Economy of movements" ends above "Lengthy group name…", which stands beside "Open decks".
    const [economy] = (await trays(page, 'Economy of movements')).slice(-1);
    const [minimal] = await trays(page, 'Lengthy group name / one that has to wrap twice');
    const [open] = await trays(page, 'Open decks');
    const gap = await rowOf(page, '1:08').evaluate((row) => parseFloat(getComputedStyle(row).columnGap));
    expect(gap).toBe(16);
    expect(open.left - minimal.right).toBeCloseTo(4, 1);
    // The row above: the tray of the section's last slide in that row, the first of "Economy".
    const above = (await trays(page, 'Economy of movements'))[0];
    expect(minimal.top - above.bottom).toBeCloseTo(4, 1);
    expect(economy.right).toBeLessThan(minimal.left);
    // A tray reaches as far beyond its slides at one side as at the other and below.
    const first = await box(tile(page, '1:08'));
    const second = await box(tile(page, '1:09'));
    expect(first.left - minimal.left).toBeCloseTo(6, 1);
    expect(minimal.right - second.right).toBeCloseTo(6, 1);
    expect(minimal.bottom - first.bottom).toBeCloseTo(6, 1);
  });

  test('keeps the name clear of the slides below it (scenario: Name clear of the slides)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    const [tray] = await trays(page, 'Lengthy group name / one that has to wrap twice');
    const slide = await box(tile(page, '1:08'));
    const name = await box(heading(page, 'Lengthy group name / one that has to wrap twice'));
    // The line of the name: 4 px above the slide, 2 px below the top of the tray.
    expect(slide.top - name.bottom).toBeCloseTo(4, 1);
    expect(name.top - tray.top).toBeCloseTo(2, 1);
    // The letters themselves: further from the slide than from the top of the tray.
    const letters = await heading(page, 'Lengthy group name / one that has to wrap twice').locator('.heading-text').evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const b = range.getBoundingClientRect();
      return { top: b.top, bottom: b.bottom };
    });
    expect(slide.top - letters.bottom).toBeGreaterThanOrEqual(letters.top - tray.top - 0.5);
    expect(slide.top - letters.bottom).toBeGreaterThanOrEqual(5);
    // A name repeated after a line break stands as clear.
    await show(page, '1:12');
    const again = await box(rowOf(page, '1:22').locator('.group-name.again'));
    expect((await box(tile(page, '1:22'))).top - again.bottom).toBeCloseTo(4, 1);
    // Zoomed out, where a tray reaches little, the name still does not touch the slide.
    await columns(page, 10);
    await show(page, '1:08');
    const small = await box(heading(page, 'Lengthy group name / one that has to wrap twice'));
    expect((await box(tile(page, '1:08'))).top - small.bottom).toBeGreaterThanOrEqual(1);
  });

  test('sets the rows inside a group as far apart as its slides (scenario: Rows inside a group)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await show(page, '1:12');
    const [a, b, below] = await Promise.all(['1:14', '1:15', '1:19'].map((label) => box(tile(page, label))));
    const across = b.left - a.right;
    // 1:19 stands right below 1:14: as far below it as 1:15 stands beside it.
    expect(below.left).toBeCloseTo(a.left, 1);
    expect(below.top - a.bottom).toBeCloseTo(across, 1);
    // That row has no lane and repeats no name; the next, where "Wrap-up" starts, has both.
    expect(await rowOf(page, '1:17').evaluate((row) => parseFloat(getComputedStyle(row).paddingTop))).toBe(0);
    await expect(rowOf(page, '1:17').locator('.group-name')).toHaveCount(0);
    await expect(rowOf(page, '1:22').locator('.group-name.again')).toHaveText('\u21b3 A long case study');
    expect(await rowOf(page, '1:22').evaluate((row) => parseFloat(getComputedStyle(row).paddingTop))).toBe(26);
  });

  test('leaves the slides in their columns (scenario: Whole columns)', async ({ page }) => {
    await openDeck(page);
    await columns(page, 3);
    await show(page, '1:06');
    // A row of a section without groups, and the row with "Topic 1" and the start of "Topic 2".
    const plain = await Promise.all(['1:06', '1:07', '1:08'].map((label) => box(tile(page, label))));
    const grouped = await Promise.all(['1:10', '1:11', '1:12'].map((label) => box(tile(page, label))));
    grouped.forEach((slide, i) => {
      expect(slide.left).toBeCloseTo(plain[i].left, 1);
      expect(slide.right).toBeCloseTo(plain[i].right, 1);
    });
    // Three columns fill the row from edge to edge; tiles of whole pixels leave less than one each.
    const row = await page.locator('.scroller').evaluate((el) => {
      const b = el.getBoundingClientRect();
      return { left: b.left + 20, right: b.left + el.clientWidth - 20 };
    });
    expect(grouped[0].left).toBeCloseTo(row.left, 0);
    expect(row.right - grouped[2].right).toBeLessThan(3);
    expect(row.right - plain[2].right).toBeLessThan(3);
    // Zooming in from here steps to two columns, as without groups.
    await page.getByTestId('zoom-in').click();
    await show(page, '1:10');
    expect(await order(rowOf(page, '1:10'))).toEqual(['h3:Topic 1', '1:10', '1:11']);
  });

  test.describe('in a narrow viewer', () => {
    test.use({ viewport: { width: 390, height: 800 } });

    test('keeps the trays apart where slides stand closest (scenario: Closest tiles)', async ({ page }) => {
      await openDeck(page);
      await page.evaluate(async () => {
        const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
        viewer.setZoom(1);
        await viewer.updateComplete;
      });
      await show(page, '1:10');
      const gap = await rowOf(page, '1:10').evaluate((row) => parseFloat(getComputedStyle(row).columnGap));
      expect(gap).toBe(4);
      const [one] = await trays(page, 'Topic 1');
      const [two] = await trays(page, 'Topic 2');
      expect(Math.abs(two.top - one.top)).toBeLessThan(1);
      expect(two.left - one.right).toBeGreaterThanOrEqual(2);
      expect(two.left - one.right).toBeLessThanOrEqual(4);
    });
  });
});

test.describe('folding a group', () => {
  const stub = (page: Page): Locator => page.locator('.stub');
  const name = (page: Page, title: string): Locator => heading(page, title).locator('button');

  test('folds into a stub of one place and back (scenarios: Folded group, Unfolding from the stub)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    const before = await box(tile(page, '1:10'));
    await name(page, 'Topic 1').click();
    // The stub in the first place, the slides of "Topic 2" moved up beside it.
    await expect(tile(page, '1:10')).toHaveCount(0);
    expect(await order(rowOf(page, '1:12'))).toEqual(['h3:Topic 1', 'stub', 'h3:Topic 2', '1:12', '1:13']);
    await expect(stub(page)).toHaveCount(1);
    await expect(stub(page)).toHaveAttribute('title', 'Topic 1: show the 2 slides');
    await expect(stub(page).locator('.stub-count')).toHaveText('2');
    await expect(name(page, 'Topic 1')).toHaveAttribute('aria-expanded', 'false');
    const place = await box(stub(page));
    expect(place.left).toBeCloseTo(before.left, 1);
    expect(place.top).toBeCloseTo(before.top, 1);
    expect(place.right - place.left).toBeCloseTo(before.right - before.left, 1);
    expect(place.bottom - place.top).toBeCloseTo(before.bottom - before.top, 1);
    expect((await box(tile(page, '1:12'))).left).toBeGreaterThan(place.right);
    // Its tray is as wide as the one place.
    const [tray] = await trays(page, 'Topic 1');
    expect(tray.right - tray.left).toBeLessThan((place.right - place.left) + 30);
    // It stands on its tray, not under it: the tray would wash it out.
    expect(await stub(page).evaluate((el) => getComputedStyle(el).position)).toBe('relative');
    // The stub is no stop for the keyboard and no control for assistive technology.
    await expect(stub(page)).toHaveAttribute('aria-hidden', 'true');
    expect(await stub(page).evaluate((el) => el.tabIndex)).toBe(-1);

    await stub(page).click();
    await expect(stub(page)).toHaveCount(0);
    expect(await order(rowOf(page, '1:10'))).toEqual(['h3:Topic 1', '1:10', '1:11', 'h3:Topic 2', '1:12', '1:13']);
    await expect(name(page, 'Topic 1')).toHaveAttribute('aria-expanded', 'true');
    // The slide is back in its place.
    await page.mouse.move(2, 400);
    await expect.poll(async () => Math.abs((await box(tile(page, '1:10'))).top - before.top)).toBeLessThan(0.1);
  });

  test('keeps focus and place when folded twice by keyboard (scenario: Folding a group twice by keyboard)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    const button = name(page, 'Topic 2');
    await button.focus();
    const before = await box(button);
    await page.keyboard.press('Space');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(tile(page, '1:12')).toHaveCount(0);
    await expect(button).toBeFocused();
    expect((await box(button)).top).toBeCloseTo(before.top, 1);
    expect((await box(button)).left).toBeCloseTo(before.left, 1);
    await page.keyboard.press('Space');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(tile(page, '1:12')).toBeVisible();
    await expect(button).toBeFocused();
    expect((await box(button)).top).toBeCloseTo(before.top, 1);
  });

  test('hides the groups of a folded section (scenario: Folded section)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    await name(page, 'Topic 1').click();
    await expect(stub(page)).toHaveCount(1);
    await page.locator('h2', { hasText: '3. Introduction part 3' }).locator('button').click();
    await expect(page.locator('h3')).toHaveCount(0);
    await expect(stub(page)).toHaveCount(0);
    await expect(page.locator('.tray')).toHaveCount(0);
    await expect(tile(page, '1:12')).toHaveCount(0);
    // Opened again, the group is folded as it was left.
    await page.locator('h2', { hasText: '3. Introduction part 3' }).locator('button').click();
    await expect(stub(page)).toHaveCount(1);
    await expect(tile(page, '1:12')).toBeVisible();
  });
});

test.describe('jump to a group', () => {
  const ring = (page: Page): Locator => page.locator('svg.ring path');
  /** The box of the line itself on the page: its extent within the picture it lies in. */
  const ringBox = (page: Page) => ring(page).evaluate((path) => {
    const inner = (path as SVGPathElement).getBBox();
    const picture = path.parentElement!.getBoundingClientRect();
    return {
      left: picture.left + inner.x, right: picture.left + inner.x + inner.width,
      top: picture.top + inner.y, bottom: picture.top + inner.y + inner.height,
    };
  });
  const entry = (page: Page, title: string): Locator => page.getByTestId('toc').getByRole('button', { name: title, exact: true });
  /** Whether the ring runs around the tray of this group: around all its parts, and no further. */
  const around = async (page: Page, name: string): Promise<boolean> => {
    if (await ring(page).count() !== 1) return false;
    const parts = await trays(page, name);
    const line = await ringBox(page);
    if (parts.length === 0) return false;
    const edge = (pick: (part: TrayBox) => number, of: (...values: number[]) => number) => of(...parts.map(pick));
    return Math.abs(line.left - edge((part) => part.left, Math.min)) <= 1 && Math.abs(line.right - edge((part) => part.right, Math.max)) <= 1
      && Math.abs(line.top - edge((part) => part.top, Math.min)) <= 1 && Math.abs(line.bottom - edge((part) => part.bottom, Math.max)) <= 1;
  };

  test('puts its row at the top and rings it (scenario: Jump from the table of contents)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('toc-toggle').click();
    await entry(page, 'Topic 2').click();
    await expect(ring(page)).toHaveCount(1);
    // The row that holds 1:12 is the first thing in the grid.
    const scroller = await box(page.locator('.scroller'));
    await expect.poll(async () => (await box(rowOf(page, '1:12'))).top - scroller.top).toBeLessThan(8);
    expect((await box(rowOf(page, '1:12'))).top - scroller.top).toBeGreaterThanOrEqual(0);
    // "Topic 2" has the ring, "Topic 1" beside it has none.
    await expect.poll(() => around(page, 'Topic 2')).toBe(true);
    expect(await around(page, 'Topic 1')).toBe(false);
    expect(await ring(page).evaluate((path) => getComputedStyle(path).stroke)).toBe(
      await tile(page, '1:12').evaluate((el) => getComputedStyle(el).getPropertyValue('--_mark').trim() && (() => {
        const probe = document.createElement('i');
        probe.style.color = getComputedStyle(el).getPropertyValue('--_mark');
        el.append(probe);
        const colour = getComputedStyle(probe).color;
        probe.remove();
        return colour;
      })()));

    // Scenario "Ring goes with a selection".
    await tile(page, '1:12').locator('.thumb').click();
    await expect(ring(page)).toHaveCount(0);

    // Scenario "Ring moves with the next jump".
    await entry(page, 'Topic 2').click();
    await expect(ring(page)).toHaveCount(1);
    await entry(page, 'Topic 1').click();
    await expect(ring(page)).toHaveCount(1);
    await expect.poll(() => around(page, 'Topic 1')).toBe(true);
    expect(await around(page, 'Topic 2')).toBe(false);
    // A jump to a heading with a row of its own needs no ring.
    await entry(page, '3. Introduction part 3').click();
    await expect(ring(page)).toHaveCount(0);
  });

  test('opens the folded section above it (scenario: Group in a folded section)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    await page.locator('h2', { hasText: '3. Introduction part 3' }).locator('button').click();
    await expect(tile(page, '1:12')).toHaveCount(0);
    await page.getByTestId('toc-toggle').click();
    await entry(page, 'Topic 2').click();
    await expect(tile(page, '1:12')).toBeVisible();
    await expect(page.locator('h2', { hasText: '3. Introduction part 3' }).locator('button')).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => around(page, 'Topic 2')).toBe(true);
  });

  test('rings a group over several rows as one shape, from the heading bar', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await page.evaluate(async () => {
      const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
      viewer.place = { slide: '1:19', fraction: 0.5, offset: 0 };
      await viewer.updateComplete;
    });
    await page.getByTestId('crumbs').getByRole('button', { name: 'A long case study' }).click();
    await expect(ring(page)).toHaveCount(1);
    await expect(tile(page, '1:14')).toBeVisible();
    // From the top of the first row to the bottom of the third, from edge to edge. (Read
    // again until the grid has come to rest after the jump.)
    expect(await trays(page, 'A long case study')).toHaveLength(3);
    await expect.poll(() => around(page, 'A long case study')).toBe(true);
    // One closed line around the whole shape, none across it.
    const d = (await ring(page).getAttribute('d'))!;
    expect(d.match(/M/g)).toHaveLength(1);
    expect(d.match(/Z/g)).toHaveLength(1);
  });
});

test.describe('search with groups', () => {
  test('hides a group without a match; the rest closes up (scenario: Group hidden)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search').fill('1:12');
    await expect(page.locator('.tile')).toHaveCount(1);
    await expect(heading(page, 'Topic 2')).toBeVisible();
    await expect(heading(page, 'Topic 1')).toHaveCount(0);
    expect(await order(rowOf(page, '1:12'))).toEqual(['h3:Topic 2', '1:12']);
    // In the first place of its row, on its tray.
    const [tray] = await trays(page, 'Topic 2');
    const slide = await box(tile(page, '1:12'));
    expect(slide.left - tray.left).toBeLessThan(12);
    await expect(page.locator('.tray')).toHaveCount(1);
  });

  test('keeps it with a placeholder in the row when asked (scenario: Group kept)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search').fill('1:12');
    await expect(page.locator('.tile')).toHaveCount(1);
    await page.getByTestId('search-options').click();
    await page.getByTestId('keep-empty').check();
    await show(page, '1:12');
    expect(await order(rowOf(page, '1:12'))).toEqual(['h3:Topic 1', 'placeholder', 'h3:Topic 2', '1:12']);
    const placeholder = rowOf(page, '1:12').locator('.ghost');
    await expect(placeholder).toHaveText('No match in this section');
    // As large as a slide, on the tray of its group, the slide of the next group beside it.
    const empty = await box(placeholder);
    const slide = await box(tile(page, '1:12'));
    expect(empty.right - empty.left).toBeCloseTo(slide.right - slide.left, 1);
    expect(empty.bottom - empty.top).toBeCloseTo(slide.bottom - slide.top, 1);
    expect(empty.top).toBeCloseTo(slide.top, 1);
    const [tray] = await trays(page, 'Topic 1');
    expect(tray.left).toBeLessThan(empty.left);
    expect(tray.right).toBeGreaterThan(empty.right);
    expect(tray.right).toBeLessThan(slide.left);

    // Scenario "Folded group under a kept search": the stub, no placeholder.
    await heading(page, 'Topic 1').locator('button').click();
    expect(await order(rowOf(page, '1:12'))).toEqual(['h3:Topic 1', 'stub', 'h3:Topic 2', '1:12']);
  });
});

test.describe('groups in the map', () => {
  test.use({ deviceScaleFactor: 2 });

  /**
   * Where the row of this slide lies in the map: what the picture shows on the line through
   * its slides and on the line through the lane above them, and where two slides are.
   */
  const inMap = (page: Page, label: string, others: string[]) => page.evaluate(([first, ...rest]) => {
    const root = document.querySelector('sectile-viewer')!.shadowRoot!;
    const sheet = root.querySelector('.sheet') as HTMLElement;
    const slide = (name: string) => root.querySelector(`.tile[data-label="${name}"]`) as HTMLElement;
    const row = slide(first).parentElement as HTMLElement;
    const canvas = root.querySelector('sectile-minimap')!.shadowRoot!.querySelector('canvas')!;
    const ratio = canvas.width / canvas.clientWidth;
    const sx = canvas.clientWidth / sheet.clientWidth;
    const sy = Math.min(sx, canvas.clientHeight / sheet.clientHeight);
    const top = parseFloat(row.style.top);
    const lane = parseFloat(row.style.paddingTop);
    const image = slide(first).querySelector('.thumb')!.getBoundingClientRect().height;
    const context = canvas.getContext('2d')!;
    /** Runs of pixels on a line of the picture that stand out from the chapter's colour at its left edge. */
    const runs = (y: number, darker: boolean) => {
      const { data } = context.getImageData(0, Math.round(y * sy * ratio), canvas.width, 1);
      const lightness = (i: number) => (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3;
      let count = 0;
      let inside = false;
      for (let i = 0; i < canvas.width; i++) {
        const out = darker ? lightness(i) < lightness(0) - 40 : lightness(i) > lightness(0) + 6;
        if (out && !inside) count++;
        inside = out;
      }
      return count;
    };
    const left = sheet.getBoundingClientRect().left;
    const at = (name: string) => {
      const b = slide(name).getBoundingClientRect();
      return { x: (b.left + b.width / 2 - left) * sx, y: (top + lane + image / 2) * sy };
    };
    return {
      lane,
      slides: runs(top + lane + image / 2, false),
      bars: runs(top + lane - Math.max(1, Math.min(2, lane * sy)) / (2 * sy), true),
      points: rest.map(at),
    };
  }, [label, ...others]);

  test('shows the groups of a row side by side, a bar above each (scenario: Section with groups)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    await expect(page.getByTestId('minimap')).toBeVisible();
    expect(await order(rowOf(page, '1:10'))).toEqual(['h3:Topic 1', '1:10', '1:11', 'h3:Topic 2', '1:12', '1:13']);
    const map = await inMap(page, '1:10', []);
    expect(map.lane).toBe(26);
    // Four boxes in one row; above them two bars, one for each group.
    expect(map.slides).toBe(4);
    expect(map.bars).toBe(2);
    // A row without groups: its four boxes, and the one bar of its section's heading above them.
    await show(page, '1:06');
    const plain = await inMap(page, '1:06', []);
    expect(plain.lane).toBe(0);
    expect(plain.slides).toBe(4);
    expect(plain.bars).toBe(1);
  });

  test('draws the stub of a folded group as an outline', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    await heading(page, 'Topic 1').locator('button').click();
    await expect(page.locator('.stub')).toHaveCount(1);
    // The two slides of "Topic 2" as boxes; the stub beside them is no box.
    await expect.poll(async () => (await inMap(page, '1:12', [])).slides).toBe(2);
    expect((await inMap(page, '1:12', [])).bars).toBe(2);
  });

  test('names the group under the pointer (scenario: Tooltip beside another group)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    const map = (await page.getByTestId('minimap').boundingBox())!;
    const { points } = await inMap(page, '1:10', ['1:12', '1:10', '1:13']);
    const strip = page.locator('sectile-minimap .strip');
    await page.mouse.move(map.x + points[0].x, map.y + points[0].y);
    await expect(strip).toHaveAttribute('title', 'Topic 2');
    await page.mouse.move(map.x + points[1].x, map.y + points[1].y);
    await expect(strip).toHaveAttribute('title', 'Topic 1');
    await page.mouse.move(map.x + points[2].x, map.y + points[2].y);
    await expect(strip).toHaveAttribute('title', 'Topic 2');
  });
});

test.describe('folding all groups at once', () => {
  const button = (page: Page): Locator => page.getByTestId('collapse-all');
  /** The stubs of folded groups, not the piles of sections' own slides. */
  const stubs = (page: Page): Locator => page.locator('.stub:not(.own)');
  const pileOf = (page: Page, section: string): Locator => page.locator(`.stub.own[aria-label^="${section}:"]`);

  test('folds the slides into piles, then everything, then opens all (scenarios: Three steps in a deck with groups, Name says the next step)', async ({ page }) => {
    await openDeck(page);
    await expect(button(page)).toHaveAttribute('aria-label', 'Fold slides into piles');
    await show(page, '1:09');
    await button(page).click();
    await expect(button(page)).toHaveAttribute('aria-label', 'Collapse all sections');
    // Both groups are piles in the folder of their section, the four slides of the section
    // before them lie in one pile in its folder, and no section has a row of its own: the
    // names of the sections stand on the tabs of their folders.
    await expect(stubs(page)).toHaveCount(2);
    await expect(page.locator('.stub.in-folder[aria-label^="Topic 1:"]')).toBeVisible();
    await expect(pileOf(page, '2. Introduction part 2')).toBeVisible();
    await expect(pileOf(page, '2. Introduction part 2').locator('.caption')).toContainText('1:06–1:09');
    await expect(page.locator('h2.folder-tab', { hasText: '2. Introduction part 2' })).toBeVisible();
    await expect(page.locator('.row.heading.level-2')).toHaveCount(0);
    await expect(page.locator('h2', { hasText: '3. Introduction part 3' })).toBeVisible();
    await expect(tile(page, '1:10')).toHaveCount(0);
    await expect(tile(page, '1:09')).toHaveCount(0);
    // Every slide below a section lies in a pile: only the slides of chapters and of the
    // part before the first chapter are tiles.
    for (const label of await page.locator('.tile').evaluateAll((all) => all.map((t) => t.getAttribute('data-label')!))) {
      expect(['1', '2', '0:01', '1:01', '2:01', '3:01']).toContain(label);
    }

    await button(page).click();
    await expect(button(page)).toHaveAttribute('aria-label', 'Expand all sections');
    await expect(page.locator('h1')).toHaveCount(4);
    await expect(page.locator('h2')).toHaveCount(0);
    await expect(page.locator('h3')).toHaveCount(0);
    await expect(page.locator('.tile')).toHaveCount(2); // the slides before the first chapter

    await button(page).click();
    await expect(button(page)).toHaveAttribute('aria-label', 'Fold slides into piles');
    await show(page, '1:10');
    await expect(stubs(page)).toHaveCount(0);
    await expect(page.locator('.stub.own')).toHaveCount(0);
    await expect(tile(page, '1:09')).toBeVisible();
    expect(await order(rowOf(page, '1:10'))).toEqual(['h3:Topic 1', '1:10', '1:11', 'h3:Topic 2', '1:12', '1:13']);
  });

  test('has three steps in a deck with sections and no groups (scenario: Deck without groups)', async ({ page }) => {
    await openDeck(page, './?file=sections.pdf');
    // Small enough that all four sections are drawn at once.
    await columns(page, 8);
    await expect(page.locator('h3')).toHaveCount(0);
    await expect(button(page)).toHaveAttribute('aria-label', 'Fold slides into piles');
    await button(page).click();
    await expect(page.locator('.stub.own')).toHaveCount(4);
    await expect(page.locator('h2')).toHaveCount(4);
    await expect(tile(page, '0:02')).toHaveCount(0);
    // Each pile in the folder of its section, the folders of a chapter side by side.
    await expect(page.locator('.folder.section')).toHaveCount(4);
    await expect(page.locator('.row.heading.level-2')).toHaveCount(0);
    expect(await page.locator('.row.tiles', { has: page.locator('.folder.section') }).count()).toBeLessThan(4);
    await expect(button(page)).toHaveAttribute('aria-label', 'Collapse all sections');
    await button(page).click();
    await expect(page.locator('h2')).toHaveCount(0);
    await expect(button(page)).toHaveAttribute('aria-label', 'Expand all sections');
    await button(page).click();
    await expect(tile(page, '0:02')).toBeVisible();
    await expect(page.locator('.stub.own')).toHaveCount(0);
  });

  test('keeps two steps in a deck with chapters only (scenario: Deck with chapters only)', async ({ page }) => {
    // The exercise sheets: four parts, their problems on the pages, no groups.
    await openDeck(page, './?file=sheet.pdf');
    await expect(page.locator('h1')).toHaveCount(4);
    await expect(button(page)).toHaveAttribute('aria-label', 'Collapse all sections');
    await button(page).click();
    await expect(button(page)).toHaveAttribute('aria-label', 'Expand all sections');
    await expect(page.locator('h1')).toHaveCount(4);
    await expect(page.locator('.tile')).toHaveCount(0);
    await button(page).click();
    await expect(button(page)).toHaveAttribute('aria-label', 'Collapse all sections');
    await expect(tile(page, '1')).toBeVisible();
  });

  test('folds the rest when some are folded by hand, and leaves a folded section folded (scenarios: Some groups folded already, A section folded by hand)', async ({ page }) => {
    await openDeck(page);
    // A section without groups, folded by hand.
    await page.locator('h2', { hasText: '1. Organization part 1' }).locator('button').click();
    await expect(tile(page, '0:02')).toHaveCount(0);
    await show(page, '1:10');
    await heading(page, 'Topic 1').locator('button').click();
    await expect(stubs(page)).toHaveCount(1);
    await expect(button(page)).toHaveAttribute('aria-label', 'Fold slides into piles');

    await button(page).click();
    await expect(stubs(page)).toHaveCount(2);
    // Both are piles in the folder of their section, which has no row of its own.
    const topics = page.locator('.row.tiles', { has: page.locator('.stub[aria-label^="Topic 1:"]') });
    expect(await order(topics)).toEqual(expect.arrayContaining(['h2:3. Introduction part 3', 'stub']));
    await expect(topics.locator('.stub.in-folder')).toHaveCount(2);
    await expect(page.locator('.row.heading', { hasText: '3. Introduction part 3' })).toHaveCount(0);
    await expect(button(page)).toHaveAttribute('aria-label', 'Collapse all sections');
    // The section folded by hand is still folded on its heading row, with no pile and no
    // folder; the others lie in folders, their slides in piles.
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 0; });
    const folded = page.locator('.row.heading', { hasText: '1. Organization part 1' });
    await expect(folded.locator('button')).toHaveAttribute('aria-expanded', 'false');
    await expect(tile(page, '0:02')).toHaveCount(0);
    await expect(pileOf(page, '1. Organization part 1')).toHaveCount(0);
    await expect(page.locator('h2.folder-tab', { hasText: '1. Organization part 1' })).toHaveCount(0);
    await expect(pileOf(page, '2. Organization part 2')).toBeVisible();
  });

  test('folds a pile opened by hand again (scenario: A pile opened by hand)', async ({ page }) => {
    await openDeck(page);
    await button(page).click();
    await pileOf(page, '2. Organization part 2').click();
    await expect(tile(page, '0:06')).toBeVisible();
    await expect(button(page)).toHaveAttribute('aria-label', 'Fold slides into piles');
    await button(page).click();
    await expect(tile(page, '0:06')).toHaveCount(0);
    await expect(pileOf(page, '2. Organization part 2')).toBeVisible();
    await expect(page.locator('h2.folder-tab', { hasText: '2. Organization part 2' })).toBeVisible();
    await expect(button(page)).toHaveAttribute('aria-label', 'Collapse all sections');
  });

  test.describe('in a window lower than the folded grid', () => {
    // Folded into folders the fixture deck is shorter than a full window; in a low one the
    // grid can still be scrolled to where the fold keeps its place.
    test.use({ viewport: { width: 1280, height: 400 } });

    test('keeps the row at the top at its height (scenario: Groups folded in place)', async ({ page }) => {
      await openDeck(page);
      // The row of 1:10 at the very top of the grid: folded, rows above it can share a row.
      await page.evaluate(async () => {
        const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
        viewer.place = { slide: '1:10', fraction: 0, offset: 0 };
        await viewer.updateComplete;
      });
      await expect(tile(page, '1:10')).toBeVisible();
      const before = await box(tile(page, '1:10'));
      await button(page).click();
      await expect(stubs(page)).toHaveCount(2);
      await expect.poll(async () => Math.abs((await box(stubs(page).first())).top - before.top)).toBeLessThan(1);
    });

    test('leaves the pile of a section at the height of its slide (scenario: Own slides folded in place)', async ({ page }) => {
      await openDeck(page);
      // The row of 2:06 at the very top of the grid.
      await page.evaluate(async () => {
        const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
        viewer.place = { slide: '2:06', fraction: 0, offset: 0 };
        await viewer.updateComplete;
      });
      await expect(tile(page, '2:06')).toBeVisible();
      const before = await box(tile(page, '2:06'));
      await button(page).click();
      const pile = pileOf(page, '2. Tidal Modelling part 2');
      await expect(pile).toBeVisible();
      await expect.poll(async () => Math.abs((await box(pile)).top - before.top)).toBeLessThan(1);
    });
  });

  test('comes back to the slide after folding everything (scenario: Round trip)', async ({ page }) => {
    await openDeck(page);
    await show(page, '2:05');
    const before = await box(tile(page, '2:05'));
    await button(page).click();
    await expect(button(page)).toHaveAttribute('data-step', 'all');
    await button(page).click();
    await expect(button(page)).toHaveAttribute('data-step', 'open');
    await expect(tile(page, '2:05')).toHaveCount(0);
    expect(await page.locator('.scroller').evaluate((el) => el.scrollTop)).toBe(0);
    await button(page).click();
    await expect(tile(page, '2:05')).toBeVisible();
    await expect.poll(async () => Math.abs((await box(tile(page, '2:05'))).top - before.top)).toBeLessThan(1);
  });

  test.describe('in a low window', () => {
    test.use({ viewport: { width: 1280, height: 320 } });

    test('stays where the reader scrolled to in between (scenario: Scrolled in between)', async ({ page }) => {
      await openDeck(page);
      await show(page, '2:05');
      await button(page).click();
      await button(page).click();
      await expect(button(page)).toHaveAttribute('data-step', 'open');
      // Folded, the list of chapters is longer than the window: go to its end.
      await page.locator('.scroller').evaluate((el) => { el.scrollTop = el.scrollHeight; });
      await expect(page.locator('h1', { hasText: '3. Cartography' })).toBeVisible();
      expect(await page.locator('.scroller').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      // The chapter heading that now stands at the top edge of the grid, in part above it.
      const scroller = await box(page.locator('.scroller'));
      const titles = await page.locator('h1').evaluateAll((all, top) => all
        .filter((h) => h.getBoundingClientRect().bottom > top + 1).map((h) => h.textContent!.trim()), scroller.top);
      const first = page.locator('h1', { hasText: titles[0] });
      const before = await box(first);
      await button(page).click();
      await expect(button(page)).toHaveAttribute('data-step', 'piles');
      // It stays where it is; the grid did not go back to 2:05.
      await expect.poll(async () => Math.abs((await box(first)).top - before.top)).toBeLessThan(2);
      await expect(tile(page, '2:05')).toHaveCount(0);
    });
  });
});

test.describe('the stub as a pile', () => {
  const stubOf = (page: Page, name: string): Locator =>
    page.locator('.row.tiles', { has: heading(page, name) }).locator(`.stub[title^="${name}:"]`);
  const fold = (page: Page, name: string) => heading(page, name).locator('button').click();
  /** How strong the veil on a picture is: 0 for none. */
  const veil = (picture: Locator): Promise<number> => picture.evaluate((el) => {
    const after = getComputedStyle(el, '::after');
    return after.content === 'none' ? 0 : Number(after.opacity);
  });
  /** The sheets drawn behind the slide: one shadow for the fill and one for the edge of each. */
  const sheetsDrawn = (stub: Locator): Promise<number> => stub.evaluate((el) =>
    (getComputedStyle(el).getPropertyValue('--_pile').match(/px \d+px 0 0 /g) ?? []).length);

  test('shows a slide of the group on a pile (scenario: Pile of two)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    const pageOfFirst = await tile(page, '1:10').locator('canvas').getAttribute('data-page');
    const before = await box(tile(page, '1:10'));
    await fold(page, 'Topic 1');
    const stub = stubOf(page, 'Topic 1');
    await expect(stub).toHaveCount(1);
    // The preview of 1:10, painted, as large as it was on its tile.
    const picture = stub.locator('canvas.preview');
    await expect(picture).toHaveAttribute('data-page', pageOfFirst!);
    await expect(picture).toHaveAttribute('data-ready', 'true');
    await expect(stub).toHaveAttribute('data-cover', '1:10');
    await page.mouse.move(2, 400);
    const place = await box(stub);
    expect(place.right - place.left).toBeCloseTo(before.right - before.left, 1);
    expect(place.bottom - place.top).toBeCloseTo(before.bottom - before.top, 1);
    // As bright as the slide on the tile beside it: no veil lies on it.
    expect(await veil(stub.locator('.stub-picture'))).toBe(0);
    expect(await veil(tile(page, '1:12').locator('.thumb'))).toBe(0);
    // One sheet behind it for the second slide; pages and number below.
    await expect(stub).toHaveAttribute('data-sheets', '1');
    expect(await sheetsDrawn(stub)).toBe(1);
    await expect(stub.locator('.caption .label')).toHaveText('1:10\u20131:11');
    await expect(stub.locator('.stub-count')).toHaveText('2');
  });

  test('shows three sheets at most, and none behind a single slide (scenarios: Pile of many, Group of one slide)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 3);
    await show(page, '1:12');
    await fold(page, 'A long case study');
    const many = stubOf(page, 'A long case study');
    await expect(many).toHaveAttribute('data-sheets', '3');
    expect(await sheetsDrawn(many)).toBe(3);
    await expect(many.locator('.stub-count')).toHaveText('12');
    await expect(many.locator('.caption .label')).toHaveText('1:14\u20131:25');
    // The pile stays on the tray of its group: three sheets, 2 px each, and the last one's edge.
    const [tray] = await trays(page, 'A long case study');
    const pile = await box(many);
    expect(pile.right + 7).toBeLessThan(tray.right);
    expect(pile.bottom + 7).toBeLessThan(tray.bottom);
    // At five per row the trays reach 6 px: two sheets stay on them.
    await columns(page, 5);
    await expect(many).toHaveAttribute('data-sheets', '2');
    const closer = (await trays(page, 'A long case study'))[0];
    expect((await box(many)).right + 5).toBeLessThan(closer.right);

    await fold(page, 'Wrap-up');
    const one = stubOf(page, 'Wrap-up');
    await expect(one).toHaveAttribute('data-sheets', '0');
    expect(await sheetsDrawn(one)).toBe(0);
    await expect(one.locator('.caption .label')).toHaveText('1:26');
    await expect(one.locator('.stub-count')).toHaveText('1');
  });

  test('keeps the colours of the slide while pointed at, stays in place, casts a deeper shadow (scenario: Pointed at)', async ({ page }) => {
    await openDeck(page);
    await show(page, '1:10');
    await fold(page, 'Topic 1');
    const stub = stubOf(page, 'Topic 1');
    await page.mouse.move(2, 400);
    expect(await veil(stub.locator('.stub-picture'))).toBe(0);
    const shadow = () => stub.evaluate((el) => getComputedStyle(el).boxShadow);
    const [before, resting] = [await box(stub), await shadow()];
    await stub.hover();
    await expect.poll(shadow).not.toBe(resting);
    // The sheets behind stay: as many shadows as before.
    expect((await shadow()).split(/,(?![^(]*\))/).length).toBe(resting.split(/,(?![^(]*\))/).length);
    expect(await stub.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
    const after = await box(stub);
    expect(Math.abs(after.top - before.top) + Math.abs(after.left - before.left)).toBeLessThan(0.1);
    expect(await veil(stub.locator('.stub-picture'))).toBe(0);
  });

  test.describe('at 1.5 device pixels per pixel', () => {
    test.use({ deviceScaleFactor: 1.5 });

    test('draws the preview on the pile pixel for pixel (scenario: Sharp preview on the pile)', async ({ page }) => {
      await openDeck(page);
      await show(page, '1:10');
      await fold(page, 'Topic 1');
      const picture = stubOf(page, 'Topic 1').locator('canvas.preview');
      await expect(picture).toHaveAttribute('data-ready', 'true');
      await expect.poll(() => picture.evaluate((canvas: HTMLCanvasElement) => {
        const shown = canvas.getBoundingClientRect();
        // Browsers lay out in 1/64 px, so a tenth of a device pixel is as exact as it gets.
        return [canvas.width - shown.width * devicePixelRatio, canvas.height - shown.height * devicePixelRatio].map((d) => Math.abs(d) < 0.1);
      })).toEqual([true, true]);
    });
  });

  test('has fewer sheets where slides stand close (scenario: Slides close together)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await page.evaluate(async () => {
      const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
      viewer.setZoom(1);
      await viewer.updateComplete;
    });
    await show(page, '1:12');
    await fold(page, 'A long case study');
    const gap = await rowOf(page, '1:12').evaluate((row) => parseFloat(getComputedStyle(row).columnGap));
    expect(gap).toBeLessThan(10);
    // The tray reaches three eighths of the gap; the sheets stay a pixel inside it.
    const reach = Math.max(1, Math.floor((gap * 3) / 8));
    const sheets = Math.floor((reach - 1) / 2);
    expect(sheets).toBeLessThan(3);
    await expect(stubOf(page, 'A long case study')).toHaveAttribute('data-sheets', String(sheets));
    expect(2 * sheets + 1).toBeLessThanOrEqual(reach);
  });
});

test.describe('cover of a folded group', () => {
  const stubOf = (page: Page, name: string): Locator =>
    page.locator('.row.tiles', { has: heading(page, name) }).locator(`.stub[title^="${name}:"]`);
  /** Folds a group and waits until the slide for its pile is found. */
  const folded = async (page: Page, name: string): Promise<Locator> => {
    await heading(page, name).locator('button').click();
    const stub = stubOf(page, name);
    await expect(stub).toHaveAttribute('data-decided', '');
    return stub;
  };
  /** True when the picture on the pile is dark where the fixture's figures are. */
  const showsFigure = (stub: Locator): Promise<boolean> => stub.locator('canvas.preview').evaluate((canvas: HTMLCanvasElement) => {
    const [r, g, b] = canvas.getContext('2d')!.getImageData(Math.round(canvas.width * 0.66), Math.round(canvas.height * 0.6), 1, 1).data;
    return r < 130 && b > r && g > r;
  });

  test('is the first slide unless another shows clearly more picture (scenarios: A later slide with a figure, No slide stands out, First slide with a figure)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    // Text on the first slide, a figure on the second.
    const economy = await folded(page, 'Economy of movements');
    await expect(economy).toHaveAttribute('data-cover', '1:07');
    await expect(economy.locator('canvas.preview')).toHaveAttribute('data-page', '6');
    await expect.poll(() => showsFigure(economy)).toBe(true);
    await expect(economy.locator('.caption .label')).toHaveText('1:06–1:07');

    // Text only: the first slide.
    const minimal = await folded(page, 'Lengthy group name / one that has to wrap twice');
    await expect(minimal).toHaveAttribute('data-cover', '1:08');
    expect(await showsFigure(minimal)).toBe(false);

    // A figure on the first slide and a little more of one on the second: the first.
    const open = await folded(page, 'Open decks');
    await expect(open).toHaveAttribute('data-cover', '1:10');
    await expect.poll(() => showsFigure(open)).toBe(true);
  });

  test('is the earliest of the slides with the most picture (scenario: Two slides with a figure)', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await show(page, '1:12');
    const long = await folded(page, 'A long case study');
    await expect(long).toHaveAttribute('data-cover', '1:18');
    await expect.poll(() => showsFigure(long)).toBe(true);
    // A group of one slide needs no finding.
    await heading(page, 'Wrap-up').locator('button').click();
    await expect(stubOf(page, 'Wrap-up')).toHaveAttribute('data-decided', '');
    await expect(stubOf(page, 'Wrap-up')).toHaveAttribute('data-cover', '1:26');
  });

  test('finds the covers of all groups when they are folded at once, and keeps them', async ({ page }) => {
    await openDeck(page, './?file=groups.pdf');
    await columns(page, 5);
    await page.getByTestId('collapse-all').click();
    // Six groups, and the own slides of "1.1 Docking Principles" and "1.3 Summary" in two piles.
    await expect(page.locator('.stub')).toHaveCount(8);
    await expect(page.locator('.stub[data-decided]')).toHaveCount(8);
    expect(await page.locator('.stub').evaluateAll((stubs) => stubs.map((stub) => stub.getAttribute('data-cover'))))
      .toEqual(['1:02', '1:07', '1:08', '1:10', '1:12', '1:18', '1:26', '1:29']);
    // Unfolded from its pile in the folder and folded again by its name, a group shows its
    // cover at once.
    await page.locator('.stub[aria-label^="Economy of movements:"]').click();
    await expect(tile(page, '1:06')).toBeVisible();
    await heading(page, 'Economy of movements').locator('button').click();
    await expect(page.locator('.stub[title^="Economy of movements:"]')).toHaveAttribute('data-cover', '1:07');
  });
});

import { expect, test, type Locator, type Page } from '@playwright/test';
import { openDeck, type Viewer, tile, heading, rowOf, columns, show, order, trays, box } from './groups-helpers.js';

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

import { expect, test, type Locator, type Page } from '@playwright/test';
import { openDeck, type Viewer, tile, heading, rowOf, columns, show, order, trays, box } from './groups-helpers.js';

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

test.describe('folding all groups at once', () => {
  const button = (page: Page): Locator => page.getByTestId('collapse-all');
  /** The stubs of folded groups, not the piles of sections' own slides. */
  const stubs = (page: Page): Locator => page.locator('.stub:not(.own)');
  const pileOf = (page: Page, section: string): Locator => page.locator(`.stub.own[aria-label^="${section}:"]`);

  test('folds the slides into piles, then everything, then opens all (scenarios: Three steps in a deck with groups, Name says the next step)', async ({ page }) => {
    await openDeck(page);
    await expect(button(page)).toHaveAttribute('aria-label', 'Fold sections into piles');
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
    await expect(page.locator('.row.heading.rank-2')).toHaveCount(0);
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
    await expect(button(page)).toHaveAttribute('aria-label', 'Fold sections into piles');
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
    await expect(button(page)).toHaveAttribute('aria-label', 'Fold sections into piles');
    await button(page).click();
    await expect(page.locator('.stub.own')).toHaveCount(4);
    await expect(page.locator('h2')).toHaveCount(4);
    await expect(tile(page, '0:02')).toHaveCount(0);
    // Each pile in the folder of its section, the folders of a chapter side by side.
    await expect(page.locator('.folder.section')).toHaveCount(4);
    await expect(page.locator('.row.heading.rank-2')).toHaveCount(0);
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
    await expect(button(page)).toHaveAttribute('aria-label', 'Fold sections into piles');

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
    await expect(button(page)).toHaveAttribute('aria-label', 'Fold sections into piles');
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

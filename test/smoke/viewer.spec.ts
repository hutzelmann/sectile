import { expect, test, type Locator, type Page } from '@playwright/test';

/** Opens the standalone page and waits until the grid shows previews. */
async function openDeck(page: Page, path = './'): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('ready', (event) => {
      const { title, frames, pages } = (event as CustomEvent).detail;
      (window as unknown as Record<string, unknown>).__ready = { title, frames, pages };
    });
    document.addEventListener('filter', (event) => {
      const w = window as unknown as { __filters?: unknown[] };
      (w.__filters ??= []).push((event as CustomEvent).detail);
    });
  });
  await page.goto(path);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  // The headings follow the slides; wait until the whole structure is there.
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
}

const tile = (page: Page, label: string): Locator => page.locator(`.tile[data-label="${label}"]`);
const dialog = (page: Page): Locator => page.locator('sectile-lightbox dialog');
const lightboxLabel = (page: Page): Locator => page.getByTestId('lightbox-label');
const heading = (page: Page, name: string): Locator => page.getByRole('heading', { name, exact: true });

/** Waits until the slide text has been read for the search. */
async function textRead(page: Page): Promise<void> {
  await expect(page.getByTestId('search-status')).toHaveText('');
}

test.describe('grid', () => {
  test('shows headings by outline depth and titled tiles', async ({ page }) => {
    await openDeck(page);
    await expect(page).toHaveTitle('Fixture Deck');
    expect(await page.evaluate(() => (window as unknown as { __ready: unknown }).__ready))
      .toEqual({ title: 'Fixture Deck', frames: 54, pages: 90 });
    await expect(page.locator('h1', { hasText: '0. Organization' })).toBeVisible();
    await expect(page.locator('h2', { hasText: '1. Organization part 1' })).toBeVisible();
    await expect(tile(page, '0:02').locator('.label')).toHaveText('0:02');
    await expect(tile(page, '0:02').locator('.title')).toHaveText('Definition of Soundings 0.1.1');
    // The leading group has no heading: the first row holds tiles.
    await expect(tile(page, '2').locator('.title')).toHaveText('Index of Chapters');
  });

  test('renders only tiles near the viewport', async ({ page }) => {
    await openDeck(page);
    await expect(tile(page, '3:13')).toHaveCount(0);
    expect(await page.locator('canvas.preview').count()).toBeLessThan(40);
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect(tile(page, '3:13')).toBeVisible();
    await expect(tile(page, '0:02')).toHaveCount(0);
  });

  test('collapses overlay steps and unfolds them', async ({ page }) => {
    await openDeck(page);
    await expect(tile(page, '0:03')).toHaveCount(1);
    await expect(tile(page, '0:03').getByTestId('steps-badge')).toHaveText('3');
    await expect(tile(page, '0:03')).toHaveAttribute('data-step', '2');

    await tile(page, '0:03').getByTestId('steps-badge').click();
    await expect(tile(page, '0:03')).toHaveCount(3);
    await expect(tile(page, '0:05')).toHaveCount(1);
    await tile(page, '0:03').first().getByTestId('steps-badge').click();
    await expect(tile(page, '0:03')).toHaveCount(1);

    await page.getByTestId('overlays-toggle').click();
    await expect(tile(page, '0:03')).toHaveCount(3);
    await expect(tile(page, '0:05')).toHaveCount(2);
  });

  test('opens a slide from the keyboard', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toHaveAttribute('open', '');
    await expect(lightboxLabel(page)).toHaveText('0:02');
  });

  test('follows the system colour scheme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openDeck(page);
    const dark = await page.locator('.bar').evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.emulateMedia({ colorScheme: 'light' });
    const light = await page.locator('.bar').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(dark).not.toBe(light);
    expect(light).toBe('rgb(255, 255, 255)');
  });
});

test.describe('zoom', () => {
  /** Tile width, and how far it is from a width at which whole columns fill the row. */
  const rowFit = async (page: Page) => page.locator('.scroller').evaluate((scroller) => {
    const width = scroller.querySelector('.tile')!.getBoundingClientRect().width;
    const gap = 12;
    const columns = (scroller.clientWidth - 32 + gap) / (width + gap);
    return { width, columns, off: Math.abs(columns - Math.round(columns)) };
  });

  test('buttons step to widths that fill the row, and the level is remembered', async ({ page }) => {
    await openDeck(page);
    // Without an earlier visit the grid starts with whole columns filling the row.
    const first = await rowFit(page);
    expect(first.off).toBeLessThan(0.005);
    expect(Math.round(first.columns)).toBe(5);
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { setZoom(w: number): void }).setZoom(220));
    const before = await rowFit(page);
    expect(before.width).toBeCloseTo(220, 0);
    expect(before.off).toBeGreaterThan(0.05); // free width: space left over in the row

    await page.getByTestId('zoom-in').click();
    const fitted = await rowFit(page);
    expect(fitted.width).toBeGreaterThan(before.width);
    expect(fitted.off).toBeLessThan(0.005);
    expect(Math.round(fitted.columns)).toBe(Math.floor(before.columns));

    await page.getByTestId('zoom-in').click();
    const larger = await rowFit(page);
    expect(larger.off).toBeLessThan(0.005);
    expect(Math.round(larger.columns)).toBe(Math.round(fitted.columns) - 1);

    await page.getByTestId('zoom-out').click();
    expect((await rowFit(page)).width).toBeCloseTo(fitted.width, 0);

    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    expect((await rowFit(page)).width).toBeCloseTo(fitted.width, 0);
  });

  test('keeps the slide under the pointer', async ({ page }) => {
    await openDeck(page);
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 1500; });
    await expect(page.locator('.tile').first()).toBeVisible();
    // A tile well inside the viewport (rows above and below it are rendered too).
    const label = await page.locator('.scroller').evaluate((scroller) => {
      const top = scroller.getBoundingClientRect().top;
      const inside = [...scroller.querySelectorAll('.tile')].find((t) => t.getBoundingClientRect().top - top > 200);
      return inside!.getAttribute('data-label');
    });
    const target = tile(page, label!);
    const box = (await target.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 20, y);
    await page.keyboard.down('Control');
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -60);
    await page.keyboard.up('Control');
    await expect.poll(async () => {
      const now = await tile(page, label!).first().boundingBox();
      return now !== null && now.width > box.width + 5 && now.y <= y && now.y + now.height >= y;
    }).toBe(true);
  });

  test('zooms with the plus and minus keys and the slider', async ({ page }) => {
    await openDeck(page);
    const width = async () => (await tile(page, '0:02').boundingBox())!.width;
    const start = await width();
    await page.locator('.scroller').focus();
    await page.keyboard.press('+');
    await expect.poll(width).toBeGreaterThan(start);
    await page.keyboard.press('-');
    await page.keyboard.press('-');
    await expect.poll(width).toBeLessThan(start);
    await page.getByTestId('zoom-slider').fill('1');
    await expect.poll(async () => Math.round((await rowFit(page)).columns)).toBe(1);
  });
});

test.describe('lightbox', () => {
  test('shows path and label, steps through overlays, closes on the last frame', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:03').getByTestId('steps-badge').click();
    await tile(page, '0:03').first().locator('.thumb').click();
    await expect(dialog(page)).toHaveAttribute('open', '');
    await expect(lightboxLabel(page)).toHaveText('0:03');
    await expect(page.getByTestId('lightbox-path'))
      .toHaveText('0. Organization › 1. Organization part 1 › Anchorage Models 0.1.2');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('1 / 3');
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    expect(new URL(page.url()).hash).toBe('#p=0:03');

    await page.keyboard.press('ArrowRight');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('2 / 3');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('3 / 3');
    await page.keyboard.press('ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('0:04');
    // The address follows the slide shown, without new history entries.
    expect(new URL(page.url()).hash).toBe('#p=0:04');
    expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(2);
    await page.keyboard.press('ArrowLeft');
    await expect(lightboxLabel(page)).toHaveText('0:03');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('3 / 3');

    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown');
    await expect(lightboxLabel(page)).toHaveText('0:09');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await expect(tile(page, '0:09')).toBeInViewport();
    await expect(tile(page, '0:09').locator('.thumb')).toBeFocused();
  });

  test('closes on a click outside the slide', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').click();
    await expect(dialog(page)).toHaveAttribute('open', '');
    await page.locator('sectile-lightbox .stage').click({ position: { x: 3, y: 3 } });
    await expect(dialog(page)).not.toHaveAttribute('open', '');
  });

  test('keeps focus inside', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').click();
    await expect(dialog(page)).toHaveAttribute('open', '');
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      const where = await page.evaluate(() => {
        const viewer = document.querySelector('sectile-viewer')!.shadowRoot!;
        const inGrid = viewer.activeElement && viewer.activeElement.tagName !== 'SECTILE-LIGHTBOX';
        return inGrid ? 'grid' : 'lightbox-or-browser';
      });
      expect(where).toBe('lightbox-or-browser');
    }
  });

  test('makes PDF links work', async ({ page, context }) => {
    await context.route('https://example.org/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Example</title>' }));
    await openDeck(page);
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 1500; });
    await tile(page, '1:02').locator('.thumb').click();
    const links = page.locator('sectile-lightbox .pdf-link');
    await expect(links).toHaveCount(2);

    const web = links.nth(1);
    await expect(web).toHaveAttribute('href', 'https://example.org/');
    await expect(web).toHaveAttribute('target', '_blank');
    const [popup] = await Promise.all([context.waitForEvent('page'), web.click()]);
    await popup.waitForLoadState();
    expect(popup.url()).toBe('https://example.org/');
    await expect(dialog(page)).toHaveAttribute('open', '');

    await links.nth(0).click();
    await expect(lightboxLabel(page)).toHaveText('3:01');
  });

  test('lets the host cancel the selection', async ({ page }) => {
    await openDeck(page);
    await page.evaluate(() => {
      document.querySelector('sectile-viewer')!.addEventListener('select', (event) => {
        event.preventDefault();
        (window as unknown as Record<string, unknown>).__selected = (event as CustomEvent).detail;
      });
    });
    await tile(page, '0:03').locator('.thumb').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __selected?: unknown }).__selected))
      .toEqual({ frameIndex: 4, step: 2, pageIndex: 6, pageLabel: '0:03', title: 'Anchorage Models 0.1.2' });
    await expect(dialog(page)).not.toHaveAttribute('open', '');
  });
});

test.describe('navigation', () => {
  test('table of contents jumps and the bar shows the current section', async ({ page }) => {
    await openDeck(page);
    await expect(page.getByTestId('crumbs')).toHaveText('Fixture Deck');
    await page.getByTestId('toc-toggle').click();
    const toc = page.getByTestId('toc');
    await toc.getByRole('button', { name: '2. Introduction part 2', exact: true }).click();
    await expect(page.getByTestId('crumbs').locator('.crumb')).toHaveText(['1. Introduction', '2. Introduction part 2']);
    await expect(toc.locator('[aria-current]')).toHaveText('2. Introduction part 2');
    const top = await heading(page, '2. Introduction part 2').evaluate((el) =>
      el.getBoundingClientRect().top - el.closest('.scroller')!.getBoundingClientRect().top);
    expect(top).toBeLessThan(20);

    await toc.getByRole('button', { name: '3. Cartography', exact: true }).click();
    await expect(page.getByTestId('crumbs').locator('.crumb')).toHaveText(['3. Cartography']);
    await page.getByTestId('toc-toggle').click();
    await expect(toc).toHaveCount(0);
  });

  test('opens a deep link and marks the slide', async ({ page }) => {
    await openDeck(page, './#p=2:05');
    await expect(tile(page, '2:05')).toBeInViewport();
    await expect(tile(page, '2:05')).toHaveClass(/marked/);
    // Changing the fragment moves on.
    await page.evaluate(() => { window.location.hash = '#p=3:10'; });
    await expect(tile(page, '3:10')).toBeInViewport();
    await expect(tile(page, '3:10')).toHaveClass(/marked/);
  });

  test('says when a linked slide does not exist', async ({ page }) => {
    await openDeck(page, './#p=99:99');
    await expect(page.getByTestId('note')).toHaveText('Slide 99:99 was not found.');
    await expect(tile(page, '1')).toBeInViewport();
  });

  test('copies a link to a slide', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard can only be read back in Chromium');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openDeck(page, './?file=deck.pdf');
    await tile(page, '0:04').hover();
    await tile(page, '0:04').locator('.copy').click();
    await expect(page.getByTestId('note')).toHaveText('Link to slide 0:04 copied.');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(/\/\?file=deck\.pdf#p=0:04$/);
  });

  test('goes to a slide on request of the host', async ({ page }) => {
    await openDeck(page);
    const result = await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer') as HTMLElement & { goTo(label: string): boolean };
      return [viewer.goTo('3:05'), viewer.goTo('nope')];
    });
    expect(result).toEqual([true, false]);
    await expect(tile(page, '3:05')).toBeInViewport();
  });

  test('collapses and expands sections', async ({ page }) => {
    await openDeck(page);
    await expect(tile(page, '0:02')).toBeVisible();
    await heading(page, '1. Organization part 1').getByRole('button').click();
    await expect(tile(page, '0:02')).toHaveCount(0);
    await expect(heading(page, '2. Organization part 2')).toBeVisible();
    await heading(page, '1. Organization part 1').getByRole('button').click();
    await expect(tile(page, '0:02')).toBeVisible();

    await page.getByTestId('collapse-all').click();
    await expect(page.locator('h1')).toHaveCount(4);
    await expect(page.locator('h2')).toHaveCount(0);
    await expect(page.locator('.tile')).toHaveCount(2); // the leading group has no heading to fold
    await page.getByTestId('collapse-all').click();
    await expect(page.locator('h2').first()).toBeVisible();
  });
});

test.describe('search', () => {
  test('filters to matching slides, tolerating a typo', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('search').fill('kerberso');
    await expect(page.locator('.tile')).toHaveCount(1);
    await expect(tile(page, '2:03')).toBeVisible();
    await expect(page.getByRole('heading')).toHaveText(['2. Tidal Modelling', '1. Tidal Modelling part 1']);
    await expect(page.getByTestId('search-status')).toHaveText('1 of 54');
    const filters = await page.evaluate(() => (window as unknown as { __filters: { count: number }[] }).__filters);
    expect(filters[filters.length - 1]).toEqual({ query: 'kerberso', count: 1, total: 54 });

    await page.getByTestId('search').fill('');
    await expect(tile(page, '0:02')).toBeVisible();
    await expect(page.locator('h1').first()).toHaveText('0. Organization');
  });

  test('keeps a whole section when its heading matches', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search').fill('tidal modelling');
    await expect(page.getByTestId('search-status')).toContainText('13 of 54');
    await expect(page.locator('h1')).toHaveText(['2. Tidal Modelling']);
    await expect(tile(page, '2:01')).toBeVisible();
  });

  test('says when nothing matches', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search').fill('zzzzqqqq');
    await expect(page.getByTestId('empty')).toContainText('No slide matches');
    await expect(page.locator('.tile')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(tile(page, '0:02')).toBeVisible();
  });

  test('steps through the filtered slides only', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('search').fill('signatures');
    await expect(page.getByTestId('search-status')).toContainText('of 54');
    const labels = await page.locator('.tile').evaluateAll((tiles) => tiles.map((t) => t.getAttribute('data-label')));
    expect(labels.length).toBeGreaterThan(1);
    await page.locator('.tile .thumb').first().click();
    await page.keyboard.press('ArrowDown');
    await expect(lightboxLabel(page)).toHaveText(labels[1]!);
  });
});

test.describe('robustness', () => {
  test('finds matches inside collapsed sections', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('collapse-all').click();
    await expect(page.locator('h2')).toHaveCount(0);
    await page.getByTestId('search').fill('keelboat');
    await expect(tile(page, '2:03')).toBeVisible();
    await expect(page.locator('.tile')).toHaveCount(1);
  });

  test('announces every change of the search result', async ({ page }) => {
    await openDeck(page);
    const queries = ['signatures', 'exchange', 'zzzzqqqq', ''];
    for (const query of queries) {
      await page.getByTestId('search').fill(query);
      await expect.poll(async () => {
        const filters = await page.evaluate(() => (window as unknown as { __filters?: { query: string }[] }).__filters ?? []);
        return filters[filters.length - 1]?.query;
      }).toBe(query);
    }
    const filters = await page.evaluate(() => (window as unknown as { __filters: { query: string; count: number; total: number }[] }).__filters);
    expect(filters.map((f) => f.query)).toEqual(queries);
    expect(filters[2]).toEqual({ query: 'zzzzqqqq', count: 0, total: 54 });
    expect(filters[3]).toEqual({ query: '', count: 54, total: 54 });
  });

  test('works again after the element was removed and added back', async ({ page }) => {
    await openDeck(page);
    await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer')!;
      viewer.remove();
      document.body.append(viewer);
    });
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await tile(page, '0:02').locator('.thumb').click();
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    await page.keyboard.press('Escape');
    // Resizing is tracked again.
    await page.setViewportSize({ width: 700, height: 800 });
    await expect.poll(async () => (await page.locator('.row.tiles').nth(2).locator('.tile').count())).toBeLessThanOrEqual(3);
  });

  test('shows another PDF after the source changes, also in the lightbox', async ({ page }) => {
    await openDeck(page, './?file=small.pdf');
    await page.locator('.tile .thumb').first().click();
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    const before = await page.locator('sectile-lightbox canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
    await page.keyboard.press('Escape');
    await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as { src: string }).src = 'plain.pdf'; });
    await expect(page.locator('.tile .label')).toHaveText(['1', '2', '3', '4', '5']);
    await page.locator('.tile .thumb').first().click();
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    const after = await page.locator('sectile-lightbox canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
    expect(after).not.toBe(before);
    // plain.pdf is portrait: the slide box follows the page, not the first deck.
    const box = (await page.locator('sectile-lightbox .slide').boundingBox())!;
    expect(box.height).toBeGreaterThan(box.width);
  });

  test('renders previews sharp at a remembered zoom level', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('sectile.zoom', '600'));
    await openDeck(page);
    const first = page.locator('canvas.preview[data-ready]').first();
    const css = (await first.boundingBox())!.width;
    expect(css).toBeCloseTo(600, 0);
    await expect.poll(() => first.evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThanOrEqual(css * 0.9);
  });

  test('says in the lightbox that a link was copied', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard permission can only be granted in Chromium');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openDeck(page);
    await tile(page, '0:04').locator('.thumb').click();
    await page.getByRole('button', { name: 'Copy link to this slide' }).click();
    await expect(page.getByTestId('lightbox-note')).toHaveText('Link to slide 0:04 copied.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/#p=0:04$/);
  });

  test('keeps arrow keys working on the last slide', async ({ page }) => {
    await openDeck(page, './?file=small.pdf');
    await page.locator('.tile .thumb').last().click();
    await page.locator('sectile-lightbox .nav.next').click({ force: true });
    await expect(page.locator('sectile-lightbox .nav.next')).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(lightboxLabel(page)).toHaveText('d');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
  });

  test('zoom keys work right after the page has loaded', async ({ page }) => {
    await openDeck(page);
    const width = async () => (await tile(page, '0:02').boundingBox())!.width;
    const start = await width();
    await page.keyboard.press('+');
    await expect.poll(width).toBeGreaterThan(start);
  });
});

test.describe('standalone page', () => {
  test('shows another file from the same folder', async ({ page }) => {
    await openDeck(page, './?file=sheet.pdf');
    await expect(page).toHaveTitle('Exercise Sheets');
    await expect(page.locator('h1').first()).toHaveText('1. Part 1');
    await expect(page.locator('h2').first()).toHaveText('1.1: Problem 1');
    await expect(page.getByTestId('download')).toHaveAttribute('href', 'sheet.pdf');
  });

  test('shows a PDF without outline, labels and title', async ({ page }) => {
    await openDeck(page, './?file=plain.pdf');
    await expect(page).toHaveTitle('plain.pdf');
    await expect(page.getByRole('heading')).toHaveCount(0);
    await expect(page.locator('.tile .label')).toHaveText(['1', '2', '3', '4', '5']);
    await expect(page.getByTestId('toc-toggle')).toHaveCount(0);
  });

  for (const bad of ['https://example.org/x.pdf', '../secret.pdf', '//example.org/x.pdf', 'notes.txt']) {
    test(`refuses the file name ${bad}`, async ({ page }) => {
      const outside: string[] = [];
      page.on('request', (request) => {
        if (!request.url().startsWith('http://127.0.0.1')) outside.push(request.url());
      });
      await page.goto(`./?file=${encodeURIComponent(bad)}`);
      await expect(page.getByRole('alert')).toContainText('not allowed');
      await expect(page.locator('sectile-viewer')).toHaveCount(0);
      expect(outside).toEqual([]);
    });
  }

  test('downloads the PDF that is shown', async ({ page }) => {
    await openDeck(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
    expect(download.suggestedFilename()).toBe('deck.pdf');
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true });

  test('shows the grid and opens a slide on tap', async ({ page }) => {
    await openDeck(page);
    await expect(page.locator('h1').first()).toBeVisible();
    // Two columns fill the narrow row on a first visit.
    const first = (await tile(page, '1').boundingBox())!;
    const second = (await tile(page, '2').boundingBox())!;
    expect(second.y).toBe(first.y);
    expect(second.x + second.width).toBeGreaterThan(390 - 10);
    await tile(page, '0:02').locator('.thumb').tap();
    await expect(dialog(page)).toHaveAttribute('open', '');
    await page.getByTestId('lightbox-close').tap();
    await expect(dialog(page)).not.toHaveAttribute('open', '');
  });
});

test.describe('keyboard only', () => {
  /** Presses Tab until the focused element matches, and fails after too many presses. */
  async function tabTo(
    page: Page, matches: (el: { tag: string; cls: string; label: string }) => boolean, key = 'Tab',
  ): Promise<void> {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press(key);
      const focused = await page.evaluate(() => {
        let el: Element | null = document.activeElement;
        while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
        return { tag: el?.tagName ?? '', cls: el?.className?.toString() ?? '', label: el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? '' };
      });
      if (matches(focused)) return;
    }
    throw new Error('focus never reached the wanted element');
  }

  test('reaches toolbar, table of contents, headings, tiles and the lightbox', async ({ page }) => {
    await openDeck(page);

    // Focus starts in the grid; the toolbar lies before it.
    await tabTo(page, (el) => el.label === 'Table of contents', 'Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('toc')).toBeVisible();
    // Opening the table of contents moves focus into it.
    await expect(page.getByTestId('toc').locator('.toc-entry').first()).toBeFocused();
    await tabTo(page, (el) => el.cls.includes('toc-entry') && el.label === '1. Introduction');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('crumbs').locator('.crumb')).toHaveText(['1. Introduction']);

    await tabTo(page, (el) => el.cls.includes('heading-button'));
    const name = await page.evaluate(() => {
      const root = document.querySelector('sectile-viewer')!.shadowRoot!;
      return root.activeElement!.textContent!.trim();
    });
    await page.keyboard.press('Space');
    await expect(heading(page, name).getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Space');
    await expect(heading(page, name).getByRole('button')).toHaveAttribute('aria-expanded', 'true');

    await tabTo(page, (el) => el.cls === 'thumb');
    await tabTo(page, (el) => el.cls === 'badge');
    await page.keyboard.press('Enter');
    await expect(page.locator('.badge[aria-expanded="true"]').first()).toBeVisible();

    await tabTo(page, (el) => el.cls === 'thumb');
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toHaveAttribute('open', '');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    const back = await page.evaluate(() => {
      const root = document.querySelector('sectile-viewer')!.shadowRoot!;
      return root.activeElement?.className;
    });
    expect(back).toBe('thumb');
  });

  test('focuses the search box with the slash key', async ({ page }) => {
    await openDeck(page);
    await page.locator('.scroller').focus();
    await page.keyboard.press('/');
    await expect(page.getByTestId('search')).toBeFocused();
  });
});

test.describe('embedded in a host page', () => {
  test('two elements work side by side and host styles stay out', async ({ page }) => {
    await page.goto('./embed.html');
    const a = page.locator('#a');
    const b = page.locator('#b');
    await expect(a.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(b.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page).toHaveTitle('Host page');

    // Settings per element.
    await expect(a.locator('.tile[data-label="c"] .title')).toHaveText('Frame c');
    await expect(a.getByTestId('download')).toHaveCount(0);
    await expect(b.getByTestId('download')).toHaveCount(1);
    expect((await b.locator('.tile').first().boundingBox())!.width).toBeCloseTo(150, 0);
    // No deep links unless asked for: no copy-link buttons, the address stays as it is.
    await expect(a.locator('.copy')).toHaveCount(0);

    // Host styles do not reach inside; custom properties do.
    const heading = a.locator('h1').first();
    expect(await heading.evaluate((el) => getComputedStyle(el).color)).not.toBe('rgb(220, 20, 60)');
    const badge = a.getByTestId('steps-badge').first();
    expect(await badge.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(0, 128, 0)');
    expect(await badge.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('0px');

    await a.locator('.tile .thumb').first().click();
    await expect(a.locator('sectile-lightbox dialog')).toHaveAttribute('open', '');
    await expect(b.locator('sectile-lightbox dialog')).not.toHaveAttribute('open', '');
    expect(new URL(page.url()).hash).toBe('');
  });
});

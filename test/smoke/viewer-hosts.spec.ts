import { expect, test } from '@playwright/test';
import { openDeck, tile, dialog, lightboxLabel, textRead } from './viewer-helpers.js';

test.describe('robustness', () => {
  test('finds matches inside collapsed sections', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('collapse-all').click(); // the piles
    await page.getByTestId('collapse-all').click(); // everything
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
    expect(filters[2]).toEqual({ query: 'zzzzqqqq', count: 0, total: 54, unmatched: 'hide' });
    expect(filters[3]).toEqual({ query: '', count: 54, total: 54, unmatched: 'hide' });
  });

  test('works again after the element was removed and added back', async ({ page }) => {
    await openDeck(page);
    await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer')!;
      viewer.remove();
      document.body.append(viewer);
    });
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await tile(page, '0:02').locator('.thumb').dblclick();
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    await page.keyboard.press('Escape');
    // Resizing is tracked again.
    await page.setViewportSize({ width: 700, height: 800 });
    await expect.poll(async () => (await page.locator('.row.tiles').nth(2).locator('.tile').count())).toBeLessThanOrEqual(3);
  });

  test('shows another PDF after the source changes, also in the lightbox', async ({ page }) => {
    await openDeck(page, './?file=small.pdf');
    await page.locator('.tile .thumb').first().dblclick();
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    const before = await page.locator('sectile-lightbox canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
    await page.keyboard.press('Escape');
    await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as { src: string }).src = 'plain.pdf'; });
    await expect(page.locator('.tile .label')).toHaveText(['1', '2', '3', '4', '5']);
    await page.locator('.tile .thumb').first().dblclick();
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    const after = await page.locator('sectile-lightbox canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
    expect(after).not.toBe(before);
    // plain.pdf is portrait: the slide box follows the page, not the first deck.
    const box = (await page.locator('sectile-lightbox .slide').boundingBox())!;
    expect(box.height).toBeGreaterThan(box.width);
  });

  test('makes the previews of the slides out of view ahead, once the page is idle', async ({ page }) => {
    await openDeck(page);
    const held = () => page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { previews: { held: number } }).previews.held);
    const shown = await page.locator('.tile').count();
    // Not all at once: first what is in view. Then, after the text is read, all others, one by one.
    await expect.poll(held, { timeout: 30000 }).toBe(54);
    expect(shown).toBeLessThan(54);
    // A jump to the far end finds the previews there: painted in the very next frame.
    const ready = await page.evaluate(async () => {
      const root = document.querySelector('sectile-viewer')!.shadowRoot!;
      const scroller = root.querySelector('.scroller')!;
      scroller.scrollTop = scroller.scrollHeight;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await (document.querySelector('sectile-viewer') as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const all = [...root.querySelectorAll<HTMLCanvasElement>('canvas.preview')];
      return { all: all.length, ready: all.filter((canvas) => canvas.dataset.ready).length };
    });
    expect(ready.all).toBeGreaterThan(0);
    expect(ready.ready).toBe(ready.all);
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
    await tile(page, '0:04').locator('.thumb').dblclick();
    await page.getByRole('button', { name: 'Copy link to this slide' }).click();
    await expect(page.getByTestId('lightbox-note')).toHaveText('Link to slide 0:04 copied.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/#p=0:04$/);
  });

  test('keeps arrow keys working on the last slide', async ({ page }) => {
    await openDeck(page, './?file=small.pdf');
    await page.locator('.tile .thumb').last().dblclick();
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
    // The problems share their pages: no headings over nothing, but named on the page's card
    // and listed in the contents, which lead to the page.
    await expect(page.locator('h2')).toHaveCount(0);
    await expect(page.locator('.tile[data-label="1"] .title')).toHaveText(/^1\.1: Problem 1 · 1\.2: /);
    await page.getByTestId('toc-toggle').click();
    const part = page.getByTestId('toc-part').filter({ hasText: '2.1: Problem 4' });
    await expect(part.locator('.part-page')).toHaveText('2');
    await part.click();
    await expect(page.locator('.tile[data-label="2"]')).toHaveClass(/marked/);
    await expect(page.getByTestId('download')).toHaveAttribute('href', 'sheet.pdf');
  });

  test('shows a PDF without outline, labels and title', async ({ page }) => {
    await openDeck(page, './?file=plain.pdf');
    await expect(page).toHaveTitle('plain.pdf');
    await expect(page.getByRole('heading')).toHaveCount(0);
    await expect(page.locator('.tile .label')).toHaveText(['1', '2', '3', '4', '5']);
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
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

  test('names and downloads a PDF by the file name the host gives', async ({ page }) => {
    const about = async () => {
      await page.getByTestId('info-toggle').click();
      return page.getByTestId('info-name');
    };
    await openDeck(page, './kept.html?file=plain.pdf');
    await expect(await about()).toHaveText('plain.pdf');
    await openDeck(page, './kept.html?file=plain.pdf');
    await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as { fileName: string }).fileName = 'notes.pdf'; });
    await expect(await about()).toHaveText('notes.pdf');
    // Beside the open panel the button would only close it.
    await page.keyboard.press('Escape');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
    expect(download.suggestedFilename()).toBe('notes.pdf');
  });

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
    // Up to the padding of the grid, beside the room kept for a scroll bar. Tiles and the gap
    // are whole pixels, so the row may end up to a pixel per tile and per gap short.
    const edge = await page.locator('.scroller').evaluate((el) => el.getBoundingClientRect().left + el.clientWidth - 12);
    const space = edge - (second.x + second.width);
    expect(space).toBeGreaterThan(-0.5);
    expect(space).toBeLessThan(3);
    await tile(page, '0:02').locator('.thumb').tap();
    await expect(dialog(page)).toHaveAttribute('open', '');
    await page.getByTestId('lightbox-close').tap();
    await expect(dialog(page)).not.toHaveAttribute('open', '');
  });

  test('shows no copy link on tiles, and a tap on the corner opens the slide (scenario: Touch screen)', async ({ page }) => {
    await openDeck(page);
    expect(await page.evaluate(() => matchMedia('(any-hover: hover)').matches)).toBe(false);
    const copies = page.locator('.tile .copy');
    expect(await copies.count()).toBeGreaterThan(0);
    for (const opacity of await copies.evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity))) {
      expect(opacity).toBe('0');
    }
    // The hidden button lies on the top right corner of the slide; the tap goes through it to the tile.
    const corner = (await tile(page, '0:02').locator('.copy').boundingBox())!;
    await page.touchscreen.tap(corner.x + corner.width / 2, corner.y + corner.height / 2);
    await expect(dialog(page)).toHaveAttribute('open', '');
    await expect(lightboxLabel(page)).toContainText('0:02');
    await expect(page.getByRole('button', { name: 'Copy link to this slide' })).toBeVisible();
    await expect(page.getByTestId('note')).not.toHaveText(/copied/);
  });

  test('turns the enlarged page with buttons that are seen and large enough to touch (scenario: Previous and Next on touch)', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').tap();
    await expect(lightboxLabel(page)).toContainText('0:02');
    const next = page.locator('sectile-lightbox .nav.next');
    const previous = page.locator('sectile-lightbox .nav.prev');
    for (const button of [next, previous]) {
      await expect(button).toBeVisible();
      expect(await button.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
      const box = (await button.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      // In the lower corners, below a page in landscape on a screen held upright.
      const slide = (await page.locator('sectile-lightbox .slide').boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(slide.y + slide.height);
    }
    await next.tap();
    await expect(lightboxLabel(page)).not.toContainText('0:02');
    await previous.tap();
    await expect(lightboxLabel(page)).toContainText('0:02');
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
    expect(await badge.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(0, 128, 0)');
    expect(await badge.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('0px');

    // A link of the host at the start of the toolbar: left of the contents button, as high as
    // the tools, and the toolbar as high as without it.
    const bar = a.locator('.bar');
    const height = (await bar.boundingBox())!.height;
    await a.evaluate((viewer) => {
      const link = document.createElement('a');
      link.slot = 'toolbar-start';
      link.href = '#home';
      link.id = 'home';
      link.textContent = 'H';
      viewer.append(link);
    });
    const home = (await page.locator('#home').boundingBox())!;
    const contents = (await a.getByTestId('toc-toggle').boundingBox())!;
    expect(home.x + home.width).toBeLessThanOrEqual(contents.x);
    expect(Math.round(home.height)).toBe(Math.round(contents.height));
    expect(Math.abs(home.y - contents.y)).toBeLessThanOrEqual(1);
    expect((await bar.boundingBox())!.height).toBe(height);
    expect(await page.locator('#home').evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe('none');

    await a.locator('.tile .thumb').first().dblclick();
    await expect(a.locator('sectile-lightbox dialog')).toHaveAttribute('open', '');
    await expect(b.locator('sectile-lightbox dialog')).not.toHaveAttribute('open', '');
    expect(new URL(page.url()).hash).toBe('');
  });
});

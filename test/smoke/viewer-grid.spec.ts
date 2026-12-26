import { expect, test, type Page } from '@playwright/test';
import { openDeck, tile, dialog, lightboxLabel, heading } from './viewer-helpers.js';

test.describe('grid', () => {
  test('a card pointed at stays in place and casts a deeper shadow (scenario: Card pointed at)', async ({ page }) => {
    await openDeck(page);
    const card = tile(page, '0:02');
    await page.mouse.move(2, 2);
    const shadow = () => card.evaluate((el) => getComputedStyle(el).boxShadow);
    const [before, resting] = [(await card.boundingBox())!, await shadow()];
    await card.locator('.thumb').hover();
    await expect.poll(shadow).not.toBe(resting);
    expect(await card.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
    const after = (await card.boundingBox())!;
    expect(Math.abs(after.y - before.y) + Math.abs(after.x - before.x)).toBeLessThan(0.1);
  });

  test('shows headings by outline depth and titled tiles', async ({ page }) => {
    await openDeck(page);
    // The grid starts at its very top, also after the headings have arrived.
    expect(await page.locator('.scroller').evaluate((el) => el.scrollTop)).toBe(0);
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

  test('draws slides as cards with a border line and square corners', async ({ page }) => {
    await openDeck(page);
    const card = await tile(page, '0:02').evaluate((el) => {
      const style = getComputedStyle(el);
      return { shadow: style.boxShadow, radius: style.borderTopLeftRadius };
    });
    expect(card.radius).toBe('0px');
    // A 1 px line around the card (drawn as a ring) and a soft shadow below it.
    expect(card.shadow).toMatch(/0px 0px 0px 1px/);
    expect(card.shadow).toMatch(/0px 1px 2px 0px/);
  });

  for (const scale of [1, 1.5, 2, 3]) {
    test.describe(`at ${scale} device pixels per pixel`, () => {
      test.use({ deviceScaleFactor: scale });

      test('shows previews pixel for pixel, also after zooming', async ({ page }) => {
        await openDeck(page);
        /** Bitmap size against the size it is shown at, in device pixels, for the visible previews. */
        const mismatch = () => page.evaluate(() => {
          const root = document.querySelector('sectile-viewer')!.shadowRoot!;
          const view = root.querySelector('.scroller')!.getBoundingClientRect();
          const worst = { width: 0, height: 0, x: 0, count: 0 };
          for (const canvas of root.querySelectorAll<HTMLCanvasElement>('canvas.preview[data-ready]')) {
            const box = canvas.getBoundingClientRect();
            if (box.bottom < view.top || box.top > view.bottom) continue;
            worst.count++;
            worst.width = Math.max(worst.width, Math.abs(canvas.width - box.width * devicePixelRatio));
            worst.height = Math.max(worst.height, Math.abs(canvas.height - box.height * devicePixelRatio));
            const x = box.left * devicePixelRatio;
            worst.x = Math.max(worst.x, Math.abs(x - Math.round(x)));
          }
          return worst;
        });
        const settled = async () => {
          await expect.poll(async () => {
            const m = await mismatch();
            // Browsers lay out in 1/64 px, so a tenth of a device pixel is as exact as it gets.
            return m.count > 0 && m.width < 0.1 && m.height < 0.1 && m.x < 0.1;
          }, { timeout: 10000 }).toBe(true);
        };
        await settled();

        const zoom = (factor: number) => page.evaluate((f) => {
          const viewer = document.querySelector('sectile-viewer') as unknown as { shadowRoot: ShadowRoot; setZoom(w: number): void };
          viewer.setZoom(parseFloat(viewer.shadowRoot.querySelector<HTMLElement>('.tile')!.style.width) * f);
        }, factor);
        await zoom(1.18); // a little in: must not show the old preview stretched
        await settled();
        await zoom(1 / 2.2); // far out: must not show it squeezed
        await settled();
        await zoom(3.7);
        await settled();
      });
    });
  }

  test('makes small previews easier to read unless plain previews are asked for', async ({ page }) => {
    await openDeck(page);
    /** Average brightness of a preview, and how many of its pixels are neither white nor the tint. */
    const brightness = () => tile(page, '0:02').locator('canvas.preview[data-ready]').evaluate((c: HTMLCanvasElement) => {
      const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
      return sum / (data.length / 4) / 3;
    });
    const enhanced = await brightness();
    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('plain-previews', ''));
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect.poll(async () => (await tile(page, '0:02').locator('canvas.preview[data-ready]').count()) === 1).toBe(true);
    const plain = await brightness();
    // Text and tint are darker in the enhanced preview; the plain one is as the PDF renders.
    expect(enhanced).toBeLessThan(plain - 0.5);
    await page.evaluate(() => document.querySelector('sectile-viewer')!.removeAttribute('plain-previews'));
    await expect.poll(brightness).toBeCloseTo(enhanced, 1);
  });

  test('follows the system colour scheme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openDeck(page);
    const dark = await page.locator('.bar').evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.emulateMedia({ colorScheme: 'light' });
    const light = await page.locator('.bar').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(dark).not.toBe(light);
    expect(light).toBe('rgb(251, 251, 252)');
  });
});

test.describe('chapter colours', () => {
  const bandColours = (page: Page) => page.locator('.band').evaluateAll((bands) =>
    bands.map((b) => [b.getAttribute('data-chapter'), getComputedStyle(b).backgroundColor]));
  /** The strong chapter colour: the spine at the left edge of a chapter's stretch. */
  const spines = (page: Page) => page.locator('.band').evaluateAll((bands) =>
    bands.map((b) => [b.getAttribute('data-chapter'), getComputedStyle(b).borderLeftColor]));

  test('gives each chapter its own background, from its heading to the next chapter', async ({ page }) => {
    await openDeck(page);
    const first = page.locator('.band[data-chapter="0"]');
    await expect(first).toBeVisible();
    // The band starts at the chapter heading and spans the full width of the grid.
    const band = (await first.boundingBox())!;
    const heading = (await page.locator('h1', { hasText: '0. Organization' }).boundingBox())!;
    expect(Math.abs(band.y - heading.y)).toBeLessThan(2);
    expect(band.width).toBeCloseTo(await page.locator('.scroller').evaluate((el) => el.clientWidth), 0);
    // Slides before the first chapter have the plain background.
    expect((await tile(page, '1').boundingBox())!.y).toBeLessThan(band.y);

    // The next chapter follows without a gap, in another colour.
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 900; });
    await expect(page.locator('.band[data-chapter="1"]')).toBeVisible();
    const colours = new Map(await bandColours(page) as [string, string][]);
    expect(colours.get('0')).not.toBe(colours.get('1'));
    const a = (await page.locator('.band[data-chapter="0"]').boundingBox())!;
    const b = (await page.locator('.band[data-chapter="1"]').boundingBox())!;
    expect(Math.abs(a.y + a.height - b.y)).toBeLessThan(1);
    const next = (await page.locator('h1', { hasText: '1. Introduction' }).boundingBox())!;
    expect(Math.abs(b.y - next.y)).toBeLessThan(2);
  });

  test('uses the same colours in the table of contents and keeps them under a filter', async ({ page }) => {
    await openDeck(page);
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect(page.locator('.band[data-chapter="3"]')).toBeVisible();
    const grid = new Map(await bandColours(page) as [string, string][]);
    const spine = new Map(await spines(page) as [string, string][]);
    expect(spine.get('3')).not.toBe(grid.get('3'));
    await page.getByTestId('toc-toggle').click();
    // Every entry of a chapter carries the chapter's colour at its left edge.
    const entry = page.getByTestId('toc').getByRole('button', { name: '2. Cartography part 2', exact: true });
    expect(await entry.evaluate((el) => getComputedStyle(el).borderLeftColor)).toBe(spine.get('3'));
    const other = page.getByTestId('toc').getByRole('button', { name: '0. Organization', exact: true });
    expect(await other.evaluate((el) => getComputedStyle(el).borderLeftColor)).not.toBe(spine.get('3'));

    // Filtered down to the last chapter, it keeps its colour.
    await page.getByTestId('search').fill('cartography');
    await expect(page.getByTestId('search-status')).toContainText('13 of 54');
    await expect(page.locator('.band')).toHaveCount(1);
    expect((await bandColours(page))[0]).toEqual(['3', grid.get('3')]);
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

    // Tab comes into the grid at a page; the heading it stands under is one step back from there.
    await tabTo(page, (el) => el.cls === 'thumb');
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('.heading-button:focus')).toHaveCount(1);
    const name = await page.evaluate(() => {
      const root = document.querySelector('sectile-viewer')!.shadowRoot!;
      return root.activeElement!.textContent!.trim();
    });
    await page.keyboard.press('Space');
    await expect(heading(page, name).getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Space');
    await expect(heading(page, name).getByRole('button')).toHaveAttribute('aria-expanded', 'true');

    // On from the heading: back to the page. The arrows go to a slide with steps, Tab to its badge.
    await tabTo(page, (el) => el.cls === 'thumb');
    for (let i = 0; i < 20 && !(await page.evaluate(() => document.querySelector('sectile-viewer')!.shadowRoot!.activeElement?.closest('.tile')?.querySelector('.badge') !== null)); i++) await page.keyboard.press('ArrowRight');
    await tabTo(page, (el) => el.cls === 'badge');
    await page.keyboard.press('Enter');
    await expect(page.locator('.badge[aria-expanded="true"]').first()).toBeVisible();

    await tabTo(page, (el) => el.cls === 'thumb', 'Shift+Tab');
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

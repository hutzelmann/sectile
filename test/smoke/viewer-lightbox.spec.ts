import { expect, test } from '@playwright/test';
import { openDeck, tile, dialog, lightboxLabel, heading } from './viewer-helpers.js';

test.describe('lightbox', () => {
  test('changes to the next and the previous slide at once, sharp', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:05').locator('.thumb').dblclick();
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    await page.waitForTimeout(1200); // the neighbours are made ahead
    // Within the update that the key press starts, no timer or frame later: the new label and a sharp picture, never a rough one.
    const stepped = (key: string) => page.evaluate(async (pressed) => {
      const viewer = document.querySelector('sectile-viewer')!;
      const lightbox = viewer.shadowRoot!.querySelector('sectile-lightbox')!;
      const canvas = lightbox.shadowRoot!.querySelector('canvas')!;
      const before = canvas.toDataURL();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: pressed, bubbles: true, cancelable: true }));
      await viewer.updateComplete;
      await lightbox.updateComplete;
      return {
        label: lightbox.shadowRoot!.querySelector('[data-testid=lightbox-label]')!.textContent,
        sharp: canvas.dataset.sharp, changed: canvas.toDataURL() !== before, wide: canvas.width > 600,
      };
    }, key);
    expect(await stepped('ArrowRight')).toEqual({ label: '0:06', sharp: 'true', changed: true, wide: true });
    await page.waitForTimeout(1200);
    expect(await stepped('ArrowLeft')).toEqual({ label: '0:05', sharp: 'true', changed: true, wide: true });
  });

  test('shows path and label, steps through overlays, closes on the last frame', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:03').getByTestId('steps-badge').click();
    await tile(page, '0:03').first().locator('.thumb').dblclick();
    await expect(dialog(page)).toHaveAttribute('open', '');
    await expect(lightboxLabel(page)).toHaveText('0:03');
    await expect(page.getByTestId('lightbox-path'))
      .toHaveText('0. Organization › 1. Organization part 1 › Anchorage Models 0.1.2');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('step 1 of 3');
    await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
    // The double click selected the slide on its way; the address names both.
    expect(new URL(page.url()).hash).toBe('#p=0:03&sel=0:03');

    await page.keyboard.press('ArrowRight');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('step 2 of 3');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('step 3 of 3');
    await page.keyboard.press('ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('0:04');
    // The address follows the slide shown, without new history entries.
    expect(new URL(page.url()).hash).toBe('#p=0:04&sel=0:03');
    expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(2);
    await page.keyboard.press('ArrowLeft');
    await expect(lightboxLabel(page)).toHaveText('0:03');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('step 3 of 3');

    for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowDown');
    await expect(lightboxLabel(page)).toHaveText('0:09');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await expect(tile(page, '0:09')).toBeInViewport();
    await expect(tile(page, '0:09').locator('.thumb')).toBeFocused();
    // The single selected slide followed to the slide the lightbox was left on.
    expect(new URL(page.url()).hash).toBe('#sel=0:09');
  });

  test('takes the arrow keys also when focus is not in the dialog', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:06').locator('.thumb').dblclick();
    await expect(lightboxLabel(page)).toHaveText('0:06');
    // Some browsers leave focus on the page when a dialog opens; a click beside the controls does too.
    await page.evaluate(() => {
      let active: Element | null = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      (active as HTMLElement | null)?.blur();
    });
    await page.keyboard.press('ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('0:07');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(lightboxLabel(page)).toHaveText('0:05');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('step 2 of 2');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('step 1 of 2');
    await page.keyboard.press('Shift+ArrowDown');
    await expect(lightboxLabel(page)).toHaveText('0:06');
    // The grid behind does not react to the keys (no zoom on "+").
    const width = (await tile(page, '0:06').boundingBox())?.width;
    await page.keyboard.press('+');
    expect((await tile(page, '0:06').boundingBox())?.width).toBe(width);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await expect(tile(page, '0:06').locator('.thumb')).toBeFocused();
  });

  test('closes on a click outside the slide', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').dblclick();
    await expect(dialog(page)).toHaveAttribute('open', '');
    await page.locator('sectile-lightbox .stage').click({ position: { x: 3, y: 3 } });
    await expect(dialog(page)).not.toHaveAttribute('open', '');
  });

  test('keeps focus inside', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').dblclick();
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
    await tile(page, '1:02').locator('.thumb').dblclick();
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

  test('shows a linked frame as in the handout, a linked step as it is (scenarios: Link to a frame with steps, Link to a later step, Link to a frame of one page)', async ({ page }) => {
    await openDeck(page, './?file=links.pdf');
    const steps = page.locator('sectile-lightbox .steps');
    const links = page.locator('sectile-lightbox .pdf-link');
    const from = async () => {
      expect(await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { open(l: string): boolean }).open('1'))).toBe(true);
      await expect(lightboxLabel(page)).toHaveText('1');
      await expect(links).toHaveCount(3);
    };

    await from();
    await links.nth(0).click();
    await expect(lightboxLabel(page)).toHaveText('2');
    await expect(steps).toHaveText('step 3 of 3');

    await from();
    await links.nth(1).click();
    await expect(lightboxLabel(page)).toHaveText('2');
    await expect(steps).toHaveText('step 2 of 3');

    await from();
    await links.nth(2).click();
    await expect(lightboxLabel(page)).toHaveText('3');
    await expect(steps).toHaveCount(0);
  });

  test('lets the host cancel the selection', async ({ page }) => {
    await openDeck(page);
    // The title read from the slide is there once the text is read.
    await expect(page.getByTestId('search-status')).toHaveText('');
    await page.evaluate(() => {
      document.querySelector('sectile-viewer')!.addEventListener('select', (event) => {
        event.preventDefault();
        (window as unknown as Record<string, unknown>).__selected = (event as CustomEvent).detail;
      });
    });
    await tile(page, '0:03').locator('.thumb').dblclick();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __selected?: unknown }).__selected))
      .toEqual({ frameIndex: 4, step: 2, pageIndex: 6, pageLabel: '0:03', title: 'Anchorage Models 0.1.2', readTitle: 'Anchorage Models 0.1.2' });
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

  test('marks only a slide reached by link, and not for ever', async ({ page }) => {
    await openDeck(page);
    // Opening and closing a slide leaves no mark behind, also not after a reload.
    await tile(page, '0:04').locator('.thumb').dblclick();
    await expect(dialog(page)).toHaveAttribute('open', '');
    expect(new URL(page.url()).hash).toContain('p=0:04');
    await page.keyboard.press('Escape');
    expect(new URL(page.url()).hash).not.toContain('p=');
    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page.locator('.tile.marked')).toHaveCount(0);

    // A link to a slide marks it; the mark goes when the reader selects something.
    await page.goto('./#p=0:06');
    await page.reload();
    await expect(tile(page, '0:06')).toHaveClass(/marked/);
    await tile(page, '0:03').locator('.thumb').click();
    await expect(page.locator('.tile.marked')).toHaveCount(0);
    await expect(tile(page, '0:03')).toHaveClass(/selected/);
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

  test('shows copy link on the tile pointed at only (scenario: Pointer on a tile)', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:04').hover();
    await expect(tile(page, '0:04').locator('.copy')).toHaveCSS('opacity', '1');
    await expect(tile(page, '0:02').locator('.copy')).toHaveCSS('opacity', '0');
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

    // The fixture deck holds sections: the button folds their slides into piles first, then everything.
    await page.getByTestId('collapse-all').click();
    await expect(page.getByTestId('collapse-all')).toHaveAttribute('aria-label', 'Collapse all sections');
    await page.getByTestId('collapse-all').click();
    await expect(page.locator('h1')).toHaveCount(4);
    await expect(page.locator('h2')).toHaveCount(0);
    await expect(page.locator('.tile')).toHaveCount(2); // the leading group has no heading to fold
    await page.getByTestId('collapse-all').click();
    await expect(page.locator('h2').first()).toBeVisible();
  });
});

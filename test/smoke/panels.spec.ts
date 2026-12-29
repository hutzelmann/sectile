import { expect, test, type Page } from '@playwright/test';
import { openDeck, tile, dialog } from './viewer-helpers.js';

/** The panels and menus of the viewer: a press beside one, where the focus goes, Escape, and the table of keys. */
const selection = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer')!.selection);

const focused = (page: Page): Promise<string | null> => page.evaluate(() => {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el?.getAttribute('data-testid') ?? el?.tagName.toLowerCase() ?? null;
});

/** The label of the page that has the focus; null where none has it. */
const focusedPage = (page: Page): Promise<string | null> => page.evaluate(() => {
  const active = document.querySelector('sectile-viewer')!.shadowRoot!.activeElement;
  return active?.closest<HTMLElement>('.tile')?.dataset.label ?? null;
});

/** The panels that pop out of the toolbar: the button, the panel and what Tab reaches first in it. */
const POPPED = [
  { button: 'search-options', panel: 'search-panel', first: 'unmatched-hide' },
  { button: 'tags-toggle', panel: 'tag-panel', first: null },
  { button: 'info-toggle', panel: 'info', first: null },
];

test.describe('a press beside an open panel or menu', () => {
  test('closes it and does nothing else, by mouse; the next click selects (scenario: Beside a panel)', async ({ page }) => {
    await openDeck(page, './?file=tags.pdf');
    for (const { button, panel } of POPPED) {
      await page.getByTestId(button).click();
      await expect(page.getByTestId(panel)).toBeVisible();
      await tile(page, '0:06').locator('.thumb').click();
      await expect(page.getByTestId(panel)).toHaveCount(0);
      expect(await selection(page), button).toBe('');
      await expect(dialog(page)).toBeHidden();
    }
    // A double click beside a panel closes it with its first press, and enlarges nothing by it.
    await page.getByTestId('info-toggle').click();
    await tile(page, '0:06').locator('.thumb').click();
    await tile(page, '0:06').locator('.thumb').click();
    expect(await selection(page)).toBe('0:06');
    // Another button of the toolbar opens its own panel with the same press.
    await page.getByTestId('info-toggle').click();
    await page.getByTestId('search-options').click();
    await expect(page.getByTestId('search-panel')).toBeVisible();
  });

  test('closes it and enlarges nothing, by a finger; scrolling beside it stays possible (scenario: By touch)', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await context.newPage();
    await page.goto('./');
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    // A page at the lower right, where no panel and no drawer lies over the pages.
    const at = await page.locator('.thumb').evaluateAll((thumbs) => thumbs.map((thumb) => thumb.getBoundingClientRect())
      .filter((box) => box.bottom < innerHeight - 60 && box.right > 340).map((box) => ({ x: Math.round(box.right - 20), y: Math.round(box.bottom - 20) })).pop()!);
    for (const button of ['info-toggle', 'toc-toggle', 'search-options']) {
      await page.getByTestId(button).tap();
      await expect(page.getByTestId(button)).toHaveAttribute('aria-expanded', 'true');
      await page.touchscreen.tap(at.x, at.y);
      await expect(page.getByTestId(button)).toHaveAttribute('aria-expanded', 'false');
      await expect(dialog(page)).toBeHidden();
      expect(await selection(page), button).toBe('');
    }
    // With nothing open the same tap enlarges.
    await page.touchscreen.tap(at.x, at.y);
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByTestId('info-toggle').tap();
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 300; });
    await expect.poll(() => page.locator('.scroller').evaluate((el) => el.scrollTop)).toBe(300);
    await context.close();
  });

  test('on a control of the toolbar acts at once, and leaves the panel open in a wide viewer (scenario: On the toolbar)', async ({ page }) => {
    await openDeck(page, './?file=tags.pdf');
    const fold = page.getByTestId('collapse-all');
    for (const { button, panel } of POPPED) {
      await page.getByTestId(button).click();
      await expect(page.getByTestId(panel)).toBeVisible();
      const step = (await fold.getAttribute('data-step'))!;
      await fold.click();
      await expect(fold, button).not.toHaveAttribute('data-step', step);
      await expect(page.getByTestId(panel)).toBeVisible();
      await page.getByTestId(button).click();
      await expect(page.getByTestId(panel)).toHaveCount(0);
    }
    // Typing goes on beside a panel, and a button that opens one acts: in a wide viewer the two stand side by side.
    await page.getByTestId('search-options').click();
    await page.getByTestId('search').click();
    await expect(page.getByTestId('search')).toBeFocused();
    await expect(page.getByTestId('search-panel')).toBeVisible();
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info')).toBeVisible();
    await expect(page.getByTestId('search-panel')).toBeVisible();
    // A press into the pages is still spent after one on the toolbar.
    await tile(page, '0:06').locator('.thumb').click();
    await expect(page.getByTestId('info')).toHaveCount(0);
    expect(await selection(page)).toBe('');
  });

  test('holds for a menu that an extension or the page closes itself, known by its button (scenario: A menu of others)', async ({ page }) => {
    await openDeck(page);
    // As a page does it: a control in the toolbar that opens something, and closes it on a press elsewhere.
    await page.evaluate(() => {
      const button = Object.assign(document.createElement('button'), { slot: 'toolbar-start', textContent: 'Where' });
      button.setAttribute('aria-expanded', 'true');
      document.querySelector('sectile-viewer')!.append(button);
      document.addEventListener('pointerdown', (event) => { if (event.target !== button) button.setAttribute('aria-expanded', 'false'); });
    });
    await tile(page, '0:03').locator('.thumb').click();
    await expect(page.getByRole('button', { name: 'Where' })).toHaveAttribute('aria-expanded', 'false');
    expect(await selection(page)).toBe('');
    await tile(page, '0:03').locator('.thumb').click();
    expect(await selection(page)).toBe('0:03');
  });

  test('holds for the backdrop of the dialog (scenario: Beside the dialog)', async ({ page }) => {
    await openDeck(page, './?file=bare-deck.pdf');
    await page.getByTestId('sections-add').click();
    await expect(page.getByTestId('structure')).toBeVisible();
    await page.mouse.click(20, 400);
    await expect(page.getByTestId('structure')).toBeHidden();
    expect(await selection(page)).toBe('');
    await expect(dialog(page)).toBeHidden();
  });
});

test.describe('a panel that covers the pages of a narrow viewer', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true });

  test('closes when another opens, and when it has done its work (scenarios: One at a time, Work done)', async ({ page }) => {
    await openDeck(page, './?file=tags.pdf');
    const toc = page.getByTestId('toc');
    // Every pair replaces each other, the table of contents among them.
    await page.getByTestId('toc-toggle').tap();
    await expect(toc).toBeVisible();
    await page.getByTestId('info-toggle').tap();
    await expect(page.getByTestId('info')).toBeVisible();
    await expect(toc).toHaveCount(0);
    await page.getByTestId('toc-toggle').tap();
    await expect(toc).toBeVisible();
    await expect(page.getByTestId('info')).toHaveCount(0);
    await page.getByTestId('tags-toggle').tap();
    await expect(page.getByTestId('tag-panel')).toBeVisible();
    await expect(toc).toHaveCount(0);
    await page.getByTestId('search-options').tap();
    await expect(page.getByTestId('search-panel')).toBeVisible();
    await expect(page.getByTestId('tag-panel')).toHaveCount(0);

    // A tag chosen: the panel goes and the pages found show.
    await page.getByTestId('tags-toggle').tap();
    await page.locator('[data-testid="tag-panel"] .facet-main').first().tap();
    await expect(page.getByTestId('tag-panel')).toHaveCount(0);
    await expect(page.getByTestId('search')).toHaveValue(/^#\S+ ?$/);
    await expect(page.getByTestId('tags-count')).toHaveText('1');
    // A heading chosen in the table of contents.
    await page.getByTestId('search-clear').tap();
    await page.getByTestId('toc-toggle').tap();
    await toc.locator('.toc-entry').nth(1).tap();
    await expect(toc).toHaveCount(0);
  });

  test('closes under a tap on another control of the toolbar, which acts with that tap (scenario: On the toolbar)', async ({ page }) => {
    await openDeck(page, './?file=tags.pdf');
    const fold = page.getByTestId('collapse-all');
    for (const [button, panel] of [['toc-toggle', 'toc'], ['search-options', 'search-panel'], ['tags-toggle', 'tag-panel'], ['info-toggle', 'info']]) {
      await page.getByTestId(button).tap();
      await expect(page.getByTestId(panel)).toBeVisible();
      const step = (await fold.getAttribute('data-step'))!;
      await fold.tap();
      await expect(page.getByTestId(panel)).toHaveCount(0);
      await expect(fold, button).not.toHaveAttribute('data-step', step);
    }
    // Typing goes on beside the options of the search.
    await page.getByTestId('search-options').tap();
    await page.getByTestId('search').tap();
    await expect(page.getByTestId('search-panel')).toBeVisible();
  });

  test('stays open in a wide viewer, where it covers little: tag after tag, and the contents beside "About this PDF"', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 780 });
    await openDeck(page, './?file=tags.pdf');
    await page.getByTestId('toc-toggle').click();
    await page.getByTestId('tags-toggle').click();
    await page.locator('[data-testid="tag-panel"] .facet-main').first().click();
    await expect(page.getByTestId('tag-panel')).toBeVisible();
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info')).toBeVisible();
    await expect(page.getByTestId('toc')).toBeVisible();
  });
});

test.describe('the focus of a panel that pops out of the toolbar', () => {
  test('goes into the panel on opening, and back to its button on Escape (scenario: One rule)', async ({ page }) => {
    await openDeck(page, './?file=tags.pdf');
    for (const { button, panel, first } of POPPED) {
      await page.getByTestId(button).focus();
      await page.keyboard.press('Enter');
      await expect.poll(() => focused(page), button).toBe(panel);
      await page.keyboard.press('Tab');
      // What the panel holds comes next.
      expect(await page.getByTestId(panel).evaluate((el) => el.contains((el.getRootNode() as ShadowRoot).activeElement) && (el.getRootNode() as ShadowRoot).activeElement !== el), button).toBe(true);
      if (first) expect(await focused(page)).toBe(first);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId(panel)).toHaveCount(0);
      await expect.poll(() => focused(page), button).toBe(button);
    }
    // The selection panel, opened by its button: the same.
    await tile(page, '0:02').locator('.thumb').click();
    await page.getByTestId('selection-toggle').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => focused(page)).toBe('selection');
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('selection-copy');
    await page.keyboard.press('Escape');
    await expect.poll(() => focused(page)).toBe('selection-toggle');
    expect(await selection(page)).toBe('0:02');
    // The search key works from there.
    await page.keyboard.press('/');
    expect(await focused(page)).toBe('search');
  });

  test('goes on to the pages with Tab past the last control, and the panel closes as under a press there (scenario: Tab past the end)', async ({ page }) => {
    await openDeck(page, './?file=tags.pdf');
    for (const { button, panel } of [...POPPED, { button: 'settings-toggle', panel: 'settings' }]) {
      await page.getByTestId(button).focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId(panel)).toBeVisible();
      for (let i = 0; i < 60 && (await focusedPage(page)) === null; i++) await page.keyboard.press('Tab');
      expect(await focusedPage(page), button).not.toBeNull();
      await expect(page.getByTestId(panel), button).toHaveCount(0);
    }
    // The keys work on the page reached.
    await page.keyboard.press('?');
    await expect.poll(() => focused(page)).toBe('summary');
    // Back from a panel, to the toolbar, it stays open; a click from inside a panel is the pointer's own.
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByTestId('info')).toBeVisible();
  });

  test('goes back to the page a key opened the panel from, and stays on a page while a panel closes (scenario: From a page)', async ({ page }) => {
    await openDeck(page, './?file=tags.pdf');
    await tile(page, '0:03').locator('.thumb').focus();
    await page.keyboard.press('?');
    await expect.poll(() => focused(page)).toBe('summary');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('info')).toHaveCount(0);
    await expect.poll(() => focusedPage(page)).toBe('0:03');
    // The table of contents follows the same rule: back to its button from inside, and no move from a page.
    await page.getByTestId('toc-toggle').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer')!.shadowRoot!.activeElement?.className ?? '')).toContain('toc-entry');
    await page.keyboard.press('Escape');
    await expect.poll(() => focused(page)).toBe('toc-toggle');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('toc')).toBeVisible();
    await tile(page, '0:03').locator('.thumb').focus();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('toc')).toHaveCount(0);
    expect(await focusedPage(page)).toBe('0:03');
  });

  test('is never lost when what had it vanishes: it goes to the page the keys stand on, and ? and the arrows work at once (scenario: Never lost)', async ({ page }) => {
    await openDeck(page, './?file=tags.pdf');
    // A selection made by the mouse, cleared by Escape on its button.
    await tile(page, '0:02').locator('.thumb').click();
    await page.getByTestId('selection-toggle').focus();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('selection-toggle')).toHaveCount(0);
    await expect.poll(() => focusedPage(page)).toBe('0:02');
    await page.keyboard.press('?');
    await expect(page.getByTestId('keys-help')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect.poll(() => focusedPage(page)).toBe('0:02');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => focusedPage(page)).toBe('0:03');
    // Made by the keyboard, and ended with "Clear" in its panel, which vanishes with its button.
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    expect(await selection(page)).toBe('0:03, 0:04');
    await page.getByTestId('selection-toggle').focus();
    await page.keyboard.press('Enter');
    await page.getByTestId('selection-clear').focus();
    await page.keyboard.press('Enter');
    expect(await selection(page)).toBe('');
    await expect.poll(() => focusedPage(page)).toBe('0:04');
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => focusedPage(page)).toBe('0:03');
    await page.keyboard.press('?');
    await expect(page.getByTestId('keys-help')).toBeVisible();
    // By the mouse alone: the click on "Clear" leaves the keys alive too.
    await page.keyboard.press('Escape');
    await tile(page, '0:06').locator('.thumb').click();
    // The panel is remembered as open.
    await page.getByTestId('selection-clear').click();
    await expect.poll(() => focusedPage(page)).toBe('0:06');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => focusedPage(page)).toBe('0:07');
  });
});

test.describe('the table of keys', () => {
  test('is a part of "About this PDF" that ? opens, and not of the search options (scenarios: Keys, The key)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search-options').click();
    await expect(page.getByTestId('search-panel').locator('table')).toHaveCount(1);
    await expect(page.getByTestId('search-panel')).not.toContainText('Keys');
    // In a text field the key is a character.
    await page.getByTestId('search').focus();
    await page.keyboard.press('?');
    await expect(page.getByTestId('info')).toHaveCount(0);
    await page.getByTestId('search').fill('');
    await page.locator('.scroller').focus();
    await page.keyboard.press('?');
    const keys = page.getByTestId('keys-help');
    await expect(keys.locator('summary')).toBeFocused();
    await expect(keys.locator('summary .by-keys')).toHaveText('Keys');
    await expect(keys.locator('summary .by-touch')).toBeHidden();
    await expect(keys).toHaveAttribute('open', '');
    for (const key of ['?', 'Home', 'End', 'Page Up', 'Ctrl', 'Space', 'Esc', 'F', '/']) await expect(keys.locator('kbd').filter({ hasText: new RegExp(`^${key.replace(/[?/]/g, '\\$&')}$`) }).first()).toBeVisible();
    await expect(page.getByTestId('touch-help')).toBeHidden();
    // Closed at first when the panel is opened by its button.
    await page.keyboard.press('Escape');
    await page.getByTestId('info-toggle').click();
    await expect(keys).not.toHaveAttribute('open', '');
  });

  test('takes the rows of an extension (scenario: Keys of an extension)', async ({ page }) => {
    await openDeck(page);
    await page.evaluate(() => { document.querySelector('sectile-viewer')!.use({ id: 'more', keys: [['`F9`', 'does what the extension says; `Esc` ends it']] }); });
    await page.locator('.scroller').focus();
    await page.keyboard.press('?');
    const row = page.getByTestId('keys-help').locator('tr').filter({ hasText: 'does what the extension says' });
    await expect(row.locator('kbd')).toHaveText(['F9', 'Esc']);
  });
});

test.describe('the search options', () => {
  test('scroll where they are taller than the window (scenario: Taller than the window)', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 250 });
    await openDeck(page);
    await page.getByTestId('search-options').click();
    const panel = page.getByTestId('search-panel');
    const box = (await panel.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(250);
    expect(await panel.evaluate((el) => el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY)).toBe('auto');
    await panel.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect(panel.locator('tr').last()).toBeInViewport();
  });
});

test.describe('a mouse', () => {
  test('is told once that a double click enlarges, with its first click; nothing in the toolbar moves when a selection begins (scenarios: Told once, Nothing moves)', async ({ page }) => {
    for (const width of [1280, 760]) {
      await page.setViewportSize({ width, height: 800 });
      await openDeck(page);
      await expect(page.getByTestId('note')).toBeHidden();
      const places = () => page.evaluate(() => [...document.querySelector('sectile-viewer')!.shadowRoot!.querySelectorAll('.bar > :not(.where)')]
        .map((el) => { const { x, y, width: w } = el.getBoundingClientRect(); return [el.getAttribute('data-testid') ?? el.className.split(' ')[0], Math.round(x), Math.round(y), Math.round(w)].join(' '); }));
      const before = await places();
      await tile(page, '0:02').locator('.thumb').click();
      await expect(page.getByTestId('selection-toggle')).toBeVisible();
      expect(await places(), `at ${width}`).toEqual(before);
      if (width !== 1280) continue;
      await expect(page.getByTestId('note')).toHaveText('Double-click a page to enlarge it. ? shows the keys.');
      await page.reload();
      await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
      await tile(page, '0:02').locator('.thumb').click();
      await expect(tile(page, '0:02')).toHaveClass(/selected/);
      await expect(page.getByTestId('note')).toBeHidden();
    }
  });

  test('is not told so by its own double click, and the line goes when a page is enlarged (scenario: Not told to who knows)', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:02').locator('.thumb').dblclick();
    await expect(dialog(page)).toBeVisible();
    // Longer than the line waits for a second click.
    await page.waitForTimeout(800);
    await expect(page.getByTestId('note')).toBeHidden();
    await page.keyboard.press('Escape');
    // Who has enlarged a page knows how: a click that stays alone brings no line, now and after a reload.
    for (const again of [false, true]) {
      if (again) await page.reload();
      await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
      await tile(page, '0:03').locator('.thumb').click();
      await expect(tile(page, '0:03')).toHaveClass(/selected/);
      await page.waitForTimeout(800);
      await expect(page.getByTestId('note'), `reloaded: ${again}`).toBeHidden();
    }
  });

  test('is told no more once a page was enlarged by Enter or by a link, and the line that stands goes (scenario: Not told to who knows)', async ({ page }) => {
    await openDeck(page);
    await tile(page, '0:03').locator('.thumb').click();
    await expect(page.getByTestId('note')).toHaveText('Double-click a page to enlarge it. ? shows the keys.');
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await expect(page.getByTestId('note')).toBeHidden();
    // In a browser that was never told: a page enlarged as a link does it.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await page.evaluate(() => document.querySelector('sectile-viewer')!.open('0:04'));
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await tile(page, '0:02').locator('.thumb').click();
    await expect(tile(page, '0:02')).toHaveClass(/selected/);
    await page.waitForTimeout(800);
    await expect(page.getByTestId('note')).toBeHidden();
  });
});

test.describe('after a PDF is opened', () => {
  test('the page the keys come in at shows it while the grid has the focus, and Enter enlarges it (scenario: Seen from the start)', async ({ page }) => {
    await openDeck(page);
    await page.keyboard.press('Shift');
    await page.evaluate(() => document.querySelector('sectile-viewer')!.focus());
    const ring = (label: string) => tile(page, label).evaluate((element) => getComputedStyle(element).outlineStyle);
    expect(await ring('1')).toBe('solid');
    expect(await ring('0:01')).toBe('none');
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await expect(page.getByTestId('lightbox-label')).toHaveText('1');
  });
});

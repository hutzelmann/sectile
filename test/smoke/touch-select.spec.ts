import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';

/**
 * A finger held on a page selects it. The touches are real ones, sent through the browser's
 * own input (Chromium only): they bring pointer events of a finger, the browser's long-press
 * menu, and its scrolling, as on a phone.
 */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

const selection = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer')!.selection);
const enlarged = (page: Page) => page.locator('sectile-lightbox dialog');

async function openDeck(page: Page, file = 'plain.pdf'): Promise<void> {
  await page.goto(`./?file=${encodeURIComponent(file)}`);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
}

async function middle(target: Locator): Promise<{ x: number; y: number }> {
  const box = (await target.boundingBox())!;
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
}

const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((point, id) => ({ ...point, id })) });

/** Holds a finger on the target for `ms`, lifts it, and waits for what the lift brings. */
async function hold(page: Page, cdp: CDPSession, target: Locator, ms = 700): Promise<void> {
  const at = await middle(target);
  await touch(cdp, 'touchStart', [at]);
  await page.waitForTimeout(ms);
  await touch(cdp, 'touchEnd', []);
  await page.waitForTimeout(100);
}

test.describe('a finger held on a page', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'real touches are sent through Chromium');

  test('selects it; taps then add pages and take them out, and the panel copies and ends it (scenarios: Held, Further taps, The end)', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openDeck(page);
    const cdp = await context.newCDPSession(page);
    const thumbs = page.locator('.thumb');
    // No line stands at the bottom, also in a browser that is here for the first time.
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page.getByTestId('note')).toBeHidden();
    await hold(page, cdp, thumbs.nth(1));
    // Selected, not enlarged; the lift after the press does not take it out again.
    await expect(enlarged(page)).toBeHidden();
    expect(await selection(page)).toBe('2');
    await expect(page.getByTestId('note')).toBeHidden();
    // The panel shows what is selected, with the way to copy it and to end it in a word.
    await expect(page.getByTestId('selection')).toBeVisible();
    await expect(page.getByTestId('selection-clear')).toHaveText('Clear');
    expect((await page.getByTestId('selection-clear').boundingBox())!.height).toBeGreaterThanOrEqual(40);
    // While something is selected, a tap adds a page or takes it out and enlarges none.
    await thumbs.nth(3).tap();
    await thumbs.nth(2).tap();
    expect(await selection(page)).toBe('2-4');
    await thumbs.nth(2).tap();
    expect(await selection(page)).toBe('2, 4');
    await expect(enlarged(page)).toBeHidden();
    await page.getByTestId('selection-copy').tap();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('2, 4');
    // Ended, a tap enlarges again.
    await page.getByTestId('selection-clear').tap();
    expect(await selection(page)).toBe('');
    await thumbs.nth(0).tap();
    await expect(enlarged(page)).toHaveAttribute('open', '');
  });

  test('a phone has no map and no button for it, and what a finger can do names none (scenario: Narrow viewer)', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('info-toggle').tap();
    await expect(page.getByTestId('keys-help')).toBeVisible();
    await expect(page.locator('[data-testid="minimap-toggle"], [data-testid="minimap"]')).toHaveCount(0);
    expect(await page.getByTestId('touch-help').evaluate((rows) => rows.textContent)).not.toMatch(/\bmap\b/i);
  });

  test('a short tap enlarges, and a page taken out as the last one ends the selection (scenario: Tap)', async ({ page, context }) => {
    await openDeck(page);
    const cdp = await context.newCDPSession(page);
    const thumbs = page.locator('.thumb');
    await hold(page, cdp, thumbs.nth(0));
    expect(await selection(page)).toBe('1');
    await thumbs.nth(0).tap();
    expect(await selection(page)).toBe('');
    await hold(page, cdp, thumbs.nth(0), 150);
    await expect(enlarged(page)).toHaveAttribute('open', '');
  });

  test('a press that turns into a scroll, a scroll and a pinch select nothing (scenarios: No selection by a gesture, Rested, then scrolled)', async ({ page, context }) => {
    await openDeck(page, 'deck.pdf');
    const cdp = await context.newCDPSession(page);
    const scroller = page.locator('.scroller');
    const at = await middle(page.locator('.thumb').nth(2));
    // Held for a moment, then dragged: a scroll.
    await touch(cdp, 'touchStart', [at]);
    await page.waitForTimeout(300);
    for (let step = 1; step <= 8; step++) await touch(cdp, 'touchMove', [{ x: at.x, y: at.y - step * 25 }]);
    await page.waitForTimeout(500);
    await touch(cdp, 'touchEnd', []);
    await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBeGreaterThan(50);
    expect(await selection(page)).toBe('');
    // Rested long enough to select, then gone on to scroll without a lift: it was on its way, nothing stays selected.
    await scroller.evaluate((element) => { element.scrollTop = 0; });
    await touch(cdp, 'touchStart', [at]);
    await page.waitForTimeout(650);
    await expect.poll(() => selection(page)).not.toBe('');
    for (let step = 1; step <= 8; step++) await touch(cdp, 'touchMove', [{ x: at.x, y: at.y - step * 25 }]);
    await touch(cdp, 'touchEnd', []);
    await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBeGreaterThan(50);
    await expect.poll(() => selection(page)).toBe('');
    await expect(page.getByTestId('selection')).toHaveCount(0);
    // The next tap enlarges, as with nothing selected.
    await scroller.evaluate((element) => { element.scrollTop = 0; });
    // A finger that slips a little more than a finger does, without scrolling far.
    const next = await middle(page.locator('.thumb').nth(3));
    await touch(cdp, 'touchStart', [next]);
    await touch(cdp, 'touchMove', [{ x: next.x + 14, y: next.y }]);
    await page.waitForTimeout(700);
    await touch(cdp, 'touchEnd', []);
    expect(await selection(page)).toBe('');
    // What the browser makes of that is its own: a tap enlarges, as it always did.
    await page.keyboard.press('Escape');
    await expect(enlarged(page)).toBeHidden();
    // Two fingers held: a pinch, not a press.
    await touch(cdp, 'touchStart', [next]);
    await touch(cdp, 'touchStart', [next, { x: next.x + 80, y: next.y + 40 }]);
    await page.waitForTimeout(700);
    await touch(cdp, 'touchEnd', []);
    expect(await selection(page)).toBe('');
    await expect(enlarged(page)).toBeHidden();
  });

  test('the browser\'s own menu for a long press stays away, and no text is marked (scenario: The browser stays out)', async ({ page, context }) => {
    await openDeck(page);
    const cdp = await context.newCDPSession(page);
    await page.evaluate(() => {
      const seen = window as unknown as { __menus: boolean[] };
      seen.__menus = [];
      document.addEventListener('contextmenu', (event) => seen.__menus.push(event.defaultPrevented));
    });
    // On the caption, where text could be marked.
    await hold(page, cdp, page.locator('.tile .caption').nth(1), 900);
    expect(await selection(page)).toBe('2');
    expect(await page.evaluate(() => (window as unknown as { __menus: boolean[] }).__menus.every(Boolean))).toBe(true);
    expect(await page.evaluate(() => String(getSelection()))).toBe('');
  });

  test('is said by no line at the bottom, but in the help, which names what a finger can do and no keys (scenarios: No line where a finger points, By touch)', async ({ page }) => {
    await openDeck(page);
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page.getByTestId('note')).toBeHidden();
    expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes('hint')))).toEqual([]);
    await page.getByTestId('info-toggle').tap();
    await page.getByTestId('keys-help').locator('summary').tap();
    await expect(page.getByTestId('keys-help').locator('summary .by-touch')).toHaveText('By touch');
    await expect(page.getByTestId('keys-help').locator('summary .by-keys')).toBeHidden();
    await expect(page.getByTestId('touch-help').locator('th')).toHaveText(['Tap', 'Press and hold', 'Swipe', 'Pinch']);
    // The two large views are named too: what a tap, a finger that rests and a swipe do there.
    await expect(page.getByTestId('touch-help').locator('td')).toHaveText([
      /Beside the enlarged page it closes it; in a presentation it goes on$/, /in a presentation it shows the button that leaves$/,
      /^on the enlarged page and in a presentation: to the left goes on, to the right goes back$/, 'zooms']);
    await expect(page.getByTestId('keys-help').locator('kbd').first()).toBeHidden();
  });
});

test('while an extension has a tap select, a long press adds nothing: its lift is the tap, and no hint is shown', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'real touches are sent through Chromium');
  await page.addInitScript(() => {
    void customElements.whenDefined('sectile-viewer').then(() => document.querySelector('sectile-viewer')?.use({ id: 'taps', tapSelects: () => true }));
  });
  await openDeck(page);
  await expect(page.getByTestId('note')).toBeHidden();
  const cdp = await context.newCDPSession(page);
  await hold(page, cdp, page.locator('.thumb').nth(1));
  // The lift is the tap that selects there, once: the strip of a narrow viewer says that one page, and nothing is enlarged.
  await expect(page.getByTestId('selection-count')).toHaveText('1 page');
  await expect(page.getByTestId('selection-toggle')).toHaveCount(0);
  await expect(enlarged(page)).toBeHidden();
});

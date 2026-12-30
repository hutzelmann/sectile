import { expect, test, type Page } from '@playwright/test';
import { openDeck, tile } from './viewer-helpers.js';

/** The settings of the viewer: the gear, the panel, what each setting does and where it is kept. */
const gear = (page: Page) => page.getByTestId('settings-toggle');
const panel = (page: Page) => page.getByTestId('settings');
const map = (page: Page) => page.getByTestId('set-map');
const line = (page: Page) => page.getByTestId('set-talkLine');
const wording = (page: Page) => page.getByTestId('set-buttonWords');
const stored = (page: Page) => page.evaluate(() => Object.fromEntries(Object.entries(window.localStorage)));
const focused = (page: Page): Promise<string | null> => page.evaluate(() => {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el?.getAttribute('data-testid') ?? el?.tagName.toLowerCase() ?? null;
});

test.describe('the settings panel', () => {
  test('opens from the gear beside "About this PDF", and the toolbar has no "Map" button (scenario: The panel)', async ({ page }) => {
    await openDeck(page);
    await expect(page.getByTestId('minimap-toggle')).toHaveCount(0);
    await expect(gear(page)).toHaveAccessibleName('Settings');
    await expect(gear(page)).toHaveText('', { useInnerText: true });
    expect(await gear(page).evaluate((el) => el.previousElementSibling?.getAttribute('data-testid'))).toBe('info-toggle');

    await gear(page).click();
    await expect(panel(page)).toBeFocused();
    await expect(gear(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(panel(page).getByRole('switch')).toHaveCount(3);
    await expect(wording(page)).toHaveAccessibleName('Words on buttons');
    await expect(wording(page)).toHaveAttribute('aria-checked', 'false');
    await expect(line(page)).toHaveAccessibleName(/^Line while presenting/);
    await expect(map(page)).toHaveAccessibleName(/^Map beside the pages/);
    await expect(panel(page)).toContainText('Remembered in this browser, with the zoom. They hold nothing of your PDFs.');
    await expect(panel(page).getByRole('button', { name: 'Save' })).toHaveCount(0);

    // As the other panels: Escape gives the focus back to the gear, a press beside it does nothing else.
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    expect(await focused(page)).toBe('settings-toggle');
    await gear(page).click();
    await tile(page, '0:02').locator('.thumb').click();
    await expect(panel(page)).toHaveCount(0);
    expect(await page.evaluate(() => document.querySelector('sectile-viewer')!.selection)).toBe('');
  });

  test('switches the map by keyboard, at once, and keeps the choice (scenario: A switch)', async ({ page }) => {
    await openDeck(page);
    await expect(page.getByTestId('minimap')).toBeVisible();
    await gear(page).focus();
    await page.keyboard.press('Enter');
    // Past the three of "Appearance", which are one stop, and the line.
    for (const stop of ['look-device', 'set-talkLine', 'set-map']) {
      await page.keyboard.press('Tab');
      expect(await focused(page)).toBe(stop);
    }
    await expect(map(page)).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Space');
    await expect(map(page)).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('minimap')).toHaveCount(0);
    // The panel stays, with the focus on the switch.
    expect(await focused(page)).toBe('set-map');
    expect(await stored(page)).toMatchObject({ 'sectile.minimap': '0' });
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('minimap')).toBeVisible();
    await page.keyboard.press('Enter');

    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page.getByTestId('minimap')).toHaveCount(0);
    await gear(page).click();
    await expect(map(page)).toHaveAttribute('aria-checked', 'false');
  });

  test('switches the line of a presentation off, also for the next visit (scenario: The line)', async ({ page }) => {
    await openDeck(page);
    await gear(page).click();
    await expect(line(page)).toHaveAttribute('aria-checked', 'true');
    await line(page).click();
    await expect(line(page)).toHaveAttribute('aria-checked', 'false');
    expect(await stored(page)).toMatchObject({ 'sectile.talk-line': '0' });
    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await tile(page, '0:04').locator('.thumb').dblclick();
    await page.keyboard.press('f');
    await expect(page.getByTestId('present-leave')).toBeVisible();
    await expect(page.getByTestId('present-line')).toHaveCount(0);
  });

  test('switches the words on the buttons on, remembers that, and "Reset settings" takes them away (scenario: Words on buttons)', async ({ page }) => {
    await openDeck(page);
    const word = page.getByTestId('info-toggle').locator('.word');
    await expect(word).toBeHidden();
    await gear(page).click();
    await wording(page).click();
    await expect(wording(page)).toHaveAttribute('aria-checked', 'true');
    await expect(word).toBeVisible();
    expect(await stored(page)).toMatchObject({ 'sectile.button-words': '1' });
    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(word).toBeVisible();
    await gear(page).click();
    await panel(page).getByRole('button', { name: 'Reset settings' }).click();
    await expect(word).toBeHidden();
    await expect(wording(page)).toHaveAttribute('aria-checked', 'false');
    expect(await stored(page)).not.toHaveProperty('sectile.button-words');
    // What the host page's attribute says is what the viewer starts with.
    await page.locator('sectile-viewer').evaluate((el) => el.setAttribute('button-words', 'on'));
    await expect(word).toBeVisible();
    await expect(wording(page)).toHaveAttribute('aria-checked', 'true');
    await wording(page).click();
    await expect(word).toBeHidden();
  });

  test('the host page\'s attribute is what the viewer starts with, the reader switches it, and `no-settings` leaves no way to (scenario: Set by the host)', async ({ page }) => {
    await page.addInitScript(() => { window.localStorage.setItem('sectile.minimap', '1'); window.localStorage.setItem('sectile.appearance', 'light'); });
    await openDeck(page);
    const viewer = page.locator('sectile-viewer');
    const scheme = () => viewer.evaluate((el) => getComputedStyle(el).colorScheme);
    await viewer.evaluate((el) => { for (const [name, value] of [['minimap', 'off'], ['talk-line', 'off'], ['appearance', 'dark']]) el.setAttribute(name, value); });
    // It starts with what the host page says, although the browser remembers the map on and "Light".
    await expect(page.getByTestId('minimap')).toHaveCount(0);
    expect(await scheme()).toBe('dark');
    await gear(page).click();
    for (const control of [map(page), line(page)]) {
      await expect(control).toBeEnabled();
      await expect(control).toHaveAttribute('aria-checked', 'false');
    }
    await expect(page.getByTestId('look-dark')).toHaveAttribute('aria-checked', 'true');
    // The reader switches each for this visit; the switch keeps the new value, the attributes stay.
    await map(page).click();
    await expect(page.getByTestId('minimap')).toBeVisible();
    await page.getByTestId('look-device').click();
    expect(await scheme()).toBe('light dark');
    await expect(line(page)).toHaveAttribute('aria-checked', 'false');
    await line(page).click();
    await expect(line(page)).toHaveAttribute('aria-checked', 'true');
    expect(await stored(page)).toEqual({ 'sectile.minimap': '1', 'sectile.talk-line': '1' });
    expect(await viewer.evaluate((el) => ['minimap', 'talk-line', 'appearance'].map((name) => el.getAttribute(name)))).toEqual(['off', 'off', 'dark']);
    // "Reset settings" begins anew: with what the host page says.
    await panel(page).getByRole('button', { name: 'Reset settings' }).click();
    await expect(page.getByTestId('minimap')).toHaveCount(0);
    expect(await scheme()).toBe('dark');
    // With `no-settings` nothing switches them.
    await viewer.evaluate((el) => el.setAttribute('no-settings', ''));
    await expect(gear(page)).toHaveCount(0);
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByRole('switch')).toHaveCount(0);
    await expect(page.getByRole('radio')).toHaveCount(0);
    await expect(page.getByTestId('minimap')).toHaveCount(0);
    // Without the attribute the reader's choice holds again.
    await viewer.evaluate((el) => el.removeAttribute('minimap'));
    await expect(page.getByTestId('minimap')).toBeVisible();
  });

  test('a host page with `no-settings` has neither the gear nor the panel, and its attributes hold (scenario: No settings)', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('sectile.minimap', '0'));
    await openDeck(page);
    await gear(page).click();
    await expect(panel(page)).toBeVisible();
    await page.locator('sectile-viewer').evaluate((el) => { el.setAttribute('no-settings', ''); el.setAttribute('minimap', 'on'); el.setAttribute('appearance', 'dark'); });
    await expect(gear(page)).toHaveCount(0);
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByTestId('minimap')).toBeVisible();
    expect(await page.locator('sectile-viewer').evaluate((el) => getComputedStyle(el).colorScheme)).toBe('dark');
    // The other tools stay where they were, "About this PDF" among them.
    await page.getByTestId('info-toggle').click();
    await expect(page.getByTestId('info')).toBeVisible();
  });

  test('"Reset settings" forgets what the viewer keeps, not what an extension keeps (scenario: Reset)', async ({ page }) => {
    await page.addInitScript(() => {
      if (window.sessionStorage.getItem('seeded')) return;
      window.sessionStorage.setItem('seeded', '1');
      for (const [key, value] of [['sectile.zoom', '120'], ['sectile.zoom-fills', '0'], ['sectile.minimap', '0'], ['sectile.talk-line', '0'],
        ['sectile.selection', '1'], ['sectile.changes', '0'], ['sectile.click-hint', '1'], ['sectile.marks.shown', 'x'], ['other', 'y']]) window.localStorage.setItem(key, value);
    });
    await openDeck(page);
    const width = () => tile(page, '0:02').evaluate((el) => el.getBoundingClientRect().width);
    expect(await width()).toBeCloseTo(120, 0);
    await expect(page.getByTestId('minimap')).toHaveCount(0);
    await gear(page).click();
    await panel(page).getByRole('button', { name: 'Reset settings' }).click();
    await expect(page.getByTestId('note')).toHaveText('Settings are reset.');
    await expect(page.getByTestId('note-action')).toHaveCount(0);
    await expect(page.getByTestId('minimap')).toBeVisible();
    await expect(map(page)).toHaveAttribute('aria-checked', 'true');
    await expect(line(page)).toHaveAttribute('aria-checked', 'true');
    await expect.poll(width).toBeGreaterThan(150);
    expect(await stored(page)).toEqual({ 'sectile.marks.shown': 'x', other: 'y' });
    // As at a first visit, also after a reload.
    const fresh = await width();
    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    // Waited for: a first preview can be ready before the page asked for is laid out.
    await expect.poll(width).toBeCloseTo(fresh, 0);
  });
});

test.describe('what becomes of the pages that do not match', () => {
  const others = (page: Page) => page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { unmatched: string }).unmatched);
  const find = async (page: Page) => {
    await openDeck(page);
    await page.getByTestId('search').fill('anchorage');
    await page.getByTestId('search-options').click();
  };
  const choice = (page: Page, value: string) => page.getByTestId(`unmatched-${value}`);

  for (const value of ['headings', 'grey']) {
    test(`"${value}" is remembered as the zoom is, and reset with it (scenario: Remembered)`, async ({ page }) => {
      await find(page);
      await expect(choice(page, 'hide')).toBeChecked();
      await choice(page, value).check();
      expect(await stored(page)).toMatchObject({ 'sectile.unmatched': value });
      await page.reload();
      await find(page);
      await expect(choice(page, value)).toBeChecked();
      expect(await others(page)).toBe(value);
      await gear(page).click();
      await panel(page).getByRole('button', { name: 'Reset settings' }).click();
      expect(await others(page)).toBe('hide');
      expect(await stored(page)).not.toHaveProperty(['sectile.unmatched']);
      // The panel of the search is still open.
      await expect(choice(page, 'hide')).toBeChecked();
    });
  }

  test('what an earlier version stored as "greyed" still greys, until another choice is made', async ({ page }) => {
    await page.addInitScript(() => {
      if (!window.localStorage.getItem('sectile.unmatched')) window.localStorage.setItem('sectile.greyed', '1');
    });
    await find(page);
    await expect(choice(page, 'grey')).toBeChecked();
    await choice(page, 'hide').check();
    await page.reload();
    await find(page);
    await expect(choice(page, 'hide')).toBeChecked();
  });

  test('an attribute of the host page decides (scenario: The host decides)', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('sectile.unmatched', 'grey');
      new MutationObserver((_, observer) => {
        const viewer = document.querySelector('sectile-viewer');
        if (!viewer) return;
        viewer.setAttribute('unmatched', 'headings');
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await find(page);
    expect(await others(page)).toBe('headings');
    await expect(choice(page, 'headings')).toBeChecked();
  });
});

/** The colours of the viewer's surface and of its text, as drawn; and whether the map was drawn in the same scheme. */
const colours = (page: Page) => page.evaluate(() => {
  const root = document.querySelector('sectile-viewer')!.shadowRoot!;
  const dark = (colour: string) => { const [r, g, b] = colour.match(/[\d.]+/g)!.map(Number); return r + g + b < 384; };
  const strip = root.querySelector('sectile-minimap')?.shadowRoot!.querySelector('canvas');
  // The colour of the first chapter, at the left edge of the map.
  const pixel = strip?.getContext('2d')!.getImageData(1, 40, 1, 1).data;
  return {
    bar: dark(getComputedStyle(root.querySelector('.bar')!).backgroundColor),
    panel: dark(getComputedStyle(root.querySelector('.popover')!).backgroundColor),
    map: pixel ? pixel[0] + pixel[1] + pixel[2] < 384 : null,
  };
});
const look = (page: Page, name: string) => page.getByTestId(`look-${name}`);

for (const system of ['light', 'dark'] as const) {
  const other = system === 'light' ? 'dark' : 'light';
  test.describe(`appearance on a ${system} device`, () => {
    test.use({ colorScheme: system });

    test(`"Like the device" is as without the setting; "${other}" turns the viewer, its map and its dialogs, at once and for the next visit (scenarios: Like the device, Chosen)`, async ({ page }) => {
      await openDeck(page);
      const viewer = page.locator('sectile-viewer');
      await gear(page).click();
      await expect(panel(page).getByRole('radiogroup', { name: 'Appearance' }).getByRole('radio')).toHaveText(['Like the device', 'Light', 'Dark']);
      await expect(look(page, 'device')).toHaveAttribute('aria-checked', 'true');
      // Nothing is set on the element: it follows the page as before.
      expect(await viewer.evaluate((el) => [el.getAttribute('style'), getComputedStyle(el).colorScheme])).toEqual([null, 'light dark']);
      expect(await colours(page)).toMatchObject({ bar: system === 'dark', panel: system === 'dark', map: system === 'dark' });

      await look(page, other).click();
      await expect(look(page, other)).toHaveAttribute('aria-checked', 'true');
      expect(await viewer.evaluate((el) => getComputedStyle(el).colorScheme)).toBe(other);
      await expect.poll(() => colours(page)).toMatchObject({ bar: other === 'dark', panel: other === 'dark', map: other === 'dark' });
      expect(await stored(page)).toMatchObject({ 'sectile.appearance': other });
      // The enlarged page, which is an element of its own, and the note.
      await page.keyboard.press('Escape');
      await tile(page, '0:02').locator('.thumb').dblclick();
      const enlarged = page.locator('sectile-lightbox');
      await expect(enlarged.locator('dialog')).toBeVisible();
      expect(await enlarged.evaluate((el) => getComputedStyle(el).colorScheme)).toBe(other);
      await page.keyboard.press('Escape');

      await page.reload();
      await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
      await gear(page).click();
      await expect.poll(() => colours(page)).toMatchObject({ bar: other === 'dark', panel: other === 'dark', map: other === 'dark' });
      // The system changes: a chosen appearance stays.
      await page.emulateMedia({ colorScheme: other === 'dark' ? 'light' : 'dark' });
      await expect.poll(() => colours(page)).toMatchObject({ bar: other === 'dark', map: other === 'dark' });
      await look(page, 'device').click();
      expect(await stored(page)).not.toHaveProperty('sectile.appearance');
      expect(await viewer.evaluate((el) => getComputedStyle(el).colorScheme)).toBe('light dark');
    });
  });
}

test.describe('appearance', () => {
  test('is one of three by the arrow keys, as radio buttons (scenario: Arrows)', async ({ page }) => {
    await openDeck(page);
    await gear(page).click();
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('look-device');
    await page.keyboard.press('ArrowRight');
    expect(await focused(page)).toBe('look-light');
    await expect(look(page, 'light')).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    expect(await focused(page)).toBe('look-device');
    await page.keyboard.press('ArrowLeft');
    await expect(look(page, 'dark')).toHaveAttribute('aria-checked', 'true');
    expect(await page.locator('sectile-viewer').evaluate((el) => getComputedStyle(el).colorScheme)).toBe('dark');
    // No page was selected by the arrows, and Tab goes on to the switches.
    expect(await page.evaluate(() => document.querySelector('sectile-viewer')!.selection)).toBe('');
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('set-talkLine');
  });

  test('the host page\'s attribute sets the appearance, and the pages of the PDF keep their colours (scenario: Pages)', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.addInitScript(() => window.localStorage.setItem('sectile.appearance', 'light'));
    await openDeck(page);
    // Once it is drawn: an empty canvas is there before, and its picture is not the page's.
    const before = await tile(page, '0:02').locator('canvas.preview[data-ready]').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
    await page.locator('sectile-viewer').evaluate((el) => el.setAttribute('appearance', 'dark'));
    await gear(page).click();
    await expect.poll(() => colours(page)).toMatchObject({ bar: true, panel: true, map: true });
    for (const name of ['device', 'light', 'dark']) await expect(look(page, name)).toBeEnabled();
    await expect(look(page, 'dark')).toHaveAttribute('aria-checked', 'true');
    expect(await tile(page, '0:02').locator('canvas.preview').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())).toBe(before);
    await page.locator('sectile-viewer').evaluate((el) => el.setAttribute('appearance', 'device'));
    await expect.poll(() => colours(page)).toMatchObject({ bar: false, map: false });
    await page.locator('sectile-viewer').evaluate((el) => el.removeAttribute('appearance'));
    await expect(look(page, 'light')).toHaveAttribute('aria-checked', 'true');
  });

  test('forced colours are the system\'s, whatever is chosen (scenario: Forced colours)', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' });
    await openDeck(page);
    const bar = () => page.locator('.bar').evaluate((el) => getComputedStyle(el).backgroundColor);
    const forced = await bar();
    await gear(page).click();
    await look(page, 'dark').click();
    await expect(look(page, 'dark')).toHaveAttribute('aria-checked', 'true');
    expect(await bar()).toBe(forced);
  });
});

test.describe('the settings on a phone (390)', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true });

  test('the panel covers the pages, one panel at a time, and has no row for the map (scenario: Narrow)', async ({ page }) => {
    await openDeck(page);
    await gear(page).tap();
    await expect(panel(page)).toBeVisible();
    // Neither the map nor words on the buttons: a phone has room for neither.
    await expect(panel(page).getByRole('switch')).toHaveCount(1);
    await expect(wording(page)).toHaveCount(0);
    await expect(map(page)).toHaveCount(0);
    // The three choices stand on a line of their own, the whole width, 40 px high.
    const choices = await Promise.all(['device', 'light', 'dark'].map(async (name) => (await look(page, name).boundingBox())!));
    expect(new Set(choices.map(({ y }) => y)).size).toBe(1);
    for (const choice of choices) expect(choice.height).toBeGreaterThanOrEqual(40);
    expect(choices[2].x + choices[2].width - choices[0].x).toBeGreaterThan(330);
    await look(page, 'dark').tap();
    expect(await page.locator('sectile-viewer').evaluate((el) => getComputedStyle(el).colorScheme)).toBe('dark');
    const box = (await panel(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await line(page).tap();
    await expect(line(page)).toHaveAttribute('aria-checked', 'false');
    for (const control of [line(page), panel(page).getByRole('button', { name: 'Reset settings' })]) {
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    }
    await page.getByTestId('info-toggle').tap();
    await expect(page.getByTestId('info')).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
    await gear(page).tap();
    await expect(page.getByTestId('info')).toHaveCount(0);
    await tile(page, '0:02').locator('.thumb').tap();
    await expect(panel(page)).toHaveCount(0);
    await expect(page.locator('sectile-lightbox dialog')).toBeHidden();
  });
});

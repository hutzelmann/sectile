/* The settings on the web page: they hold in every viewer of the page, and the start page and the list follow the appearance. */
import { expect, type Page } from '@playwright/test';
import { TALK, card, choose, covered, deckSelect, group, keptViewers, open, pick, shown, test, viewer } from './web-helpers.js';

const gear = (page: Page) => viewer(page).getByTestId('settings-toggle');
/** What the viewer shown holds of the settings, as it is drawn. */
const held = (page: Page) => viewer(page).evaluate((el) => ({
  scheme: getComputedStyle(el).colorScheme,
  map: el.shadowRoot!.querySelector('sectile-minimap') !== null,
  line: (el.shadowRoot!.querySelector('sectile-lightbox') as unknown as { talkLine: boolean }).talkLine,
}));
/** The page around the viewer: its colour scheme, and whether its ground is dark. */
const ground = (page: Page) => page.evaluate(() => {
  const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g)!.map(Number);
  return { scheme: getComputedStyle(document.documentElement).colorScheme, dark: r + g + b < 384 };
});
/** Waits until the PDFs of the viewer shown are read: only then it is kept when another opens. */
const read = (page: Page) => expect.poll(() => viewer(page).evaluate((el) => (el as unknown as { model: unknown }).model !== null)).toBe(true);

async function openTalk(page: Page): Promise<void> {
  await open(page);
  await pick(page, ...TALK);
  await covered(page, 3);
  await group(page);
  await card(page, 'talk_part1.pdf').click();
  await shown(page, 'talk_part1.pdf');
  await read(page);
}

test.describe('settings on the web page', () => {
  test.use({ colorScheme: 'light' });

  test('a setting changed in one viewer holds in a PDF opened before, in an overview and after "Reset settings" (scenario: Several viewers)', async ({ page }) => {
    await openTalk(page);
    expect(await held(page)).toEqual({ scheme: 'light dark', map: true, line: true });
    await choose(page, 'plain.pdf');
    await shown(page, 'plain.pdf');
    await read(page);
    await expect(keptViewers(page)).toHaveCount(1);
    await gear(page).click();
    await viewer(page).getByTestId('look-dark').click();
    await viewer(page).getByTestId('set-map').click();
    await viewer(page).getByTestId('set-talkLine').click();
    await expect.poll(() => held(page)).toEqual({ scheme: 'dark', map: false, line: false });
    // The one kept hidden has its colours at once.
    expect(await keptViewers(page).evaluate((el) => getComputedStyle(el).colorScheme)).toBe('dark');

    // The PDF opened before, shown again: the same viewer, with the settings of now.
    await choose(page, 'talk_part1.pdf');
    await shown(page, 'talk_part1.pdf');
    await expect.poll(() => held(page)).toEqual({ scheme: 'dark', map: false, line: false });
    await gear(page).click();
    await expect(viewer(page).getByTestId('set-map')).toHaveAttribute('aria-checked', 'false');
    await viewer(page).getByTestId('set-map').click();
    await expect.poll(() => held(page)).toEqual({ scheme: 'dark', map: true, line: false });

    // An overview of several PDFs is a viewer of its own.
    await deckSelect(page).click();
    await page.locator('[data-testid="deck-tree"] .where-whole').first().click();
    await expect(viewer(page).locator('canvas.preview[data-ready]').first()).toBeVisible();
    await read(page);
    expect(await viewer(page).evaluate((el) => (el as unknown as { sources: unknown[] }).sources.length)).toBe(2);
    await expect.poll(() => held(page)).toEqual({ scheme: 'dark', map: true, line: false });
    await gear(page).click();
    await viewer(page).getByRole('button', { name: 'Reset settings' }).click();
    await expect.poll(() => held(page)).toEqual({ scheme: 'light dark', map: true, line: true });
    await choose(page, 'plain.pdf');
    await shown(page, 'plain.pdf');
    await expect.poll(() => held(page)).toEqual({ scheme: 'light dark', map: true, line: true });
    expect(await page.evaluate(() => Object.keys(window.localStorage).filter((key) => /appearance|minimap|talk-line/.test(key)))).toEqual([]);
  });

  test('the list follows the appearance chosen in a viewer at once, and the start page from its first drawing (scenarios: The page follows, No flash)', async ({ page }) => {
    // What the page looked like when its body was first there: before any module ran.
    await page.addInitScript(() => {
      new MutationObserver((_, observer) => {
        if (!document.body) return;
        (window as unknown as { __first: string }).__first = getComputedStyle(document.documentElement).colorScheme;
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await openTalk(page);
    expect(await ground(page)).toEqual({ scheme: 'light dark', dark: false });
    await gear(page).click();
    await viewer(page).getByTestId('look-dark').click();
    await expect.poll(() => ground(page)).toEqual({ scheme: 'dark', dark: true });
    await page.getByTestId('all-pdfs').click();
    await expect(card(page, 'plain.pdf')).toBeVisible();
    expect(await ground(page)).toEqual({ scheme: 'dark', dark: true });
    expect(await card(page, 'plain.pdf').evaluate((el) => getComputedStyle(el).colorScheme)).toBe('dark');

    await page.reload();
    await expect(page.getByTestId('choose')).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __first: string }).__first)).toBe('dark');
    expect(await ground(page)).toEqual({ scheme: 'dark', dark: true });
    // The script that reads the choice runs before the style sheet is there, and is the page's own file.
    expect(await page.evaluate(() => [...document.head.querySelectorAll('script, link[rel="stylesheet"]')]
      .map((el) => `${el.localName}${el.matches('[type="module"], [async], [defer]') ? ' late' : ''}`).slice(0, 2))).toEqual(['script', 'link']);

    // "Like the device" gives the page back to the device.
    await pick(page, 'plain.pdf');
    await page.getByTestId('open-only').click();
    await shown(page, 'plain.pdf');
    await gear(page).click();
    await viewer(page).getByTestId('look-device').click();
    await expect.poll(() => ground(page)).toEqual({ scheme: 'light dark', dark: false });
  });
});

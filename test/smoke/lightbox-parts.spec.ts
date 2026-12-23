import { expect, test, type Page } from '@playwright/test';
import { installMarks } from './extensions.js';

// What extensions draw in the large view has an element only where there is a place for it: the
// steps of a slide of several, the layer over the slide outside a presentation. A part is only
// called while its element is there (openspec/specs/extension-contract).

type Viewer = HTMLElement & { open(label: string, step?: number): boolean; marks: unknown; use(extension: unknown): void };
type Probe = Window & { __hosts: Record<'steps' | 'overlay', HTMLElement[]> };

async function setUp(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // The page asks for files beside the PDF that need not be there; the browser logs each miss.
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text());
  });
  await page.goto('./');
  await installMarks(page);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await page.evaluate(() => {
    const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
    viewer.marks = [
      { id: 'a', label: '0:02', kind: 'open', text: 'On a slide of one step' },
      { id: 'b', label: '0:03', kind: 'open', step: 1, text: 'On a step' },
    ];
    // A second extension that keeps the elements it was given.
    const hosts: Probe['__hosts'] = { steps: [], overlay: [] };
    (window as unknown as Probe).__hosts = hosts;
    const keep = (place: 'steps' | 'overlay') => (host: HTMLElement) => {
      host.textContent = place;
      if (!hosts[place].includes(host)) hosts[place].push(host);
    };
    viewer.use({ id: 'probe', lightbox: { steps: keep('steps'), overlay: keep('overlay') } });
  });
  return errors;
}

const open = (page: Page, label: string) =>
  page.evaluate((l) => (document.querySelector('sectile-viewer') as unknown as Viewer).open(l), label);
const part = (page: Page, place: 'steps' | 'overlay') => page.locator(`sectile-lightbox .ext-${place}`).filter({ hasText: place });
const pips = (page: Page) => page.getByTestId('lightbox-mark-steps');
/** What is left in the elements a part was given that are no longer in the page. */
const leftOver = (page: Page, place: 'steps' | 'overlay') => page.evaluate((p) =>
  (window as unknown as Probe).__hosts[p].filter((host) => !host.isConnected).map((host) => host.textContent), place);

test.describe('parts of the large view without their place', () => {
  test('a slide of one step, one of several, and back', async ({ page }) => {
    const errors = await setUp(page);
    await open(page, '0:02');
    await expect(page.getByTestId('lightbox-mark')).toHaveCount(1);
    await expect(page.locator('sectile-lightbox .ext-steps')).toHaveCount(0);
    await open(page, '0:03');
    await expect(part(page, 'steps')).toBeVisible();
    await expect(pips(page)).toBeVisible();
    await open(page, '0:02');
    await expect(page.locator('sectile-lightbox .ext-steps')).toHaveCount(0);
    expect(await leftOver(page, 'steps')).toEqual(['']);
    // The element comes back and is drawn anew.
    await open(page, '0:03');
    await expect(part(page, 'steps')).toBeVisible();
    await expect(pips(page)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('presenting and back', async ({ page }) => {
    const errors = await setUp(page);
    await open(page, '0:03');
    await expect(part(page, 'overlay')).toHaveCount(1);
    await page.getByTestId('lightbox-present').click();
    await expect(page.locator('sectile-lightbox .ext-overlay')).toHaveCount(0);
    await expect.poll(() => leftOver(page, 'overlay')).toEqual(['']);
    await page.keyboard.press('Escape');
    await expect(part(page, 'overlay')).toHaveCount(1);
    await expect(pips(page)).toBeVisible();
    expect(errors).toEqual([]);
  });
});

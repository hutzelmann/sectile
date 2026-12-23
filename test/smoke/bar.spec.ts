import { expect, test, type Page } from '@playwright/test';
import { installMarks } from './extensions.js';

// The host opens and closes the bar under the toolbar (openspec/changes/bar-control).

interface Mark { id: string | number; label: string; kind: string }
type Viewer = HTMLElement & {
  barOpen: boolean; marks: Mark[] | null; markKinds: { kind: string; tone?: string; hidden?: boolean }[] | null;
  hiddenMarkKinds: string[]; updateComplete: Promise<boolean>;
};

const later = Array.from({ length: 12 }, (_, i) => ({ id: i, label: `2:${String(i + 2).padStart(2, '0')}`, kind: 'later' }));
const legend = [{ kind: 'open', tone: 'warning' }, { kind: 'later', tone: 'neutral', hidden: true }];

/** Opens the standalone page, after `before` ran on the element as soon as it is defined. */
async function openDeck(page: Page, before?: string): Promise<void> {
  await page.addInitScript((source) => {
    const w = window as unknown as { __toggles?: unknown[]; __ready?: boolean };
    document.addEventListener('ready', () => { w.__ready = true; });
    document.addEventListener('bartoggle', (event) => { (w.__toggles ??= []).push((event as CustomEvent).detail); });
    if (source) {
      void customElements.whenDefined('sectile-viewer').then(() => {
        (new Function('viewer', source))(document.querySelector('sectile-viewer'));
      });
    }
  }, before ?? '');
  await page.goto('./');
  await installMarks(page);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
}

const run = (page: Page, source: string) => page.evaluate(async (code) => {
  const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
  const result = (new Function('viewer', code))(viewer);
  await viewer.updateComplete;
  return result;
}, source);
const toggles = (page: Page) => page.evaluate(() => (window as unknown as { __toggles?: unknown[] }).__toggles ?? []);
const stored = (page: Page) => page.evaluate(() => window.localStorage.getItem('sectile.changes'));
const button = (page: Page) => page.getByTestId('changes-toggle');

test.describe('the bar under the toolbar, for the host', () => {
  test('the host closes it: not kept, not told back', async ({ page }) => {
    await openDeck(page);
    expect(await run(page, 'return viewer.barOpen')).toBe(true);
    await run(page, `viewer.markKinds = ${JSON.stringify(legend)}; viewer.marks = ${JSON.stringify(later)};`);
    await expect(page.getByTestId('changes')).toBeVisible();
    await run(page, 'viewer.barOpen = false');
    await expect(page.getByTestId('changes')).toBeHidden();
    expect(await run(page, 'return viewer.barOpen')).toBe(false);
    expect(await toggles(page)).toEqual([]);
    expect(await stored(page)).toBeNull();
    // Writing what it already is changes nothing.
    await run(page, 'viewer.barOpen = false');
    expect(await toggles(page)).toEqual([]);
    // All kinds switched off: the flag without a number, and the name says what is off.
    await expect(button(page).locator('svg')).toHaveCount(1);
    await expect(page.getByTestId('marks-count')).toHaveCount(0);
    await expect(button(page)).toHaveAttribute('aria-label', 'Marks: show or hide the bar, 12 marks switched off');
    await expect(button(page)).toHaveAttribute('title', 'Marks: show or hide the bar, 12 marks switched off');
    // With marks shown the closed bar's button counts them.
    await run(page, `viewer.marks = ${JSON.stringify([...later, { id: 'o', label: '1:03', kind: 'open' }, { id: 'p', label: '1:05', kind: 'open' }])}`);
    await expect(page.getByTestId('marks-count')).toHaveText('2');
    await expect(button(page)).toHaveAttribute('aria-label', 'Marks: show or hide the bar');
    await expect(page.getByTestId('changes')).toBeHidden();
    // An empty list: the flag alone, "no marks".
    await run(page, 'viewer.marks = []');
    await expect(page.getByTestId('marks-count')).toHaveCount(0);
    await expect(button(page)).toHaveAttribute('aria-label', 'Marks: show or hide the bar, no marks');
  });

  test('written before the PDF is read, the bar starts closed', async ({ page }) => {
    await openDeck(page, `viewer.barOpen = false; viewer.markKinds = ${JSON.stringify(legend)}; viewer.marks = ${JSON.stringify(later)};`);
    await expect(button(page)).toBeVisible();
    await expect(button(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('changes')).toBeHidden();
    expect(await stored(page)).toBeNull();
  });

  test('the reader chooses with the button: told and kept', async ({ page }) => {
    await openDeck(page);
    await run(page, `viewer.markKinds = ${JSON.stringify(legend)}; viewer.marks = ${JSON.stringify(later)}; viewer.barOpen = false;`);
    await button(page).click();
    await expect(page.getByTestId('changes')).toBeVisible();
    expect(await toggles(page)).toEqual([{ open: true }]);
    expect(await stored(page)).toBe('1');
    expect(await run(page, 'return viewer.barOpen')).toBe(true);
    await button(page).click();
    expect(await toggles(page)).toEqual([{ open: true }, { open: false }]);
    expect(await stored(page)).toBe('0');
    // The next visit starts from the reader's choice; a host write is not kept.
    await run(page, 'viewer.barOpen = true');
    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    expect(await run(page, 'return viewer.barOpen')).toBe(false);
  });

  test('a page that never writes it sees the bar as before', async ({ page }) => {
    await openDeck(page);
    expect(await run(page, 'return viewer.barOpen')).toBe(true);
    await expect(page.getByTestId('changes')).toBeHidden(); // nothing to hold yet
    await run(page, `viewer.marks = ${JSON.stringify([{ id: 1, label: '1:03', kind: 'open' }])}`);
    await expect(page.getByTestId('changes')).toBeVisible();
    expect(await toggles(page)).toEqual([]);
  });
});

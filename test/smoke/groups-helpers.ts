/* Shared by the groups tests. */
import { expect, type Locator, type Page } from '@playwright/test';

/** Opens the standalone page and waits until the grid shows previews and all headings. */
export async function openDeck(page: Page, path = './'): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('ready', () => { (window as unknown as Record<string, unknown>).__ready = true; });
  });
  await page.goto(path);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
}

export interface Viewer {
  setZoom(zoom: number | { columns: number }): void;
  place: { slide: string; fraction?: number; offset?: number } | null;
  overlays: string;
  updateComplete: Promise<boolean>;
}

export const tile = (page: Page, label: string): Locator => page.locator(`.tile[data-label="${label}"]`);

export const heading = (page: Page, name: string): Locator => page.getByRole('heading', { name, exact: true });

/** The row of tiles that holds this slide. */
export const rowOf = (page: Page, label: string): Locator => page.locator('.row.tiles', { has: tile(page, label) });

/** Tiles per row, filling it exactly. */
export async function columns(page: Page, count: number): Promise<void> {
  await page.evaluate(async (n) => {
    const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
    viewer.setZoom({ columns: n });
    await viewer.updateComplete;
  }, count);
}

/** Scrolls so that the row of this slide is the first below the top. */
export async function show(page: Page, label: string): Promise<void> {
  await page.evaluate(async (slide) => {
    const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
    viewer.place = { slide, fraction: 0, offset: 80 };
    await viewer.updateComplete;
  }, label);
  await expect(tile(page, label).first()).toBeVisible();
}

/** Headings and slides of a row in the order of the page. */
export const order = (row: Locator): Promise<string[]> => row.evaluate((el) => [...el.children].flatMap((child) => (child.matches('.as-cell') ? [...child.children] : [child])).flatMap((child) => {
  if (/^H[1-6]$/.test(child.tagName)) return [`${child.tagName.toLowerCase()}:${child.querySelector('button')?.getAttribute('aria-label')}`];
  if (child.matches('.tile')) return [child.getAttribute('data-label') ?? ''];
  if (child.matches('.stub')) return ['stub'];
  if (child.matches('.ghost')) return ['placeholder'];
  return [];
}));

export interface TrayBox {
  left: number; right: number; top: number; bottom: number;
  /** Corner radii: top left, top right, bottom right, bottom left. */
  radius: string[];
  colour: string;
  joined: boolean;
  /** The piece that joins it to the part above: its height and its left edge on the page. */
  joinHeight: number;
  joinLeft: number;
}

/** The parts of the tray of a group that are in the page, by its name, from top to bottom. */
export const trays = (page: Page, name: string): Promise<TrayBox[]> => page.evaluate((title) => {
  const viewer = document.querySelector('sectile-viewer') as unknown as { model: { headings: { id: number; title: string }[] }; shadowRoot: ShadowRoot };
  const id = viewer.model.headings.find((heading) => heading.title === title)!.id;
  const out: TrayBox[] = [];
  for (const tray of viewer.shadowRoot.querySelectorAll<HTMLElement>(`.tray[data-tray="${id}"]`)) {
    const box = tray.getBoundingClientRect();
    const style = getComputedStyle(tray);
    const before = getComputedStyle(tray, '::before');
    const joined = tray.classList.contains('joined');
    out.push({
      left: box.left, right: box.right, top: box.top, bottom: box.bottom,
      radius: [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius],
      colour: style.backgroundColor, joined,
      joinHeight: joined ? parseFloat(before.height) : 0, joinLeft: joined ? box.left + parseFloat(before.left) : 0,
    });
  }
  return out.sort((a, b) => a.top - b.top);
}, name);

export const box = async (locator: Locator) => {
  const b = (await locator.boundingBox())!;
  return { left: b.x, right: b.x + b.width, top: b.y, bottom: b.y + b.height };
};

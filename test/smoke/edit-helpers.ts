/* Shared by the tests of editing sections. */
import { expect, type Locator, type Page } from '@playwright/test';

export const block = (file: string, pages: number, chapter = 'Networks') => `file: ${file}\npages: ${pages}\n1 ${chapter}\n  2 Rigging\n    2 Plain page 2\n  3 Switching\n    3 Plain page 3\n4 Storage\n  4 Plain page 4\n`;
export const answer = (...blocks: string[]) => `\`\`\`\nsectile: 1\n${blocks.join('\n')}\`\`\`\n`;

/** The headings the viewer shows: level and name. */
export const headings = (page: Page) => page.evaluate(() =>
  (document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model?.headings ?? []).map((heading) => `${heading.rank} ${heading.title}`));

/** The viewer shown: the web page may keep others beside it, hidden, and they hold the same controls. */
const shown = (page: Page) => page.locator('sectile-viewer:not([hidden])');

export const edit = (page: Page) => shown(page).getByTestId('edit-tool');
export const line = (page: Page) => shown(page).getByTestId('edit-said');
export const undo = (page: Page) => shown(page).getByTestId('edit-undo');
export const done = (page: Page) => shown(page).getByTestId('edit-done');
export const name = (page: Page) => shown(page).getByTestId('edit-name');
/** The row of a heading in the table of contents while editing. */
export const row = (page: Page, title: string) => shown(page).locator('.edit-row', { has: page.locator('.edit-entry', { hasText: new RegExp(`^${title}$`) }) });
export const more = (page: Page, title: string) => row(page, title).getByTestId('edit-more');
export const item = (page: Page, action: 'rename' | 'up' | 'down' | 'remove' | 'part'): Locator => shown(page).locator(`[data-testid="edit-menu"] [data-action="${action}"]`);

/** "Section here" in the line of editing. */
export const here = (page: Page) => shown(page).getByTestId('edit-here');
/** Starts a section as a reader does: the page with this label is selected, then "Section here". */
export async function startAt(page: Page, label: string): Promise<void> {
  await shown(page).locator(`.tile[data-label="${label}"] .thumb`).first().click();
  await here(page).click();
}

/** The first greyed page drawn at which no section begins yet. */
export async function greyedFree(page: Page): Promise<Locator> {
  const frame = await page.evaluate(() => {
    const viewer = document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!;
    const begun = new Set(viewer.model!.headings.map((heading) => heading.frameIndex));
    return [...viewer.shadowRoot!.querySelectorAll<HTMLElement>('.tile.dim')].map((tile) => Number(tile.dataset.frame)).find((index) => !begun.has(index));
  });
  return shown(page).locator(`.tile[data-frame="${frame}"] .thumb`).first();
}

/** Begins editing with "Edit" in the toolbar, which is pressed for as long as it lasts. */
export async function startEditing(page: Page): Promise<void> {
  await edit(page).click();
  await expect(done(page)).toBeVisible();
  await expect(edit(page)).toHaveAttribute('aria-pressed', 'true');
}

/** The button beside "Section here" that opens the levels, the menu, and one of its entries by its word. */
export const levelButton = (page: Page) => shown(page).getByTestId('edit-level');
export const levels = (page: Page) => shown(page).getByTestId('edit-levels');
export const level = (page: Page, word: string): Locator => levels(page).locator(`[data-level="${word}"]`);
/** The page with this label, to click or tap. */
export const tile = (page: Page, label: string): Locator => shown(page).locator(`.tile[data-label="${label}"] .thumb`).first();

/** Starts a heading of a level as a reader does: the page is selected, the menu opened, the level pressed, the name typed. */
export async function startLevel(page: Page, label: string, word: string, called: string): Promise<void> {
  await tile(page, label).click();
  await levelButton(page).click();
  await level(page, word).click();
  await expect(name(page)).toBeFocused();
  await name(page).fill(called);
  await page.keyboard.press('Enter');
}

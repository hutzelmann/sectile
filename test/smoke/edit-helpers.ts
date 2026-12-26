/* Shared by the tests of editing sections. */
import { expect, type Locator, type Page } from '@playwright/test';

export const block = (file: string, pages: number, chapter = 'Networks') => `file: ${file}\npages: ${pages}\n1 ${chapter}\n  2 Rigging\n    2 Plain page 2\n  3 Switching\n    3 Plain page 3\n4 Storage\n  4 Plain page 4\n`;
export const answer = (...blocks: string[]) => `\`\`\`\nsectile: 1\n${blocks.join('\n')}\`\`\`\n`;

/** The headings the viewer shows: level and name. */
export const headings = (page: Page) => page.evaluate(() =>
  (document.querySelector('sectile-viewer')?.model?.headings ?? []).map((heading) => `${heading.rank} ${heading.title}`));

export const edit = (page: Page) => page.getByTestId('edit-start');
export const line = (page: Page) => page.getByTestId('edit-said');
export const undo = (page: Page) => page.getByTestId('edit-undo');
export const done = (page: Page) => page.getByTestId('edit-done');
export const name = (page: Page) => page.getByTestId('edit-name');
/** The row of a heading in the table of contents while editing. */
export const row = (page: Page, title: string) => page.locator('.edit-row', { has: page.locator('.edit-entry', { hasText: new RegExp(`^${title}$`) }) });
export const more = (page: Page, title: string) => row(page, title).getByTestId('edit-more');
export const item = (page: Page, action: 'rename' | 'up' | 'down' | 'remove'): Locator => page.locator(`[data-testid="edit-menu"] [data-action="${action}"]`);

/** Opens the table of contents and begins editing. */
export async function startEditing(page: Page): Promise<void> {
  if (!await edit(page).isVisible()) await page.getByTestId('toc-toggle').click();
  await edit(page).click();
  await expect(done(page)).toBeVisible();
}

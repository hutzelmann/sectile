/* Shared by the watch tests. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page } from '@playwright/test';

export const repo = fileURLToPath(new URL('../..', import.meta.url));

/** A size as the viewer writes it, for the fixtures, which are all below 1 MB. */
export const kB = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e3))}\u00a0kB`;

export const fixture = (name: string) => readFileSync(join(repo, 'test/fixtures/out', name));

export const tile = (page: Page, label: string) => page.locator(`.tile[data-label="${label}"]`);

/** Brings the slide with this label into view. */
export const goTo = (page: Page, label: string) => page.evaluate((l) =>
  (document.querySelector('sectile-viewer') as unknown as { goTo(label: string): boolean }).goTo(l), label);

export const summaryText = (page: Page) => page.getByTestId('changes-summary');

/** The menu of what the slides are compared with, and choosing in it. */
export const since = (page: Page) => page.getByTestId('since');

export const sinceMenu = (page: Page) => page.getByTestId('since-menu');

export async function chooseSince(page: Page, value: string): Promise<void> {
  await since(page).click();
  await sinceMenu(page).locator(`[data-value="${value}"]`).click();
  await expect(sinceMenu(page)).toBeHidden();
}

import type { Page } from '@playwright/test';

/**
 * Gives files to the file chooser that an action opens. The browser starts to watch for choosers when it is first
 * asked to; on a busy machine an action sent right behind that can come first, and the chooser
 * is then missed. A round trip through two frames lies between the two.
 */
export async function chooseAfter(page: Page, action: () => Promise<unknown>, files: string | string[]): Promise<void> {
  const waiting = page.waitForEvent('filechooser');
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await action();
  await (await waiting).setFiles(files);
}

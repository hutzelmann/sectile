import { expect, test, type Locator, type Page } from '@playwright/test';

/** Without a finger nothing of the long press shows: the mouse selects as it did. */
const selection = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer')!.selection);

async function openDeck(page: Page, file = 'plain.pdf'): Promise<void> {
  await page.goto(`./?file=${encodeURIComponent(file)}`);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
}

async function middle(target: Locator): Promise<{ x: number; y: number }> {
  const box = (await target.boundingBox())!;
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
}

test.describe('where a long press changes nothing', () => {
  test('a mouse held on a page selects on its click as before, and no hint of a finger is shown', async ({ page }) => {
    await openDeck(page);
    await expect(page.getByTestId('note')).toBeHidden();
    const at = await middle(page.locator('.thumb').nth(1));
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.waitForTimeout(700);
    expect(await selection(page)).toBe('');
    await page.mouse.up();
    expect(await selection(page)).toBe('2');
    await expect(page.getByTestId('selection')).toBeHidden();
    await expect(page.getByTestId('touch-help')).toBeHidden();
    await expect(page.getByTestId('note')).not.toContainText('Tap');
  });
});

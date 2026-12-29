import { expect, type Page } from '@playwright/test';
import { card, cards, open, pick, test } from './web-helpers.js';

/**
 * The list is drawn anew when the last first page is read and the PDFs turn out to be parts of one
 * group, which it then suggests. What the reader has open in it by then (the menu of a card, the field for a name) stays.
 * The moment is forced: the reading waits until the test lets it go.
 */
async function held(page: Page): Promise<() => void> {
  let go = () => {};
  const wait = new Promise<void>((resolve) => { go = resolve; });
  await page.route('**/pdf.worker.js', async (route) => { await wait; await route.continue(); });
  return go;
}

/** Every first page is read, and what the page does after that (drawing the list, moving the focus) is over. */
const allRead = (page: Page) => page.evaluate(async () => {
  const { state } = await import(String('./state.js')) as { state: { entries: { probed: boolean; done: Promise<unknown> }[] } };
  await Promise.all(state.entries.map((entry) => entry.done));
  if (!state.entries.every((entry) => entry.probed)) throw new Error('not every first page was read');
  await new Promise((resolve) => setTimeout(resolve, 100));
});

const itemOf = (page: Page, name: string) => page.locator('#shelves li', { has: card(page, name) });

test.describe('what is open in the list while PDFs are read', () => {
  for (const name of ['talk_part1.pdf', 'talk_part2.pdf']) {
    test(`the menu of the card of ${name} stays open, and its entry does what it says`, async ({ page }) => {
      const go = await held(page);
      await open(page);
      await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
      await expect(cards(page)).toHaveCount(2);
      await itemOf(page, name).getByTestId('move').click();
      await expect(page.locator('.move-menu')).toBeVisible();
      go();
      await allRead(page);
      // The suggestion to group the two waits: drawn now, the list would take the menu away.
      await expect(page.locator('.move-menu [role="menuitem"]').first()).toBeFocused();
      await expect(page.locator('.move-menu')).toBeVisible();
      await page.locator('.move-menu').getByTestId('remove').click();
      await expect(cards(page)).toHaveCount(1);
      await expect(page.locator('.move-menu')).toHaveCount(0);
    });
  }

  test('the menu closed without a choice, the list follows, and the focus is on the button of the menu', async ({ page }) => {
    const go = await held(page);
    await open(page);
    await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
    await expect(cards(page)).toHaveCount(2);
    await itemOf(page, 'talk_part2.pdf').getByTestId('move').click();
    go();
    await allRead(page);
    await expect(page.locator('.move-menu')).toBeVisible();
    await expect(page.getByTestId('group-these')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('group-these')).toBeVisible();
    await expect(itemOf(page, 'talk_part2.pdf').getByTestId('move')).toBeFocused();
  });

  test('a press beside the open menu closes it and does nothing else; the list follows', async ({ page }) => {
    const go = await held(page);
    await open(page);
    await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
    await expect(cards(page)).toHaveCount(2);
    await itemOf(page, 'talk_part2.pdf').getByTestId('move').click();
    go();
    await allRead(page);
    await expect(page.locator('.move-menu')).toBeVisible();
    await card(page, 'talk_part1.pdf').click();
    await expect(page.locator('.move-menu')).toHaveCount(0);
    // The press went no further than the menu: the suggestion that waited shows, and no PDF is opened.
    await expect(page.getByTestId('group-these')).toBeVisible();
    await expect(page.locator('sectile-viewer:not([hidden])')).toHaveCount(0);
    // The next press is the reader's own: the card opens.
    await card(page, 'talk_part1.pdf').click();
    await expect(page.locator('sectile-viewer:not([hidden])')).toBeVisible();
  });

  test('a name being typed stays, with the focus in its field', async ({ page }) => {
    const go = await held(page);
    await open(page);
    await pick(page, 'talk_part1.pdf', 'talk_part2.pdf');
    await expect(cards(page)).toHaveCount(2);
    await itemOf(page, 'talk_part2.pdf').getByTestId('move').click();
    await page.getByTestId('card-rename').click();
    await page.getByTestId('card-name').fill('Second half');
    go();
    await allRead(page);
    await expect(page.getByTestId('card-name')).toBeFocused();
    await expect(page.getByTestId('card-name')).toHaveValue('Second half');
    await page.keyboard.type(' of two');
    await page.keyboard.press('Enter');
    await expect(page.locator('#shelves')).toContainText('Second half of two');
    // With the name kept, the list shows the suggestion that waited.
    await expect(page.getByTestId('group-these')).toBeVisible();
  });
});

import { expect, type Locator, type Page } from '@playwright/test';
import { chapters, keepOn, kept } from './keep-helpers.js';
import { card, cards, covered, group, open, pick, removeCard, status, test } from './web-helpers.js';

const itemOf = (page: Page, name: string) => page.locator('#shelves li', { has: page.locator(`[data-name="${name}"]`) });
const menuOf = (page: Page, name: string) => itemOf(page, name).getByTestId('move');
const menu = (page: Page) => page.locator('.move-menu');
/** The file names of the cards, in the order of the list. */
const names = (page: Page) => page.locator('#shelves li [data-name]').evaluateAll((all) => all.map((one) => one.getAttribute('data-name') ?? ''));
const middle = async (target: Locator) => {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const colour = (target: Locator) => target.evaluate((element) => getComputedStyle(element).color);

async function two(page: Page): Promise<void> {
  await open(page);
  await pick(page, 'talk_part1.pdf', 'plain.pdf');
  await covered(page, 2);
}

test.describe('the press that closes a menu does nothing else', () => {
  test('with a mouse: on a card it is spent, and the next press acts; on "Remove all" in the bar it acts at once', async ({ page }) => {
    await two(page);
    await menuOf(page, 'plain.pdf').click();
    await expect(menu(page)).toBeVisible();
    await card(page, 'talk_part1.pdf').click();
    await expect(menu(page)).toHaveCount(0);
    await expect(page.locator('sectile-viewer')).toHaveCount(0);
    await expect(cards(page)).toHaveCount(2);
    // A control of the bar is pressed on purpose: the menu closes and "Remove all" removes, with that one press.
    await menuOf(page, 'plain.pdf').click();
    await expect(menu(page)).toBeVisible();
    await page.getByTestId('remove-all').click();
    await expect(menu(page)).toHaveCount(0);
    await expect(cards(page)).toHaveCount(0);
  });

  test('a press on the same "…" closes its menu, one on another "…" opens that one, and a key still presses', async ({ page }) => {
    await two(page);
    await menuOf(page, 'plain.pdf').click();
    await expect(menu(page)).toBeVisible();
    await menuOf(page, 'plain.pdf').click();
    await expect(menu(page)).toHaveCount(0);
    await expect(menuOf(page, 'plain.pdf')).toHaveAttribute('aria-expanded', 'false');
    await menuOf(page, 'plain.pdf').click();
    await menuOf(page, 'talk_part1.pdf').click();
    await expect(menu(page)).toHaveCount(1);
    await expect(menuOf(page, 'talk_part1.pdf')).toHaveAttribute('aria-expanded', 'true');
    await expect(menuOf(page, 'plain.pdf')).toHaveAttribute('aria-expanded', 'false');
    // A press that ended in no click (the pointer left the window) holds nothing back from the keyboard.
    await page.mouse.move(5, 5);
    await page.mouse.down();
    await expect(menu(page)).toHaveCount(0);
    await page.getByTestId('remove-all').focus();
    await page.keyboard.press('Enter');
    await expect(cards(page)).toHaveCount(0);
  });

  test.describe('by touch', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('a tap on a card beside the menu closes it and opens nothing; a second tap on "…" closes it too; "Remove all" acts at once', async ({ page }) => {
      await two(page);
      // The menu of the last card: it lies over nothing that is tapped here.
      await menuOf(page, 'talk_part1.pdf').tap();
      await expect(menu(page)).toBeVisible();
      await card(page, 'plain.pdf').tap();
      await expect(menu(page)).toHaveCount(0);
      await expect(page.locator('sectile-viewer')).toHaveCount(0);
      await menuOf(page, 'plain.pdf').tap();
      await expect(menu(page)).toBeVisible();
      await menuOf(page, 'plain.pdf').tap();
      await expect(menu(page)).toHaveCount(0);
      await menuOf(page, 'plain.pdf').tap();
      await expect(menu(page)).toBeVisible();
      await page.getByTestId('remove-all').tap();
      await expect(menu(page)).toHaveCount(0);
      await expect(cards(page)).toHaveCount(0);
    });

    test('a tap beside the dialog presses nothing under it', async ({ page }) => {
      await two(page);
      await page.getByTestId('ask-open').tap();
      await expect(page.getByTestId('ask-dialog')).toBeVisible();
      // On a phone the dialog is a sheet over the whole screen: its backdrop shows on a wider one.
      await page.setViewportSize({ width: 900, height: 844 });
      const beside = await middle(page.getByTestId('remove-all'));
      await page.touchscreen.tap(beside.x, beside.y);
      await expect(cards(page)).toHaveCount(2);
    });
  });

  test('a click beside the dialog presses nothing under it', async ({ page }) => {
    await two(page);
    const under = await middle(page.getByTestId('remove-all'));
    await page.getByTestId('ask-open').click();
    await expect(page.getByTestId('ask-dialog')).toBeVisible();
    await page.mouse.click(under.x, under.y);
    await page.getByTestId('ask-close').click();
    await expect(page.getByTestId('ask-dialog')).toBeHidden();
    await expect(cards(page)).toHaveCount(2);
  });
});

test.describe('removing in the list', () => {
  test('one PDF has the same menu as several; one that cannot be opened keeps its cross', async ({ page }) => {
    await open(page);
    await pick(page, 'plain.pdf', 'locked.pdf');
    await covered(page, 1);
    await expect(page.getByTestId('card-problem')).toBeVisible();
    await expect(itemOf(page, 'locked.pdf').getByRole('button', { name: 'Remove locked.pdf' })).toBeVisible();
    await expect(itemOf(page, 'locked.pdf').getByTestId('move')).toHaveCount(0);
    await itemOf(page, 'locked.pdf').getByTestId('remove').click();
    await expect(page.locator('#shelves li')).toHaveCount(1);
    await expect(menuOf(page, 'plain.pdf')).toHaveAccessibleName('Move or remove plain.pdf');
    await menuOf(page, 'plain.pdf').click();
    await expect(menu(page).getByRole('menuitem')).toHaveText(['Start a group with this PDF', 'Rename', 'Remove']);
    await menu(page).getByTestId('remove').click();
    await expect(status(page)).toContainText('Removed plain.pdf.');
    // The one place that names the key of the list.
    await expect(page.getByTestId('undo')).toHaveAttribute('title', 'Undo (Ctrl+Z)');
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(1);
  });

  test('the note with "Undo" stays, can be closed, and the list scrolls clear of it', async ({ page }) => {
    await page.clock.install();
    await page.setViewportSize({ width: 1280, height: 420 });
    await open(page);
    await pick(page, 'talk_part1.pdf', 'talk_part2.pdf', 'plain.pdf', 'small.pdf');
    await covered(page, 4);
    await removeCard(page, 'small.pdf');
    await page.clock.fastForward(10 * 60 * 1000);
    await expect(page.getByTestId('undo')).toBeVisible();
    // At the lower edge of the window while the list is longer than it.
    const edge = async () => (await status(page).boundingBox())!;
    expect(Math.round((await edge()).y + (await edge()).height)).toBe(420);
    // Scrolled to its end, the page shows the last PDF and all below it above the note.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const last = (await page.locator('#shelves li').last().boundingBox())!;
    const foot = (await page.locator('footer').boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual((await edge()).y);
    expect(foot.y + foot.height).toBeLessThanOrEqual((await edge()).y + 1);
    // The cross closes it; the focus goes back to where it was, and the PDF stays removed.
    await page.getByTestId('add').focus();
    await page.getByTestId('status-close').click();
    await expect(status(page)).toBeEmpty();
    await expect(page.getByTestId('add')).toBeFocused();
    await expect(cards(page)).toHaveCount(3);
  });

  test('the note of "Remove all" stays on the start page, and PDFs added do not end it: "Undo" brings all back beside them', async ({ page }) => {
    await page.clock.install();
    await two(page);
    await page.getByTestId('remove-all').click();
    await page.clock.fastForward(10 * 60 * 1000);
    await expect(page.getByTestId('undo')).toBeVisible();
    await expect(page.getByTestId('status-close')).toBeVisible();
    await pick(page, 'small.pdf');
    await expect(cards(page)).toHaveCount(1);
    await expect(status(page)).toContainText('Removed 2 PDFs.');
    // "Remove all" is one step.
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(3);
    expect((await names(page)).sort()).toEqual(['plain.pdf', 'small.pdf', 'talk_part1.pdf']);
    await expect(page.getByTestId('undo')).toHaveCount(0);
  });

  test('"Undo" takes back one removal after the other, each PDF at its place, and keeps what was done since', async ({ page }) => {
    await open(page);
    await pick(page, 'talk_part1.pdf', 'plain.pdf', 'small.pdf', 'sheet.pdf');
    await covered(page, 4);
    const before = await names(page);
    const without = (...gone: string[]) => before.filter((name) => !gone.includes(name));
    await removeCard(page, 'plain.pdf');
    await expect(status(page)).toHaveText(/^Removed plain\.pdf\.Undo/);
    await removeCard(page, 'small.pdf');
    await expect(status(page)).toContainText('Removed small.pdf. 2 removals can be undone.');
    await removeCard(page, 'talk_part1.pdf');
    await expect(status(page)).toContainText('Removed talk_part1.pdf. 3 removals can be undone.');
    // A PDF added meanwhile ends nothing, and stays.
    await pick(page, 'handout.pdf');
    await expect(cards(page)).toHaveCount(2);
    await expect(status(page)).toContainText('3 removals can be undone.');
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(3);
    const rest = async () => (await names(page)).filter((name) => name !== 'handout.pdf');
    expect(await rest()).toEqual(without('plain.pdf', 'small.pdf'));
    await expect(status(page)).toContainText('Removed small.pdf. 2 removals can be undone.');
    await page.keyboard.press('Control+z');
    await expect(cards(page)).toHaveCount(4);
    expect(await rest()).toEqual(without('plain.pdf'));
    await expect(status(page)).toHaveText(/^Removed plain\.pdf\.Undo/);
    await page.keyboard.press('Control+z');
    await expect(cards(page)).toHaveCount(5);
    expect(await rest()).toEqual(before);
    await expect(status(page)).toBeEmpty();
  });

  test('a move has its own "Undo"; the removals before it are offered again after it, and with the next removal once the note is closed', async ({ page }) => {
    await open(page);
    await pick(page, 'talk_part1.pdf', 'plain.pdf', 'small.pdf');
    await covered(page, 3);
    await removeCard(page, 'small.pdf');
    await menuOf(page, 'plain.pdf').click();
    await menu(page).locator('[data-move="begin"]').click();
    await expect(status(page)).not.toContainText('Removed');
    // Taken back, the move leaves the line to the removal; so does its cross.
    await page.keyboard.press('Control+z');
    await expect(status(page)).toHaveText(/^Removed small\.pdf\.Undo/);
    await expect(cards(page)).toHaveCount(2);
    await menuOf(page, 'plain.pdf').click();
    await menu(page).locator('[data-move="begin"]').click();
    await page.getByTestId('status-close').click();
    await expect(status(page)).toHaveText(/^Removed small\.pdf\.Undo/);
    // The cross of the removal only hides the note: what is removed next is offered with it, counted.
    await expect(page.getByTestId('status-close')).toHaveAccessibleName('Close this message');
    await page.getByTestId('status-close').click();
    await expect(status(page)).toBeEmpty();
    await removeCard(page, 'plain.pdf');
    // The note calls the PDF what its card calls it: in a group, without the ending.
    await expect(status(page)).toContainText('Removed plain. 2 removals can be undone.');
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(2);
    await expect(status(page)).toHaveText(/^Removed small\.pdf\.Undo/);
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(3);
    await expect(status(page)).toBeEmpty();
  });

  test('the cross and Escape only hide the note: it stays away while nothing is removed, Ctrl+Z still takes the removals back, and shows what is left', async ({ page }) => {
    await open(page);
    await pick(page, 'talk_part1.pdf', 'plain.pdf', 'small.pdf', 'sheet.pdf');
    await covered(page, 4);
    await removeCard(page, 'small.pdf');
    await removeCard(page, 'plain.pdf');
    await expect(status(page)).toContainText('2 removals can be undone.');
    await page.getByTestId('undo').focus();
    await page.keyboard.press('Escape');
    await expect(status(page)).toBeEmpty();
    // The line empties after something else was said: the hidden note does not come back by itself.
    await pick(page, 'handout.pdf');
    await expect(cards(page)).toHaveCount(3);
    await menuOf(page, 'sheet.pdf').click();
    await menu(page).locator('[data-move="begin"]').click();
    await expect(page.getByTestId('undo')).toBeVisible();
    await page.getByTestId('status-close').click();
    await expect(status(page)).toBeEmpty();
    // Ctrl+Z takes back the last removal all the same, and the note says the one that is left.
    await page.keyboard.press('Control+z');
    await expect(cards(page)).toHaveCount(4);
    await expect(card(page, 'plain.pdf')).toBeVisible();
    await expect(status(page)).toHaveText(/^Removed small\.pdf\.Undo/);
    await page.getByTestId('status-close').click();
    await expect(status(page)).toBeEmpty();
    await page.keyboard.press('Control+z');
    await expect(cards(page)).toHaveCount(5);
    await expect(status(page)).toBeEmpty();
    // Nothing is left to take back.
    await page.keyboard.press('Control+z');
    await expect(cards(page)).toHaveCount(5);
  });

  test('in a kept list each PDF brought back is kept again, also after a reload', async ({ page }) => {
    await chapters(page);
    await keepOn(page);
    const all = await names(page);
    await removeCard(page, all[1]);
    await removeCard(page, all[3]);
    await expect(status(page)).toContainText(`Removed Backups, also from this device. Your file stays untouched. 2 removals can be undone.`);
    await pick(page, 'plain.pdf');
    await expect(cards(page)).toHaveCount(3);
    await page.getByTestId('undo').click();
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(5);
    await kept(page);
    await page.reload();
    await page.getByTestId('kept-open').click();
    await expect(cards(page)).toHaveCount(5);
    expect((await names(page)).sort()).toEqual([...all, 'plain.pdf'].sort());
  });

  test('Tab reaches "Undo" before the list, not behind the footer', async ({ page }) => {
    await two(page);
    await removeCard(page, 'plain.pdf');
    await page.getByTestId('add').focus();
    // Backwards from the bar: "Remove all", the cross of the note, "Undo".
    for (let step = 0; step < 3; step++) await page.keyboard.press('Shift+Tab');
    await expect(page.getByTestId('undo')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('status-close')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('remove-all')).toBeFocused();
    // Drawn at the lower edge all the same, below the footer.
    const foot = (await page.locator('footer').boundingBox())!;
    expect((await status(page).boundingBox())!.y).toBeGreaterThanOrEqual(foot.y + foot.height - 1);
  });

  for (const key of ['Control+z', 'Meta+z']) {
    test(`${key} presses the "Undo" that is shown, and not while a name is typed`, async ({ page }) => {
      await two(page);
      await removeCard(page, 'plain.pdf');
      await expect(cards(page)).toHaveCount(1);
      // In a field the key takes back what was typed there.
      await menuOf(page, 'talk_part1.pdf').click();
      await page.getByTestId('card-rename').click();
      await page.getByTestId('card-name').fill('Other');
      await page.keyboard.press(key);
      await expect(page.getByTestId('card-name')).toBeFocused();
      await expect(cards(page)).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('card-name')).toHaveCount(0);
      await expect(page.getByTestId('undo')).toBeVisible();
      await page.keyboard.press(key);
      await expect(cards(page)).toHaveCount(2);
      await expect(card(page, 'plain.pdf')).toBeFocused();
      await expect(page.getByTestId('undo')).toHaveCount(0);
      // Nothing to take back: the key does nothing.
      await page.keyboard.press(key);
      await expect(cards(page)).toHaveCount(2);
      // "Remove all" from the start page too.
      await page.getByTestId('remove-all').click();
      await expect(page.getByTestId('choose')).toBeFocused();
      await page.keyboard.press(key);
      await expect(cards(page)).toHaveCount(2);
    });
  }

  test('every button that removes has one look, and "Remove" is told from "Cancel"', async ({ page }) => {
    await chapters(page);
    await group(page);
    await keepOn(page);
    const plain = await colour(page.getByTestId('add'));
    const red = await colour(page.getByTestId('remove-all'));
    expect(red).not.toBe(plain);
    expect(red).not.toBe(await colour(page.getByTestId('lecture-rename')));
    await page.locator('#shelves').getByTestId('move').first().click();
    expect(await colour(menu(page).getByTestId('remove'))).toBe(red);
    expect(await colour(menu(page).getByTestId('card-rename'))).toBe(plain);
    await page.keyboard.press('Escape');
    await kept(page);
    await page.reload();
    await page.getByTestId('kept-remove').click();
    expect(await colour(page.getByTestId('kept-remove-yes'))).toBe(red);
    expect(await colour(page.getByTestId('kept-remove-no'))).toBe(plain);
  });
});

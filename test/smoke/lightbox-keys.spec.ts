/* The keys of the lightbox are those of the presentation. */
import { expect, test, type Page } from '@playwright/test';

const dialog = (page: Page) => page.locator('sectile-lightbox dialog');
const note = (page: Page) => page.getByTestId('lightbox-note');
const full = (page: Page) => page.locator('sectile-lightbox .stage').evaluate((el) => el.matches(':fullscreen'));

/** Opens the deck of the fixtures and a slide of it in the lightbox. */
async function open(page: Page, label: string, step = 0): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('ready', () => { (window as unknown as Record<string, unknown>).__ready = true; });
  });
  await page.goto('./');
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
  await page.evaluate(([l, s]) => (document.querySelector('sectile-viewer') as unknown as {
    open(label: string, step: number): boolean;
  }).open(l as string, s as number), [label, step]);
  await expect(dialog(page)).toHaveAttribute('open', '');
}

/** The slide and step on the screen, as "0:03 2/3". */
async function at(page: Page, expected: string): Promise<void> {
  await expect.poll(() => page.locator('sectile-lightbox .where').evaluate((where) => {
    const steps = where.querySelector('.steps')?.textContent?.replace(/^step (\d+) of (\d+)$/, '$1/$2');
    return where.querySelector('[data-testid=lightbox-label]')!.textContent + (steps ? ` ${steps}` : '');
  })).toBe(expected);
}

/** Presses one key after the other, each leading to the slide named. */
async function walk(page: Page, keys: readonly (readonly [string, string])[]): Promise<void> {
  for (const [key, expected] of keys) {
    await page.keyboard.press(key);
    await at(page, expected);
  }
}

test.describe('keys of the lightbox', () => {
  test('step as in the presentation, right after opening (scenario: Keys as in the presentation)', async ({ page }) => {
    await open(page, '0:03');
    await at(page, '0:03 1/3');
    await walk(page, [
      ['Space', '0:03 2/3'], ['Enter', '0:03 3/3'], ['Backspace', '0:03 2/3'], ['Shift+Space', '0:03 1/3'],
      ['n', '0:03 2/3'], ['p', '0:03 1/3'], ['ArrowDown', '0:03 2/3'], ['ArrowDown', '0:03 3/3'], ['ArrowUp', '0:03 2/3'],
      ['PageDown', '0:03 3/3'], ['PageUp', '0:03 2/3'], ['ArrowRight', '0:03 3/3'], ['ArrowLeft', '0:03 2/3'], ['Home', '1'],
    ]);
    await page.keyboard.press('End');
    await expect(page.locator('sectile-lightbox .nav.next')).toHaveAttribute('aria-disabled', 'true');
  });

  test('keeps a selection of several slides when pages are turned and the lightbox closes (scenario: Several selected)', async ({ page }) => {
    await open(page, '0:02');
    await page.keyboard.press('Escape');
    await page.locator('.tile[data-label="0:02"] .thumb').click();
    await page.locator('.tile[data-label="0:04"] .thumb').click({ modifiers: ['ControlOrMeta'] });
    await expect(page.getByTestId('selection-toggle').locator('.count')).toHaveText('2');
    await page.locator('.tile[data-label="0:05"] .thumb').dblclick();
    await expect(dialog(page)).toHaveAttribute('open', '');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await expect(page.getByTestId('selection-toggle').locator('.count')).toHaveText('2');
    for (const label of ['0:02', '0:04']) await expect(page.locator(`.tile[data-label="${label}"]`)).toHaveClass(/selected/);
  });

  test('says where one is, counted in slides and not in their steps (scenario: 3 of 62)', async ({ page }) => {
    await open(page, '0:03');
    const place = page.getByTestId('lightbox-place');
    const total = await page.evaluate(() => document.querySelector<HTMLElement & { model: { frames: unknown[] } }>('sectile-viewer')!.model.frames.length);
    const index = await page.evaluate(() => {
      const { frames } = document.querySelector<HTMLElement & { model: { frames: { label: string }[] } }>('sectile-viewer')!.model;
      return frames.findIndex((frame) => frame.label === '0:03');
    });
    await expect(place).toHaveText(`${index + 1} of ${total}`);
    // A step of the same slide does not count on.
    await page.keyboard.press('Space');
    await at(page, '0:03 2/3');
    await expect(place).toHaveText(`${index + 1} of ${total}`);
    // The step in words, the card's number after the place where it says something else, and all of it in the name.
    await expect(page.locator('sectile-lightbox .steps')).toHaveText('step 2 of 3');
    await expect(page.getByTestId('lightbox-label')).toBeVisible();
    await expect(dialog(page)).toHaveAttribute('aria-label', `Slide 0:03, ${index + 1} of ${total}, step 2 of 3`);
    await page.keyboard.press('End');
    await expect(place).toHaveText(`${total} of ${total}`);
    // Not in the presentation.
    await page.keyboard.press('f');
    await expect(page.getByTestId('present-leave')).toBeAttached();
    await expect(place).toHaveCount(0);
  });

  test('go by a whole slide with Shift and any arrow (scenario: By whole slides)', async ({ page }) => {
    await open(page, '0:03');
    await walk(page, [
      ['Shift+ArrowRight', '0:04'], ['Shift+ArrowLeft', '0:03 3/3'], ['Shift+ArrowDown', '0:04'], ['Shift+ArrowUp', '0:03 3/3'],
    ]);
    await page.keyboard.press('f');
    await expect.poll(() => full(page)).toBe(true);
    await walk(page, [['Shift+ArrowRight', '0:04'], ['Shift+ArrowLeft', '0:03 3/3']]);
  });

  test('take a slide number and Enter, also with a button focused (scenario: Going to a slide)', async ({ page }) => {
    await open(page, '0:03');
    // The button keeps the focus after the click.
    await page.getByRole('button', { name: 'Next' }).click();
    await at(page, '0:03 2/3');
    await page.keyboard.type('2:05');
    await expect(note(page)).toHaveText('Go to slide 2:05');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('lightbox-label')).toHaveText('2:05');
    await expect(note(page)).toBeHidden();
    await page.keyboard.type('99');
    await page.keyboard.press('Enter');
    await expect(note(page)).toHaveText('Slide 99 was not found.');
    // Stepping drops what was typed.
    await page.keyboard.type('1');
    await page.keyboard.press('ArrowRight');
    await expect(note(page)).toBeHidden();
  });

  test('leave the screen as it is and Escape closes, also while typing (scenario: Only in the presentation)', async ({ page }) => {
    await open(page, '0:03');
    for (const key of ['b', 'w', '.', ',']) await page.keyboard.press(key);
    await expect(page.getByTestId('present-blank')).toHaveCount(0);
    await at(page, '0:03 1/3');
    await page.keyboard.type('2');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { open(label: string): boolean }).open('0:04'));
    await expect(note(page)).toBeHidden();
  });

  test('leave Enter and Space to a focused button (scenario: A focused control)', async ({ page }) => {
    for (const key of ['Enter', 'Space']) {
      await open(page, '0:03');
      await page.getByTestId('lightbox-close').focus();
      await page.keyboard.press(key);
      await expect(dialog(page)).not.toHaveAttribute('open', '');
    }
  });
});

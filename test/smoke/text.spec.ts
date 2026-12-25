import { expect, test, type Locator, type Page } from '@playwright/test';

// The text of the slide in the lightbox: selectable and copyable (lightbox: "Slide text can be
// copied", "Closing").

type Viewer = HTMLElement & { open(label: string, step?: number): boolean };

async function openDeck(page: Page): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('ready', () => { (window as unknown as Record<string, unknown>).__ready = true; });
  });
  await page.goto('./');
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
}

const dialog = (page: Page): Locator => page.locator('sectile-lightbox dialog');
const label = (page: Page): Locator => page.getByTestId('lightbox-label');
const steps = (page: Page): Locator => page.locator('sectile-lightbox .steps');
const run = (page: Page, text: string): Locator =>
  page.locator('sectile-lightbox [data-testid=lightbox-text] span').filter({ hasText: text });
const selected = (page: Page): Promise<string> => page.evaluate(() => window.getSelection()?.toString() ?? '');

async function open(page: Page, slide: string, step = 0): Promise<void> {
  expect(await page.evaluate(([l, s]) =>
    (document.querySelector('sectile-viewer') as Viewer).open(l as string, s as number), [slide, step])).toBe(true);
  await expect(dialog(page)).toHaveAttribute('open', '');
  await expect(page.locator('sectile-lightbox canvas[data-sharp="true"]')).toBeVisible();
}

/** Presses the mouse at the start of the run and releases it at (x, y), or at the run's end. */
async function drag(page: Page, from: Locator, to?: { x: number; y: number }): Promise<void> {
  const box = (await from.boundingBox())!;
  await page.mouse.move(box.x + 1, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  const end = to ?? { x: box.x + box.width - 1, y: box.y + box.height / 2 };
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();
}

test.describe('slide text', () => {
  test('selects a line with the mouse, and the lightbox stays (scenario: Selecting a line)', async ({ page }) => {
    await openDeck(page);
    await open(page, '0:03');
    const line = run(page, 'Slide 0:03, step 1 of 3');
    await expect(line).toHaveCount(1);
    await drag(page, line);
    await expect.poll(() => selected(page)).toContain('0:03, step 1 of 3');
    await expect(dialog(page)).toHaveAttribute('open', '');
    await expect(label(page)).toHaveText('0:03');
    await expect(steps(page)).toHaveText('step 1 of 3');
  });

  test('runs lie over their glyphs and are not seen (scenario: Looks unchanged)', async ({ page }) => {
    await openDeck(page);
    await open(page, '0:03');
    const line = run(page, 'Slide 0:03, step 1 of 3');
    await expect(line).toHaveCount(1);
    expect(await line.evaluate((el) => getComputedStyle(el).color)).toBe('rgba(0, 0, 0, 0)');
    // Inside the slide, and as wide as text of 12 points on a page of the fixture's width.
    const slide = (await page.locator('sectile-lightbox .slide').boundingBox())!;
    const box = (await line.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(slide.x);
    expect(box.x + box.width).toBeLessThanOrEqual(slide.x + slide.width);
    expect(box.y).toBeGreaterThan(slide.y);
    expect(box.width).toBeGreaterThan(slide.width * 0.15);
    // Resizing scales the text with the slide.
    await page.setViewportSize({ width: 900, height: 600 });
    await expect.poll(async () => {
      const [s, b] = [(await page.locator('sectile-lightbox .slide').boundingBox())!, (await line.boundingBox())!];
      return Math.round((b.width / s.width) * 100);
    }).toBe(Math.round((box.width / slide.width) * 100));
  });

  test('Ctrl+A selects the text of the slide only (scenario: Select all)', async ({ page }) => {
    await openDeck(page);
    await open(page, '0:03');
    await expect(run(page, 'Slide 0:03, step 1 of 3')).toHaveCount(1);
    await page.keyboard.press('ControlOrMeta+a');
    await expect.poll(() => selected(page)).toContain('Slide 0:03, step 1 of 3');
    const text = await selected(page);
    // Nothing of the grid: no other slide's label.
    expect(text).not.toContain('0:04');
    expect(text).not.toContain('Fixture Deck');
  });

  test('a step to the next slide ends the selection (scenario: Next step)', async ({ page }) => {
    await openDeck(page);
    await open(page, '0:03');
    await expect(run(page, 'Slide 0:03, step 1 of 3')).toHaveCount(1);
    await page.keyboard.press('ControlOrMeta+a');
    await expect.poll(() => selected(page)).not.toBe('');
    await page.keyboard.press('ArrowRight');
    await expect(steps(page)).toHaveText('step 2 of 3');
    await expect.poll(() => selected(page)).toBe('');
    await expect(run(page, 'Slide 0:03, step 2 of 3')).toHaveCount(1);
    await expect(run(page, 'Slide 0:03, step 1 of 3')).toHaveCount(0);
  });

  test('a selection released beside the slide keeps the lightbox open (scenario: Selection ends beside the slide)', async ({ page }) => {
    await openDeck(page);
    await open(page, '0:03');
    const line = run(page, 'Slide 0:03, step 1 of 3');
    await expect(line).toHaveCount(1);
    const slide = (await page.locator('sectile-lightbox .slide').boundingBox())!;
    const box = (await line.boundingBox())!;
    await drag(page, line, { x: slide.x + slide.width + 12, y: box.y + box.height / 2 });
    await expect(dialog(page)).toHaveAttribute('open', '');
    await expect.poll(() => selected(page)).toContain('0:03, step 1 of 3');
    // A click that begins beside the slide still closes.
    await page.locator('sectile-lightbox .stage').click({ position: { x: 3, y: 3 } });
    await expect(dialog(page)).not.toHaveAttribute('open', '');
  });

  test('no text to select while presenting: a click steps (scenario: Presenting)', async ({ page }) => {
    await openDeck(page);
    await open(page, '0:03');
    await expect(run(page, 'Slide 0:03, step 1 of 3')).toHaveCount(1);
    await page.keyboard.press('f');
    await expect.poll(() => page.locator('sectile-lightbox .stage').evaluate((el) => el.matches(':fullscreen'))).toBe(true);
    await expect(page.locator('sectile-lightbox [data-testid=lightbox-text] span')).toHaveCount(0);
    await page.mouse.click(640, 400);
    await expect(steps(page)).toHaveText('step 2 of 3');
    expect(await selected(page)).toBe('');
    await page.keyboard.press('Escape');
    await expect.poll(() => page.locator('sectile-lightbox .stage').evaluate((el) => el.matches(':fullscreen'))).toBe(false);
    await expect(run(page, 'Slide 0:03, step 2 of 3')).toHaveCount(1);
  });

  test('links on the slide still work over the text', async ({ page }) => {
    await openDeck(page);
    await open(page, '1:02');
    await expect(run(page, 'Jump to chapter 3')).toHaveCount(1);
    await page.locator('sectile-lightbox .pdf-link').first().click();
    await expect(label(page)).toHaveText('3:01');
  });
});

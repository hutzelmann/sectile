import { expect, test, type Locator, type Page } from '@playwright/test';
import { installChanges } from './extensions.js';

type Viewer = HTMLElement & {
  base: string | null; changes: { complete: boolean } | null;
  reload(url?: string): Promise<boolean>; goTo(label: string): boolean; search(query: string): void; close(): void;
  open(label: string, step?: number): boolean;
};

/** Opens the standalone page and waits until the grid shows previews and all headings. */
async function openDeck(page: Page, path = './'): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('ready', () => { (window as unknown as Record<string, unknown>).__ready = true; });
  });
  await page.goto(path);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => '__ready' in window)).toBe(true);
}

const dialog = (page: Page): Locator => page.locator('sectile-lightbox dialog');
const stage = (page: Page): Locator => page.locator('sectile-lightbox .stage');
const exit = (page: Page): Locator => page.getByTestId('present-leave');
const blank = (page: Page): Locator => page.getByTestId('present-blank');
const note = (page: Page): Locator => page.getByTestId('lightbox-note');
const sharp = (page: Page): Locator => page.locator('sectile-lightbox canvas[data-sharp="true"]');
const full = (page: Page): Promise<boolean> => stage(page).evaluate((el) => el.matches(':fullscreen'));
const open = (page: Page, label: string, step = 0): Promise<boolean> => page.evaluate(([l, s]) =>
  (document.querySelector('sectile-viewer') as unknown as Viewer).open(l as string, s as number), [label, step]);

/** The slide and step on the screen, as "0:03 2/3". */
async function at(page: Page, expected: string): Promise<void> {
  await expect.poll(() => page.evaluate(() => {
    const root = document.querySelector('sectile-viewer')!.shadowRoot!.querySelector('sectile-lightbox')!.shadowRoot!;
    const steps = root.querySelector('.steps')?.textContent?.replace(/^step (\d+) of (\d+)$/, '$1/$2');
    return root.querySelector('[data-testid=lightbox-label]')!.textContent + (steps ? ` ${steps}` : '');
  })).toBe(expected);
}

async function present(page: Page, label: string, step = 0): Promise<void> {
  expect(await open(page, label, step)).toBe(true);
  await expect(dialog(page)).toHaveAttribute('open', '');
  await page.keyboard.press('f');
  await expect.poll(() => full(page)).toBe(true);
  await expect(exit(page)).toBeAttached();
}

test.describe('presentation', () => {
  test('shows the slide alone, as large as the screen allows, and goes back in single steps (scenarios: Button, Escape)', async ({ page }) => {
    await openDeck(page);
    await open(page, '0:03');
    await page.getByTestId('lightbox-present').click();
    await expect.poll(() => full(page)).toBe(true);
    await at(page, '0:03 1/3');
    await expect(sharp(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => {
      const root = document.querySelector('sectile-viewer')!.shadowRoot!.querySelector('sectile-lightbox')!.shadowRoot!;
      const slide = root.querySelector('.slide')!.getBoundingClientRect();
      const header = root.querySelector('header')!.getBoundingClientRect();
      return {
        fits: Math.min(window.innerWidth - slide.width, window.innerHeight - slide.height) < 2,
        headerCovered: root.elementFromPoint(header.left + 30, header.top + 20)?.closest('header') === null,
        nav: root.querySelectorAll('.nav').length,
      };
    })).toEqual({ fits: true, headerCovered: true, nav: 0 });
    await expect(stage(page)).toBeFocused();

    await page.keyboard.press('Shift+ArrowDown');
    await at(page, '0:04');
    await page.keyboard.press('Escape');
    await expect.poll(() => full(page)).toBe(false);
    await expect(dialog(page)).toHaveAttribute('open', '');
    await expect(page.getByTestId('lightbox-label')).toHaveText('0:04');
    await expect(page.getByTestId('lightbox-present')).toBeFocused();
    await expect(page.locator('sectile-lightbox .nav')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await expect(page.locator('.tile[data-label="0:04"] .thumb')).toBeFocused();
  });

  test('keeps the lightbox when Escape is held down, or reaches the page after the browser used it (scenario: Escape held down)', async ({ page }) => {
    await openDeck(page);
    await present(page, '0:04');
    // Firefox leaves when the key is released, Chromium when it is pressed.
    await page.keyboard.down('Escape');
    await page.waitForTimeout(300);
    await page.keyboard.down('Escape'); // a repeat
    await page.keyboard.up('Escape');
    await expect.poll(() => full(page)).toBe(false);
    await expect(dialog(page)).toHaveAttribute('open', '');

    // The browser ends fullscreen by itself, then hands the same key to the page.
    await page.keyboard.press('f');
    await expect.poll(() => full(page)).toBe(true);
    await expect(exit(page)).toBeAttached();
    await page.evaluate(async () => {
      const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
      await new Promise((resolve) => setTimeout(resolve, 20));
      const changed = new Promise((resolve) => document.addEventListener('fullscreenchange', resolve, { once: true }));
      await document.exitFullscreen();
      await changed;
      window.dispatchEvent(escape);
    });
    await expect(exit(page)).toHaveCount(0);
    await expect(dialog(page)).toHaveAttribute('open', '');
  });

  test('steps with the keys of presentation programs (scenario: Keys)', async ({ page }) => {
    await openDeck(page);
    await present(page, '0:03');
    for (const [key, expected] of [
      ['ArrowDown', '0:03 2/3'], ['ArrowDown', '0:03 3/3'], ['Enter', '0:04'], ['Backspace', '0:03 3/3'], ['p', '0:03 2/3'],
      ['n', '0:03 3/3'], ['ArrowUp', '0:03 2/3'], ['PageDown', '0:03 3/3'], ['PageUp', '0:03 2/3'], ['Space', '0:03 3/3'],
      ['Shift+Space', '0:03 2/3'], ['Shift+ArrowDown', '0:04'], ['Shift+ArrowUp', '0:03 3/3'], ['Home', '1'],
    ]) {
      await page.keyboard.press(key);
      await at(page, expected);
    }
    await page.keyboard.press('f');
    await expect.poll(() => full(page)).toBe(false);
    await expect(dialog(page)).toHaveAttribute('open', '');
  });

  test('steps on a click, on and beside the slide, and follows links (scenarios: Click, Link)', async ({ page }) => {
    await openDeck(page);
    await present(page, '0:03');
    await page.mouse.click(640, 400);
    await at(page, '0:03 2/3');
    await page.mouse.click(640, 2);
    await at(page, '0:03 3/3');
    expect(await full(page)).toBe(true);

    await page.keyboard.press('Escape');
    await expect.poll(() => full(page)).toBe(false);
    await present(page, '1:02');
    await page.locator('sectile-lightbox .pdf-link').first().click();
    await at(page, '3:01');
    expect(await full(page)).toBe(true);
    await expect(stage(page)).toBeFocused();
  });

  test('follows a link to a frame with steps to its last step (scenario: Link to a frame with steps)', async ({ page }) => {
    await openDeck(page, './?file=links.pdf');
    await present(page, '1');
    await page.locator('sectile-lightbox .pdf-link').first().click();
    await at(page, '2 3/3');
    expect(await full(page)).toBe(true);
  });

  test('hides the exit button and the pointer until the mouse moves (scenario: Button fades)', async ({ page }) => {
    await openDeck(page);
    await present(page, '0:04');
    await page.mouse.move(300, 300);
    await expect(stage(page)).toHaveClass(/idle/);
    await expect(exit(page)).toHaveCSS('opacity', '0');
    await expect(stage(page)).toHaveCSS('cursor', 'none');
    await page.mouse.move(340, 320);
    await expect(stage(page)).not.toHaveClass(/idle/);
    await expect(exit(page)).toHaveCSS('opacity', '1');
    await exit(page).click();
    await expect.poll(() => full(page)).toBe(false);
    await at(page, '0:04');
    await expect(dialog(page)).toHaveAttribute('open', '');
  });

  test('reaches the exit button by keyboard', async ({ page }) => {
    await openDeck(page);
    await present(page, '0:04');
    await expect(stage(page)).toHaveClass(/idle/);
    await page.keyboard.press('Tab');
    await expect(exit(page)).toBeFocused();
    await expect(exit(page)).toHaveCSS('opacity', '1');
    await page.keyboard.press('Enter');
    await expect.poll(() => full(page)).toBe(false);
    await at(page, '0:04');
  });

  test('blanks the screen, and the next key or click only brings the slide back (scenario: Black and back)', async ({ page }) => {
    await openDeck(page);
    await present(page, '0:04');
    await page.keyboard.press('b');
    await expect(blank(page)).toHaveCSS('background-color', 'rgb(0, 0, 0)');
    await page.keyboard.press('ArrowRight');
    await expect(blank(page)).toHaveCount(0);
    await at(page, '0:04');
    await page.keyboard.press(',');
    await expect(blank(page)).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await page.mouse.click(640, 400);
    await expect(blank(page)).toHaveCount(0);
    await at(page, '0:04');
    // Left while blank: the lightbox shows the slide.
    await page.keyboard.press('w');
    await expect(blank(page)).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect.poll(() => full(page)).toBe(false);
    await expect(blank(page)).toHaveCount(0);
  });

  test('goes to a label typed, also outside the search, and steps through the slides shown (scenarios: Known label, Unknown label)', async ({ page }) => {
    await openDeck(page);
    await present(page, '0:04');
    await page.keyboard.type('2:06');
    await expect(note(page)).toHaveText('Go to slide 2:06');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('5');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('lightbox-label')).toHaveText('2:05');
    await expect(note(page)).toBeHidden();
    await page.keyboard.type('99');
    await page.keyboard.press('Enter');
    await expect(note(page)).toHaveText('Slide 99 was not found.');
    await expect(page.getByTestId('lightbox-label')).toHaveText('2:05');

    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as Viewer).search('0:06 OR 3:02'));
    await expect(page.locator('.tile')).toHaveCount(2);
    await page.keyboard.press('Shift+ArrowDown');
    await expect(page.getByTestId('lightbox-label')).toHaveText('3:02');
    await page.keyboard.press('Shift+ArrowUp');
    await expect(page.getByTestId('lightbox-label')).toHaveText('0:06');
  });

  test('shows a changed slide plain and keeps the comparison for later (scenario: Changed slide)', async ({ page }) => {
    await openDeck(page, './?file=deck-v2.pdf');
    await installChanges(page);
    await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as Viewer).base = 'deck.pdf'; });
    await expect.poll(() => page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as Viewer).changes?.complete)).toBe(true);
    const version = page.getByTestId('lightbox-version');
    const picture = () => page.locator('sectile-lightbox canvas').first().evaluate((c: HTMLCanvasElement) => c.toDataURL());
    await present(page, '0:04');
    await expect(version).toHaveCount(0);
    await expect(sharp(page)).toBeVisible();
    const current = await picture();
    await page.keyboard.press('Escape');
    await expect(version).toHaveText('After · now');
    await page.keyboard.press('b');
    await expect(version).toHaveText('Before · was 0:04');

    await page.keyboard.press('f');
    await expect.poll(() => full(page)).toBe(true);
    await expect(version).toHaveCount(0);
    await expect(page.locator('sectile-lightbox .slide')).not.toHaveClass(/before|after/);
    await expect.poll(picture).toBe(current);
    await page.keyboard.press('Escape');
    await expect(version).toHaveText('Before · was 0:04');
  });

  test('goes on across a rebuild (scenarios: Slide moved, Slide gone)', async ({ page }) => {
    await openDeck(page);
    const reload = (url: string) => page.evaluate((u) => (document.querySelector('sectile-viewer') as unknown as Viewer).reload(u), url);
    await present(page, '3:12');
    expect(await reload('deck-v2.pdf')).toBe(true);
    await expect(page.getByTestId('lightbox-label')).toHaveText('3:07');
    expect(await full(page)).toBe(true);

    expect(await reload('deck.pdf')).toBe(true);
    await page.keyboard.type('3:04');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('lightbox-label')).toHaveText('3:04');
    expect(await reload('deck-v2.pdf')).toBe(true);
    await expect(page.getByTestId('lightbox-label')).toHaveText('3:03');
    expect(await full(page)).toBe(true);
    await expect(sharp(page)).toBeVisible();
    await expect.poll(() => decodeURIComponent(new URL(page.url()).hash)).toBe('#p=3:03');
  });

  test('keeps the picture on the screen through a rebuild until the new one is drawn (scenario: Presenting through a build)', async ({ page }) => {
    await openDeck(page);
    // 2:06 has a new picture in the second version.
    await present(page, '2:06');
    await expect(sharp(page)).toBeVisible();
    const canvas = () => page.locator('sectile-lightbox canvas:not(.spot)');
    const old = await canvas().evaluate((c: HTMLCanvasElement) => c.toDataURL());
    const seen = await page.evaluate(async () => {
      const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
      const lightbox = () => viewer.shadowRoot!.querySelector('sectile-lightbox')!.shadowRoot!;
      const blankFrames = { count: 0, stop: false };
      const blank = (c: HTMLCanvasElement | null): boolean => {
        if (!c || c.width === 0 || c.height === 0) return true;
        // A canvas never drawn on, or cleared, has only transparent pixels.
        const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        for (let i = 3; i < data.length; i += 4 * 97) if (data[i] !== 0) return false;
        return true;
      };
      const look = () => {
        if (blank(lightbox().querySelector<HTMLCanvasElement>('canvas:not(.spot)'))) blankFrames.count++;
        if (!blankFrames.stop) requestAnimationFrame(look);
      };
      look();
      await viewer.reload('deck-v2.pdf');
      for (let i = 0; i < 600; i++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (lightbox().querySelector('canvas[data-sharp="true"]')) break;
      }
      // A few frames more, in case the picture would go away after all.
      for (let i = 0; i < 10; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
      blankFrames.stop = true;
      return blankFrames.count;
    });
    expect(seen).toBe(0);
    await expect(page.getByTestId('lightbox-label')).toHaveText('2:06');
    await expect(sharp(page)).toBeVisible();
    expect(await full(page)).toBe(true);
    await expect.poll(() => canvas().evaluate((c: HTMLCanvasElement) => c.toDataURL())).not.toBe(old);
  });

  test('ends when the host closes the lightbox or removes the viewer (scenario: Closed by the host)', async ({ page }) => {
    await openDeck(page);
    await present(page, '0:04');
    await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as Viewer).close());
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await expect(page.locator('.tile[data-label="0:04"]')).toBeInViewport();

    await present(page, '0:05');
    await page.evaluate(() => document.querySelector('sectile-viewer')!.remove());
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  });

  test('keeps the screen awake while it lasts (scenario: Held and given back)', async ({ page }) => {
    await page.addInitScript(() => {
      const log: string[] = [];
      (window as unknown as { __lock: string[] }).__lock = log;
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: {
        request: async (type: string) => {
          log.push(`request ${type}`);
          return { released: false, async release() { log.push('release'); } };
        },
      } });
    });
    await openDeck(page);
    const log = () => page.evaluate(() => (window as unknown as { __lock: string[] }).__lock);
    await present(page, '0:04');
    await expect.poll(log).toEqual(['request screen']);
    await page.keyboard.press('Escape');
    await expect.poll(log).toEqual(['request screen', 'release']);
  });

  test('is not offered where the browser has no fullscreen (scenario: No fullscreen)', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }));
    await openDeck(page);
    await open(page, '0:04');
    await expect(page.getByTestId('lightbox-close')).toBeVisible();
    await expect(page.getByTestId('lightbox-present')).toHaveCount(0);
    await page.keyboard.press('f');
    await page.waitForTimeout(300);
    expect(await full(page)).toBe(false);
  });
});

test.describe('presentation by touch', () => {
  test.use({ hasTouch: true });

  test('steps on a tap as on a click, shows the exit button, and steps on a swipe (scenario: Tap)', async ({ page }) => {
    await openDeck(page);
    await present(page, '0:03');
    await expect(stage(page)).toHaveClass(/idle/);
    await page.touchscreen.tap(640, 400);
    await expect(stage(page)).not.toHaveClass(/idle/);
    await at(page, '0:03 2/3');
    // Beside the slide too.
    await page.touchscreen.tap(8, 400);
    await at(page, '0:03 3/3');
    const drag = (from: number, to: number) => stage(page).evaluate((el, [x0, x1]) => {
      const fire = (type: string, clientX: number) => el.dispatchEvent(new PointerEvent(type, {
        pointerType: 'touch', pointerId: 7, clientX, clientY: 400, bubbles: true, composed: true,
      }));
      fire('pointerdown', x0);
      fire('pointerup', x1);
    }, [from, to]);
    await drag(500, 700);
    await at(page, '0:03 2/3');
    // A finger that only rests, as in a long press, gives no click and steps nothing.
    await drag(640, 640);
    await page.keyboard.press('b');
    await expect(blank(page)).toHaveCount(1);
    await page.touchscreen.tap(640, 400);
    await expect(blank(page)).toHaveCount(0);
    await at(page, '0:03 2/3');
    // Where the hidden exit button was, a tap steps and brings the button back; a tap on it leaves.
    await expect(stage(page)).toHaveClass(/idle/);
    const box = (await exit(page).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await at(page, '0:03 3/3');
    await expect(stage(page)).not.toHaveClass(/idle/);
    await page.waitForTimeout(300);
    expect(await full(page)).toBe(true);
    await exit(page).tap();
    await expect.poll(() => full(page)).toBe(false);
    // The enlarged page that is not presented keeps its tap: nothing steps.
    await open(page, '0:03');
    await at(page, '0:03 1/3');
    await page.touchscreen.tap(640, 400);
    await page.waitForTimeout(300);
    await at(page, '0:03 1/3');
    await expect(dialog(page)).toHaveAttribute('open', '');
  });

  test('shows the exit button under a finger that rests, and steps nothing when it lifts (scenario: Finger that rests)', async ({ page }) => {
    await openDeck(page);
    await present(page, '0:03');
    await expect(stage(page)).toHaveClass(/idle/);
    // Where the hidden button is: the click of the lift, where a browser sends one, must not press it.
    const box = (await exit(page).boundingBox())!;
    const fire = (type: string, Kind: 'PointerEvent' | 'MouseEvent' = 'PointerEvent') => stage(page).evaluate((el, [t, kind, x, y]) => {
      const init = { pointerType: 'touch', pointerId: 7, clientX: x as number, clientY: y as number, bubbles: true, composed: true };
      const on = (el.getRootNode() as ShadowRoot).elementFromPoint(init.clientX, init.clientY) ?? el;
      on.dispatchEvent(kind === 'MouseEvent' ? new MouseEvent(t as string, init) : new PointerEvent(t as string, init));
    }, [type, Kind, box.x + box.width / 2, box.y + box.height / 2]);
    await fire('pointerdown');
    await expect(stage(page)).not.toHaveClass(/idle/);
    await fire('pointerup');
    await fire('click', 'MouseEvent');
    await page.waitForTimeout(300);
    await at(page, '0:03 1/3');
    expect(await full(page)).toBe(true);
    await expect(stage(page)).not.toHaveClass(/idle/);
    await exit(page).tap();
    await expect.poll(() => full(page)).toBe(false);
    await at(page, '0:03 1/3');
  });

  test('a real finger held on the slide shows the exit button and steps nothing', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'real touches are sent through Chromium');
    await openDeck(page);
    await present(page, '0:03');
    await expect(stage(page)).toHaveClass(/idle/);
    const cdp = await context.newCDPSession(page);
    const box = (await exit(page).boundingBox())!;
    const touchPoints = [{ x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2), id: 0 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
    await expect(stage(page)).not.toHaveClass(/idle/);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(400);
    await at(page, '0:03 1/3');
    expect(await full(page)).toBe(true);
    await exit(page).tap();
    await expect.poll(() => full(page)).toBe(false);
    await at(page, '0:03 1/3');
  });

  test('follows a link on a tap and does not step', async ({ page }) => {
    await openDeck(page);
    await present(page, '1:02');
    await page.locator('sectile-lightbox .pdf-link').first().tap();
    await at(page, '3:01');
    expect(await full(page)).toBe(true);
  });
});

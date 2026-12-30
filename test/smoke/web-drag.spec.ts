/* What a drag marks on the web page, and that no mark is left when the drag ends, however it ends. */
import { expect, type Page } from '@playwright/test';
import { card, cards, covered, fixture, group, open, pick, test } from './web-helpers.js';

const item = (page: Page, name: string) => page.locator('#shelves li', { has: card(page, name) });
/** Everything a drag marks in the list, and the sign of files dragged over the page. */
const marks = (page: Page) => page.locator('#shelves.dragging, #shelves .dragged, #shelves .lands, #shelves .lands-before, #shelves .lands-after');
const veil = (page: Page) => page.getByTestId('veil');

/** Takes the card with the mouse and carries it a little, so that the browser begins a drag. */
async function take(page: Page, name: string): Promise<void> {
  await item(page, name).scrollIntoViewIfNeeded();
  const box = (await item(page, name).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 12, box.y + box.height / 2 + 12, { steps: 4 });
}

/** Carries what is dragged over the middle of this card. */
async function over(page: Page, name: string): Promise<void> {
  const box = (await item(page, name).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });
}

test.beforeEach(async ({ page }) => {
  await open(page);
  await pick(page, 'Module_1.pdf', 'Module_2.pdf', 'untitled-deck.pdf', 'talk_notes.pdf');
  await covered(page, 4);
  await group(page);
});

test.describe('a card dragged', () => {
  test('marks where it lands, and nothing once it is dropped beside the list', async ({ page }) => {
    await take(page, 'untitled-deck.pdf');
    await over(page, 'Module_2.pdf');
    await expect(marks(page)).not.toHaveCount(0);
    // Let go over the bar of the list: nothing there takes a card.
    const bar = (await page.locator('#list .bar h1').boundingBox())!;
    await page.mouse.move(bar.x + 20, bar.y + 10, { steps: 6 });
    await page.mouse.up();
    await expect(marks(page)).toHaveCount(0);
    await expect(veil(page)).toBeHidden();
    await expect(item(page, 'untitled-deck.pdf')).toHaveCount(1);
  });

  test('leaves no mark when the list is drawn anew under it and it is then let go between two blocks', async ({ page }) => {
    await take(page, 'untitled-deck.pdf');
    await over(page, 'Module_2.pdf');
    await expect(marks(page)).not.toHaveCount(0);
    // A PDF comes while the card is carried: the list is drawn anew, and the card that is dragged is no longer part of the page.
    await page.getByTestId('picker').setInputFiles([fixture('plain.pdf')]);
    await expect(cards(page)).toHaveCount(5);
    await covered(page, 5);
    await over(page, 'Module_1.pdf');
    await over(page, 'Module_2.pdf');
    await expect(marks(page)).not.toHaveCount(0);
    // Between the group and the PDFs below it nothing takes the card.
    const block = (await page.locator('#shelves section', { has: card(page, 'Module_1.pdf') }).boundingBox())!;
    await page.mouse.move(block.x + block.width / 2, block.y + block.height + 10, { steps: 6 });
    await page.mouse.up();
    await expect(marks(page)).toHaveCount(0);
    await expect(veil(page)).toBeHidden();
  });

  test('leaves no mark when the drag is given up with Escape', async ({ page, browserName }) => {
    await take(page, 'untitled-deck.pdf');
    await over(page, 'Module_2.pdf');
    await expect(marks(page)).not.toHaveCount(0);
    await page.getByTestId('picker').setInputFiles([fixture('plain.pdf')]);
    await expect(cards(page)).toHaveCount(5);
    await over(page, 'Module_1.pdf');
    await expect(marks(page)).not.toHaveCount(0);
    if (browserName === 'chromium') {
      // The drag is the browser's: it is given up as the Escape key gives it up.
      const session = await page.context().newCDPSession(page);
      await session.send('Input.dispatchDragEvent', { type: 'dragCancel', x: 0, y: 0, data: { items: [], dragOperationsMask: 1 } });
    } else await page.keyboard.press('Escape');
    await expect(marks(page)).toHaveCount(0);
    await expect(veil(page)).toBeHidden();
    await page.mouse.up();
  });
});

/**
 * Tells the page of a drag as a browser does: one event at this element, carrying a card or a file.
 */
async function tell(page: Page, type: string, selector: string, carries: 'card' | 'file'): Promise<void> {
  await page.evaluate(([type, selector, carries]) => {
    const target = document.querySelector(selector)!;
    const data = new DataTransfer();
    if (carries === 'card') data.setData('application/x-sectile-card', document.querySelector<HTMLElement>('#shelves li[data-id]')!.dataset.id!);
    else data.items.add(new File(['%PDF-1.4'], 'dragged.pdf', { type: 'application/pdf' }));
    target.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true, composed: true }));
  }, [type, selector, carries] as const);
}

const CARD = (name: string) => `#shelves li:has([data-name="${name}"]) .card`;

// What the browsers were seen to do in real drags (the mouse moved by the system, the file dragged in from another program).
test.describe('the events a browser sends', () => {
  test('Firefox tells of a card given up with Escape only at the card, which a list drawn anew has taken out of the page: the mark goes all the same', async ({ page }) => {
    await page.evaluate(() => { (window as unknown as { held: Element }).held = document.querySelector('#shelves li:has([data-name="untitled-deck.pdf"])')!; });
    await tell(page, 'dragstart', '#shelves li:has([data-name="untitled-deck.pdf"])', 'card');
    await tell(page, 'dragover', CARD('Module_2.pdf'), 'card');
    await expect(marks(page)).not.toHaveCount(0);
    await page.getByTestId('picker').setInputFiles([fixture('plain.pdf')]);
    await covered(page, 5);
    await tell(page, 'dragover', CARD('Module_1.pdf'), 'card');
    await expect(marks(page)).not.toHaveCount(0);
    // The end of the drag: at the card that was dragged, which is no longer in the page.
    expect(await page.evaluate(() => {
      const { held } = window as unknown as { held: Element };
      held.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
      return held.isConnected;
    })).toBe(false);
    await expect(marks(page)).toHaveCount(0);
  });

  test('a mark whose drag ended without a word goes with the first move of the pointer', async ({ page }) => {
    await tell(page, 'dragover', CARD('Module_2.pdf'), 'card');
    await tell(page, 'dragenter', CARD('Module_1.pdf'), 'file');
    await tell(page, 'dragover', CARD('Module_1.pdf'), 'file');
    await expect(marks(page)).not.toHaveCount(0);
    await expect(veil(page)).toBeVisible();
    // Under a hand that rests a browser may send nothing for seconds: the marks stay.
    await page.waitForTimeout(1500);
    await expect(marks(page)).not.toHaveCount(0);
    await expect(veil(page)).toBeVisible();
    // No browser lets the pointer move over the page while something is dragged.
    await page.mouse.move(300, 300);
    await page.mouse.move(310, 310);
    await expect(marks(page)).toHaveCount(0);
    await expect(veil(page)).toBeHidden();
  });

  test('Firefox has been seen to name the list as where a card was let go: it lands where the bar showed it', async ({ page }) => {
    const names = () => cards(page).evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.name));
    await tell(page, 'dragstart', '#shelves li:has([data-name="untitled-deck.pdf"])', 'card');
    // At the start of the card's width: before it.
    await tell(page, 'dragover', CARD('Module_1.pdf'), 'card');
    await expect(page.locator('#shelves li.lands-before')).toHaveCount(1);
    await tell(page, 'drop', '#shelves [data-testid="lecture"] .cards', 'card');
    expect((await names()).slice(0, 3)).toEqual(['untitled-deck.pdf', 'Module_1.pdf', 'Module_2.pdf']);
  });

  test('a list being read is not drawn anew under a card that is carried', async ({ page }) => {
    await page.getByTestId('remove-all').click();
    await page.getByTestId('picker').setInputFiles(['Module_1.pdf', 'Module_2.pdf'].map(fixture));
    await expect(cards(page)).toHaveCount(2);
    // Carried at once, while the first pages are still read: kept going, as a browser repeats `dragover`.
    await page.evaluate(() => {
      const item = document.querySelector('#shelves li[data-id]')!;
      (window as unknown as { held: Element }).held = item;
      const data = new DataTransfer();
      data.setData('application/x-sectile-card', (item as HTMLElement).dataset.id!);
      const send = (type: string) => item.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }));
      send('dragstart');
      (window as unknown as { going: number }).going = window.setInterval(() => send('dragover'), 100);
    });
    await covered(page, 2);
    await page.waitForTimeout(300);
    // The card that is carried is still the one in the page, and nothing is suggested under it.
    expect(await page.evaluate(() => (window as unknown as { held: Element }).held.isConnected)).toBe(true);
    await expect(page.getByTestId('group-these')).toHaveCount(0);
    await page.evaluate(() => {
      clearInterval((window as unknown as { going: number }).going);
      (window as unknown as { held: Element }).held.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
    });
    // Once it is let go, the list follows.
    await expect(page.getByTestId('group-these')).toHaveCount(1);
  });

  test('the sign of files stays while they are held over the page, whatever is told of entering and leaving', async ({ page }) => {
    await tell(page, 'dragenter', CARD('Module_1.pdf'), 'file');
    await tell(page, 'dragover', CARD('Module_1.pdf'), 'file');
    await expect(veil(page)).toBeVisible();
    // What the files are over goes away, and the browser tells of leaving it, towards nothing.
    await page.evaluate(() => {
      const data = () => {
        const made = new DataTransfer();
        made.items.add(new File(['%PDF-1.4'], 'dragged.pdf', { type: 'application/pdf' }));
        return made;
      };
      const [first, second] = [...document.querySelectorAll('#shelves .card')];
      first.dispatchEvent(new DragEvent('dragleave', { dataTransfer: data(), bubbles: true, cancelable: true }));
      second.dispatchEvent(new DragEvent('dragover', { dataTransfer: data(), bubbles: true, cancelable: true }));
    });
    await page.waitForTimeout(300);
    await expect(veil(page)).toBeVisible();
  });

  test('the sign of files goes when they leave the window', async ({ page }) => {
    await tell(page, 'dragenter', CARD('Module_1.pdf'), 'file');
    await tell(page, 'dragenter', CARD('Module_2.pdf'), 'file');
    await tell(page, 'dragover', CARD('Module_2.pdf'), 'file');
    await expect(veil(page)).toBeVisible();
    // Towards nothing, and no `dragover` after it.
    await tell(page, 'dragleave', CARD('Module_2.pdf'), 'file');
    await expect(veil(page)).toBeHidden();
  });

  test('a picture of the page that is dragged is not taken for files', async ({ page }) => {
    await tell(page, 'dragstart', 'header img', 'file');
    await tell(page, 'dragenter', CARD('Module_1.pdf'), 'file');
    await tell(page, 'dragover', CARD('Module_1.pdf'), 'file');
    await expect(veil(page)).toBeHidden();
    await tell(page, 'drop', CARD('Module_1.pdf'), 'file');
    await expect(cards(page)).toHaveCount(4);
    await expect(page.getByTestId('refused')).toBeHidden();
  });
});

test.describe('files dragged from outside (a real drag, through the browser\'s protocol)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium can be given files to drag');

  test('show the sign while they are over the page, also after the list was drawn anew, and none once the drag is given up', async ({ page }) => {
    const session = await page.context().newCDPSession(page);
    const data = { items: [], files: [fixture('plain.pdf')], dragOperationsMask: 1 };
    const at = async (name: string) => {
      await expect(card(page, name)).toBeVisible();
      const box = (await card(page, name).boundingBox())!;
      return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
    };
    await session.send('Input.dispatchDragEvent', { type: 'dragEnter', ...(await at('Module_1.pdf')), data });
    await session.send('Input.dispatchDragEvent', { type: 'dragOver', ...(await at('Module_1.pdf')), data });
    await expect(veil(page)).toBeVisible();
    // The list is drawn anew under the files: what they were over is gone.
    await page.getByTestId('picker').setInputFiles([fixture('talk_part1.pdf')]);
    await expect(cards(page)).toHaveCount(5);
    await session.send('Input.dispatchDragEvent', { type: 'dragOver', ...(await at('Module_2.pdf')), data });
    await session.send('Input.dispatchDragEvent', { type: 'dragOver', ...(await at('Module_1.pdf')), data });
    await expect(veil(page)).toBeVisible();
    await session.send('Input.dispatchDragEvent', { type: 'dragCancel', x: 0, y: 0, data });
    // Given up this way the browser tells the page nothing: the sign goes when the pointer moves again.
    await page.mouse.move(300, 300);
    await page.mouse.move(320, 310);
    await expect(veil(page)).toBeHidden();
    await expect(marks(page)).toHaveCount(0);
  });
});

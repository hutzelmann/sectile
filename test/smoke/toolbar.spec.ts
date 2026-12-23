/* The toolbar at all widths, with the controls a host page puts at its start. */
import { expect, type Page } from '@playwright/test';
import { open, pick, test, viewer } from './web-helpers.js';

/** Pairs of toolbar controls that lie on one another, and controls outside the window. */
const faults = (page: Page) => page.evaluate(() => {
  const bar = document.querySelector('sectile-viewer')!.shadowRoot!.querySelector('.bar')!;
  const items = [...bar.querySelectorAll('button, input, .search'), ...bar.querySelector('slot')!.assignedElements()]
    .filter((item) => (item.matches('.search') || !item.closest('.search')) && !item.matches('.crumb') && item.getClientRects().length > 0)
    .map((item) => ({ name: item.getAttribute('data-testid') ?? item.getAttribute('aria-label') ?? item.className, box: item.getBoundingClientRect() }));
  const over = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5
    && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
  return items.flatMap((a, i) => [
    ...(a.box.right > window.innerWidth + 0.5 ? [`${a.name} outside`] : []),
    ...items.slice(i + 1).filter((b) => over(a.box, b.box)).map((b) => `${a.name} on ${b.name}`),
  ]);
});

for (const text of [100, 200]) {
  test(`has no control on another at any width, with text at ${text} %`, async ({ page }) => {
    await open(page);
    await pick(page, 'talk_part1.pdf', 'headed-deck.pdf');
    await page.locator('.card').last().click();
    await expect(viewer(page).locator('canvas.preview[data-ready]').first()).toBeVisible();
    if (text !== 100) {
      // As a browser that enlarges text alone does: the sizes given in pixels grow too.
      await page.evaluate((size) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(`.bar, .bar * { font-size: ${size}px !important }`);
        const root = document.querySelector('sectile-viewer')!.shadowRoot!;
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
        document.head.insertAdjacentHTML('beforeend', `<style>select, html { font-size: ${size}px !important }</style>`);
      }, 26);
    }
    for (const width of [320, 390, 560, 639, 640, 660, 700, 720, 760, 800, 900, 1100, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(() => faults(page), { message: `at ${width} px` }).toEqual([]);
    }
  });
}

import { expect, test } from '@playwright/test';

// A foreign page under /host/ embeds the element whose files lie under /sub/deck/, without
// deep links, as a host page does (openspec/changes/marks, M14).

type Viewer = HTMLElement & {
  selection: string; reload(url?: string): Promise<boolean>; setZoom(zoom: number): void;
  place: { slide: string } | null; goTo(label: string): boolean; updateComplete: Promise<boolean>;
};

test.describe('element under a sub-path of another site', () => {
  test('finds its files beside its script and the PDF beside the page, and keeps the address', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(new URL(request.url()).pathname));
    await page.goto('./host/board.html');
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: '0. Organization', exact: true })).toBeVisible();
    expect(requests).toContain('/sub/deck/pdf.worker.js');
    expect(requests).toContain('/sub/deck/deck.pdf');
    // Character maps are fetched only for a PDF that names one.
    expect(requests.filter((path) => path.includes('/cmaps/'))).toEqual([]);
    expect(requests.filter((path) => /(index\.html|page\.js|watch\.js)$/.test(path) || path === '/sub/deck/')).toEqual([]);
    const address = page.url();
    await page.locator('.tile[data-label="0:03"] .thumb').click();
    await page.locator('.tile[data-label="0:04"] .thumb').click({ modifiers: ['Shift'] });
    await page.getByTestId('zoom-in').click();
    expect(page.url()).toBe(address);

    // Reload from an address that names the build.
    const view = () => page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer') as unknown as Viewer;
      return { selection: viewer.selection, slide: viewer.place?.slide };
    });
    const before = await view();
    expect(before.selection).toBe('0:03, 0:04');
    const loaded = await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as Viewer).reload('../sub/deck/deck-v2.pdf?v=2'));
    expect(loaded).toBe(true);
    expect(requests).toContain('/sub/deck/deck-v2.pdf');
    expect(await view()).toEqual(before);
    expect(page.url()).toBe(address);
  });
});

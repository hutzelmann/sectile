import { expect, type Page } from '@playwright/test';
import { open, openOnly, pick, shown, test } from './web-helpers.js';

// Adobe's character maps, for CJK text in a font that is not embedded (cjk.pdf). They are
// served beside the page's scripts and fetched only when a PDF names one. On the web page, so
// that they pass its policy (openspec/changes/archive/2026-12-25-web-page, task 8.1).

const WORDS = '日本語の講義';

async function watch(page: Page): Promise<string[]> {
  const requests: string[] = [];
  page.context().on('request', (request) => requests.push(request.url()));
  return requests;
}

const maps = (requests: string[]) => requests.filter((url) => url.includes('/cmaps/')).map((url) => url.split('/cmaps/')[1]);
const elsewhere = (requests: string[], page: Page) =>
  requests.filter((url) => /^https?:/.test(url) && new URL(url).host !== new URL(page.url()).host);

test.describe('character maps', () => {
  test('are fetched for a PDF that names one, and its text is read', async ({ page }) => {
    const requests = await watch(page);
    await open(page);
    await pick(page, 'cjk.pdf');
    await openOnly(page);
    await shown(page, 'cjk.pdf');
    await page.getByRole('searchbox').fill(WORDS);
    await expect(page.getByTestId('search-status')).toHaveText('1 of 1');
    expect(maps(requests)).toEqual(expect.arrayContaining(['UniJIS-UCS2-H.bcmap', 'Adobe-Japan1-UCS2.bcmap']));
    expect(elsewhere(requests, page)).toEqual([]);
  });

  test('are not fetched for a PDF that needs none', async ({ page }) => {
    const requests = await watch(page);
    await open(page);
    await pick(page, 'plain.pdf');
    await openOnly(page);
    await shown(page, 'plain.pdf');
    await expect(page.locator('sectile-viewer canvas.preview[data-ready]').first()).toBeVisible();
    await page.getByRole('searchbox').fill('page');
    await expect(page.getByTestId('search-status')).toHaveText(/of 5$/);
    expect(maps(requests)).toEqual([]);
  });
});

import { expect, test, type Page } from '@playwright/test';

/** The viewer's element, as far as these tests use it. */
interface Viewer extends Element {
  structure: string;
  goTo(name: string): boolean;
  setZoom(zoom: { columns: number }): void;
}

const cards = (page: Page) => page.locator('sectile-viewer [data-frame]');

async function open(page: Page, file: string, count: number): Promise<void> {
  await page.goto(`./?file=${file}`);
  await expect(cards(page).first()).toBeVisible();
  // Small cards: all slides are in view and so in the grid.
  await page.evaluate(() => document.querySelector<Viewer>('sectile-viewer')!.setZoom({ columns: 8 }));
  await expect(cards(page)).toHaveCount(count);
}

test.describe('PDFs that are not lecture decks', () => {
  test('one bookmark per page: a flat grid without contents', async ({ page }) => {
    await open(page, 'pptx.pdf', 12);
    await expect(page.getByTestId('toc-toggle')).toHaveAttribute('data-missing');
  });

  test('bookmarks on two levels: cards and contents', async ({ page }) => {
    await open(page, 'marp.pdf', 12);
    await expect(page.getByTestId('toc-toggle')).toBeVisible();
  });

  test('a text document: a label that returns is reached by its own name', async ({ page }) => {
    await open(page, 'article.pdf', 14);
    await expect(page.getByTestId('toc-toggle')).toBeVisible();
    expect(await page.evaluate(() => document.querySelector<Viewer>('sectile-viewer')!.goTo('1 (p. 14)'))).toBe(true);
  });

  test('gives one card per page with structure="pages"', async ({ page }) => {
    // 7 pages with the labels a, b, c, c, c, d, e.
    await open(page, 'small.pdf', 5);
    await page.evaluate(() => { document.querySelector<Viewer>('sectile-viewer')!.structure = 'pages'; });
    await expect(cards(page)).toHaveCount(7);
  });
});

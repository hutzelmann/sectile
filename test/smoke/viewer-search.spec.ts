import { expect, test, type Page } from '@playwright/test';
import { openDeck, tile, lightboxLabel, textRead } from './viewer-helpers.js';

test.describe('search', () => {
  test('filters to matching slides, tolerating a typo', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('search').fill('keelbaot');
    await expect(page.locator('.tile')).toHaveCount(1);
    await expect(tile(page, '2:03')).toBeVisible();
    await expect(page.getByRole('heading')).toHaveText(['2. Tidal Modelling', '1. Tidal Modelling part 1']);
    await expect(page.getByTestId('search-status')).toHaveText('1 of 54');
    const filters = await page.evaluate(() => (window as unknown as { __filters: { count: number }[] }).__filters);
    expect(filters[filters.length - 1]).toEqual({ query: 'keelbaot', count: 1, total: 54, unmatched: 'hide' });

    // Large, the slide says that it is the only one shown: "Next" has nowhere to go.
    await tile(page, '2:03').locator('.thumb').dblclick();
    await expect(page.getByTestId('lightbox-among')).toHaveText('the only one shown');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('lightbox-among')).toHaveCount(0);

    // Emptied, the search shows all slides again, and what was found stays in view among them.
    await page.getByTestId('search').fill('');
    await expect(tile(page, '2:02')).toBeVisible();
    await expect(tile(page, '2:03')).toBeInViewport();
  });

  test('keeps a whole section when its heading matches', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search').fill('tidal modelling');
    await expect(page.getByTestId('search-status')).toContainText('13 of 54');
    await expect(page.locator('h1')).toHaveText(['2. Tidal Modelling']);
    await expect(tile(page, '2:01')).toBeVisible();
  });

  test('says when nothing matches', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search').fill('zzzzqqqq');
    // Said once, in the empty grid, with the word the PDF has: the line above it does not repeat it.
    await expect(page.getByTestId('empty')).toHaveText('No slide matches “zzzzqqqq”.');
    await expect(page.getByTestId('results')).toHaveCount(0);
    await expect(page.locator('.tile')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(tile(page, '0:02')).toBeVisible();
  });

  test('steps through the filtered slides only', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('search').fill('signatures');
    await expect(page.getByTestId('search-status')).toContainText('of 54');
    const labels = await page.locator('.tile').evaluateAll((tiles) => tiles.map((t) => t.getAttribute('data-label')));
    expect(labels.length).toBeGreaterThan(1);
    await page.locator('.tile .thumb').first().dblclick();
    await page.keyboard.press('Shift+ArrowDown');
    await expect(lightboxLabel(page)).toHaveText(labels[1]!);
  });
});

test.describe('search syntax and options', () => {
  const shownLabels = (page: Page) =>
    page.locator('.tile').evaluateAll((tiles) => tiles.map((t) => t.getAttribute('data-label')));

  test('accepts OR, exclusion and phrases', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    const search = page.getByTestId('search');
    const status = page.getByTestId('search-status');

    await search.fill('keelboat OR elmwood');
    await expect(status).toHaveText('2 of 54');
    expect(await shownLabels(page)).toEqual(['2:03', '3:06']);

    await search.fill('keelboat | elmwood -keels');
    await expect(status).toHaveText('1 of 54');
    expect(await shownLabels(page)).toEqual(['2:03']);

    // The whole chapter but the slide with that phrase.
    await search.fill('cartography');
    await expect(status).toHaveText('13 of 54');
    await search.fill('cartography -"elmwood keels"');
    await expect(status).toHaveText('12 of 54');
    await search.fill('cartography -"keels elmwood"');
    await expect(status).toHaveText('13 of 54');

    await search.fill('"tickets expire"');
    await expect(status).toHaveText('1 of 54');
    await search.fill('"expire tickets"');
    await expect(status).toHaveText('0 of 54');

    // Only an exclusion: everything else stays.
    await search.fill('-cartography');
    await expect(status).toHaveText('41 of 54');
    await expect(page.locator('h1', { hasText: '3. Cartography' })).toHaveCount(0);
  });

  test('explains the syntax in a panel that closes again', async ({ page }) => {
    await openDeck(page);
    await page.getByTestId('search-options').click();
    const panel = page.getByTestId('search-panel');
    await expect(panel).toContainText('rye OR wheat');
    await expect(panel).toContainText('leave out pages with this word');
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await page.getByTestId('search-options').click();
    await expect(panel).toBeVisible();
    await page.locator('.scroller').click({ position: { x: 300, y: 500 } });
    await expect(panel).toHaveCount(0);
  });

  test('keeps empty sections with a placeholder on request', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await page.getByTestId('search').fill('keelboat');
    await expect(page.getByRole('heading')).toHaveCount(2); // default: sections without a match are gone
    await expect(page.locator('.ghost')).toHaveCount(0);

    await page.getByTestId('search-options').click();
    await page.getByTestId('keep-empty').check();
    await page.keyboard.press('Escape');
    // The match keeps its place; the kept sections are above and below it.
    await expect(tile(page, '2:03')).toBeInViewport();
    await page.locator('.scroller').evaluate((el) => { el.scrollTop = 0; });
    await expect(page.locator('h1', { hasText: '0. Organization' })).toBeVisible();
    await expect(page.locator('h2', { hasText: '1. Organization part 1' })).toBeVisible();
    await expect(page.locator('.ghost').first()).toHaveText('No match in this section');
    // A placeholder has the size of a slide.
    const ghost = (await page.locator('.ghost').first().boundingBox())!;
    await page.getByTestId('search').fill('');
    await expect(page.locator('.ghost')).toHaveCount(0);
    const slide = (await tile(page, '0:02').boundingBox())!;
    expect(ghost.width).toBeCloseTo(slide.width, 0);
    expect(ghost.height).toBeCloseTo(slide.height, 0);

    // The match itself is still there, under its heading, without a placeholder beside it.
    await page.getByTestId('search').fill('keelboat');
    await expect(page.getByTestId('search-status')).toHaveText('1 of 54');
    await page.getByTestId('toc-toggle').click();
    await page.getByTestId('toc').getByRole('button', { name: '1. Tidal Modelling part 1', exact: true }).click();
    await expect(tile(page, '2:03')).toBeVisible();
    await expect(page.locator('[data-ghost]')).not.toHaveCount(0);
    const section = page.locator('h2', { hasText: '1. Tidal Modelling part 1' });
    const gap = await section.evaluate((el) => {
      const root = el.getRootNode() as ShadowRoot;
      const next = [...root.querySelectorAll('.row')].filter((r) => r.getBoundingClientRect().top > el.getBoundingClientRect().top)
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
      return next.hasAttribute('data-ghost');
    });
    expect(gap).toBe(false);

    // The host can set the same by attribute.
    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('empty-sections', 'hide'));
    await expect(page.locator('.ghost')).toHaveCount(0);
  });

  test('stays when an enlarged page is closed that a link led to and the search did not find (scenario: Closing on a page that is not shown)', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    const search = page.getByTestId('search');
    // Found: 2:02 alone, which links to 0:02.
    await search.fill('"Go to chapter"');
    await expect(page.locator('.tile')).toHaveCount(1);
    const follow = async () => {
      await tile(page, '2:02').locator('.thumb').dblclick();
      await page.locator('sectile-lightbox a.pdf-link').first().click();
      await expect(lightboxLabel(page)).toContainText('0:02');
      await expect(page.getByTestId('lightbox-among')).toHaveText('not the one shown');
    };
    const kept = async () => {
      await expect(page.locator('sectile-lightbox dialog')).toBeHidden();
      await expect(search).toHaveValue('"Go to chapter"');
      await expect(page.locator('.tile')).toHaveCount(1);
      // The page found last is where the keys go on.
      await expect(tile(page, '2:02').locator('.thumb')).toBeFocused();
    };
    await follow();
    await page.getByTestId('lightbox-close').click();
    await kept();
    await follow();
    await page.keyboard.press('Escape');
    await kept();
    await follow();
    await page.locator('sectile-lightbox dialog').click({ position: { x: 5, y: 300 } });
    await kept();
  });

  test('stays when a page it hides was opened enlarged directly, with none of the grid before it (scenario: Opened on a page that is not shown)', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    const search = page.getByTestId('search');
    await search.fill('"Go to chapter"');
    await expect(page.locator('.tile')).toHaveCount(1);
    await page.evaluate(() => document.querySelector('sectile-viewer')!.open('0:02'));
    await expect(page.getByTestId('lightbox-among')).toHaveText('not the one shown');
    await page.keyboard.press('Escape');
    await expect(page.locator('sectile-lightbox dialog')).toBeHidden();
    await expect(search).toHaveValue('"Go to chapter"');
    await expect(page.locator('.tile')).toHaveCount(1);
    // The next page the grid holds is where the keys go on.
    await expect(tile(page, '2:02').locator('.thumb')).toBeFocused();
  });
});

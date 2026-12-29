/* A search that keeps the pages it did not find in the overview, greyed. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { dialog, heading, lightboxLabel, openDeck, textRead, tile } from './viewer-helpers.js';
import { group, open as openPage, pick } from './web-helpers.js';

type Viewer = HTMLElement & { unmatched: 'hide' | 'grey'; src: string | null; model: { frames: unknown[] } | null };
interface Filter { query: string; count: number; total: number; unmatched: string }

const search = (page: Page): Locator => page.getByTestId('search');
const line = (page: Page): Locator => page.getByTestId('results');
const hidden = (page: Page): Locator => page.getByTestId('others-hide');
const greyed = (page: Page): Locator => page.getByTestId('others-grey');
const among = (page: Page): Locator => page.getByTestId('lightbox-among');
const thumb = (page: Page, label: string): Locator => tile(page, label).locator('.thumb');
const stage = (page: Page): Locator => page.locator('sectile-lightbox .stage');
const spoken = (page: Page): Locator => page.locator('sectile-lightbox .spoken');
/** Types a page number while presenting, and waits for that page. */
async function goTo(page: Page, label: string): Promise<void> {
  await page.keyboard.type(label);
  await page.keyboard.press('Enter');
  await expect(lightboxLabel(page)).toHaveText(label);
}
const full = (page: Page): Promise<boolean> => stage(page).evaluate((element) => element.matches(':fullscreen'));
const count = (page: Page, name: string): Promise<string | null> => heading(page, name).locator('.heading-button').getAttribute('data-count');
const filters = (page: Page): Promise<Filter[]> => page.evaluate(() => (window as unknown as { __filters?: Filter[] }).__filters ?? []);
const scrollTop = (page: Page): Promise<number> => page.locator('.scroller').evaluate((element) => element.scrollTop);
const selection = (page: Page): Promise<string> => page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { selection: string }).selection);

/** Searches the fixture deck for "anchor" (7 of 54, among them `0:03` and `0:08`) and keeps the others greyed. */
async function greyedAttack(page: Page): Promise<void> {
  await openDeck(page);
  await textRead(page);
  await search(page).fill('anchor');
  await expect(page.getByTestId('search-status')).toHaveText('7 of 54');
  await greyed(page).click();
  await expect(tile(page, '0:05')).toHaveClass(/\bdim\b/);
}

test.describe('pages not found, greyed', () => {
  test('the line of the search shows with a query only, says the count once, and switches between hidden and greyed (scenarios: Found without a hint, At rest, Greyed instead of hidden, Under a search)', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await expect(line(page)).toHaveCount(0);
    expect(await count(page, '0. Organization')).toBe('13');

    await search(page).fill('anchor');
    await expect(line(page)).toBeVisible();
    await expect(line(page).getByRole('group', { name: 'Other pages in the overview' })).toHaveText(/Other pages in the overview:\s*Hidden\s*Greyed/);
    await expect(hidden(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(greyed(page)).toHaveAttribute('aria-pressed', 'false');
    // The count stands in the search box, and not a second time in the line.
    await expect(page.getByTestId('search-status')).toHaveText('7 of 54');
    await expect(page.getByTestId('results-count')).toHaveCount(0);
    await expect(tile(page, '0:05')).toHaveCount(0);
    expect(await count(page, '0. Organization')).toBe('2 of 13');

    await greyed(page).click();
    await expect(greyed(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(hidden(page)).toHaveAttribute('aria-pressed', 'false');
    // Every page is there again: those found as before, the others greyed and said so.
    await expect(tile(page, '0:03')).not.toHaveClass(/\bdim\b/);
    await expect(tile(page, '0:05')).toHaveClass(/\bdim\b/);
    await expect(thumb(page, '0:05')).toHaveAccessibleName(/, not found$/);
    await expect(thumb(page, '0:03')).not.toHaveAccessibleName(/not found/);
    await expect(heading(page, '1. Organization part 1')).toBeVisible();
    expect(await count(page, '0. Organization')).toBe('2 of 13');
    const told = await filters(page);
    expect(told[told.length - 1]).toEqual({ query: 'anchor', count: 7, total: 54, unmatched: 'grey' });
    expect(told[told.length - 2]).toEqual({ query: 'anchor', count: 7, total: 54, unmatched: 'hide' });

    await page.getByTestId('search-clear').click();
    await expect(line(page)).toHaveCount(0);
    await expect(page.locator('.tile.dim')).toHaveCount(0);
    expect(await count(page, '0. Organization')).toBe('13');
  });

  test('the choice stays for the next search and another PDF, and a host page sets it (scenarios: The choice stays, After a reload, Set by the host page)', async ({ page }) => {
    await greyedAttack(page);
    await search(page).fill('');
    await search(page).fill('grading');
    await expect(greyed(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.tile.dim').first()).toBeVisible();

    // Another PDF in the same viewer.
    await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as Viewer).src = 'plain.pdf'; });
    await expect.poll(() => page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as Viewer).model?.frames.length)).toBe(5);
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await search(page).fill('2');
    await expect(greyed(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.tile.dim').first()).toBeVisible();

    // The choice is remembered: after a reload the others are greyed still, unless the host page says otherwise.
    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await search(page).fill('anchor');
    await expect(greyed(page)).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('unmatched', 'hide'));
    await expect(hidden(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.tile.dim')).toHaveCount(0);

    await page.evaluate(() => document.querySelector('sectile-viewer')!.setAttribute('unmatched', 'grey'));
    await expect(greyed(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(tile(page, '0:05')).toHaveClass(/\bdim\b/);
  });

  test('the large view steps through the pages found, also from a greyed page, and closing there keeps the search (scenarios: A greyed page, Closing on a greyed page)', async ({ page }) => {
    await greyedAttack(page);
    await thumb(page, '0:03').dblclick();
    await expect(lightboxLabel(page)).toHaveText('0:03');
    await expect(among(page)).toHaveText('1 of the 7 found');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('0:08');
    await expect(among(page)).toHaveText('2 of the 7 found');
    await page.keyboard.press('Escape');

    await thumb(page, '0:05').dblclick();
    await expect(lightboxLabel(page)).toHaveText('0:05');
    await expect(among(page)).toHaveText('not among the 7 found');
    await expect(among(page)).toHaveClass(/outside/);
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(lightboxLabel(page)).toHaveText('0:03');
    await page.keyboard.press('Escape');
    await thumb(page, '0:05').dblclick();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('0:08');
    await expect(among(page)).toHaveText('2 of the 7 found');
    await page.keyboard.press('Escape');

    await thumb(page, '0:05').dblclick();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await expect(search(page)).toHaveValue('anchor');
    await expect(tile(page, '0:05')).toBeInViewport();
    await expect(tile(page, '0:05')).toHaveClass(/\bdim\b/);
  });

  test('switching keeps the page the reader was at where it is (scenario: The place stays)', async ({ page }) => {
    await openDeck(page);
    await textRead(page);
    await search(page).fill('anchor');
    // The reader looked at `1:02`, the third page found, and closed it: it is the page they are at.
    await thumb(page, '1:02').dblclick();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    const top = async (): Promise<number> => (await tile(page, '1:02').boundingBox())!.y;
    const before = await top();
    await greyed(page).click();
    await expect(page.locator('.tile.dim').first()).toBeAttached();
    await expect.poll(async () => Math.abs((await top()) - before)).toBeLessThanOrEqual(2);
    await hidden(page).click();
    await expect(page.locator('.tile.dim')).toHaveCount(0);
    await expect.poll(async () => Math.abs((await top()) - before)).toBeLessThanOrEqual(2);
  });

  test('presenting from the overview goes through the pages found, ends in the overview, and takes a greyed page in between in three steps (scenarios: Present these, Back to the overview, At the page chosen, Another page in between)', async ({ page }) => {
    await greyedAttack(page);
    await expect(page.getByTestId('results-present')).toHaveText('Present these 7');
    await page.getByTestId('results-present').click();
    await expect.poll(() => full(page)).toBe(true);
    // The first page found, at its first step.
    await expect(lightboxLabel(page)).toHaveText('0:03');
    await expect(page.locator('sectile-lightbox .spoken')).toHaveText(/step 1 of 3/);
    await page.keyboard.press('Shift+ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('0:08');

    // 1: Escape leads to the overview, not to the large view.
    await page.keyboard.press('Escape');
    await expect.poll(() => full(page)).toBe(false);
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await expect(tile(page, '0:08')).toBeInViewport();
    await expect(search(page)).toHaveValue('anchor');
    // 2: a greyed page is chosen; 3: F presents it.
    await thumb(page, '0:05').click();
    await page.keyboard.press('f');
    await expect.poll(() => full(page)).toBe(true);
    await expect(lightboxLabel(page)).toHaveText('0:05');
    // The talk goes on where it left off: after `0:08`, not after the place of `0:05`.
    await page.keyboard.press('Shift+ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('1:02');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await expect(tile(page, '1:02')).toBeInViewport();
    await expect(search(page)).toHaveValue('anchor');
  });

  test('after a page from outside, the talk goes on where it left off, forwards and backwards (scenarios: On after a page in between, Back to where the talk stood)', async ({ page }) => {
    await greyedAttack(page);
    await page.getByTestId('results-present').click();
    await expect.poll(() => full(page)).toBe(true);
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('1:02');
    // A page far behind, by its number: the pages found between are not passed over.
    await goTo(page, '3:01');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('2:11');
    // A page before, and back: to the page the talk stood at.
    await goTo(page, '0:05');
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(lightboxLabel(page)).toHaveText('2:11');
    await page.keyboard.press('Escape');
  });

  test('two pages from outside in a row keep the place, and steps within a page are as ever (scenarios: Two in a row, Steps)', async ({ page }) => {
    await greyedAttack(page);
    await page.getByTestId('results-present').click();
    await expect.poll(() => full(page)).toBe(true);
    await page.keyboard.press('Shift+ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('0:08');
    await goTo(page, '3:01');
    await goTo(page, '0:05');
    // `0:05` has two steps: they come first, then the page found after `0:08`.
    await expect(spoken(page)).toHaveText(/step 1 of 2/);
    await page.keyboard.press('ArrowRight');
    await expect(spoken(page)).toHaveText(/0:05.*step 2 of 2/);
    await page.keyboard.press('ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('1:02');
    // On to `2:11`, at its first of three steps; from a page outside, back leads to it fully built.
    await page.keyboard.press('ArrowRight');
    await expect(spoken(page)).toHaveText(/2:11.*step 1 of 3/);
    await goTo(page, '0:04');
    await page.keyboard.press('ArrowLeft');
    await expect(spoken(page)).toHaveText(/2:11.*step 3 of 3/);
    await page.keyboard.press('Escape');
  });

  test('from the last page found, going on after a page from outside ends as without one (scenario: At the end)', async ({ page }) => {
    await greyedAttack(page);
    await page.getByTestId('results-present').click();
    await expect.poll(() => full(page)).toBe(true);
    await page.keyboard.press('End');
    await expect(lightboxLabel(page)).toHaveText('3:10');
    await goTo(page, '0:05');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('0:05');
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(lightboxLabel(page)).toHaveText('3:10');
    await page.keyboard.press('Escape');
  });

  test('the large view says where Next leads from a page outside; another query ends the place (scenarios: Named, Another query)', async ({ page }) => {
    await greyedAttack(page);
    await page.getByTestId('results-present').click();
    await expect.poll(() => full(page)).toBe(true);
    for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowRight');
    await expect(lightboxLabel(page)).toHaveText('2:11');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');

    // Enlarged, not presented: the talk still stands at `2:11`.
    await page.locator('.scroller').evaluate((element) => { element.scrollTop = 0; });
    await thumb(page, '0:05').dblclick();
    await expect(among(page)).toHaveText('not among the 7 found');
    await expect(page.locator('sectile-lightbox .nav.next')).toHaveAccessibleName('Next: 3:04');
    await expect(page.locator('sectile-lightbox .nav.prev')).toHaveAccessibleName('Previous: 2:11');
    await page.locator('sectile-lightbox .nav.next').click();
    await expect(lightboxLabel(page)).toHaveText('3:04');
    await expect(page.locator('sectile-lightbox .nav.next')).toHaveAccessibleName('Next');
    await page.keyboard.press('Escape');

    // Another query, which finds `0:03`, `2:11` and one more behind: the place is by the page shown again.
    await search(page).fill('"anchorage models"');
    await expect(page.getByTestId('search-status')).toHaveText('3 of 54');
    await page.locator('.scroller').evaluate((element) => { element.scrollTop = 0; });
    await thumb(page, '0:05').dblclick();
    await expect(page.locator('sectile-lightbox .nav.prev')).toHaveAccessibleName('Previous: 0:03');
    await expect(page.locator('sectile-lightbox .nav.next')).toHaveAccessibleName('Next: 2:11');
  });

  test('a presentation begun in the large view still ends there, and one begun with nothing chosen starts at the first page found in view or after it', async ({ page }) => {
    await greyedAttack(page);
    await thumb(page, '0:08').dblclick();
    await page.keyboard.press('f');
    await expect.poll(() => full(page)).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => full(page)).toBe(false);
    // The screen is left a moment before the viewer is told: until then a key still belongs to the presentation.
    await expect.poll(() => page.locator('sectile-lightbox').evaluate((element) => (element as unknown as { presenting: boolean }).presenting)).toBe(false);
    await expect(dialog(page)).toHaveAttribute('open', '');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');

    // With `0:03` scrolled out above, the presentation starts at `0:08`.
    await page.keyboard.press('Escape');
    expect(await selection(page)).toBe('');
    await tile(page, '0:06').evaluate((element) => element.scrollIntoView({ block: 'start' }));
    await expect(tile(page, '0:03')).not.toBeInViewport();
    await page.getByTestId('results-present').click();
    await expect.poll(() => full(page)).toBe(true);
    await expect(lightboxLabel(page)).toHaveText('0:08');
    await page.keyboard.press('Escape');
  });

  test('Ctrl+A takes the pages found, a range the greyed ones between as well (scenarios: Select all among greyed pages, Range among greyed pages)', async ({ page }) => {
    await greyedAttack(page);
    await thumb(page, '0:03').click();
    await page.keyboard.press('Control+a');
    await expect(page.getByTestId('selection-toggle')).toContainText('7');
    await expect(tile(page, '0:05')).not.toHaveClass(/selected/);
    await expect(tile(page, '0:08')).toHaveClass(/selected/);

    await thumb(page, '0:03').click();
    await thumb(page, '0:06').click({ modifiers: ['Shift'] });
    expect(await selection(page)).toBe('0:03-0:06');
    await expect(tile(page, '0:05')).toHaveClass(/selected/);
    // The arrow keys go through every page, greyed ones included.
    await thumb(page, '0:03').click();
    await page.keyboard.press('ArrowRight');
    await expect(thumb(page, '0:04')).toBeFocused();
    await page.keyboard.press('Space');
    expect(await selection(page)).toBe('0:03, 0:04');

    // With the others hidden Ctrl+A takes the same seven.
    await hidden(page).click();
    await thumb(page, '0:03').click();
    await page.keyboard.press('Control+a');
    await expect(page.getByTestId('selection-toggle')).toContainText('7');
  });

  test('a new search keeps the place where a page found is in view, else goes to the next one; Enter goes on from one to the next (scenarios: A match in view, No match in view, Enter)', async ({ page }) => {
    await greyedAttack(page);
    await search(page).fill('');
    await page.locator('.scroller').evaluate((element) => { element.scrollTop = 0; });
    await search(page).fill('anchor');
    await expect(page.getByTestId('search-status')).toHaveText('7 of 54');
    // `0:03` matches and is in view: nothing moves.
    expect(await scrollTop(page)).toBe(0);

    await search(page).press('Enter');
    await expect(page.locator('.tile.marked')).toHaveAttribute('data-label', '0:03');
    await search(page).press('Enter');
    await expect(page.locator('.tile.marked')).toHaveAttribute('data-label', '0:08');
    await search(page).press('Shift+Enter');
    await expect(page.locator('.tile.marked')).toHaveAttribute('data-label', '0:03');
    await expect(search(page)).toBeFocused();

    // A word that only pages far below hold: the first of them comes into view.
    await search(page).fill('');
    await page.locator('.scroller').evaluate((element) => { element.scrollTop = 0; });
    await search(page).fill('keelboat');
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(400);
    await expect(page.locator('.tile:not(.dim)').first()).toBeInViewport();
  });

  test('nothing found greys every page and says so; the line is the one place for the choice, and the search panel rests the setting for empty sections (scenarios: Nothing found, Greyed)', async ({ page }) => {
    await greyedAttack(page);
    await search(page).fill('zzzzqqqq');
    await expect(page.getByTestId('results-count')).toHaveText('No page matches “zzzzqqqq”.');
    await expect(page.getByTestId('empty')).toHaveCount(0);
    await expect(page.locator('.tile').first()).toHaveClass(/\bdim\b/);
    await expect(page.locator('.tile:not(.dim)')).toHaveCount(0);
    await expect(greyed(page)).toHaveCount(0);

    await search(page).fill('anchor');
    await page.getByTestId('search-options').click();
    await expect(page.getByTestId('search-panel').getByRole('checkbox')).toHaveCount(1);
    await expect(page.getByTestId('keep-empty')).toBeDisabled();
    await expect(page.locator('.ghost')).toHaveCount(0);
    await hidden(page).click();
    await expect(hidden(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('keep-empty')).toBeEnabled();
    await expect(tile(page, '0:05')).toHaveCount(0);
  });

  test('tags grey the pages that do not carry them (scenario: Tags)', async ({ page }) => {
    await openDeck(page, './?file=tags.pdf');
    await textRead(page);
    await search(page).fill('#exam');
    await greyed(page).click();
    const found = await filters(page);
    const { count: tagged, total } = found[found.length - 1];
    expect(tagged).toBeGreaterThan(0);
    expect(tagged).toBeLessThan(total);
    // The first page found came into view, among greyed ones; the first page of the deck carries no tag.
    await expect(page.locator('.tile:not(.dim)').first()).toBeInViewport();
    await expect(page.locator('.tile.dim').first()).toBeVisible();
    await page.locator('.scroller').evaluate((element) => { element.scrollTop = 0; });
    await expect(tile(page, '1')).toHaveClass(/\bdim\b/);
    // The tag panel edits the same query: the mode holds for it.
    await page.getByTestId('search-clear').click();
    await page.getByTestId('tags-toggle').click();
    await page.locator('[data-testid="tag-chip"][data-tag="exam"] .facet-main').click();
    await expect(search(page)).toHaveValue('#exam');
    await expect(greyed(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.tile.dim').first()).toBeVisible();
    await expect(page.locator('.tile:not(.dim)').first()).toBeVisible();
  });

  test('several PDFs in one overview keep the pages of the other PDFs, greyed (scenario: Several PDFs)', async ({ page }) => {
    await openDeck(page, 'lecture.html?pdf=Offshore-Sailings-1-Networks.pdf&pdf=Offshore-Sailings-2-Storage.pdf');
    await textRead(page);
    await search(page).fill('journals');
    await greyed(page).click();
    await expect(page.getByTestId('search-status')).not.toHaveText('');
    // The page found came into view, in the second PDF.
    expect(await count(page, 'Storage')).toMatch(/^[1-9]\d* of \d+$/);
    await page.locator('.scroller').evaluate((element) => { element.scrollTop = 0; });
    expect(await count(page, 'Networks')).toMatch(/^0 of \d+$/);
    await expect(page.locator('.tile.dim').first()).toBeVisible();
    // From a greyed page of the first PDF, going on leads into the second, to the page found.
    await page.locator('.tile.dim .thumb').first().dblclick();
    await expect(among(page)).toHaveText(/^not /);
    await page.keyboard.press('Shift+ArrowRight');
    await expect(page.locator('sectile-lightbox [data-testid="lightbox-path"]')).toContainText('Journals');
    await expect(among(page)).toHaveText(/found$/);
  });

  test('a talk over several PDFs goes on where it left off after a page of another PDF (scenario: Several PDFs, a page in between)', async ({ page }) => {
    await openDeck(page, 'lecture.html?pdf=Offshore-Sailings-1-Networks.pdf&pdf=Offshore-Sailings-2-Storage.pdf');
    await textRead(page);
    await search(page).fill('storage');
    await greyed(page).click();
    await page.getByTestId('results-present').click();
    await expect.poll(() => full(page)).toBe(true);
    const first = await lightboxLabel(page).textContent();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(lightboxLabel(page)).not.toHaveText(first!);
    const second = await lightboxLabel(page).textContent();
    // A page of the first PDF, by way of the overview.
    await page.keyboard.press('Escape');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    await page.locator('.scroller').evaluate((element) => { element.scrollTop = 0; });
    await page.locator('.tile.dim .thumb').first().click();
    await page.keyboard.press('f');
    await expect.poll(() => full(page)).toBe(true);
    await expect(page.locator('sectile-lightbox [data-testid="lightbox-path"]')).toContainText('Networks');
    // By its place the first page found would follow; the talk goes on after the second.
    await page.keyboard.press('Shift+ArrowRight');
    await expect(page.locator('sectile-lightbox [data-testid="lightbox-path"]')).toContainText('Storage');
    await expect(lightboxLabel(page)).not.toHaveText(first!);
    await expect(lightboxLabel(page)).not.toHaveText(second!);
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(lightboxLabel(page)).toHaveText(second!);
    await page.keyboard.press('Escape');
  });
});

/** WCAG contrast of two colours given as [r, g, b]. */
function contrast(a: number[], b: number[]): number {
  const light = ([r, g, b2]: number[]): number => {
    const part = (value: number): number => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
    return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b2);
  };
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`greyed cards in ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    test('number and title keep the contrast of text on every chapter colour (scenario: Readable)', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'colours are measured in one browser');
      const pdfs = [1, 2, 3, 4, 5].map((n) => `Offshore-Sailings-${n}-${['Networks', 'Storage', 'Passages', 'Backups', 'Wide'][n - 1]}.pdf`);
      await openDeck(page, `lecture.html?${[...pdfs, 'Course_Chapter1.pdf'].map((pdf) => `pdf=${pdf}`).join('&')}`);
      await search(page).fill('zzzzqqqq');
      await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as Viewer).unmatched = 'grey'; });
      await expect(page.locator('.tile.dim').first()).toBeVisible();
      const chapters = new Set<string>();
      let worst = Infinity;
      for (let guard = 0; guard < 60; guard++) {
        // The colours of the text as computed, the ground as painted: the pixel most of the caption has.
        const cards = await page.evaluate(() => {
          const root = document.querySelector('sectile-viewer')!.shadowRoot!;
          const view = root.querySelector('.scroller')!.getBoundingClientRect();
          const rgb = (colour: string): number[] => {
            const context = document.createElement('canvas').getContext('2d')!;
            context.fillStyle = colour;
            context.fillRect(0, 0, 1, 1);
            return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
          };
          return [...root.querySelectorAll('.tile.dim')].flatMap((card) => {
            const box = card.querySelector('.caption')!.getBoundingClientRect();
            if (box.top < view.top || box.bottom > view.bottom) return [];
            const band = [...root.querySelectorAll<HTMLElement>('.band')].find((each) => each.getBoundingClientRect().top <= box.top && each.getBoundingClientRect().bottom >= box.bottom);
            return [{
              chapter: band?.dataset.chapter ?? '', box: { x: box.left + 1, y: box.top + 2, width: box.width - 2, height: box.height - 4 },
              colours: [rgb(getComputedStyle(card.querySelector('.label')!).color), rgb(getComputedStyle(card.querySelector('.title')!).color)],
            }];
          });
        });
        for (const card of cards.filter((each, i) => !chapters.has(each.chapter) || i < 2)) {
          const shot = (await page.screenshot({ clip: card.box })).toString('base64');
          const ground = await page.evaluate(async (data) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const canvas = document.createElement('canvas');
            canvas.width = image.width;
            canvas.height = image.height;
            const context = canvas.getContext('2d')!;
            context.drawImage(image, 0, 0);
            const pixels = context.getImageData(0, 0, image.width, image.height).data;
            const seen = new Map<string, number>();
            for (let i = 0; i < pixels.length; i += 4) {
              const key = `${pixels[i]},${pixels[i + 1]},${pixels[i + 2]}`;
              seen.set(key, (seen.get(key) ?? 0) + 1);
            }
            return [...seen].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
          }, shot);
          chapters.add(card.chapter);
          for (const colour of card.colours) worst = Math.min(worst, contrast(colour, ground));
        }
        const more = await page.locator('.scroller').evaluate((element) => {
          const before = element.scrollTop;
          element.scrollTop += element.clientHeight * 0.5;
          return element.scrollTop > before;
        });
        if (!more) break;
        await page.waitForTimeout(150);
      }
      expect([...chapters].sort()).toEqual(['0', '1', '2', '3', '4', '5']);
      expect(worst).toBeGreaterThanOrEqual(4.5);
    });
  });
}

test.describe('the line of the search on a phone 360 px wide, by touch', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

  test('is one row with both buttons, each 40 px high, and the toolbar keeps its rows (scenario: Phone)', async ({ page }) => {
    await openPage(page);
    await pick(page, 'Offshore-Sailings-1-Networks.pdf', 'Offshore-Sailings-2-Storage.pdf', 'Offshore-Sailings-3-Passages.pdf');
    await group(page);
    await page.getByTestId('lecture-open').click();
    const shown = page.locator('sectile-viewer:not([hidden])');
    await expect(shown.locator('canvas.preview[data-ready]').first()).toBeVisible();
    const bar = async (): Promise<number> => (await shown.locator('.bar').boundingBox())!.height;
    const before = await bar();
    await shown.getByTestId('search').fill('journals');
    await expect(shown.getByTestId('results')).toBeVisible();
    expect(await bar()).toBe(before);
    const row = (await shown.getByTestId('results').boundingBox())!;
    expect(row.height).toBeLessThanOrEqual(48);
    for (const id of ['others-hide', 'others-grey']) {
      const box = (await shown.getByTestId(id).boundingBox())!;
      expect(box.height).toBe(40);
      expect(box.x + box.width).toBeLessThanOrEqual(360);
    }
    await expect(shown.getByTestId('results')).toContainText('Other pages:');
    await shown.getByTestId('others-grey').tap();
    await expect(shown.locator('.tile.dim').first()).toBeVisible();
    // Nothing of the line is cut off.
    expect(await shown.getByTestId('results').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  });
});

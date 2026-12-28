/* What is kept on this device together with the search that greys pages, and with a finger held on a page. */
import { expect, type Page } from '@playwright/test';
import { card, covered, open, pick, test, viewer } from './web-helpers.js';
import { done, greyedFree, headings, here, name, startEditing } from './edit-helpers.js';
import { keepOn, kept, stored } from './keep-helpers.js';

const place = (page: Page) => viewer(page).evaluate((el: HTMLElement) => (el as unknown as { place: { slide: string } | null }).place?.slide ?? null);
const selection = (page: Page) => viewer(page).evaluate((el: HTMLElement) => (el as unknown as { selection: string }).selection);
/** How many pages of the PDF shown have a tag. */
const tagged = (page: Page) => viewer(page).evaluate((el: HTMLElement) => (el as unknown as { model: { frames: { tags: string[] }[] } }).model.frames.filter((frame) => frame.tags.length > 0).length);
const dim = (page: Page) => viewer(page).locator('.tile.dim');
/** The sections file in the record, and the rest of the record as one text: what stands nowhere in it is not kept. */
const work = async (page: Page) => (await stored(page)).record?.sections ?? '';
const beside = async (page: Page) => JSON.stringify({ ...(await stored(page)).record, sections: null });

/** One PDF kept and open, searched for "anchor" (3 of 20), the other pages greyed. */
async function keptAndGreyed(page: Page): Promise<void> {
  await open(page);
  await pick(page, 'sections.pdf');
  await covered(page, 1);
  await keepOn(page);
  await card(page, 'sections.pdf').click();
  await expect(viewer(page).locator('canvas.preview[data-ready]').first()).toBeVisible();
  await viewer(page).getByTestId('search').fill('anchor');
  await expect(viewer(page).getByTestId('search-status')).toHaveText(/^3( of |\/)20$/);
  await viewer(page).getByTestId('others-grey').click();
  await expect(dim(page).first()).toBeVisible();
}

/** The next visit: what was kept is opened, and the PDF that was open is shown. */
async function comeBack(page: Page): Promise<void> {
  await page.reload();
  await page.getByTestId('kept-open').click();
  await expect(viewer(page).locator('canvas.preview[data-ready]').first()).toBeVisible({ timeout: 20000 });
}

/** Nothing of the search is there: no word, no line about the other pages, no page greyed or selected. */
async function plain(page: Page): Promise<void> {
  await expect(viewer(page).getByTestId('search')).toHaveValue('');
  await expect(viewer(page).getByTestId('results')).toBeHidden();
  await expect(dim(page)).toHaveCount(0);
  expect(await selection(page)).toBe('');
}

test('the search, "Greyed" and a selection are not kept; the place, a tag and a section set on greyed pages are', async ({ page }) => {
  await keptAndGreyed(page);
  // A tag on a greyed page.
  await viewer(page).getByTestId('tags-toggle').click();
  await viewer(page).getByTestId('tags-edit').click();
  await dim(page).first().locator('.thumb').click();
  await viewer(page).getByTestId('tag-typed').fill('Example');
  await page.keyboard.press('Enter');
  // A section begun at a greyed page.
  await viewer(page).getByTestId('edit-tag').click();
  await (await greyedFree(page)).click();
  await here(page).click();
  await name(page).fill('Between');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await headings(page)).some((heading) => heading.endsWith(' Between'))).toBe(true);
  await done(page).click();
  // A page selected, and a place further down, while the others are greyed.
  await dim(page).nth(1).locator('.thumb').click();
  expect(await selection(page)).not.toBe('');
  await viewer(page).evaluate((el) => { el.shadowRoot!.querySelector('.scroller')!.scrollTop = 700; });
  await expect.poll(() => place(page)).not.toBe('1');
  const left = await place(page);
  await expect.poll(async () => (await stored(page)).record?.places.find((one) => one.pdf)?.place.slide, { timeout: 15000 }).toBe(left);
  await kept(page);

  expect(await work(page)).toContain('tag Example: ');
  expect(await work(page)).toMatch(/^\s*\d+ Between$/m);
  // Neither the word searched for nor the choice nor the selection stands in what is kept:
  // the sections file has no line for them, and the rest of the record no word of them.
  expect(await work(page)).not.toMatch(/^\s*(search|unmatched|grey|selected|selection)\b/im);
  expect(await beside(page)).not.toMatch(/anchor|grey|unmatched|selection|query/i);

  await comeBack(page);
  await plain(page);
  await expect.poll(() => place(page)).toBe(left);
  expect((await headings(page)).some((heading) => heading.endsWith(' Between'))).toBe(true);
  expect(await tagged(page)).toBe(1);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test.skip(({ browserName }) => browserName !== 'chromium', 'real touches are sent through Chromium');

  test('a greyed page selected with a finger held on it is tagged, a section is begun at another, and both are kept', async ({ page, context }) => {
    await keptAndGreyed(page);
    // The note about the long press, shown once, has gone.
    await expect(viewer(page).getByTestId('note')).toBeHidden({ timeout: 10000 });
    const cdp = await context.newCDPSession(page);
    // The first greyed page may lie under the toolbar: brought to the middle, and the scroll has ended.
    await dim(page).first().evaluate((tile) => tile.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    const box = (await dim(page).first().locator('.thumb').boundingBox())!;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2), id: 0 }] });
    await page.waitForTimeout(700);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(dim(page).first()).toHaveClass(/\bselected\b/);
    await expect(page.locator('sectile-lightbox dialog')).toBeHidden();
    const held = await selection(page);

    await startEditing(page);
    await viewer(page).getByTestId('edit-tag').tap();
    await expect(viewer(page).getByTestId('tag-for')).toContainText(/^\s*1 (page|slide) selected/);
    await viewer(page).getByTestId('tag-typed').fill('Held');
    await viewer(page).getByTestId('tag-add').tap();
    await viewer(page).getByTestId('edit-tag').tap();
    // The page held was selected for the tag: the section starts at another, selected alone.
    await viewer(page).getByTestId('selection-clear').tap();
    await (await greyedFree(page)).tap();
    await here(page).tap();
    await name(page).fill('Between');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await headings(page)).some((heading) => heading.endsWith(' Between'))).toBe(true);
    await kept(page);
    await expect.poll(() => work(page)).toContain(`tag Held: ${held}`);
    expect(await work(page)).toMatch(/^\s*\d+ Between$/m);
    expect(await beside(page)).not.toMatch(/anchor|grey|unmatched|selection|query/i);

    await comeBack(page);
    await plain(page);
    expect((await headings(page)).some((heading) => heading.endsWith(' Between'))).toBe(true);
    expect(await tagged(page)).toBe(1);
  });
});

/* What was open is kept, hidden, and shown again at once: nothing is drawn or read a second time. */
import { expect, type Page } from '@playwright/test';
import { answer as sectioned, block as given, done as editDone, edit, headings, item, more, name, startEditing } from './edit-helpers.js';
import { card, choose, covered, deckSelect, group, keptViewers, open, pick, removeCard, test, viewer } from './web-helpers.js';

const OS = ['1-Networks', '2-Storage', '3-Passages', '4-Backups'].map((part) => `Offshore-Sailings-${part}.pdf`);
const SMALL = ['talk_part1.pdf', 'talk_part2.pdf', 'talk_notes.pdf', 'plain.pdf', 'small.pdf', 'groups.pdf', 'sheet.pdf', 'links.pdf', 'handout.pdf', 'exam.pdf'];

const block = (name: string, pages: number, chapter = 'Start') => `file: ${name}\npages: ${pages}\n1 ${chapter}\n  1 First\n  2 Second\n3 End\n  3 Third\n`;
const answer = (...blocks: string[]) => `\`\`\`\nsectile: 1\n${blocks.join('\n')}\`\`\`\n`;

/** Gives the list an assistant's answer. */
async function addSections(page: Page, text: string): Promise<void> {
  await page.getByTestId('ask-open').click();
  await page.getByTestId('sections-text').fill(text);
  await page.getByTestId('sections-show').click();
  await page.getByTestId('status-close').click();
}

const menu = (page: Page, name: string) => page.locator('#shelves li', { has: card(page, name) }).getByTestId('move');
const toList = (page: Page) => page.getByTestId('all-pdfs').click();

/** What the viewer shown did and where it stands. */
const stateOf = (page: Page) => page.evaluate(() => {
  const shown = document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer');
  if (!shown?.model) return null;
  const root = shown.shadowRoot!;
  return {
    drawn: shown.previews.rendered, read: shown.readings.read, reading: root.querySelector('[data-testid="search-status"]')?.textContent ?? '',
    top: Math.round(root.querySelector('.scroller')!.scrollTop), slide: shown.place?.slide ?? null,
    tile: Math.round(root.querySelector('.tile')?.getBoundingClientRect().width ?? 0), tiles: root.querySelectorAll('.tile').length,
    selection: shown.selection, query: root.querySelector<HTMLInputElement>('[data-testid="search"]')?.value ?? '',
  };
});

/** Waits until every preview is made and all text is read: the viewer then does nothing more by itself. */
async function done(page: Page) {
  let last = '';
  let times = 0;
  await expect.poll(async () => {
    const now = await stateOf(page);
    const text = JSON.stringify(now);
    // The words of the search say while text is still read; previews made ahead come with pauses.
    times = now !== null && !/reading/i.test(now.reading) && text === last ? times + 1 : 0;
    last = text;
    return times >= 3;
  }, { intervals: [250], timeout: 30000 }).toBe(true);
  return (await stateOf(page))!;
}

/** The file names of the PDFs kept hidden, the one used longest ago first. */
const keptNames = (page: Page) => page.evaluate(() => [...document.querySelectorAll('sectile-viewer')].filter((one) => one.hidden).map((one) => one.fileName));

/** Marks the viewer shown, to tell later whether the one shown is the same. */
const mark = (page: Page) => page.evaluate(() => { document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.dataset.mark = 'kept'; });
const same = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.dataset.mark === 'kept');

/** The chapters the viewer shows, by name: of several PDFs those below the PDFs. */
const chapters = (page: Page) => page.evaluate(() => {
  const model = document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model;
  const several = (model?.sources.length ?? 0) > 1;
  return model?.headings.filter((heading) => heading.rank === (several ? 2 : 1)).map((heading) => heading.title) ?? [];
});
/** The PDFs of the overview shown, as file names with their numbers. */
const parts = (page: Page) => page.evaluate(() => {
  const shown = document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer');
  return shown?.model ? shown.sources!.map((source) => `${source.key} ${source.name}`) : [];
});

/** The overview of the four chapters, read through, at a place, zoom and selection of its own. */
async function overview(page: Page) {
  await open(page);
  await pick(page, ...OS);
  await covered(page, 4);
  await group(page);
  await page.getByTestId('lecture-open').click();
  await done(page);
  await page.evaluate(() => {
    const shown = document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!;
    shown.setZoom(150);
    shown.selection = '2/3-2/4';
  });
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.evaluate(() => { document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.shadowRoot!.querySelector('.scroller')!.scrollTop = 333; });
  await mark(page);
  return done(page);
}

test.describe('opened again', () => {
  test('an overview is shown as it was left: no page drawn or read again, the same place, zoom and selection', async ({ page }) => {
    const before = await overview(page);
    expect(before.top).toBe(333);
    await toList(page);
    await expect(keptViewers(page)).toHaveCount(1);
    await expect(viewer(page)).toHaveCount(0);
    await page.getByTestId('lecture-open').click();
    expect(await same(page)).toBe(true);
    // At once: the previews are on the cards with the first look.
    expect(await page.evaluate(() => {
      const root = document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.shadowRoot!;
      const box = root.querySelector('.scroller')!.getBoundingClientRect();
      const inView = [...root.querySelectorAll<HTMLCanvasElement>('canvas.preview')].filter((canvas) => canvas.getBoundingClientRect().bottom > box.top && canvas.getBoundingClientRect().top < box.bottom);
      return inView.length > 0 && inView.every((canvas) => canvas.dataset.ready === 'true' && canvas.width > 0);
    })).toBe(true);
    expect(await stateOf(page)).toEqual(before);
    // The keys of the viewer work without a click.
    expect(await page.evaluate(() => document.activeElement?.localName)).toBe('sectile-viewer');
    await expect(page).toHaveTitle('Offshore Sailings - 4 PDFs - sectile');
    // And nothing follows later.
    await page.waitForTimeout(700);
    expect(await stateOf(page)).toEqual(before);
    await expect(keptViewers(page)).toHaveCount(0);
  });

  test('a search stays, and the browser\'s Back and Forward lead to the same viewer', async ({ page }) => {
    await overview(page);
    await page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.search('Rigging'));
    const before = await done(page);
    expect(before.query).toBe('Rigging');
    expect(before.tiles).toBeGreaterThan(0);
    await page.goBack();
    await expect(page.getByTestId('lecture-open')).toBeFocused();
    await expect(page).toHaveTitle('Offshore Sailings - sectile');
    await page.goForward();
    await expect(viewer(page)).toHaveCount(1);
    expect(await same(page)).toBe(true);
    expect(await stateOf(page)).toEqual(before);
  });

  test('a PDF left for another one in the toolbar is shown again as it was left', async ({ page }) => {
    await open(page);
    await pick(page, 'deck.pdf', 'plain.pdf');
    await covered(page, 2);
    await card(page, 'deck.pdf').click();
    await done(page);
    await page.setViewportSize({ width: 1280, height: 420 });
    await page.evaluate(() => { document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.shadowRoot!.querySelector('.scroller')!.scrollTop = 250; });
    await mark(page);
    const before = await done(page);
    await choose(page, 'plain.pdf');
    await expect(page.locator('#deck-title')).toHaveText('plain.pdf');
    expect(await same(page)).toBe(false);
    await choose(page, 'deck.pdf');
    await expect(page.locator('#deck-title')).toHaveText('deck.pdf');
    expect(await same(page)).toBe(true);
    expect(await stateOf(page)).toEqual(before);
    // The list of PDFs names what is shown now.
    await deckSelect(page).click();
    await expect(page.locator('[data-testid="deck-tree"] [aria-current="true"]')).toHaveAttribute('data-name', 'deck.pdf');
  });

  test('a reload starts empty: nothing was kept beyond the page', async ({ page }) => {
    await overview(page);
    await toList(page);
    await expect(keptViewers(page)).toHaveCount(1);
    await page.reload();
    await expect(page.getByTestId('choose')).toBeVisible();
    await expect(page.locator('sectile-viewer')).toHaveCount(0);
    expect(await page.evaluate(async () => [localStorage.length === 0 || Object.keys(localStorage).every((key) => !/pdf|Offshore/i.test(key + localStorage.getItem(key))), sessionStorage.length, (await indexedDB.databases()).length, (await caches.keys()).length])).toEqual([true, 0, 0, 0]);
  });
});

test.describe('what changed in the list meanwhile shows', () => {
  test('sections added for a PDF, and removed again: in place, no page drawn again', async ({ page }) => {
    await open(page);
    await pick(page, 'plain.pdf', 'untitled-deck.pdf');
    await covered(page, 2);
    await card(page, 'plain.pdf').click();
    const before = await done(page);
    expect(await chapters(page)).toEqual([]);
    await mark(page);
    await toList(page);
    await addSections(page, answer(block('plain.pdf', 5)));
    await card(page, 'plain.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Start', 'End']);
    expect(await same(page)).toBe(true);
    expect((await done(page)).drawn).toBe(before.drawn);
    await toList(page);
    await menu(page, 'plain.pdf').click();
    await page.getByTestId('card-change').click();
    await page.getByTestId('ask-remove').click();
    await card(page, 'plain.pdf').click();
    await expect.poll(() => chapters(page)).toEqual([]);
    expect(await same(page)).toBe(true);
    expect((await done(page)).drawn).toBe(before.drawn);
  });

  test('a group renamed: the overview has the new name, in place', async ({ page }) => {
    const before = await overview(page);
    await toList(page);
    await page.getByTestId('lecture-rename').click();
    await page.keyboard.type('Distributed Systems');
    await page.keyboard.press('Enter');
    await page.getByTestId('lecture-open').click();
    await expect(deckSelect(page)).toContainText('Distributed Systems');
    await expect.poll(() => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.model?.title)).toBe('Distributed Systems');
    await expect(page).toHaveTitle('Distributed Systems - 4 PDFs - sectile');
    expect(await same(page)).toBe(true);
    const after = await done(page);
    expect([after.drawn, after.read, after.slide, after.tile, after.selection]).toEqual([before.drawn, before.read, before.slide, before.tile, before.selection]);
  });

  test('sections added for the PDFs of an overview: the overview has them, in place', async ({ page }) => {
    await open(page);
    await pick(page, 'Module_1.pdf', 'Module_2.pdf');
    await covered(page, 2);
    await group(page);
    await page.getByTestId('lecture-open').click();
    const before = await done(page);
    expect(await chapters(page)).toEqual([]);
    await mark(page);
    await toList(page);
    await addSections(page, answer(block('Module_1.pdf', 3), block('Module_2.pdf', 3, 'Fresh')));
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => chapters(page)).toEqual(['Start', 'End', 'Fresh', 'End']);
    expect(await same(page)).toBe(true);
    const after = await done(page);
    expect([after.drawn, after.read, after.tile]).toEqual([before.drawn, before.read, before.tile]);
  });

  test('another order: the overview numbers its PDFs as they stand now', async ({ page }) => {
    await overview(page);
    await toList(page);
    await menu(page, OS[1]).click();
    await page.locator('.move-menu [role="menuitem"]', { hasText: 'Move towards the start' }).click();
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => parts(page)).toEqual([`1 ${OS[1]}`, `2 ${OS[0]}`, `3 ${OS[2]}`, `4 ${OS[3]}`]);
    // Every page has another number: it is read anew, and the overview of the old order is not kept beside it.
    expect(await same(page)).toBe(false);
    await expect(keptViewers(page)).toHaveCount(0);
    await expect(page.locator('sectile-viewer:not([hidden]) canvas.preview[data-ready]').first()).toBeVisible();
  });

  test('a PDF added to the group, one taken out, one removed: the overview holds what the group holds', async ({ page }) => {
    await open(page);
    await pick(page, ...OS.slice(0, 3));
    await covered(page, 3);
    await group(page);
    await page.getByTestId('lecture-open').click();
    await done(page);
    await toList(page);
    await expect(keptViewers(page)).toHaveCount(1);
    await pick(page, OS[3]);
    await covered(page, 4);
    // The PDF does not join by itself: the group and its overview are as before until it is added.
    await expect(page.getByTestId('lecture').getByTestId('card')).toHaveCount(3);
    await expect(keptViewers(page)).toHaveCount(1);
    await expect(page.getByTestId('group-these')).toHaveText('Add to “Offshore Sailings”');
    await page.getByTestId('group-these').click();
    await expect(page.getByTestId('lecture').getByTestId('card')).toHaveCount(4);
    // The group is another one: its old overview is freed.
    await expect(keptViewers(page)).toHaveCount(0);
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => parts(page)).toEqual(OS.map((name, i) => `${i + 1} ${name}`));
    await done(page);
    await toList(page);
    await menu(page, OS[0]).click();
    await page.locator('.move-menu [role="menuitem"]', { hasText: 'Take out of the group' }).click();
    await expect(keptViewers(page)).toHaveCount(0);
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => parts(page)).toEqual(OS.slice(1).map((name, i) => `${i + 1} ${name}`));
    await done(page);
    await toList(page);
    await removeCard(page, OS[3]);
    await expect(keptViewers(page)).toHaveCount(0);
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => parts(page)).toEqual(OS.slice(1, 3).map((name, i) => `${i + 1} ${name}`));
  });

  test('a PDF removed is freed, and one that stays is kept', async ({ page }) => {
    await open(page);
    await pick(page, 'plain.pdf', 'small.pdf', 'sheet.pdf');
    await covered(page, 3);
    for (const name of ['plain.pdf', 'small.pdf']) {
      await card(page, name).click();
      await done(page);
      await toList(page);
    }
    await expect(keptViewers(page)).toHaveCount(2);
    await removeCard(page, 'plain.pdf');
    await expect(keptViewers(page)).toHaveCount(1);
    expect(await keptNames(page)).toEqual(['small.pdf']);
    // Taken back, it is read anew.
    await page.getByTestId('status').getByRole('button', { name: 'Undo' }).click();
    await card(page, 'plain.pdf').click();
    await expect(page.locator('sectile-viewer:not([hidden]) canvas.preview[data-ready]').first()).toBeVisible();
  });
});

test.describe('edited by hand meanwhile', () => {
  /** Two PDFs of one group with sections, the overview and the first PDF each opened once and kept. */
  async function both(page: Page) {
    await open(page);
    await pick(page, 'Module_1.pdf', 'Module_2.pdf');
    await covered(page, 2);
    await group(page);
    await addSections(page, answer(block('Module_1.pdf', 3), block('Module_2.pdf', 3)));
    await page.getByTestId('lecture-open').click();
    const whole = await done(page);
    await page.evaluate(() => { document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.dataset.mark = 'whole'; });
    await toList(page);
    await card(page, 'Module_1.pdf').click();
    const one = await done(page);
    await page.evaluate(() => { document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.dataset.mark = 'one'; });
    return { whole, one };
  }
  const marked = (page: Page) => page.evaluate(() => document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.dataset.mark ?? null);
  /** Renames a heading where the sections are edited. */
  async function rename(page: Page, from: string, to: string): Promise<void> {
    await startEditing(page);
    await more(page, from).first().click();
    await item(page, 'rename').click();
    await name(page).fill(to);
    await page.keyboard.press('Enter');
    await editDone(page).click();
  }

  test('sections edited in a PDF show in the kept overview, and edited in the overview in the kept PDF: in place', async ({ page }) => {
    const before = await both(page);
    await rename(page, 'Start', 'Opening');
    await expect.poll(() => chapters(page)).toEqual(['Opening', 'End']);
    // The table of contents is open now, and the cards have another width: counted from here.
    const one = (await done(page)).drawn;
    await toList(page);
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => chapters(page)).toEqual(['Opening', 'End', 'Start', 'End']);
    expect(await marked(page)).toBe('whole');
    expect((await done(page)).drawn).toBe(before.whole.drawn);
    // The other way: changed in the overview, shown in the PDF that was kept.
    await rename(page, 'Opening', 'Prelude');
    await expect.poll(() => chapters(page)).toEqual(['Prelude', 'End', 'Start', 'End']);
    const whole = (await done(page)).drawn;
    await toList(page);
    await card(page, 'Module_1.pdf').click();
    await expect.poll(() => chapters(page)).toEqual(['Prelude', 'End']);
    expect(await marked(page)).toBe('one');
    expect((await done(page)).drawn).toBe(one);
    // And once more in the overview, which made the change itself: as it was left.
    await toList(page);
    await page.getByTestId('lecture-open').click();
    expect(await marked(page)).toBe('whole');
    expect(await chapters(page)).toEqual(['Prelude', 'End', 'Start', 'End']);
    expect((await done(page)).drawn).toBe(whole);
  });

  test('a section folded in the kept overview stays folded when a PDF of it was edited meanwhile', async ({ page }) => {
    await both(page);
    await toList(page);
    await page.getByTestId('lecture-open').click();
    const ends = viewer(page).locator('.row.heading', { hasText: 'End' }).locator('.heading-button');
    await ends.first().click();
    await expect(ends.first()).toHaveAttribute('aria-expanded', 'false');
    const tiles = await viewer(page).locator('.thumb').count();
    await toList(page);
    await card(page, 'Module_1.pdf').click();
    await rename(page, 'Start', 'Opening');
    await toList(page);
    await page.getByTestId('lecture-open').click();
    await expect.poll(() => chapters(page)).toEqual(['Opening', 'End', 'Start', 'End']);
    expect(await marked(page)).toBe('whole');
    // Built anew in place under the new name: what was folded is folded, and nothing else.
    await expect(ends).toHaveCount(2);
    await expect(ends.first()).toHaveAttribute('aria-expanded', 'false');
    await expect(ends.last()).toHaveAttribute('aria-expanded', 'true');
    await expect(viewer(page).locator('.thumb')).toHaveCount(tiles);
  });

  test('a PDF renamed in the list is called so in its kept viewer and in the kept overview: in place', async ({ page }) => {
    const before = await both(page);
    await toList(page);
    await menu(page, 'Module_1.pdf').click();
    await page.getByTestId('card-rename').click();
    await page.getByTestId('card-name').fill('First steps');
    await page.keyboard.press('Enter');
    await expect(card(page, 'Module_1.pdf').locator('.label')).toContainText('First steps');
    await card(page, 'Module_1.pdf').click();
    expect(await marked(page)).toBe('one');
    await expect(page).toHaveTitle('First steps - 3 pages - sectile');
    await expect(deckSelect(page)).toContainText('First steps');
    expect((await done(page)).drawn).toBe(before.one.drawn);
    await toList(page);
    await page.getByTestId('lecture-open').click();
    await expect(page.locator('sectile-viewer:not([hidden]) .row.heading.rank-1').first()).toHaveText('First steps');
    expect(await marked(page)).toBe('whole');
    expect((await done(page)).drawn).toBe(before.whole.drawn);
  });

  test('tags added in a PDF show in the kept overview, and added and renamed in the overview in the kept PDF: in place', async ({ page }) => {
    const tags = () => page.evaluate(() =>
      (document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.model?.frames ?? []).map((frame) => frame.tags.join(' ')));
    const thumbs = viewer(page).locator('.thumb');
    /** Tags the page at this place: while editing, T opens the field for the page selected. */
    const tag = async (at: number, called: string) => {
      await startEditing(page);
      await thumbs.nth(at).click();
      await page.keyboard.press('t');
      await viewer(page).getByTestId('tag-typed').fill(called);
      await page.keyboard.press('Enter');
    };
    const before = await both(page);
    await tag(0, 'Example');
    await expect.poll(tags).toEqual(['example', '', '']);
    await editDone(page).click();
    const one = (await done(page)).drawn;
    await toList(page);
    await page.getByTestId('lecture-open').click();
    await expect.poll(tags).toEqual(['example', '', '', '', '', '']);
    expect(await marked(page)).toBe('whole');
    expect((await done(page)).drawn).toBe(before.whole.drawn);
    // The other way: a page of the second PDF tagged in the overview, and the tag called otherwise there.
    await tag(4, 'Example');
    await expect.poll(tags).toEqual(['example', '', '', '', 'example', '']);
    await viewer(page).getByTestId('tag-more').click();
    await viewer(page).getByTestId('tag-rename').click();
    await viewer(page).getByTestId('tag-name').fill('Worked example');
    await page.keyboard.press('Enter');
    await expect.poll(tags).toEqual(['worked-example', '', '', '', 'worked-example', '']);
    await editDone(page).click();
    const whole = (await done(page)).drawn;
    await toList(page);
    await card(page, 'Module_1.pdf').click();
    await expect.poll(tags).toEqual(['worked-example', '', '']);
    expect(await marked(page)).toBe('one');
    expect((await done(page)).drawn).toBe(one);
    // Nothing of it is out of date in the tag panel either.
    if (await viewer(page).getByTestId('tag-panel').count() === 0) await viewer(page).getByTestId('tags-toggle').click();
    await expect(viewer(page).getByTestId('tag-panel')).toContainText('Worked example');
    await expect(viewer(page).getByTestId('tag-panel')).not.toContainText(/^Example/);
    await toList(page);
    await page.getByTestId('lecture-open').click();
    expect(await marked(page)).toBe('whole');
    expect(await tags()).toEqual(['worked-example', '', '', '', 'worked-example', '']);
    expect((await done(page)).drawn).toBe(whole);
  });

  test('a viewer left while its sections were edited comes back for reading, with what was changed', async ({ page }) => {
    await open(page);
    await pick(page, 'plain.pdf', 'small.pdf');
    await covered(page, 2);
    await addSections(page, sectioned(given('plain.pdf', 5)));
    await card(page, 'plain.pdf').click();
    await done(page);
    await mark(page);
    await startEditing(page);
    await more(page, 'Rigging').click();
    await item(page, 'rename').click();
    await name(page).fill('Paths');
    await page.keyboard.press('Enter');
    await expect(editDone(page)).toBeVisible();
    // Left in the middle of editing, without "Done".
    await toList(page);
    await expect(keptViewers(page)).toHaveCount(1);
    await card(page, 'plain.pdf').click();
    expect(await same(page)).toBe(true);
    await expect(editDone(page)).toHaveCount(0);
    await expect(page.locator('sectile-viewer:not([hidden]) .edit-more')).toHaveCount(0);
    await expect(viewer(page).getByTestId('changes')).toBeHidden();
    expect(await headings(page)).toEqual(['1 Networks', '2 Paths', '2 Switching', '1 Storage']);
    // Editing is offered again, as in a viewer that was never left.
    await expect(edit(page)).toHaveText('Edit');
    await expect(edit(page)).toHaveAttribute('aria-pressed', 'false');
    // The same when it is left for another PDF in the toolbar.
    await startEditing(page);
    await choose(page, 'small.pdf');
    await expect(page.locator('#deck-title')).toHaveText('small.pdf');
    await choose(page, 'plain.pdf');
    expect(await same(page)).toBe(true);
    await expect(editDone(page)).toHaveCount(0);
  });
});

/** Opens these PDFs one after the other, each read through, and returns to the list. */
async function openEach(page: Page, names: string[]): Promise<void> {
  for (const name of names) {
    await card(page, name).click();
    await done(page);
    await toList(page);
  }
}
/** The device says how much memory it has, as Chromium does; in gigabytes. */
const deviceMemory = (page: Page, gigabytes: number) => page.addInitScript((value) => {
  Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => value, configurable: true });
}, gigabytes);

test.describe('the bound', () => {
  test('what does not fit goes, the one used longest ago first', async ({ page }) => {
    // A sixteenth of half a gigabyte, 32 MB: one small PDF is about 20 MB.
    await deviceMemory(page, 0.5);
    await open(page);
    await pick(page, ...SMALL.slice(0, 4));
    await covered(page, 4);
    await openEach(page, SMALL.slice(0, 3));
    expect(await keptNames(page)).toEqual([SMALL[2]]);
    // The one kept is shown again as it is; one that went is read anew.
    await card(page, SMALL[2]).click();
    await mark(page);
    await toList(page);
    await card(page, SMALL[2]).click();
    expect(await same(page)).toBe(true);
    await toList(page);
    await card(page, SMALL[0]).click();
    await done(page);
    expect(await keptNames(page)).toEqual([SMALL[2]]);
    await toList(page);
    expect(await keptNames(page)).toEqual([SMALL[0]]);
  });

  test('a viewer that alone holds more than the bound is not kept', async ({ page }) => {
    await deviceMemory(page, 0.25);
    await open(page);
    await pick(page, ...SMALL.slice(0, 2));
    await covered(page, 2);
    await openEach(page, SMALL.slice(0, 2));
    await expect(page.locator('sectile-viewer')).toHaveCount(0);
  });

  test('a desktop keeps more than a phone, and neither without end', async ({ page, browser }) => {
    test.slow();
    const held = async (target: Page) => {
      await open(target);
      await pick(target, ...SMALL);
      await covered(target, SMALL.length);
      const counts: number[] = [];
      for (const name of SMALL) {
        await openEach(target, [name]);
        counts.push(await keptViewers(target).count());
      }
      return counts;
    };
    // 512 MB: all ten of about 20 MB each.
    await deviceMemory(page, 8);
    expect(await held(page)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // A phone: 128 MB hold fewer, and the count stays where it is once it is reached.
    const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const phone = await context.newPage();
    await phone.addInitScript(() => {
      Object.defineProperty(Screen.prototype, 'width', { get: () => 390, configurable: true });
      Object.defineProperty(Screen.prototype, 'height', { get: () => 800, configurable: true });
    });
    const counts = await held(phone);
    await context.close();
    expect(Math.max(...counts)).toBeLessThan(10);
    expect(Math.max(...counts)).toBeGreaterThan(2);
    expect(counts.slice(-2)).toEqual([Math.max(...counts), Math.max(...counts)]);
  });
});

test.describe('a hidden viewer is silent', () => {
  /** Counts what the viewer's code starts from now on: timers, frames and idle calls. */
  const countStarts = (page: Page) => page.evaluate(() => {
    const w = window as unknown as { __starts: string[] };
    w.__starts = [];
    for (const name of ['setTimeout', 'setInterval', 'requestAnimationFrame', 'requestIdleCallback'] as const) {
      const real = (window as unknown as Record<string, (...args: unknown[]) => unknown>)[name];
      if (!real) continue;
      (window as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
        if (/\/sectile\.js/.test(new Error('at').stack ?? '')) w.__starts.push(name);
        return real(...args);
      };
    }
  });
  const hiddenState = (page: Page) => page.evaluate(() => {
    const kept = document.querySelector('sectile-viewer[hidden]' as 'sectile-viewer')!;
    return { drawn: kept.previews.rendered, read: kept.readings.read, zoom: Math.round(kept.shadowRoot!.querySelector('.tile')?.clientWidth ?? -1), paused: kept.paused, lightbox: kept.current };
  });

  test('left while it was still drawing and reading, it stops; it goes on when it is shown again', async ({ page }) => {
    await open(page);
    await pick(page, ...OS);
    await covered(page, 4);
    await group(page);
    await page.getByTestId('lecture-open').click();
    // Left as soon as its PDFs are read: most previews and the text of most pages are still to come.
    await page.waitForFunction(() => (document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')?.previews.rendered ?? 0) > 0);
    await toList(page);
    await expect(keptViewers(page)).toHaveCount(1);
    // What was in the making is finished; then nothing.
    await page.waitForTimeout(600);
    const resting = await hiddenState(page);
    expect(resting.paused).toBe(true);
    expect(resting.drawn).toBeLessThan(50);
    await countStarts(page);
    await page.setViewportSize({ width: 900, height: 600 });
    for (const key of ['+', '-', '/', 'f', 'Escape', 'ArrowDown', 'Enter']) await page.keyboard.press(key === 'Enter' ? 'Shift' : key);
    await page.waitForTimeout(1500);
    expect(await hiddenState(page)).toEqual(resting);
    expect(await page.evaluate(() => (window as unknown as { __starts: string[] }).__starts)).toEqual([]);
    // Shown again, it finishes what it had begun.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByTestId('lecture-open').click();
    const after = await done(page);
    expect(after.drawn).toBeGreaterThan(resting.drawn);
    expect(after.read).toBe(50);
  });

  test('it is out of the keyboard\'s order and is not read out', async ({ page }) => {
    await open(page);
    await pick(page, 'plain.pdf', 'small.pdf');
    await covered(page, 2);
    await card(page, 'plain.pdf').click();
    await done(page);
    await expect(page.getByRole('button', { name: 'Zoom in' })).toHaveCount(1);
    await toList(page);
    await expect(keptViewers(page)).toHaveCount(1);
    // No control of it has a role or a name for a screen reader, and none is seen.
    await expect(page.getByRole('button', { name: 'Zoom in' })).toHaveCount(0);
    await expect(page.getByRole('searchbox')).toHaveCount(0);
    await expect(keptViewers(page)).toBeHidden();
    // Tab goes through the whole page and never into it.
    const inside: boolean[] = [];
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      inside.push(await page.evaluate(() => document.activeElement?.closest('sectile-viewer') !== null || document.activeElement?.localName === 'sectile-viewer'));
    }
    expect(inside).not.toContain(true);
    // It cannot be given the focus either.
    expect(await page.evaluate(() => {
      const kept = document.querySelector('sectile-viewer[hidden]' as 'sectile-viewer')!;
      kept.focus();
      return document.activeElement?.localName;
    })).not.toBe('sectile-viewer');
  });
});

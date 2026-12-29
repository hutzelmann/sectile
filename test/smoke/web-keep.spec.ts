/* "Keep on this device": off by default and leaving nothing; on, the list comes back at the next visit as it was left. */
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { answer, block } from './edit-helpers.js';
import { DB, OS, WHAT, asks, chapters, grouped, keepOn, kept, line, note, offer, openKept, save, stored, toggle } from './keep-helpers.js';
import { card, cards, covered, group, pick, removeCard, shown, status, test, viewer } from './web-helpers.js';

const WARNING = 'Anyone who uses this browser can open them.';
const lecture = (page: Page) => page.getByTestId('lecture');
const place = (page: Page) => viewer(page).evaluate((el: HTMLElement) => (el as unknown as { place: { slide: string } | null }).place?.slide ?? null);
const scrollTo = (page: Page, top: number) => page.evaluate((top) => {
  document.querySelector('sectile-viewer:not([hidden])' as 'sectile-viewer')!.shadowRoot!.querySelector('.scroller')!.scrollTop = top;
}, top);

async function renameGroup(page: Page, name: string): Promise<void> {
  await page.getByTestId('lecture-rename').first().click();
  await page.getByTestId('lecture-name').fill(name);
  await page.getByTestId('lecture-name').press('Enter');
}

test.describe('off', () => {
  test('the switch is off, says what it does and for whom it is not, and nothing is in the storage', async ({ page }) => {
    await grouped(page);
    await expect(toggle(page)).toHaveRole('switch');
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false');
    await expect(toggle(page)).toHaveAccessibleName('Keep on this device');
    await expect(toggle(page)).toHaveAccessibleDescription(WHAT);
    await expect(toggle(page)).toHaveAttribute('title', WHAT);
    // Only the switch: no line at it and none in the footer.
    await expect(note(page)).toBeEmpty();
    await expect(line(page)).toBeEmpty();
    await renameGroup(page, 'Systems');
    await page.getByTestId('lecture-open').click();
    await shown(page, 'Systems');
    expect((await stored(page)).databases).toEqual([]);
    await page.reload();
    await expect(page.getByTestId('choose')).toBeVisible();
    // The start page has looked for something kept: that has made no database either.
    await expect(offer(page)).toBeHidden();
    expect((await stored(page)).databases).toEqual([]);
  });

  test('switched off again, everything kept is gone at once, and the list stays', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    expect((await stored(page)).databases).toEqual([DB]);
    await toggle(page).click();
    await expect(status(page)).toHaveText('No longer kept on this device.');
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false');
    await expect(line(page)).toBeEmpty();
    await expect(note(page)).toBeEmpty();
    await expect(toggle(page)).toHaveAccessibleDescription(WHAT);
    expect((await stored(page)).databases).toEqual([]);
    await expect(cards(page)).toHaveCount(4);
    // On again: kept again, from what the page holds.
    await keepOn(page);
    expect(Object.keys((await stored(page)).sizes)).toHaveLength(4);
    await toggle(page).click();
    await expect(status(page)).toHaveText('No longer kept on this device.');
    await page.reload();
    await expect(page.getByTestId('choose')).toBeVisible();
    await expect(offer(page)).toBeHidden();
    expect((await stored(page)).databases).toEqual([]);
  });
});

test.describe('on', () => {
  test('the footer says how much is kept and who can open it; the store holds the PDFs byte for byte', async ({ page }) => {
    await chapters(page);
    await keepOn(page);
    await expect(line(page)).toHaveText(/^Kept on this device: 4 PDFs, [\d.,]+\s[kM]B\. Anyone who uses this browser can open them\.$/);
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('footer').getByRole('status')).toHaveText(/^Kept on this device/);
    await expect(toggle(page)).toHaveAccessibleDescription(/Anyone who uses this browser can open them\.$/);
    await expect(note(page)).toBeEmpty();
    // No second place says the size: the note at the lower edge is empty.
    await expect(status(page)).toHaveText('');
    // A plain list of several PDFs is kept as text too, and adding alone is nothing to save.
    const added = (await stored(page)).record!;
    expect(added).toMatchObject({ format: 1, label: null, count: 4, unsaved: false, open: null });
    expect(added.sections).not.toBeNull();
    // Each PDF stands in the text as one in no group.
    expect(added.sections).not.toMatch(/^group: [^-]/m);
    // The group the list suggests, once taken, is what the list is kept as, and it is work to save.
    await group(page);
    await kept(page);
    const { record, sizes } = await stored(page);
    expect(record).toMatchObject({ format: 1, label: 'Offshore Sailings', count: 4, unsaved: true, open: null });
    // One group of all is the whole: the text names it as its title.
    expect(record!.sections).toContain('title: Offshore Sailings');
    expect(record!.pdfs.map((pdf) => pdf.name)).toEqual(OS);
    for (const pdf of record!.pdfs) expect(sizes[pdf.key]).toBe(pdf.size);
    expect(record!.bytes).toBe(record!.pdfs.reduce((sum, pdf) => sum + pdf.size, 0));
  });

  test('at the next visit the start page offers it by name and opens nothing by itself', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    await page.reload();
    await expect(offer(page)).toBeVisible();
    await expect(offer(page).getByRole('heading')).toHaveText('Kept on this device');
    await expect(page.getByTestId('kept-name')).toHaveText('Offshore Sailings');
    await expect(page.getByTestId('kept-facts')).toHaveText(new RegExp(`^4 PDFs · [\\d.,]+\\s[kM]B · ${WARNING}$`));
    await expect(cards(page)).toHaveCount(0);
    await expect(viewer(page)).toHaveCount(0);
    // One filled button on the page: the one that opens what is kept.
    await expect(page.locator('#empty button.primary:visible')).toHaveCount(2);
    const filled = await page.locator('#empty button:visible').evaluateAll((buttons) => buttons
      .filter((button) => getComputedStyle(button).backgroundColor === getComputedStyle(document.querySelector('[data-testid="kept-open"]')!).backgroundColor)
      .map((button) => button.textContent));
    expect(filled).toEqual(['Open']);
    await expect(page.locator('.private')).toHaveText('Your files stay on this device. Nothing is uploaded.');
    await openKept(page, 4);
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'true');
    await kept(page);
    await expect(line(page)).toContainText('Kept on this device: 4 PDFs');
    await expect(lecture(page).getByRole('heading')).toHaveText('Offshore Sailings');
  });

  test('names, groups, sections and the dot on "Save" come back; the browser does not ask while all is kept', async ({ page }) => {
    await grouped(page);
    await pick(page, 'plain.pdf');
    await covered(page, 5);
    await keepOn(page);
    await renameGroup(page, 'Systems in practice');
    await page.getByTestId('ask-open').click();
    await page.getByTestId('sections-text').fill(answer(block('plain.pdf', 5)));
    await page.getByTestId('sections-show').click();
    await expect(status(page)).toContainText('Added sections');
    await kept(page);
    // Kept is not saved: the dot stays, but leaving loses nothing. The line in the footer says that the PDFs are kept, and nothing of a file.
    await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
    await expect(line(page)).toHaveText(/^Kept on this device: 5 PDFs, [\d.,]+\s[kM]B\. Anyone who uses this browser can open them\.$/);
    await expect(save(page)).toHaveAttribute('title', /^Kept on this device, and in no file yet\. Saves names, groups, order, added sections and tags as one file\./);
    expect(await asks(page)).toBe(false);
    const { record } = await stored(page);
    expect(record!.unsaved).toBe(true);
    expect(record!.sections).toContain('group: Systems in practice');
    expect(record!.sections).toContain('1 Networks');

    await page.reload();
    // A name the reader gave is what the list is known by, also with a PDF beside the group.
    await expect(page.getByTestId('kept-name')).toHaveText('Systems in practice and 1 more PDF');
    await expect(page.getByTestId('kept-facts')).toContainText('5 PDFs · ');
    await openKept(page, 5);
    await expect(lecture(page).getByRole('heading')).toHaveText('Systems in practice');
    await expect(save(page)).toHaveAttribute('data-state', 'unsaved');
    await kept(page);
    expect(await asks(page)).toBe(false);
    await card(page, 'plain.pdf').click();
    await shown(page, 'plain.pdf');
    await expect(viewer(page).getByRole('heading', { name: 'Networks', exact: true })).toBeVisible();
    // "Save" writes the same file as ever, and then nothing is unsaved, here and at the next visit.
    await page.getByTestId('all-pdfs').click();
    const download = page.waitForEvent('download');
    await save(page).click();
    expect(readFileSync(await (await download).path(), 'utf8')).toContain('group: Systems in practice');
    await expect(save(page)).toHaveAttribute('data-state', 'saved');
    await kept(page);
    await expect(line(page)).toHaveText(/^Kept on this device: 5 PDFs, [\d.,]+\s[kM]B\. Anyone who uses this browser can open them\.$/);
    expect((await stored(page)).record!.unsaved).toBe(false);
  });

  test('one click opens what was open, at the place where it was left', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    await page.getByTestId('lecture-open').click();
    await shown(page, 'Offshore Sailings');
    await viewer(page).getByTestId('zoom-in').click();
    await viewer(page).getByTestId('zoom-in').click();
    await scrollTo(page, 900);
    await expect.poll(() => place(page)).not.toBe('1/1');
    const left = await place(page);
    // The place is looked at now and then: kept without leaving the PDF.
    await expect.poll(async () => (await stored(page)).record?.places.find((one) => one.group)?.place.slide, { timeout: 15000 }).toBe(left);
    expect((await stored(page)).record!.open).toEqual({ group: OS });

    await page.reload();
    await page.getByTestId('kept-open').click();
    await shown(page, 'Offshore Sailings');
    await expect.poll(() => place(page)).toBe(left);
    // Back leads to the list, which is the kept one.
    await page.goBack();
    await expect(cards(page)).toHaveCount(4);
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'true');
  });

  test('a single PDF comes back at its place too, and a group dissolved stays dissolved', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    await page.getByTestId('ungroup').click();
    await card(page, OS[1]).click();
    await shown(page, OS[1]);
    await viewer(page).getByTestId('zoom-in').click();
    await viewer(page).getByTestId('zoom-in').click();
    await viewer(page).getByTestId('zoom-in').click();
    await scrollTo(page, 700);
    await expect.poll(() => place(page)).not.toBe('1');
    const left = await place(page);
    await expect.poll(async () => (await stored(page)).record?.places.find((one) => one.pdf === OS[1])?.place.slide, { timeout: 15000 }).toBe(left);
    await kept(page);
    expect((await stored(page)).record!.sections).not.toMatch(/^group: [^-]/m);

    await page.reload();
    await page.getByTestId('kept-open').click();
    await shown(page, OS[1]);
    await expect.poll(() => place(page)).toBe(left);
    await page.goBack();
    await expect(cards(page)).toHaveCount(4);
    await expect(lecture(page)).toHaveCount(0);
    await expect(page.getByTestId('group-these')).toHaveText('Group these 4 PDFs');
    await expect(page.getByTestId('lecture-open')).toHaveCount(0);
  });

  test('a place in an overview follows its PDF when the order was changed since', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    await page.getByTestId('lecture-open').click();
    await shown(page, 'Offshore Sailings');
    for (let i = 0; i < 3; i++) await viewer(page).getByTestId('zoom-in').click();
    // Into the second PDF.
    await viewer(page).evaluate((el: HTMLElement) => { (el as unknown as { place: object }).place = { slide: '2/5', fraction: 0, offset: 0 }; });
    await expect.poll(() => place(page)).toBe('2/5');
    await page.getByTestId('all-pdfs').click();
    // The second PDF becomes the first: every page of the overview is called otherwise now.
    const second = page.locator('#shelves li', { has: card(page, OS[1]) });
    await second.getByTestId('move').click();
    await second.locator('[data-move="earlier"]').click();
    await kept(page);
    await page.reload();
    await openKept(page, 4);
    await page.getByTestId('lecture-open').click();
    await shown(page, 'Offshore Sailings');
    // The same page of the same PDF, which is the first now.
    await expect.poll(() => place(page)).toBe('1/5');
  });
});

test.describe('removing', () => {
  test('a PDF removed leaves the store too, and "Undo" keeps it again', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    await removeCard(page, OS[3]);
    await expect(status(page)).toContainText('Removed Backups, also from this device. Your file stays untouched.');
    await kept(page);
    let now = await stored(page);
    expect(now.record!.pdfs.map((pdf) => pdf.name)).toEqual(OS.slice(0, 3));
    expect(Object.keys(now.sizes)).toHaveLength(3);
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(4);
    await kept(page);
    now = await stored(page);
    expect(now.record!.pdfs.map((pdf) => pdf.name).sort()).toEqual(OS);
    expect(Object.keys(now.sizes)).toHaveLength(4);
  });

  for (const width of [360, 390]) {
    test(`at ${width} the note about a removal from the device fits: whole, with "Undo", over no button`, async ({ page }) => {
      await page.setViewportSize({ width, height: 780 });
      await grouped(page);
      await keepOn(page);
      const boxOf = async (id: string) => (await page.getByTestId(id).boundingBox())!;
      const fits = async (...under: string[]) => {
        const note = await boxOf('status');
        const undo = await boxOf('undo');
        expect(note.x).toBeGreaterThanOrEqual(0);
        expect(note.x + note.width).toBeLessThanOrEqual(width);
        expect(note.y + note.height).toBeLessThanOrEqual(780);
        expect(undo.x + undo.width).toBeLessThanOrEqual(note.x + note.width);
        expect(await page.getByTestId('status').evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
        // What the reader would press next stands above the note.
        for (const id of under) { const box = await boxOf(id); expect(box.y + box.height, id).toBeLessThanOrEqual(note.y); }
      };
      await removeCard(page, OS[3]);
      await expect(status(page)).toContainText('Removed Backups, also from this device. Your file stays untouched.');
      await page.evaluate(() => window.scrollTo(0, 0));
      await fits('keep-switch', 'remove-all');
      await page.getByTestId('undo').click();
      await kept(page);
      await page.getByTestId('remove-all').click();
      await expect(status(page)).toContainText('Removed 4 PDFs, also from this device. Your files stay untouched.');
      await page.evaluate(() => window.scrollTo(0, 0));
      await fits('choose');
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/removed-all-${width}.png` });
    });
  }

  test('"Remove all" removes what is kept, says so, and "Undo" keeps it again; other PDFs added then are not kept', async ({ page }) => {
    await grouped(page);
    // In a list that is not kept the button says nothing of the device; in a kept one it says so where it is pressed.
    await expect(page.getByTestId('remove-all')).toHaveAttribute('title', '');
    await keepOn(page);
    await expect(page.getByTestId('remove-all')).toHaveAttribute('title', 'Removes all PDFs from the list and from this device. “Undo” brings them back.');
    await page.getByTestId('remove-all').click();
    await expect(status(page)).toContainText('Removed 4 PDFs, also from this device. Your files stay untouched.');
    await expect(page.getByTestId('choose')).toBeVisible();
    await expect.poll(async () => (await stored(page)).databases).toEqual([]);
    await expect(offer(page)).toBeHidden();
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(4);
    await kept(page);
    expect(Object.keys((await stored(page)).sizes)).toHaveLength(4);

    await page.getByTestId('remove-all').click();
    await expect.poll(async () => (await stored(page)).databases).toEqual([]);
    await pick(page, 'plain.pdf');
    await covered(page, 1);
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false');
    await expect(line(page)).toBeEmpty();
    await expect(note(page)).toBeEmpty();
    await expect(toggle(page)).toHaveAccessibleDescription(WHAT);
    expect((await stored(page)).databases).toEqual([]);
  });

  test('PDFs that "Undo" brings back into a list kept since are kept whole, beside what was added: each its own bytes, also after a reload', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    await page.getByTestId('remove-all').click();
    await pick(page, 'plain.pdf');
    await covered(page, 1);
    await keepOn(page);
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(5);
    await expect(line(page)).toContainText('5 PDFs');
    await kept(page);
    const whole = async (...names: string[]) => {
      const now = await stored(page);
      expect(now.record!.pdfs.map((pdf) => pdf.name).sort()).toEqual(names);
      // No two PDFs under one key, and under each key the bytes of its PDF.
      expect(new Set(now.record!.pdfs.map((pdf) => pdf.key)).size).toBe(names.length);
      for (const pdf of now.record!.pdfs) expect(now.sizes[pdf.key], pdf.name).toBe(pdf.size);
    };
    await whole(...OS, 'plain.pdf');
    // The same where only one left: the PDF added then has its key, and the one brought back gets its own.
    await removeCard(page, OS[3]);
    await kept(page);
    await removeCard(page, 'plain.pdf');
    await kept(page);
    await pick(page, 'small.pdf');
    await covered(page, 4);
    await kept(page);
    await page.getByTestId('undo').click();
    await page.getByTestId('undo').click();
    await expect(cards(page)).toHaveCount(6);
    await kept(page);
    await whole(...OS, 'plain.pdf', 'small.pdf');
    await page.reload();
    await openKept(page, 6);
    await expect(card(page, OS[0])).toHaveAccessibleName(/Networks/);
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'true');
  });

  test('"Remove" on the start page asks in its row, "Cancel" leaves everything, "Remove" leaves nothing', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    await renameGroup(page, 'Systems');
    await kept(page);
    await page.reload();
    await page.getByTestId('kept-remove').click();
    await expect(page.getByTestId('kept-ask-text')).toHaveText('Remove 4 PDFs from this device? Names, groups and sections that are not saved as a file go with them. Your files stay untouched. This cannot be undone.');
    await expect(page.getByTestId('kept-remove-no')).toBeFocused();
    await expect(page.getByTestId('kept-open')).toBeHidden();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('kept-ask')).toBeHidden();
    await expect(page.getByTestId('kept-remove')).toBeFocused();
    expect((await stored(page)).record!.count).toBe(4);
    await page.getByTestId('kept-remove').click();
    await page.getByTestId('kept-remove-yes').click();
    await expect(status(page)).toHaveText('Removed from this device.');
    await expect(offer(page)).toBeHidden();
    await expect(page.getByTestId('choose')).toBeFocused();
    expect((await stored(page)).databases).toEqual([]);
    await page.reload();
    await expect(page.getByTestId('choose')).toBeVisible();
    await expect(offer(page)).toBeHidden();
  });
});

test.describe('one kept list', () => {
  test.beforeEach(async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    await page.reload();
    await expect(offer(page)).toBeVisible();
    // Other PDFs, added beside what is kept: a list of their own.
    await pick(page, 'talk_part1.pdf', 'plain.pdf');
    await covered(page, 2);
  });

  test('PDFs added beside what is kept are not kept, and the line says which list is', async ({ page }) => {
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false');
    await expect(note(page)).toHaveText('Kept so far: “Offshore Sailings”, 4 PDFs. Not these PDFs.');
    await expect(toggle(page)).toHaveAccessibleDescription('Kept so far: “Offshore Sailings”, 4 PDFs. Not these PDFs.');
    await expect(line(page)).toBeEmpty();
    expect((await stored(page)).record!.pdfs.map((pdf) => pdf.name)).toEqual(OS);
    // Emptied, the start page offers what is kept again.
    await page.getByTestId('remove-all').click();
    await expect(offer(page)).toBeVisible();
    await expect(page.getByTestId('kept-name')).toHaveText('Offshore Sailings');
  });

  test('one PDF beside what is kept is asked about as one', async ({ page }) => {
    await page.getByTestId('remove-all').click();
    await pick(page, 'plain.pdf');
    await covered(page, 1);
    await toggle(page).click();
    await expect(page.getByTestId('keep-ask-text')).toHaveText('Keep this PDF instead of “Offshore Sailings”, 4 PDFs? Those are removed from this device.');
    await expect(page.getByTestId('keep-replace')).toHaveText('Keep this');
  });

  test('switching on asks before it replaces, names both, and "Cancel" is as easy as "Keep these"', async ({ page }) => {
    await toggle(page).click();
    await expect(page.getByTestId('keep-ask-text')).toHaveText('Keep these 2 PDFs instead of “Offshore Sailings”, 4 PDFs? Those are removed from this device.');
    const [yes, no] = [page.getByTestId('keep-replace'), page.getByTestId('keep-cancel')];
    await expect(no).toBeFocused();
    // Alike: the same look, side by side, neither filled.
    const look = (button: typeof yes) => button.evaluate((el) => { const style = getComputedStyle(el); return [style.backgroundColor, style.borderColor, style.fontWeight, el.getBoundingClientRect().height]; });
    expect(await look(yes)).toEqual(await look(no));
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('keep-ask')).toBeHidden();
    await expect(toggle(page)).toBeFocused();
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false');
    expect((await stored(page)).record!.pdfs.map((pdf) => pdf.name)).toEqual(OS);

    await toggle(page).click();
    await no.click();
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false');
    expect((await stored(page)).record!.count).toBe(4);

    await toggle(page).click();
    await yes.click();
    await kept(page);
    await expect(line(page)).toContainText('Kept on this device: 2 PDFs');
    const now = await stored(page);
    expect(now.record!.pdfs.map((pdf) => pdf.name)).toEqual(['talk_part1.pdf', 'plain.pdf']);
    // Nothing of the list replaced is left.
    expect(Object.keys(now.sizes)).toHaveLength(2);
    await page.reload();
    await expect(page.getByTestId('kept-name')).toHaveText('2 PDFs');
  });
});

test.describe('"Add PDFs" and the phone', () => {
  test('PDFs added to a kept list are kept, and the line counts them', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    await pick(page, 'plain.pdf');
    await covered(page, 5);
    await kept(page);
    await expect(line(page)).toContainText('Kept on this device: 5 PDFs');
    expect(Object.keys((await stored(page)).sizes)).toHaveLength(5);
    // Added while a PDF is shown: kept as well.
    await card(page, 'plain.pdf').click();
    await shown(page, 'plain.pdf');
    await page.getByTestId('picker').setInputFiles([]);
    await pick(page, 'talk_part1.pdf');
    await expect.poll(async () => (await stored(page)).record?.count, { timeout: 15000 }).toBe(6);
  });

  test('at 390 px by touch the switch has a line of its own, the footer says who can open what is kept, nothing moves and nothing reaches beyond the screen', async ({ browser, browserName, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, ...(browserName === 'chromium' ? { isMobile: true } : {}) });
    const page = await context.newPage();
    await chapters(page);
    const top = async (selector: string) => (await page.locator(selector).boundingBox())!;
    const before = { toggle: (await toggle(page).boundingBox())!, list: await top('#shelves') };
    expect(before.toggle.height).toBeGreaterThanOrEqual(44);
    // What follows the switch keeps its distance.
    expect(before.list.y - (before.toggle.y + before.toggle.height)).toBeGreaterThanOrEqual(10);
    await toggle(page).tap();
    await kept(page);
    await expect(line(page)).toHaveText(/^Kept on this device: 4 PDFs, [\d.,]+\s[kM]B\. Anyone who uses this browser can open them\.$/);
    await line(page).scrollIntoViewIfNeeded();
    await expect(line(page)).toBeInViewport({ ratio: 1 });
    expect((await top('footer')).y).toBeLessThan((await line(page).boundingBox())!.y);
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await top('#shelves')).toEqual(before.list);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await toggle(page).tap();
    await expect(line(page)).toBeEmpty();
    expect(await top('#shelves')).toEqual(before.list);
    await toggle(page).tap();
    await kept(page);
    await page.reload();
    await expect(offer(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.getByTestId('kept-remove').click();
    for (const id of ['kept-remove-yes', 'kept-remove-no']) expect((await page.getByTestId(id).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await context.close();
  });

  test('with the keyboard alone: on, off, open what is kept', async ({ page }) => {
    await grouped(page);
    await toggle(page).focus();
    await page.keyboard.press('Space');
    await kept(page);
    await page.reload();
    await expect(offer(page)).toBeVisible();
    await page.getByTestId('kept-open').focus();
    await page.keyboard.press('Enter');
    await covered(page, 4);
    await toggle(page).focus();
    await page.keyboard.press('Enter');
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false');
    await expect.poll(async () => (await stored(page)).databases).toEqual([]);
  });
});

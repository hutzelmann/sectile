/* A heading changed by hand keeps what it is through the sections file: saved and added again, and kept on this device across a reload. */
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { done, headings, item, more, name, startEditing } from './edit-helpers.js';
import { keepOn, kept, openKept, save, stored } from './keep-helpers.js';
import { asFile, card, covered, fixture, open, pick, test } from './web-helpers.js';

const CASES = [
  { what: 'a chapter that loses its number stays a chapter', pdf: 'deck.pdf', from: '1 0. Organization', to: '1 Getting organised', restore: false, line: 'parts: -' },
  { what: 'a part given a number stays a part', pdf: 'parts.pdf', from: '0 Part I · Basics', to: '0 1. Basics', restore: false, line: /^parts: \d+, \d+$/m },
  { what: '"Restore the PDF’s own sections" brings the chapters back', pdf: 'deck.pdf', from: '1 0. Organization', to: '1 Getting organised', restore: true, line: null },
];

/** The sections file the page keeps in the browser. */
const keptText = async (page: Page) => (await stored(page)).record?.sections ?? '';

for (const { what, pdf, from, to, restore, line } of CASES) {
  for (const way of ['saved and added again with the PDF', 'kept on this device and reloaded']) {
    test(`${what}, ${way}`, async ({ page }) => {
      const keeping = way.startsWith('kept');
      await open(page);
      await pick(page, pdf);
      await covered(page, 1);
      if (keeping) await keepOn(page);
      await card(page, pdf).click();
      await expect.poll(() => headings(page)).toContain(from);
      const own = await headings(page);
      const called = own.map((heading) => (heading === from ? to : heading));
      await startEditing(page);
      await more(page, from.slice(2)).click();
      await item(page, 'rename').click();
      await name(page).fill(to.slice(2));
      await page.keyboard.press('Enter');
      // No other heading changes what it is.
      await expect.poll(() => headings(page)).toEqual(called);
      if (keeping) await expect.poll(() => keptText(page), { timeout: 15000 }).toContain(to.slice(2));
      if (restore) {
        await page.getByTestId('edit-remove-sections').click();
        await expect.poll(() => headings(page)).toEqual(own);
        if (keeping) await expect.poll(() => keptText(page), { timeout: 15000 }).not.toContain(to.slice(2));
      }
      const expected = restore ? own : called;
      await done(page).click();
      await page.getByTestId('all-pdfs').click();
      let text: string;
      if (keeping) {
        await kept(page);
        text = await keptText(page);
        await page.reload();
        await openKept(page, 1);
      } else {
        const [download] = await Promise.all([page.waitForEvent('download'), save(page).click()]);
        text = readFileSync(await download.path(), 'utf8');
        await page.reload();
        await page.getByTestId('picker').setInputFiles([asFile(pdf, readFileSync(fixture(pdf))), asFile('sectile.sections.txt', text, 'text/plain')]);
        await covered(page, 1);
      }
      // The file says it in one line, and only where the names would say otherwise.
      if (line) expect(text).toMatch(line);
      else expect(text).not.toMatch(/^parts/m);
      await card(page, pdf).click();
      await expect.poll(() => headings(page)).toEqual(expected);
    });
  }
}

test('a file whose names say it all has no line for parts: a part and a chapter called anew with their numbers as they were', async ({ page }) => {
  await open(page);
  await pick(page, 'parts.pdf');
  await covered(page, 1);
  await card(page, 'parts.pdf').click();
  await expect.poll(() => headings(page)).toContain('0 Part I · Basics');
  await startEditing(page);
  for (const [from, to] of [['Part I · Basics', 'Part I · Foundations'], ['1. Principles', '1. Rules']]) {
    await more(page, from).click();
    await item(page, 'rename').click();
    await name(page).fill(to);
    await page.keyboard.press('Enter');
    await expect.poll(() => headings(page)).toContain(`${from.startsWith('Part') ? 0 : 1} ${to}`);
  }
  await done(page).click();
  await page.getByTestId('all-pdfs').click();
  const [download] = await Promise.all([page.waitForEvent('download'), save(page).click()]);
  const text = readFileSync(await download.path(), 'utf8');
  expect(text).toContain('Part I · Foundations');
  expect(text).not.toMatch(/^parts/m);
});

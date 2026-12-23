import { type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { built, openWatched, readyCount, startWatch, stateOf, stopWatch } from './serve-watch.js';
import { keptFacts } from './store.js';
import { repo, kB, fixture, tile, summaryText, since, sinceMenu, chooseSince } from './watch-helpers.js';

const flagged = (page: Page) => page.locator('.tile[data-change]').count();

const goTo = (page: Page, label: string) => page.evaluate((l) =>
  (document.querySelector('sectile-viewer') as unknown as { goTo(label: string): boolean }).goTo(l), label);

test.describe('sectile watch', () => {
  // One worker: the block starts its own server on a fixed port and rewrites one folder.
  test.describe.configure({ mode: 'serial' });
  let origin: string;
  let work: string;
  let folder: string;
  let server: ChildProcess;
  let output: () => string;
  let store: string;
  const write = (name: string, bytes: Buffer) => writeFileSync(join(folder, name), bytes);

  test.beforeAll(async ({}, testInfo) => {
    // Repeated runs go on side by side in several workers: a port for each.
    const port = 4200 + 2 * testInfo.parallelIndex;
    origin = `http://127.0.0.1:${port}`;
    work = mkdtempSync(join(tmpdir(), 'sectile-watch-test-'));
    folder = join(work, 'build');
    mkdirSync(folder);
    copyFileSync(join(repo, 'test/fixtures/out/deck.pdf'), join(folder, 'deck.pdf'));
    copyFileSync(join(repo, 'test/fixtures/out/small.pdf'), join(folder, 'small.pdf'));
    writeFileSync(join(folder, 'notes.txt'), 'not a PDF');
    // The tests here build in quick succession and count each build: none is merged into another.
    ({ server, output } = await startWatch([folder, '--port', String(port), '--keep', '3', '--merge', '0']));
    store = /earlier states in (\S+) until/.exec(output())![1];
  });

  test.afterAll(async () => {
    if (server) await stopWatch(server);
    if (work) rmSync(work, { recursive: true, force: true });
  });

  test('lists the PDFs of the folder and serves nothing else from it', async ({ page }) => {
    await page.goto(`${origin}/`);
    await expect(page.locator('#watch-index li a')).toHaveCount(2);
    expect((await page.locator('#watch-index li .name').allTextContents()).sort()).toEqual(['deck.pdf', 'small.pdf']);
    await expect(page.locator('#watch-index li a', { hasText: 'deck.pdf' })).toHaveAttribute('href', '?file=deck.pdf');
    expect((await fetch(`${origin}/notes.txt`)).status).toBe(404);
    expect((await fetch(`${origin}/..%2Fbuild%2Fdeck.pdf`)).status).toBe(404);
    expect((await fetch(`${origin}/__sectile/snapshot/0/..%2F1%2F0.pdf`)).status).toBe(404);
    expect((await fetch(`${origin}/__sectile/state?file=..%2Fdeck.pdf`)).status).toBe(404);
    // A request that reached this port under another host name is refused.
    const foreign = await new Promise<number>((resolve, reject) => {
      request(`${origin}/deck.pdf`, { headers: { Host: 'evil.example' } }, (res) => { res.resume(); resolve(res.statusCode ?? 0); })
        .on('error', reject).end();
    });
    expect(foreign).toBe(403);
    // Range requests, as PDF.js makes them.
    const part = await fetch(`${origin}/deck.pdf`, { headers: { Range: 'bytes=0-4' } });
    expect(part.status).toBe(206);
    expect(await part.text()).toBe('%PDF-');
    // The file name rule of the page is as strict as on a static host.
    await page.goto(`${origin}/?file=../deck.pdf`);
    await expect(page.locator('#refused')).toContainText('not allowed');
  });

  test('shows the deck, then follows a rebuild without moving the grid', async ({ page }) => {
    await openWatched(page, `${origin}/?file=deck.pdf`);
    await expect(page).toHaveTitle('Fixture Deck');
    // "Changes in the last build": none yet, and the bar says so.
    await expect(since(page)).toHaveAttribute('data-mode', 'last');
    await expect(since(page)).toHaveText('in the last build');
    await expect(page.getByTestId('since-note')).toHaveText('none yet: they show after your next build');
    await expect(page.locator('.sw-since > span').first()).toHaveText('Changes');
    const word = (await page.locator('.sw-since > span').first().boundingBox())!;
    expect(word.x).toBeLessThan((await since(page).boundingBox())!.x);
    // The toolbar says how old the PDF shown is.
    await expect(page.getByTestId('status')).toHaveText(/^Built (just now|\d+ min ago)$/);
    expect(await flagged(page)).toBe(0);

    await goTo(page, '2:07');
    await expect(tile(page, '2:07')).toBeVisible();
    await expect(page.locator('canvas.preview:not([data-ready])')).toHaveCount(0);
    const top = Math.round((await tile(page, '2:07').boundingBox())!.y);

    write('deck.pdf', fixture('deck-v2.pdf'));
    await expect(page.getByTestId('note')).toHaveText(/^Rebuilt: 2 changed, 1 new, 1 moved, 1 removed$/);
    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
    await expect(page.getByTestId('count-added')).toHaveText('1 new');
    // Times are told roughly; the exact one is in the tooltip.
    await expect(page.getByTestId('status')).toHaveText('Built just now');
    await expect(page.getByTestId('status')).toHaveAttribute('title', /^Built \d\d:\d\d:\d\d/);
    await expect(since(page)).toHaveText('in the last build');
    await expect(page.getByTestId('since-note')).toBeHidden();
    // The words before the counts, on one line.
    const counted = (await page.getByTestId('count-changed').boundingBox())!;
    expect((await since(page).boundingBox())!.x).toBeLessThan(counted.x);
    // The slide in view stands where it stood, and its neighbour is flagged.
    expect(Math.abs(Math.round((await tile(page, '2:07').boundingBox())!.y) - top)).toBeLessThanOrEqual(1);
    await expect(tile(page, '2:06')).toHaveAttribute('data-change', 'changed');
    // The viewer keeps what it renders under the bytes: the new ones shown, the old ones compared with.
    const sha = (name: string) => createHash('sha256').update(fixture(name)).digest('hex');
    const shownUnder = await page.evaluate(() => (document.querySelector('sectile-viewer') as unknown as { cacheKey: string }).cacheKey);
    expect(shownUnder).toBe(sha('deck-v2.pdf'));
    await expect.poll(async () => (await keptFacts(page, sha('deck.pdf'))).pictures).toBeGreaterThan(0);
    await goTo(page, '1:04');
    await expect(tile(page, '1:04').locator('.title')).toHaveText('An Inserted Slide');
    await expect(tile(page, '1:04').getByTestId('change-chip')).toHaveText('new');
    expect((await stateOf(origin)).head.id).toBe('1');
  });

  test('takes a file with the same bytes as no build, and waits for a file that is still written', async ({ page }) => {
    await openWatched(page, `${origin}/?file=deck.pdf`);
    // The same bytes again, then half a file: neither is a build.
    write('deck.pdf', fixture('deck-v2.pdf'));
    write('deck.pdf', fixture('cut.pdf'));
    // Nothing to poll for something that must not happen: give the server time to see the
    // cut-off file at rest, longer than it waits for a file to settle (500 ms).
    await page.waitForTimeout(1200);
    expect((await stateOf(origin)).head.id).toBe('1');
    // The whole file follows: one build, the next number.
    write('deck.pdf', fixture('deck-meta.pdf'));
    await built(origin, '2');
    const state = await stateOf(origin);
    expect(state.previous!.id).toBe('1');
    const snapshot = await fetch(`${origin}/__sectile/snapshot/2/deck.pdf`);
    expect(Buffer.from(await snapshot.arrayBuffer()).equals(fixture('deck-meta.pdf'))).toBe(true);
    await expect(page.getByTestId('note')).toHaveText(/^Rebuilt: 2 changed, 1 new, 1 moved, 1 removed$/);
    expect(output().match(/rebuilt deck\.pdf/g)!.length).toBe(2);
  });

  test('switches what to compare with without loading the deck again', async ({ page }) => {
    // Shown now: the slides of the first version (another build of them). Before it: the second version.
    await openWatched(page, `${origin}/?file=deck.pdf`);
    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
    const pdfs: string[] = [];
    page.on('request', (request) => { pdfs.push(new URL(request.url()).pathname); });

    await chooseSince(page, 'start');
    await expect(since(page)).toHaveText('since the start of the session');
    await expect(summaryText(page)).toHaveText('No changes');
    expect(await flagged(page)).toBe(0);
    await chooseSince(page, 'last');
    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
    // Only the states compared with were fetched; the deck shown was not loaded again.
    expect(await readyCount(page)).toBe(1);
    expect(pdfs.filter((path) => path.includes('/snapshot/2/'))).toEqual([]);
    expect(pdfs.some((path) => path.includes('/snapshot/0/'))).toBe(true);
    // Nothing marked as seen yet: that choice waits for "Mark as seen". Each choice shows its time.
    await since(page).click();
    await expect(sinceMenu(page).locator('[data-value="seen"]')).toBeDisabled();
    await expect(sinceMenu(page).locator('[data-value="start"] .detail')).toHaveText(/^\d\d:\d\d( [AP]M)?$/);
    await expect(sinceMenu(page).locator('[data-value="last"]')).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
  });

  test('marks a state as seen and compares later builds with it, also after a reload', async ({ page }) => {
    await openWatched(page, `${origin}/?file=deck.pdf`);
    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
    await page.getByTestId('mark-seen').click();
    await expect(since(page)).toHaveText('since you marked as seen');
    await expect(page.getByTestId('mark-seen')).toBeDisabled();
    await expect(summaryText(page)).toHaveText('No changes');
    expect(await flagged(page)).toBe(0);
    expect((await stateOf(origin)).pinned!.id).toBe('2');

    write('deck.pdf', fixture('deck-v2.pdf'));
    await expect(page.getByTestId('note')).toHaveText(/^Rebuilt: 2 changed, 1 new, 1 moved, 1 removed since you marked as seen$/);
    await expect(since(page)).toHaveAttribute('data-mode', 'seen');
    await expect(page.getByTestId('mark-seen')).toBeEnabled();
    await expect(tile(page, '0:04')).toHaveAttribute('data-change', 'changed');
    await built(origin, '3');
    // The choice stays with the tab.
    await page.reload();
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(since(page)).toHaveText('since you marked as seen');
    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
  });

  test('keeps a bounded number of builds, with the start and the pinned state', async ({ page }) => {
    // Builds that differ by a trailing comment; the server keeps three (--keep 3).
    for (let i = 4; i <= 7; i++) {
      write('deck.pdf', Buffer.concat([fixture('deck.pdf'), Buffer.from(`%build ${i}\n%%EOF\n`)]));
      await built(origin, String(i));
    }
    const state = await stateOf(origin);
    // Start (0), pinned (2), and the last three builds.
    expect(state.builds.map((build) => build.id)).toEqual(['0', '2', '5', '6', '7']);
    expect(state.previous!.id).toBe('6');
    expect((await fetch(`${origin}/__sectile/snapshot/3/deck.pdf`)).status).toBe(404);
    expect((await fetch(`${origin}/__sectile/snapshot/2/deck.pdf`)).status).toBe(200);
    const kept = readdirSync(store).flatMap((dir) => readdirSync(join(store, dir)).map((name) => `${dir}/${name}`)).sort();
    expect(kept).toEqual(['0/0.pdf', '0/2.pdf', '0/5.pdf', '0/6.pdf', '0/7.pdf', '1/0.pdf']);

    // The page offers the older builds that are kept, and comparing with one works.
    await openWatched(page, `${origin}/?file=deck.pdf`);
    await since(page).click();
    await expect(sinceMenu(page).locator('[role="menuitemradio"]')).toHaveText([
      /^in the last build/, /^since you marked as seen/, /^since the start of the session/, /^since the build of \d\d:\d\d( [AP]M)?$/]);
    await expect(sinceMenu(page).locator('.heading')).toHaveText('Earlier builds');
    await page.keyboard.press('Escape');
    await chooseSince(page, 'build:5');
    await expect(since(page)).toHaveText(/^since the build of \d\d:\d\d( [AP]M)?$/);
    await expect(summaryText(page)).toHaveText('No changes');
    // Marking again lets the state marked before go.
    await page.getByTestId('mark-seen').click();
    await expect.poll(async () => (await stateOf(origin)).builds.map((build) => build.id)).toEqual(['0', '5', '6', '7']);
  });

  test('forgets the earlier builds from the menu', async ({ page }) => {
    await openWatched(page, `${origin}/?file=deck.pdf`);
    const before = await stateOf(origin);
    expect(before.builds.length).toBeGreaterThan(2);
    await chooseSince(page, 'forget');
    await expect(page.getByTestId('note')).toHaveText('Earlier builds forgotten. This state is the new start.');
    // Only the state shown is left: it is the start, nothing is pinned, nothing to compare with.
    const after = await stateOf(origin);
    expect(after.head.id).toBe(before.head.id);
    expect(after.builds.map((build) => build.id)).toEqual([before.head.id]);
    expect(after.start.id).toBe(before.head.id);
    expect(after.previous).toBeNull();
    expect(after.pinned).toBeNull();
    expect(readdirSync(join(store, '0'))).toEqual([`${before.head.id}.pdf`]);
    await expect(since(page)).toHaveAttribute('data-mode', 'last');
    await expect(page.getByTestId('since-note')).toHaveText('none yet: they show after your next build');
    await since(page).click();
    await expect(sinceMenu(page).locator('[role="menuitemradio"]')).toHaveCount(3);
    await page.keyboard.press('Escape');
    expect(await flagged(page)).toBe(0);
    // The next build is compared with the state the reset left.
    write('deck.pdf', fixture('deck.pdf'));
    await expect.poll(async () => (await stateOf(origin)).previous?.id).toBe(before.head.id);
    await expect(page.getByTestId('note')).toHaveText(/^Rebuilt/);
  });

  test('offers the PDFs of the folder on one shelf without a heading, and follows the latest build', async ({ page }) => {
    const padded = (name: string, mark: string) => Buffer.concat([fixture(name), Buffer.from(`%${mark}\n%%EOF\n`)]);
    const head = async (file: string) => (await stateOf(origin, file)).head.id;
    const smallBefore = await head('small.pdf');
    write('small.pdf', padded('small.pdf', 'choice 1'));
    await expect.poll(() => head('small.pdf')).not.toBe(smallBefore);

    // Names that share nothing: one shelf, by name, without a heading; and a way to keep to
    // the latest build.
    await page.goto(`${origin}/`);
    await expect(page.locator('#watch-index li .name')).toHaveText(['deck.pdf', 'small.pdf']);
    await expect(page.locator('#watch-index .shelf-head')).toHaveCount(0);
    await expect(page.getByTestId('follow-latest')).toContainText('latest build: small.pdf');
    // Each card shows the first page of its PDF and how many pages it has.
    await expect(page.locator('#watch-index li .cover canvas')).toHaveCount(2);
    await expect(page.locator('#watch-index li .info').nth(1)).toHaveText(/ · \d+ pages/);
    const cover = await page.locator('#watch-index li .cover canvas').first().evaluate((canvas: HTMLCanvasElement) => {
      const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
      let dark = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] < 600) dark++;
      return { width: canvas.width, dark };
    });
    expect(cover.width).toBe(440);
    // Cards are the same size whatever the format of the page.
    const heights = await page.locator('#watch-index li').evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().height)));
    expect(new Set(heights).size).toBe(1);
    expect(cover.dark).toBeGreaterThan(50);

    // In the viewer the PDFs sit in the menu of the button that names the PDF shown.
    await openWatched(page, `${origin}/?file=deck.pdf`);
    const button = page.getByTestId('document');
    const menu = page.getByTestId('document-menu');
    await expect(button).toHaveText('deck.pdf');
    await button.click();
    await expect(menu.locator('.heading')).toHaveText(['PDFs']);
    await expect(menu.locator('[role="menuitemradio"]')).toHaveText([/^deck\.pdf/, /^small\.pdf/]);
    await expect(menu.locator('[data-value="deck.pdf"]')).toHaveAttribute('aria-checked', 'true');
    await menu.locator('[data-value="small.pdf"]').click();
    await expect(page).toHaveURL(/\?file=small\.pdf$/);
    await expect(page.locator('.tile').first()).toBeVisible();

    // "Follow builds" shows the PDF built last and changes to the next one that is built.
    await page.getByTestId('document').click();
    await expect(page.getByTestId('document-menu').locator('[data-value="follow"]')).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('document-menu').locator('[data-value="follow"]').click();
    await expect(page).toHaveURL(/\?follow$/);
    await expect(page.getByTestId('document')).toHaveText('small.pdf');
    await expect(page.getByTestId('status')).toHaveText('Following builds');
    await expect(page.locator('.tile[data-label="0:02"]')).toHaveCount(0);
    // Not during a presentation: that goes on, and the page changes after it
    // (scenario: Another PDF built during a talk).
    await page.locator('.tile .thumb').first().dblclick();
    await page.getByTestId('lightbox-present').click();
    const presenting = () => page.evaluate(() => document.fullscreenElement !== null);
    await expect.poll(presenting).toBe(true);
    const deckBefore = await head('deck.pdf');
    write('deck.pdf', padded('deck.pdf', 'choice 2'));
    await expect.poll(() => head('deck.pdf')).not.toBe(deckBefore);
    await page.waitForTimeout(2500); // longer than the page waits for a build to be over
    expect(await presenting()).toBe(true);
    await expect(page.getByTestId('document')).toHaveText('small.pdf');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('document')).toHaveText('deck.pdf', { timeout: 15000 });
    await expect(tile(page, '0:02')).toBeVisible();
    await expect(page.getByTestId('status')).toHaveText('Following builds');
    await page.getByTestId('document').click();
    await expect(page.getByTestId('document-menu').locator('[data-value="follow"]')).toHaveAttribute('aria-checked', 'true');
  });

  test('gives the size of each PDF on its card, also after a rebuild (scenarios: Card of a deck, Rebuilt)', async ({ page }) => {
    await page.goto(`${origin}/`);
    const info = page.locator('a[data-name="deck.pdf"] .info');
    const now = (await stateOf(origin)).head.id;
    // Time since the build, pages, size, then the rebuilds, in that order.
    await expect(info).toHaveText(new RegExp(` · 90 pages · ${kB(readFileSync(join(folder, 'deck.pdf')).length)}( · |$)`));
    const larger = Buffer.concat([fixture('deck.pdf'), Buffer.from(`%${'x'.repeat(30000)}\n%%EOF\n`)]);
    write('deck.pdf', larger);
    await expect.poll(async () => (await stateOf(origin)).head.id).not.toBe(now);
    expect((await (await fetch(`${origin}/__sectile/files`)).json()).files.find((file: { name: string }) => file.name === 'deck.pdf').size)
      .toBe(larger.length);
    await expect(info).toHaveText(new RegExp(` · 90 pages · ${kB(larger.length)} · \\d+ rebuilds?$`));
  });

  test('writes nothing into the watched folder and cleans up when stopped', async () => {
    expect(readdirSync(folder).sort()).toEqual(['deck.pdf', 'notes.txt', 'small.pdf']);
    await stopWatch(server);
    expect(server.exitCode).toBe(0);
    expect(() => readdirSync(store)).toThrow();
  });
});

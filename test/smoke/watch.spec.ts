import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const repo = fileURLToPath(new URL('../..', import.meta.url));
/** A size as the viewer writes it, for the fixtures, which are all below 1 MB. */
const kB = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e3))}\u00a0kB`;
const fixture = (name: string) => readFileSync(join(repo, 'test/fixtures/out', name));

interface State {
  head: { id: string; time: number };
  previous: { id: string } | null;
  start: { id: string };
  pinned: { id: string } | null;
  builds: { id: string }[];
  baseFolder: boolean;
}

/** Starts `sectile watch` and waits until it has printed its address. */
async function startWatch(args: string[], env: NodeJS.ProcessEnv = process.env): Promise<{ server: ChildProcess; output: () => string }> {
  const server = spawn('node', [join(repo, 'bin/sectile.mjs'), 'watch', ...args], { env });
  let text = '';
  server.stdout!.on('data', (chunk) => { text += String(chunk); });
  server.stderr!.on('data', (chunk) => { text += String(chunk); });
  await new Promise<void>((resolve, reject) => {
    server.stdout!.on('data', () => { if (text.includes('until the server stops')) resolve(); });
    server.once('exit', (code) => reject(new Error(`sectile watch exited with code ${code}: ${text}`)));
  });
  return { server, output: () => text };
}

const stopWatch = (server: ChildProcess) => new Promise<void>((resolve) => {
  if (server.exitCode !== null) return resolve();
  server.once('exit', () => resolve());
  server.kill('SIGINT');
});

const stateOf = async (origin: string, file = 'deck.pdf'): Promise<State> =>
  (await fetch(`${origin}/__sectile/state?file=${file}`)).json() as Promise<State>;
/** Waits until the server has taken up a build as the state with this id. */
const built = (origin: string, id: string) => expect.poll(async () => (await stateOf(origin)).head.id).toBe(id);

const tile = (page: Page, label: string) => page.locator(`.tile[data-label="${label}"]`);
const summaryText = (page: Page) => page.getByTestId('changes-summary');
/** The menu of what the slides are compared with, and choosing in it. */
const since = (page: Page) => page.getByTestId('since');
const sinceMenu = (page: Page) => page.getByTestId('since-menu');
async function chooseSince(page: Page, value: string): Promise<void> {
  await since(page).click();
  await sinceMenu(page).locator(`[data-value="${value}"]`).click();
  await expect(sinceMenu(page)).toBeHidden();
}
const flagged = (page: Page) => page.locator('.tile[data-change]').count();
const readyCount = (page: Page) => page.evaluate(() => (window as unknown as { __ready?: number }).__ready ?? 0);
const goTo = (page: Page, label: string) => page.evaluate((l) =>
  (document.querySelector('sectile-viewer') as unknown as { goTo(label: string): boolean }).goTo(l), label);

async function openWatched(page: Page, url: string): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __ready?: number };
    document.addEventListener('ready', () => { w.__ready = (w.__ready ?? 0) + 1; });
  });
  await page.goto(url);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => readyCount(page)).toBe(1);
  await expect(page.getByTestId('search-status')).toHaveText('');
}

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
    ({ server, output } = await startWatch([folder, '--port', String(port), '--keep', '3']));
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
    const keys = await page.evaluate(() => {
      const viewer = document.querySelector('sectile-viewer') as unknown as { cacheKey: string; baseCacheKey: string };
      return [viewer.cacheKey, viewer.baseCacheKey];
    });
    expect(keys).toEqual([sha('deck-v2.pdf'), sha('deck.pdf')]);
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

interface Listing {
  files: { name: string; time: number; hash: string; pages: number | null; title: string | null; subject: string | null; keywords: string | null }[];
  shelves: { key: string | null; name: string; title: string | null; subject: string | null; entries: { name: string; kind: string; label: string }[] }[];
}
const COURSE = ['crs-presentation.pdf', 'crs-handout.pdf', 'crs-sheets.pdf', 'crs-glossary-terms.pdf', 'crs-lab-sheets.pdf', 'crs-lab-solutions.pdf', 'deck.pdf'];

test.describe('sectile watch of a folder of courses', () => {
  test.describe.configure({ mode: 'serial' });
  let origin: string;
  let work: string;
  let folder: string;
  let server: ChildProcess;
  const listing = async (at = origin): Promise<Listing> => (await fetch(`${at}/__sectile/files`)).json() as Promise<Listing>;
  /** Waits until the server has read the fields of every PDF. */
  const allRead = (at = origin) => expect.poll(async () => (await listing(at)).files.every((file) => file.pages !== null)).toBe(true);

  test.beforeAll(async ({}, testInfo) => {
    const port = 4360 + testInfo.parallelIndex;
    origin = `http://127.0.0.1:${port}`;
    work = mkdtempSync(join(tmpdir(), 'sectile-watch-test-'));
    folder = join(work, 'build');
    mkdirSync(folder);
    // Built two days ago, all of them: nothing is fresh until a build here.
    const before = new Date(Date.now() - 2 * 24 * 3600 * 1000);
    for (const name of COURSE) {
      copyFileSync(join(repo, 'test/fixtures/out', name), join(folder, name));
      utimesSync(join(folder, name), before, before);
    }
    ({ server } = await startWatch([folder, '--port', String(port)]));
  });

  test.afterAll(async () => {
    if (server) await stopWatch(server);
    if (work) rmSync(work, { recursive: true, force: true });
  });

  test('returns the shelves and the fields of the PDFs', async () => {
    await allRead();
    const { files, shelves } = await listing();
    expect(shelves.map((shelf) => [shelf.key, shelf.name, shelf.title, shelf.subject, shelf.entries.map((entry) => entry.label)])).toEqual([
      ['crs', 'CRS', 'Fixture Course', 'B.Sc. Fixtures', ['Presentation', 'Handout', 'Sheets', 'Glossary terms']],
      ['crs-lab', 'CRS-Lab', 'Fixture Course Lab', 'B.Sc. Fixtures', ['Sheets', 'Solutions']],
      [null, 'Other PDFs', null, null, ['deck.pdf']],
    ]);
    expect(files.find((file) => file.name === 'crs-presentation.pdf'))
      .toMatchObject({ pages: 112, title: 'Fixture Course', subject: 'B.Sc. Fixtures', keywords: 'CRS' });
    expect(files.find((file) => file.name === 'deck.pdf')).toMatchObject({ pages: 90, title: 'Fixture Deck', keywords: null });
    // The bytes of each PDF by their SHA-256: the key under which a page keeps what it renders.
    const sha = (name: string) => createHash('sha256').update(readFileSync(join(folder, name))).digest('hex');
    expect(files.find((file) => file.name === 'crs-handout.pdf')!.hash).toBe(sha('crs-handout.pdf'));
    expect((await (await fetch(`${origin}/__sectile/state?file=deck.pdf`)).json()).head.hash).toBe(sha('deck.pdf'));
  });

  test('shows the courses on shelves, each PDF on its own card', async ({ page }) => {
    await allRead();
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto(`${origin}/`);
    const shelves = page.locator('#watch-index .shelf');
    await expect(shelves.locator('h2')).toHaveText(['CRS', 'CRS-Lab', 'Other PDFs']);
    await expect(shelves.locator('.about')).toHaveText(['Fixture Course · B.Sc. Fixtures', 'Fixture Course Lab · B.Sc. Fixtures', '']);
    await expect(shelves.first().locator('.name')).toHaveText(['Presentation', 'Handout', 'Sheets', 'Glossary terms']);
    await expect(shelves.nth(2).locator('.name')).toHaveText(['deck.pdf']);
    // The file name shows on hover.
    await expect(page.locator('a[data-name="crs-sheets.pdf"]')).toHaveAttribute('title', /^crs-sheets\.pdf, built /);

    // Presentation and handout begin with the same page; each has its own card all the same.
    await expect(page.locator('#watch-index li canvas')).toHaveCount(7);
    await expect(page.locator('a[data-name="crs-presentation.pdf"] .info'))
      .toHaveText(new RegExp(` · 112 pages · ${kB(fixture('crs-presentation.pdf').length)}$`));
    await expect(page.locator('a[data-name="crs-handout.pdf"] .info'))
      .toHaveText(new RegExp(` · 67 pages · ${kB(fixture('crs-handout.pdf').length)}$`));
    // Piles in pixels, by the cube root of the share of the largest PDF (112 pages): 14 for it,
    // 12 for 67 pages, 13 for 90, 5 for 4; cards of one height.
    const pile = (name: string) => page.locator(`li[data-name="${name}"]`);
    await expect(pile('crs-presentation.pdf')).toHaveAttribute('data-pile', '14');
    await expect(pile('crs-handout.pdf')).toHaveAttribute('data-pile', '12');
    await expect(pile('crs-sheets.pdf')).toHaveAttribute('data-pile', '5');
    await expect(pile('deck.pdf')).toHaveAttribute('data-pile', '13');
    // Drawn as a sheet every 2 px, the last at the full thickness.
    expect(await pile('crs-presentation.pdf').locator('a').evaluate((link) => getComputedStyle(link).boxShadow)).toContain('14px 14px');
    const heights = await page.locator('#watch-index li').evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().height)));
    expect(new Set(heights).size).toBe(1);

    await page.locator('a[data-name="crs-handout.pdf"]').click();
    await expect(page).toHaveURL(/\?file=crs-handout\.pdf$/);
  });

  test('puts each course on a tray, trays side by side where they fit', async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto(`${origin}/`);
    const tray = (key: string) => page.locator(`#watch-index .shelf[data-key="${key}"]`);
    await expect(page.locator('#watch-index li')).toHaveCount(7);
    const box = async (key: string) => (await tray(key).boundingBox())!;
    const [crs, lab, other] = [await box('crs'), await box('crs-lab'), await box('')];
    // Side by side: one top, the next to the right; the last one below.
    expect(lab.y).toBe(crs.y);
    expect(lab.x).toBeGreaterThan(crs.x + crs.width);
    expect(other.y).toBeGreaterThan(crs.y + crs.height);
    // A tray has a background of its own and is as wide as its cards.
    expect(await tray('crs').evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    const cards = await tray('crs').locator('li').evaluateAll((items) => items.map((item) => item.getBoundingClientRect()));
    expect(new Set(cards.map((card) => Math.round(card.width)))).toEqual(new Set([200]));
    expect(crs.x + crs.width - (cards[3].x + cards[3].width)).toBeLessThan(20);
    // A heading that does not fit is cut and whole on hover.
    await expect(tray('crs-lab').locator('.about')).toHaveAttribute('title', 'Fixture Course Lab · B.Sc. Fixtures');

    // Narrow: one tray below the other, the cards of a tray wrap.
    await page.setViewportSize({ width: 600, height: 900 });
    const [narrow, narrowLab] = [await box('crs'), await box('crs-lab')];
    expect(narrowLab.y).toBeGreaterThan(narrow.y + narrow.height);
    const tops = await tray('crs').locator('li').evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().y)));
    expect(new Set(tops).size).toBeGreaterThan(1);
    expect(narrow.x + narrow.width).toBeLessThanOrEqual(600);
  });

  test('keeps its order when a PDF is built, and marks the build', async ({ page }) => {
    await page.goto(`${origin}/`);
    await expect(page.locator('#watch-index li')).toHaveCount(7);
    await expect(page.locator('#watch-index .shelf-fresh')).toHaveCount(0);
    const order = () => page.locator('#watch-index a[data-name]').evaluateAll((links) => links.map((link) => (link as HTMLElement).dataset.name));
    const before = await order();
    writeFileSync(join(folder, 'crs-sheets.pdf'), Buffer.concat([fixture('crs-sheets.pdf'), Buffer.from('%again\n%%EOF\n')]));
    await expect(page.locator('#watch-index .shelf[data-key="crs"] .shelf-fresh')).toHaveText('built just now');
    await expect(page.locator('li[data-name="crs-sheets.pdf"]')).toHaveClass(/fresh/);
    await expect(page.locator('#watch-index .shelf[data-key="crs-lab"] .shelf-fresh')).toHaveCount(0);
    expect(await order()).toEqual(before);
  });

  test('names the PDF shown in the toolbar and offers the PDFs by shelf in its menu', async ({ page }) => {
    await openWatched(page, `${origin}/?file=crs-presentation.pdf`);
    const button = page.getByTestId('document');
    const menu = page.getByTestId('document-menu');
    await expect(button).toHaveText('CRS › Presentation');
    await expect(button).toHaveAttribute('aria-haspopup', 'menu');
    await expect(page).toHaveTitle('CRS Presentation');
    // Not following: how long ago the PDF shown was built, the exact time on hover.
    await expect(page.getByTestId('status')).toHaveText('Built 2d ago');
    await expect(page.getByTestId('status')).toHaveAttribute('title', /^Built \S/);
    // The toolbar: the link to the list, then the PDF, then its age.
    const [home, name, age] = await Promise.all(['home', 'document', 'status'].map(async (id) => (await page.getByTestId(id).boundingBox())!));
    expect(home.x < name.x && name.x < age.x).toBe(true);

    await button.click();
    await expect(menu).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(menu.locator('[data-value="follow"]')).toHaveAttribute('aria-checked', 'false');
    await expect(menu.locator('.heading')).toHaveText(['CRS', 'CRS-Lab', 'Other PDFs']);
    await expect(menu.locator('[role="menuitemradio"]'))
      .toHaveText([/^Presentation/, /^Handout/, /^Sheets/, /^Glossary terms/, /^Sheets/, /^Solutions/, /^deck\.pdf/]);
    await expect(menu.locator('[data-value="crs-presentation.pdf"] .detail')).toHaveText('2d ago');
    await expect(menu.locator('[data-value="crs-sheets.pdf"] .detail')).toHaveText(/^(just now|\d+ min ago)$/);
    // The keys of a menu: on the PDF shown first, arrows move, Escape closes.
    await expect(menu.locator('[data-value="crs-presentation.pdf"]')).toHaveAttribute('aria-checked', 'true');
    await expect(menu.locator('[data-value="crs-presentation.pdf"]')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.locator('[data-value="crs-handout.pdf"]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    // Enter on an item opens that PDF.
    await button.click();
    await expect(menu.locator('[data-value="crs-presentation.pdf"]')).toBeFocused();
    await page.keyboard.press('End');
    await expect(menu.locator('[data-value="deck.pdf"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\?file=deck\.pdf$/);
    // A PDF on "Other PDFs" goes by its file name, and its tab by its title.
    await expect(page.getByTestId('document')).toHaveText('deck.pdf');
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page).toHaveTitle('Fixture Deck');
  });

  test('leads from a PDF back to the list, to the card of that PDF', async ({ page }) => {
    // A window that shows only the first tray: the next one stands below it.
    await page.setViewportSize({ width: 900, height: 380 });
    await openWatched(page, `${origin}/?file=crs-lab-solutions.pdf`);
    const home = page.getByTestId('home');
    await expect(home).toHaveAttribute('title', 'All PDFs');
    await expect(home).toHaveAttribute('href', './?from=crs-lab-solutions.pdf');
    await home.click();
    // The address no longer says where one came from: a reload does not repeat it.
    await expect(page).toHaveURL(`${origin}/`);
    const card = page.locator('a[data-name="crs-lab-solutions.pdf"]');
    await expect(card).toHaveClass(/came-from/);
    await expect(card).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    // The outline goes after a moment.
    await expect(card).not.toHaveClass(/came-from/, { timeout: 4000 });
    await page.reload();
    await expect(page.locator('a[data-name="crs-lab-solutions.pdf"]')).toBeVisible();
    await expect(page.locator('.came-from')).toHaveCount(0);
  });

  test('shows first pages kept for the same bytes, and renders only those of PDFs built since', async ({ page }) => {
    const kept = () => page.locator('#watch-index li canvas[data-kept]');
    const drawn = () => page.locator('#watch-index li canvas');
    const keptCovers = () => page.evaluate(() => new Promise<number>((resolve) => {
      const request = indexedDB.open('sectile-kept');
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('pictures')) return resolve(0);
        const all = db.transaction('pictures').objectStore('pictures').getAllKeys();
        all.onsuccess = () => { db.close(); resolve(all.result.filter((id) => String(id).includes('|cover|')).length); };
      };
    }));
    await page.goto(`${origin}/`);
    await expect(drawn()).toHaveCount(7);
    await expect(kept()).toHaveCount(0);
    await expect.poll(keptCovers, { timeout: 10000 }).toBe(7);

    // Nothing built in between: every first page from the store.
    await page.goto(`${origin}/`);
    await expect(drawn()).toHaveCount(7);
    await expect(kept()).toHaveCount(7);

    // One built while the list was closed: only its first page is rendered. (An open list
    // draws a new first page at once, and keeps it.)
    await page.goto('about:blank');
    const before = (await stateOf(origin, 'crs-glossary-terms.pdf')).head.id;
    writeFileSync(join(folder, 'crs-glossary-terms.pdf'), Buffer.concat([fixture('crs-glossary-terms.pdf'), Buffer.from('%kept\n%%EOF\n')]));
    await expect.poll(async () => (await stateOf(origin, 'crs-glossary-terms.pdf')).head.id).not.toBe(before);
    await page.goto(`${origin}/`);
    await expect(drawn()).toHaveCount(7);
    await expect(kept()).toHaveCount(6);
    await expect(page.locator('li[data-name="crs-glossary-terms.pdf"] canvas')).not.toHaveAttribute('data-kept', 'true');
  });

  test('comes back to the place in a PDF within the tab, not in another tab', async ({ page, context }) => {
    type Viewer = { place: { slide: string } | null };
    // How far below the top of the grid a slide stands; far away while its tile is not there
    // (tiles come and go as the grid is drawn), so that polling tries again.
    const topOf = async (target: typeof page, label: string) => {
      const scroller = await target.locator('sectile-viewer .scroller').boundingBox();
      const box = await target.locator(`sectile-viewer .tile[data-label="${label}"]`).boundingBox({ timeout: 1000 }).catch(() => null);
      return scroller && box ? box.y - scroller.y : Number.POSITIVE_INFINITY;
    };
    await openWatched(page, `${origin}/?file=deck.pdf`);
    await page.evaluate(() => { (document.querySelector('sectile-viewer') as unknown as Viewer).place = { slide: '2:07' }; });
    await expect.poll(async () => Math.round(await topOf(page, '2:07'))).toBeLessThanOrEqual(30);
    // To the list and back by its card.
    await page.getByTestId('home').click();
    await expect(page).toHaveURL(`${origin}/`);
    await page.locator('a[data-name="deck.pdf"]').click();
    await expect(page).toHaveURL(/\?file=deck\.pdf$/);
    await expect(page.locator('sectile-viewer .tile[data-label="2:07"]')).toBeVisible();
    await expect.poll(async () => Math.round(await topOf(page, '2:07'))).toBeLessThanOrEqual(30);

    // Another tab starts at the top.
    const other = await context.newPage();
    await other.goto(`${origin}/?file=deck.pdf`);
    await expect(other.locator('sectile-viewer canvas.preview[data-ready]').first()).toBeVisible();
    await expect.poll(() => other.evaluate(() => (document.querySelector('sectile-viewer') as unknown as Viewer).place?.slide)).toBe('1');
    await other.close();
  });

  test('names the list after the repository, the folder or --title', async ({ page }, testInfo) => {
    // Outside a repository: the folder's name. Outside the home folder: the whole path.
    await page.goto(`${origin}/`);
    await expect(page).toHaveTitle('build · PDFs');
    await expect(page.locator('#watch-index .folder')).toHaveText(folder);
    await expect(page.locator('#watch-index h1')).toHaveText('build');
    // In a repository: its name; a worktree has a file named .git, a clone a folder.
    const repo = join(work, 'course');
    mkdirSync(join(repo, '.git'), { recursive: true });
    mkdirSync(join(repo, 'build'));
    copyFileSync(join(repo, '../build/crs-sheets.pdf'), join(repo, 'build/crs-sheets.pdf'));
    for (const [args, title] of [[[], 'course · PDFs'], [['--title', 'Winter <term>'], 'Winter <term> · PDFs']] as const) {
      const port = 4400 + testInfo.parallelIndex;
      // A home folder that holds the repository: its path is written from ~.
      const { server: own } = await startWatch([join(repo, 'build'), '--port', String(port), ...args], { ...process.env, HOME: work });
      try {
        await page.goto(`http://127.0.0.1:${port}/`);
        await expect(page).toHaveTitle(title);
        await expect(page.locator('#watch-index h1')).toHaveText(title.replace(' · PDFs', ''));
        await expect(page.locator('#watch-index .folder')).toHaveText('~/course/build');
        await expect(page.locator('#watch-index .folder')).toHaveAttribute('title', join(repo, 'build'));
      } finally {
        await stopWatch(own);
      }
    }
  });

  test('orders the kinds as --kinds says', async ({}, testInfo) => {
    const port = 4380 + testInfo.parallelIndex;
    const { server: own } = await startWatch([folder, '--port', String(port), '--kinds', 'sheets,handout']);
    try {
      const { shelves } = await listing(`http://127.0.0.1:${port}`);
      expect(shelves[0].entries.map((entry) => entry.label)).toEqual(['Sheets', 'Handout', 'Glossary terms', 'Presentation']);
    } finally {
      await stopWatch(own);
    }
  });
});

test.describe('sectile watch of a build in several passes', () => {
  test('takes up a PDF only when the file that ends its build is written', async ({}, testInfo) => {
    const port = 4320 + testInfo.parallelIndex;
    const origin = `http://127.0.0.1:${port}`;
    const work = mkdtempSync(join(tmpdir(), 'sectile-watch-test-'));
    mkdirSync(join(work, 'out'));
    mkdirSync(join(work, 'aux'));
    const pdf = join(work, 'out/deck.pdf');
    const done = join(work, 'aux/deck.fdb_latexmk');
    copyFileSync(join(repo, 'test/fixtures/out/deck.pdf'), pdf);
    writeFileSync(done, 'first build');
    const { server } = await startWatch([join(work, 'out'), '--port', String(port), '--done', join(work, 'aux/{name}.fdb_latexmk')]);
    try {
      const head = async () => (await stateOf(origin)).head.id;
      const start = await head();
      // First pass: a whole PDF, but the build goes on. Nothing is announced.
      writeFileSync(pdf, fixture('deck-v2.pdf'));
      await new Promise((resolve) => setTimeout(resolve, 1500));
      expect(await head()).toBe(start);
      // Second pass, then the file that ends the build: one build, with the last PDF.
      writeFileSync(pdf, Buffer.concat([fixture('deck-v2.pdf'), Buffer.from('%final\n%%EOF\n')]));
      writeFileSync(done, 'second build');
      await expect.poll(head).not.toBe(start);
      const state = await stateOf(origin);
      expect(state.builds).toHaveLength(2);
      const bytes = Buffer.from(await (await fetch(`${origin}/__sectile/snapshot/${state.head.id}/deck.pdf`)).arrayBuffer());
      expect(bytes.subarray(-13).toString()).toBe('%final\n%%EOF\n');
    } finally {
      await stopWatch(server);
      rmSync(work, { recursive: true, force: true });
    }
  });
});

test.describe('sectile watch with a spotlight program', () => {
  test('dims what did not change on a changed slide, before and after', async ({ page }, testInfo) => {
    const port = 4340 + testInfo.parallelIndex;
    const origin = `http://127.0.0.1:${port}`;
    const work = mkdtempSync(join(tmpdir(), 'sectile-watch-test-'));
    mkdirSync(join(work, 'out'));
    copyFileSync(join(repo, 'test/fixtures/out/deck.pdf'), join(work, 'out/deck.pdf'));
    // A stand-in for the real program: it lights one box on the after side, one moved place
    // on the before side, and writes down how it was called.
    const program = join(work, 'spot.mjs');
    writeFileSync(program, `import { appendFileSync } from 'node:fs';
appendFileSync(${JSON.stringify(join(work, 'calls.txt'))}, process.argv.slice(2).join(' ') + '\\n');
const side = (boxes, moved, notes) => ({ notes, pages: [{ page: 1, mostly: false, extra: false, boxes, moved }] });
console.log(JSON.stringify({ before: side([], [[100, 50, 200, 80]], ['(only moved)']), after: side([[100, 50, 200, 80]], [], []) }));
`);
    const { server } = await startWatch([join(work, 'out'), '--port', String(port), '--spotlight', program]);
    try {
      await openWatched(page, `${origin}/?file=deck.pdf`);
      const first = (await stateOf(origin)).head.id;
      writeFileSync(join(work, 'out/deck.pdf'), fixture('deck-v2.pdf'));
      await expect.poll(async () => (await stateOf(origin)).head.id).not.toBe(first);
      await expect(tile(page, '0:04')).toHaveAttribute('data-change', 'changed');
      await tile(page, '0:04').locator('.thumb').dblclick();

      const spot = page.getByTestId('lightbox-spot');
      await expect(spot).toHaveAttribute('data-lit', '');
      // Alpha of the veil: none inside the lit box, 45 % far from it.
      const veil = () => spot.evaluate((canvas: HTMLCanvasElement) => {
        const scale = canvas.width / Number(canvas.dataset.key!.length ? canvas.width : 1);
        const context = canvas.getContext('2d')!;
        const at = (x: number, y: number) => context.getImageData(Math.round(x * canvas.width), Math.round(y * canvas.height), 1, 1).data[3];
        return { scale, corner: at(0.95, 0.95), box: at(150 / 362.835, 65 / 272.126) };
      });
      const after = await veil();
      expect(after.box).toBe(0);
      expect(Math.abs(after.corner - 0.45 * 255)).toBeLessThan(3);
      // The program got the two states' files and the pages, counted from 1.
      const calls = readFileSync(join(work, 'calls.txt'), 'utf8').trim().split('\n');
      expect(calls).toHaveLength(1);
      expect(calls[0]).toMatch(/^regions \S+\/0\.pdf (\d+) \1 \S+\/1\.pdf (\d+) \2$/);

      // Before: what only moved is lit half, and the remark of the program shows.
      await page.keyboard.press('b');
      await expect(page.getByTestId('lightbox-version')).toHaveText('Before · was 0:04 (only moved)');
      await expect.poll(async () => (await veil()).box).toBeGreaterThan(40);
      expect((await veil()).box).toBeLessThan(70);
      // Off with S or the button: the slide shows as it is.
      await page.keyboard.press('s');
      await expect(spot).not.toHaveAttribute('data-lit', '');
      await expect(page.getByTestId('lightbox-spotlight')).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByTestId('lightbox-version')).toHaveText('Before · was 0:04');
      await page.getByTestId('lightbox-spotlight').click();
      await expect(spot).toHaveAttribute('data-lit', '');
      // Turned off, it is on again when the page is opened anew.
      await page.keyboard.press('s');
      await expect(spot).not.toHaveAttribute('data-lit', '');
      await page.reload();
      await expect(tile(page, '0:04')).toHaveAttribute('data-change', 'changed');
      await tile(page, '0:04').locator('.thumb').dblclick();
      await expect(page.getByTestId('lightbox-spot')).toHaveAttribute('data-lit', '');
      await expect(page.getByTestId('lightbox-spotlight')).toHaveAttribute('aria-pressed', 'true');
      // The same pages again cost no second call.
      expect(readFileSync(join(work, 'calls.txt'), 'utf8').trim().split('\n')).toHaveLength(1);
    } finally {
      await stopWatch(server);
      rmSync(work, { recursive: true, force: true });
    }
  });
});

test.describe('sectile watch with a base folder', () => {
  test.describe.configure({ mode: 'serial' });
  let origin: string;
  let work: string;
  let server: ChildProcess;

  test.beforeAll(async ({}, testInfo) => {
    const port = 4201 + 2 * testInfo.parallelIndex;
    origin = `http://127.0.0.1:${port}`;
    work = mkdtempSync(join(tmpdir(), 'sectile-watch-test-'));
    mkdirSync(join(work, 'build'));
    mkdirSync(join(work, 'base'));
    copyFileSync(join(repo, 'test/fixtures/out/deck-v2.pdf'), join(work, 'build/deck.pdf'));
    copyFileSync(join(repo, 'test/fixtures/out/deck.pdf'), join(work, 'base/deck.pdf'));
    // Watching one file: the page opens it without ?file=.
    ({ server } = await startWatch([join(work, 'build/deck.pdf'), '--port', String(port), '--base', join(work, 'base')]));
  });

  test.afterAll(async () => {
    if (server) await stopWatch(server);
    if (work) rmSync(work, { recursive: true, force: true });
  });

  test('compares with the base folder by default and leaves it untouched', async ({ page }) => {
    await openWatched(page, `${origin}/`);
    await expect(since(page)).toHaveText('against the base folder');
    // One watched PDF: no list to choose from or to go back to.
    await expect(page.getByTestId('home')).toHaveCount(0);
    await expect(page.getByTestId('document')).toHaveCount(0);
    await expect(page.getByTestId('status')).toHaveText(/^Built /);
    await since(page).click();
    await expect(sinceMenu(page).locator('[role="menuitemradio"]').first()).toHaveAttribute('data-value', 'base');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
    await expect(page.getByTestId('count-removed')).toHaveText('1 removed');
    await chooseSince(page, 'start');
    await expect(summaryText(page)).toHaveText('No changes');
    expect(readdirSync(join(work, 'base'))).toEqual(['deck.pdf']);
    expect(readFileSync(join(work, 'base/deck.pdf')).equals(fixture('deck.pdf'))).toBe(true);
  });
});

test.describe('on a static host', () => {
  test('the page asks for nothing of the watch server', async ({ page }) => {
    const paths: string[] = [];
    page.on('request', (request) => { paths.push(new URL(request.url()).pathname); });
    await page.goto('./');
    await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
    await expect(page.getByTestId('search-status')).toHaveText('');
    expect(paths.filter((path) => path.includes('__sectile') || path.endsWith('watch.js'))).toEqual([]);
    await expect(page.getByTestId('changes')).toBeHidden();
    await expect(page.getByTestId('changes-toggle')).toHaveCount(0);
  });
});

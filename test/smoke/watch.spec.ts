import { spawn, type ChildProcess } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const repo = fileURLToPath(new URL('../..', import.meta.url));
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
async function startWatch(args: string[]): Promise<{ server: ChildProcess; output: () => string }> {
  const server = spawn('node', [join(repo, 'bin/sectile.mjs'), 'watch', ...args]);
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
const select = (page: Page) => page.getByTestId('compare-with');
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
    await expect(select(page)).toHaveValue('previous');
    await expect(select(page).locator('option:checked')).toHaveText('Compare with: Previous build (none yet)');
    await expect(page.getByTestId('built')).toHaveText('Watching');
    expect(await flagged(page)).toBe(0);

    await goTo(page, '2:07');
    await expect(tile(page, '2:07')).toBeVisible();
    await expect(page.locator('canvas.preview:not([data-ready])')).toHaveCount(0);
    const top = Math.round((await tile(page, '2:07').boundingBox())!.y);

    write('deck.pdf', fixture('deck-v2.pdf'));
    await expect(page.getByTestId('note')).toHaveText(/^Rebuilt \d\d:\d\d( [AP]M)?: 2 changed, 1 new, 1 moved, 1 removed$/);
    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
    await expect(page.getByTestId('count-added')).toHaveText('1 new');
    await expect(page.getByTestId('built')).toHaveText(/^Built /);
    await expect(select(page).locator('option:checked')).toHaveText(/^Compare with: Previous build \(\d/);
    // The slide in view stands where it stood, and its neighbour is flagged.
    expect(Math.abs(Math.round((await tile(page, '2:07').boundingBox())!.y) - top)).toBeLessThanOrEqual(1);
    await expect(tile(page, '2:06')).toHaveAttribute('data-change', 'changed');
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
    await expect(page.getByTestId('note')).toHaveText(/^Rebuilt .*: 2 changed, 1 new, 1 moved, 1 removed$/);
    expect(output().match(/rebuilt deck\.pdf/g)!.length).toBe(2);
  });

  test('switches what to compare with without loading the deck again', async ({ page }) => {
    // Shown now: the slides of the first version (another build of them). Before it: the second version.
    await openWatched(page, `${origin}/?file=deck.pdf`);
    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
    const pdfs: string[] = [];
    page.on('request', (request) => { pdfs.push(new URL(request.url()).pathname); });

    await select(page).selectOption('start');
    await expect(summaryText(page)).toHaveText('No changes');
    expect(await flagged(page)).toBe(0);
    await select(page).selectOption('previous');
    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
    // Only the states compared with were fetched; the deck shown was not loaded again.
    expect(await readyCount(page)).toBe(1);
    expect(pdfs.filter((path) => path.includes('/snapshot/2/'))).toEqual([]);
    expect(pdfs.some((path) => path.includes('/snapshot/0/'))).toBe(true);
    await expect(select(page).locator('option[value="pinned"]')).toBeDisabled();
  });

  test('pins a state and compares later builds with it', async ({ page }) => {
    await openWatched(page, `${origin}/?file=deck.pdf`);
    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
    await page.getByTestId('pin').click();
    await expect(select(page)).toHaveValue('pinned');
    await expect(summaryText(page)).toHaveText('No changes');
    expect(await flagged(page)).toBe(0);
    expect((await stateOf(origin)).pinned!.id).toBe('2');

    write('deck.pdf', fixture('deck-v2.pdf'));
    await expect(page.getByTestId('note')).toHaveText(/^Rebuilt .*: 2 changed, 1 new, 1 moved, 1 removed against what you compare with$/);
    await expect(select(page)).toHaveValue('pinned');
    await expect(tile(page, '0:04')).toHaveAttribute('data-change', 'changed');
    await built(origin, '3');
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
    await expect(select(page).locator('option')).toHaveCount(4);
    await expect(select(page).locator('option[value="build:5"]')).toHaveText(/^Compare with: Build of \d/);
    await select(page).selectOption('build:5');
    await expect(summaryText(page)).toHaveText('No changes');
    // Moving the pin lets the old pinned state go.
    await page.getByTestId('pin').click();
    await expect.poll(async () => (await stateOf(origin)).builds.map((build) => build.id)).toEqual(['0', '5', '6', '7']);
  });

  test('resets the earlier states from the page', async ({ page }) => {
    await openWatched(page, `${origin}/?file=deck.pdf`);
    const before = await stateOf(origin);
    expect(before.builds.length).toBeGreaterThan(2);
    await page.getByTestId('reset-states').click();
    await expect(page.getByTestId('note')).toHaveText('Earlier builds forgotten. This state is the new start.');
    // Only the state shown is left: it is the start, nothing is pinned, nothing to compare with.
    const after = await stateOf(origin);
    expect(after.head.id).toBe(before.head.id);
    expect(after.builds.map((build) => build.id)).toEqual([before.head.id]);
    expect(after.start.id).toBe(before.head.id);
    expect(after.previous).toBeNull();
    expect(after.pinned).toBeNull();
    expect(readdirSync(join(store, '0'))).toEqual([`${before.head.id}.pdf`]);
    await expect(select(page)).toHaveValue('previous');
    await expect(select(page).locator('option:checked')).toHaveText('Compare with: Previous build (none yet)');
    await expect(select(page).locator('option')).toHaveCount(3);
    expect(await flagged(page)).toBe(0);
    // The next build is compared with the state the reset left.
    write('deck.pdf', fixture('deck.pdf'));
    await expect.poll(async () => (await stateOf(origin)).previous?.id).toBe(before.head.id);
    await expect(page.getByTestId('note')).toHaveText(/^Rebuilt /);
  });

  test('offers the PDFs of the folder, built last first, and follows the latest build', async ({ page }) => {
    const padded = (name: string, mark: string) => Buffer.concat([fixture(name), Buffer.from(`%${mark}\n%%EOF\n`)]);
    const head = async (file: string) => (await stateOf(origin, file)).head.id;
    const smallBefore = await head('small.pdf');
    write('small.pdf', padded('small.pdf', 'choice 1'));
    await expect.poll(() => head('small.pdf')).not.toBe(smallBefore);

    // The list: the PDF built last on top, and a way to keep to the latest build.
    await page.goto(`${origin}/`);
    await expect(page.locator('#watch-index li .name')).toHaveText(['small.pdf', 'deck.pdf']);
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

    // In the viewer the same choice sits in the changes bar.
    await openWatched(page, `${origin}/?file=deck.pdf`);
    const choice = page.getByTestId('deck-choice');
    await expect(choice).toHaveValue('?file=deck.pdf');
    await expect(choice.locator('optgroup option')).toHaveText([/^small\.pdf · /, /^deck\.pdf · /]);
    await choice.selectOption('?file=small.pdf');
    await expect(page).toHaveURL(/\?file=small\.pdf$/);
    await expect(page.locator('.tile').first()).toBeVisible();

    // "Latest build" shows the PDF built last and changes to the next one that is built.
    await page.getByTestId('deck-choice').selectOption('?follow');
    await expect(page).toHaveURL(/\?follow$/);
    await expect(page.getByTestId('deck-choice').locator('option').first()).toHaveText('Latest build: small.pdf');
    await expect(page.locator('.tile[data-label="0:02"]')).toHaveCount(0);
    const deckBefore = await head('deck.pdf');
    write('deck.pdf', padded('deck.pdf', 'choice 2'));
    await expect.poll(() => head('deck.pdf')).not.toBe(deckBefore);
    await expect(page.getByTestId('deck-choice').locator('option').first()).toHaveText('Latest build: deck.pdf', { timeout: 15000 });
    await expect(tile(page, '0:02')).toBeVisible();
  });

  test('writes nothing into the watched folder and cleans up when stopped', async () => {
    expect(readdirSync(folder).sort()).toEqual(['deck.pdf', 'notes.txt', 'small.pdf']);
    await stopWatch(server);
    expect(server.exitCode).toBe(0);
    expect(() => readdirSync(store)).toThrow();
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
      // Off with S or the button: the slide shows as it is; the choice is kept.
      await page.keyboard.press('s');
      await expect(spot).not.toHaveAttribute('data-lit', '');
      await expect(page.getByTestId('lightbox-spotlight')).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByTestId('lightbox-version')).toHaveText('Before · was 0:04');
      await page.getByTestId('lightbox-spotlight').click();
      await expect(spot).toHaveAttribute('data-lit', '');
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
    await expect(select(page)).toHaveValue('base');
    await expect(select(page).locator('option').first()).toHaveText('Compare with: Base folder');
    await expect(page.getByTestId('count-changed')).toHaveText('2 changed');
    await expect(page.getByTestId('count-removed')).toHaveText('1 removed');
    await select(page).selectOption('start');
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

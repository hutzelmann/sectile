import { type ChildProcess } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { openWatched, startWatch, stateOf, stopWatch } from './serve-watch.js';
import { repo, fixture, tile, summaryText, since, sinceMenu, chooseSince } from './watch-helpers.js';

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

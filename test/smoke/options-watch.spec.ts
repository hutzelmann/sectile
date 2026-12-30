import { type ChildProcess } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { openWatched, startWatch, stateOf, stopWatch } from './serve-watch.js';
import { repo, fixture, summaryText, since, sinceMenu, chooseSince } from './watch-helpers.js';

test.describe('sectile watch of a build in several passes', () => {
  test('takes up a PDF only when the file that ends its build is written', async ({}) => {
    const work = mkdtempSync(join(tmpdir(), 'sectile-watch-test-'));
    mkdirSync(join(work, 'out'));
    mkdirSync(join(work, 'aux'));
    const pdf = join(work, 'out/deck.pdf');
    const done = join(work, 'aux/deck.fdb_latexmk');
    copyFileSync(join(repo, 'test/fixtures/out/deck.pdf'), pdf);
    writeFileSync(done, 'first build');
    const { server, origin } = await startWatch([join(work, 'out'), '--done', join(work, 'aux/{name}.fdb_latexmk')]);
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

test.describe('sectile watch with a base folder', () => {
  test.describe.configure({ mode: 'serial' });
  let origin: string;
  let work: string;
  let server: ChildProcess;

  test.beforeAll(async () => {
    work = mkdtempSync(join(tmpdir(), 'sectile-watch-test-'));
    mkdirSync(join(work, 'build'));
    mkdirSync(join(work, 'base'));
    copyFileSync(join(repo, 'test/fixtures/out/deck-v2.pdf'), join(work, 'build/deck.pdf'));
    copyFileSync(join(repo, 'test/fixtures/out/deck.pdf'), join(work, 'base/deck.pdf'));
    // Watching one file: the page opens it without ?file=.
    ({ server, origin } = await startWatch([join(work, 'build/deck.pdf'), '--base', join(work, 'base')]));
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

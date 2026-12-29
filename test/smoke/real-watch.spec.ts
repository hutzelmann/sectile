/*
 * `sectile watch` with the real difftych, looked for as the server does. Without it these tests
 * are skipped, unless SECTILE_DIFFTYCH_REQUIRED=1.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { built, openWatched, startWatch, stopWatch } from './serve-watch.js';
import { repo, fixture, goTo, tile } from './watch-helpers.js';

const installed = (() => {
  try {
    execFileSync(process.env.SECTILE_DIFFTYCH || 'difftych', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

/** Runs a test against a server of its own, with the real program, on a folder that holds `deck.pdf`. */
async function watching(page: Page, run: (origin: string, rebuild: () => Promise<void>) => Promise<void>): Promise<void> {
  const work = mkdtempSync(join(tmpdir(), 'sectile-watch-test-'));
  mkdirSync(join(work, 'build'));
  const pdf = join(work, 'build/deck.pdf');
  copyFileSync(join(repo, 'test/fixtures/out/deck.pdf'), pdf);
  const { server, origin } = await startWatch([join(work, 'build')], process.env, { difftych: false });
  try {
    await openWatched(page, `${origin}/?file=deck.pdf`);
    await run(origin, async () => {
      writeFileSync(pdf, fixture('deck-v2.pdf'));
      await built(origin, '1');
    });
  } finally {
    await stopWatch(server);
    rmSync(work, { recursive: true, force: true });
  }
}

test.describe('sectile watch with difftych', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(!installed && process.env.SECTILE_DIFFTYCH_REQUIRED !== '1', 'difftych is not installed');

  test('shows the new pages at once and flags them when difftych is done', async ({ page }) => {
    await watching(page, async (_origin, rebuild) => {
      // The answer waits until the test has seen the pages.
      let release = () => {};
      let asked = 0;
      const held = new Promise<void>((done) => { release = done; });
      await page.route('**/__sectile/compare?**', async (route) => {
        asked++;
        await held;
        await route.continue();
      });
      await rebuild();
      await goTo(page, '1:04');
      await expect(tile(page, '1:04').locator('.title')).toHaveText('An Inserted Slide');
      expect(await page.locator('.tile[data-change]').count()).toBe(0);
      release();
      await expect(page.getByTestId('note')).toHaveText('Rebuilt: 2 changed, 1 new, 1 moved, 1 removed');
      for (const [label, change] of [['0:04', 'changed'], ['1:04', 'added'], ['2:06', 'changed'], ['3:07', 'moved']]) {
        await goTo(page, label);
        await expect(tile(page, label)).toHaveAttribute('data-change', change);
      }
      // One build, one question: none with the new PDF against the state before the one before.
      expect(asked).toBe(1);
    });
  });
});

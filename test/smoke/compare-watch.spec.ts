/* What `sectile watch` answers when its page asks how two builds differ. */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { built, openWatched, startWatch, stateOf, stopWatch } from './serve-watch.js';
import { repo, fixture, goTo, tile } from './watch-helpers.js';

interface Watched { origin: string; pdf: string; output: () => string; runs: () => string[]; compare: (against?: string) => Promise<Response> }

const short = (name: string) => createHash('sha256').update(fixture(name)).digest('hex').slice(0, 16);
const recorded = readFileSync(join(repo, 'test/fixtures/difftych', `${short('deck.pdf')}-${short('deck-v2.pdf')}.json`));

/** Runs a test against a server of its own on a folder that holds `deck.pdf`. */
async function watching(
  run: (watched: Watched) => Promise<void>,
  { args = [] as string[], delay = 0, difftych = true } = {},
): Promise<void> {
  const work = mkdtempSync(join(tmpdir(), 'sectile-watch-test-'));
  mkdirSync(join(work, 'build'));
  const pdf = join(work, 'build/deck.pdf');
  copyFileSync(join(repo, 'test/fixtures/out/deck.pdf'), pdf);
  const log = join(work, 'runs.log');
  const env: NodeJS.ProcessEnv = { ...process.env, SECTILE_DIFFTYCH_LOG: log, ...(delay ? { SECTILE_DIFFTYCH_DELAY: String(delay) } : {}) };
  // These tests are about the server: they record nothing.
  delete env.SECTILE_DIFFTYCH_RECORD;
  if (!difftych) {
    // Node and nothing else: no difftych to be found.
    mkdirSync(join(work, 'path'));
    symlinkSync(process.execPath, join(work, 'path/node'));
    env.PATH = join(work, 'path');
    delete env.SECTILE_DIFFTYCH;
  }
  const { server, output, origin } = await startWatch([join(work, 'build'), '--merge', '0', ...args], env, { difftych });
  const compare = async (against = 'previous') => {
    const state = await stateOf(origin);
    const id = against === 'previous' ? state.previous!.id : against;
    return fetch(`${origin}/__sectile/compare?file=deck.pdf&head=${state.head.id}&against=${id}`);
  };
  try {
    const runs = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []);
    await run({ origin, pdf, output, runs, compare });
  } finally {
    await stopWatch(server);
    rmSync(work, { recursive: true, force: true });
  }
}

const rebuild = async (origin: string, pdf: string, name = 'deck-v2.pdf', id = '1') => {
  writeFileSync(pdf, fixture(name));
  await built(origin, id);
};

const alive = (line: string) => {
  try {
    process.kill(Number(line.split(' ')[0]), 0);
    return true;
  } catch {
    return false;
  }
};

test.describe('sectile watch comparing builds', () => {
  // A server after the other.
  test.describe.configure({ mode: 'serial' });

  test('answers what difftych wrote, and runs it once for the same states', async () => {
    await watching(async ({ origin, pdf, output, runs, compare }) => {
      expect(output()).toContain('comparing builds with difftych 0.1.1');
      await rebuild(origin, pdf);
      const [first, second] = await Promise.all([compare(), compare()]);
      expect([first.status, second.status]).toEqual([200, 200]);
      expect(Buffer.from(await first.arrayBuffer()).equals(recorded)).toBe(true);
      expect(Buffer.from(await (await compare()).arrayBuffer()).equals(recorded)).toBe(true);
      expect(runs()).toHaveLength(1);
      expect(runs()[0]).toMatch(/compare \S+\/0\.pdf \S+\/1\.pdf --time-limit 60$/);
      expect((await compare('99')).status).toBe(404);
      expect((await fetch(`${origin}/__sectile/compare?file=..%2Fdeck.pdf&head=1&against=0`)).status).toBe(404);
    });
  });

  test('says why a comparison failed, once on the terminal, and goes on', async () => {
    await watching(async ({ origin, pdf, output, compare }) => {
      // No result of this pair is recorded: the stand-in ends as difftych does on a broken file.
      writeFileSync(pdf, fixture('small.pdf'));
      await built(origin, '1');
      for (let i = 0; i < 2; i++) {
        const answer = await compare();
        expect(answer.status).toBe(502);
        expect(((await answer.json()) as { error: string }).error).toMatch(/^no recorded result for /);
      }
      expect(output().match(/could not compare deck\.pdf: no recorded result/g)).toHaveLength(1);
    });
  });

  test('ends a comparison when a newer build comes', async () => {
    await watching(async ({ origin, pdf, runs, compare }) => {
      await rebuild(origin, pdf);
      const waiting = compare();
      await expect.poll(() => runs().length).toBe(1);
      await rebuild(origin, pdf, 'deck-meta.pdf', '2');
      const answer = await waiting;
      expect(answer.status).toBe(409);
      expect(await answer.json()).toEqual({ error: 'superseded' });
      await expect.poll(() => runs().some(alive)).toBe(false);
    }, { delay: 60000 });
  });

  test('ends a comparison nobody waits for any more, and all when it stops', async () => {
    let left: string[] = [];
    await watching(async ({ origin, pdf, runs }) => {
      await rebuild(origin, pdf);
      const state = await stateOf(origin);
      const url = `${origin}/__sectile/compare?file=deck.pdf&head=${state.head.id}&against=0`;
      const gone = new AbortController();
      const asked = fetch(url, { signal: gone.signal }).catch(() => 'aborted');
      await expect.poll(() => runs().length).toBe(1);
      gone.abort();
      expect(await asked).toBe('aborted');
      await expect.poll(() => runs().some(alive)).toBe(false);
      // The next one is ended by the server's stop.
      void fetch(url).catch(() => {});
      await expect.poll(() => runs().length).toBe(2);
      left = runs();
    }, { delay: 60000 });
    await expect.poll(() => left.some(alive)).toBe(false);
  });

  test('ends a comparison at its limit', async () => {
    await watching(async ({ origin, pdf, runs, compare }) => {
      await rebuild(origin, pdf);
      const answer = await compare();
      expect(answer.status).toBe(502);
      expect(await answer.json()).toEqual({ error: 'it took more than 11 s' });
      await expect.poll(() => runs().some(alive)).toBe(false);
    }, { args: ['--compare-limit', '1'], delay: 60000 });
  });

  test('follows the builds without difftych, and says so once (scenario: Without difftych)', async () => {
    await watching(async ({ origin, pdf, output, compare }) => {
      await rebuild(origin, pdf);
      const answer = await compare();
      expect(answer.status).toBe(503);
      expect(await answer.json()).toEqual({ error: 'difftych is not installed' });
      expect(output().match(/difftych is not installed: changed pages are not flagged\. See docs\/watch\.md/g)).toHaveLength(1);
      expect(output()).toContain('rebuilt deck.pdf');
      expect(await (await fetch(`${origin}/`)).text()).toContain('"compare":"difftych is not installed"');
    }, { difftych: false });
  });

  test('shows the new pages without flags and says once why (scenario: Without difftych)', async ({ page }) => {
    await watching(async ({ origin, pdf }) => {
      const asked: string[] = [];
      page.on('request', (request) => { asked.push(request.url()); });
      await openWatched(page, `${origin}/?file=deck.pdf`);
      const sentence = page.getByTestId('not-compared');
      await expect(sentence).toHaveText(/^Changed pages are not flagged: difftych is not installed\.How to get it$/);
      await expect(sentence.locator('a')).toHaveAttribute('href', /docs\/watch\.md#changed-pages-need-difftych$/);
      await rebuild(origin, pdf);
      await expect(page.getByTestId('note')).toHaveText('Rebuilt');
      await goTo(page, '1:04');
      await expect(tile(page, '1:04').locator('.title')).toHaveText('An Inserted Slide');
      expect(await page.locator('.tile[data-change]').count()).toBe(0);
      await expect(page.getByText('not flagged')).toHaveCount(1);
      await expect(page.getByTestId('since')).toHaveCount(0);
      await expect(page.getByTestId('mark-seen')).toHaveCount(0);
      await expect(page.getByTestId('changes-summary')).toHaveCount(0);
      // Nothing is compared, so nothing asks how the builds differ.
      expect(asked.filter((url) => url.includes('/compare?'))).toEqual([]);
    }, { difftych: false });
  });
});

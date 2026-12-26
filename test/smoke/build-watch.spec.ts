/* When `sectile watch` takes a PDF up, and which states are one build. */
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { startWatch, stateOf, stopWatch } from './serve-watch.js';

const out = fileURLToPath(new URL('../fixtures/out', import.meta.url));
const fixture = (name: string) => readFileSync(join(out, name));
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Watched { origin: string; pdf: string; work: string; output: () => string }

/** Runs a test against a server of its own on a folder that holds `deck.pdf`. */
async function watching(port: number, args: (work: string) => string[], run: (watched: Watched) => Promise<void>, prepare?: (work: string) => void, env?: (work: string) => NodeJS.ProcessEnv): Promise<void> {
  const work = mkdtempSync(join(tmpdir(), 'sectile-watch-test-'));
  const pdf = join(work, 'deck.pdf');
  copyFileSync(join(out, 'deck.pdf'), pdf);
  prepare?.(work);
  const { server, output } = await startWatch([work, '--port', String(port), ...args(work)], env?.(work));
  try {
    await run({ origin: `http://127.0.0.1:${port}`, pdf, work, output });
  } finally {
    await stopWatch(server);
    rmSync(work, { recursive: true, force: true });
  }
}

const bytesOf = async (origin: string, id: string) =>
  Buffer.from(await (await fetch(`${origin}/__sectile/snapshot/${id}/deck.pdf`)).arrayBuffer());
/** Waits until the current state holds these bytes, and gives the server's state. */
async function headHolds(origin: string, bytes: Buffer) {
  await expect.poll(async () => (await bytesOf(origin, (await stateOf(origin)).head.id)).equals(bytes)).toBe(true);
  return stateOf(origin);
}

test.describe('sectile watch and the end of a build', () => {
  // One port per worker, a server after the other.
  test.describe.configure({ mode: 'serial' });
  const portOf = (index: number) => 4600 + index;

  test('looks for no file of a build tool (scenario: No fallback)', async ({}, testInfo) => {
    await watching(portOf(testInfo.parallelIndex), () => [], async ({ origin, pdf }) => {
      writeFileSync(pdf, fixture('deck-v2.pdf'));
      await headHolds(origin, fixture('deck-v2.pdf'));
    }, (work) => writeFileSync(join(work, 'deck.fdb_latexmk'), 'an earlier build'));
  });

  test('takes up nothing while the busy file exists (scenario: A busy file)', async ({}, testInfo) => {
    await watching(portOf(testInfo.parallelIndex), (work) => ['--busy', join(work, '.building')], async ({ origin, pdf, work }) => {
      const start = (await stateOf(origin)).head.id;
      writeFileSync(join(work, '.building'), '');
      writeFileSync(pdf, fixture('deck-v2.pdf'));
      // Longer than a file takes to settle.
      await pause(1500);
      expect((await stateOf(origin)).head.id).toBe(start);
      rmSync(join(work, '.building'));
      await headHolds(origin, fixture('deck-v2.pdf'));
    });
  });

  test('counts a PDF that a second tool rewrites as one build (scenario: A PDF rewritten by a second tool)', async ({}, testInfo) => {
    await watching(portOf(testInfo.parallelIndex), () => [], async ({ origin, pdf }) => {
      const start = (await stateOf(origin)).head.id;
      writeFileSync(pdf, fixture('deck-meta.pdf'));
      const first = (await headHolds(origin, fixture('deck-meta.pdf'))).head.id;
      await pause(500);
      writeFileSync(pdf, fixture('deck-v2.pdf'));
      const state = await headHolds(origin, fixture('deck-v2.pdf'));
      expect(state.builds.map((build) => build.id)).toEqual([start, state.head.id]);
      expect(state.previous!.id).toBe(start);
      expect((await fetch(`${origin}/__sectile/snapshot/${first}/deck.pdf`)).status).toBe(404);
    });
  });

  test('counts states far apart as builds of their own (scenario: Builds far apart)', async ({}, testInfo) => {
    await watching(portOf(testInfo.parallelIndex), () => ['--merge', '1', '--quiet', '200'], async ({ origin, pdf }) => {
      writeFileSync(pdf, fixture('deck-meta.pdf'));
      const first = (await headHolds(origin, fixture('deck-meta.pdf'))).head.id;
      await pause(1500);
      writeFileSync(pdf, fixture('deck-v2.pdf'));
      const state = await headHolds(origin, fixture('deck-v2.pdf'));
      expect(state.builds).toHaveLength(3);
      expect(state.previous!.id).toBe(first);
    });
  });

  test('says once why it could not copy a PDF, and takes up its next change', async ({}, testInfo) => {
    await watching(portOf(testInfo.parallelIndex), () => [], async ({ origin, pdf, work, output }) => {
      const start = (await stateOf(origin)).head.id;
      // A folder where the server's copy goes: every copy fails, and no disk has to be full.
      const [store] = readdirSync(join(work, 'tmp'));
      const part = join(work, 'tmp', store, '0', 'incoming.part');
      mkdirSync(part);
      const told = () => output().match(/could not take up deck\.pdf: illegal operation on a directory/g)?.length ?? 0;
      writeFileSync(pdf, fixture('deck-meta.pdf'));
      await expect.poll(told).toBe(1);
      writeFileSync(pdf, fixture('deck-v2.pdf'));
      // Longer than a file takes to settle: it was tried again, with the same cause.
      await pause(1500);
      expect(told()).toBe(1);
      expect((await stateOf(origin)).head.id).toBe(start);
      rmdirSync(part);
      writeFileSync(pdf, fixture('deck-v2.pdf'));
      await headHolds(origin, fixture('deck-v2.pdf'));
    }, (work) => mkdirSync(join(work, 'tmp')), (work) => ({ ...process.env, TMPDIR: join(work, 'tmp') }));
  });

  test('refuses a time that is none', async () => {
    for (const args of [['--quiet', '0'], ['--merge', '-1'], ['--merge', 'soon']]) {
      await expect(startWatch([out, ...args])).rejects.toThrow(`${args[0]} needs`);
    }
  });
});

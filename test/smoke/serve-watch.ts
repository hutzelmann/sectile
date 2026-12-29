/* Starting and asking `sectile watch`, for the tests of it. */
import { spawn, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page } from '@playwright/test';

const repo = fileURLToPath(new URL('../..', import.meta.url));
/** Stands in for difftych and prints recorded results (test/fixtures/difftych.mjs). */
const standIn = join(repo, 'test/fixtures/difftych.mjs');

export interface State {
  head: { id: string; time: number };
  previous: { id: string } | null;
  start: { id: string };
  pinned: { id: string } | null;
  builds: { id: string }[];
  baseFolder: boolean;
}


/**
 * Starts `sectile watch` and waits until it has printed its address. Without `--port` among the
 * arguments the system chooses a free one, so that runs side by side, also in other worktrees,
 * never meet. difftych is the stand-in, unless the arguments or `difftych` say otherwise.
 */
export async function startWatch(
  args: string[], env: NodeJS.ProcessEnv = process.env, { difftych = true } = {},
): Promise<{ server: ChildProcess; output: () => string; origin: string }> {
  const port = args.includes('--port') ? [] : ['--port', '0'];
  const compare = difftych && !args.includes('--difftych') ? ['--difftych', standIn] : [];
  const server = spawn('node', [join(repo, 'bin/sectile.mjs'), 'watch', ...args, ...compare, ...port], { env });
  let text = '';
  server.stdout!.on('data', (chunk) => { text += String(chunk); });
  server.stderr!.on('data', (chunk) => { text += String(chunk); });
  await new Promise<void>((resolve, reject) => {
    server.stdout!.on('data', () => { if (text.includes('until the server stops')) resolve(); });
    server.once('exit', (code) => reject(new Error(`sectile watch exited with code ${code}: ${text}`)));
  });
  return { server, output: () => text, origin: /sectile watch: (http:\/\/[^/]+)\//.exec(text)![1] };
}

/** Starts the test server for one folder on a port the system chooses; gives its address. */
export async function serveFolder(folder: string): Promise<{ server: ChildProcess; url: string }> {
  const server = spawn('node', [join(repo, 'test/serve.mjs'), '0', '--only', folder]);
  const url = await new Promise<string>((resolve, reject) => {
    server.stdout!.once('data', (line) => resolve(/http:\S+/.exec(String(line))![0]));
    server.once('exit', (code) => reject(new Error(`test server exited with code ${code}`)));
  });
  return { server, url };
}

export const stopWatch = (server: ChildProcess) => new Promise<void>((resolve) => {
  if (server.exitCode !== null) return resolve();
  server.once('exit', () => resolve());
  server.kill('SIGINT');
});

export const stateOf = async (origin: string, file = 'deck.pdf'): Promise<State> =>
  (await fetch(`${origin}/__sectile/state?file=${file}`)).json() as Promise<State>;
/** Waits until the server has taken up a build as the state with this id. */
export const built = (origin: string, id: string) => expect.poll(async () => (await stateOf(origin)).head.id).toBe(id);

export const readyCount = (page: Page) => page.evaluate(() => (window as unknown as { __ready?: number }).__ready ?? 0);

/** Opens a watched PDF and waits until its slides are shown and searchable. */
export async function openWatched(page: Page, url: string): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __ready?: number };
    document.addEventListener('ready', () => { w.__ready = (w.__ready ?? 0) + 1; });
  });
  await page.goto(url);
  await expect(page.locator('canvas.preview[data-ready]').first()).toBeVisible();
  await expect.poll(() => readyCount(page)).toBe(1);
  await expect(page.getByTestId('search-status')).toHaveText('');
}

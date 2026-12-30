import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';

const fixtures = new URL('../fixtures/', import.meta.url);

/** The start of the checksum of a fixture, which names its recorded results. */
const sum = (name: string): string => {
  const file = new URL(`out/${name}`, fixtures);
  return existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16) : 'none';
};

/** The file with the recorded result of two fixtures. */
export const recordedFile = (before: string, after: string): string =>
  fileURLToPath(new URL(`difftych/${sum(before)}-${sum(after)}.json`, fixtures));

/** Answers the page's questions for a result of difftych with the recorded ones (recorded.js). */
export async function serveRecorded(page: Page): Promise<void> {
  await page.route('**/recorded-difftych?*', (route) => {
    const query = new URL(route.request().url()).searchParams;
    const file = recordedFile(query.get('before')!, query.get('after')!);
    return existsSync(file) ? route.fulfill({ path: file, contentType: 'application/json' })
      : route.fulfill({ status: 404, body: 'no recorded result' });
  });
}

/**
 * Installs the marks extension on the page's viewer and gives the element the members a test
 * talks to, each forwarding to the extension. What the page set on the element before is kept.
 */
export async function installMarks(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const source = './marks.js';
    const { marks } = await import(source) as { marks(): Record<string, unknown> & { in(range: string): unknown } };
    await customElements.whenDefined('sectile-viewer');
    const viewer = document.querySelector('sectile-viewer') as unknown as Record<string, unknown> & { use<T>(extension: T): T };
    const installed = viewer.use(marks());
    // The legend before the marks, so that what it hides is hidden from the first.
    const members = [['markKinds', 'kinds'], ['marks', 'marks'], ['hiddenMarkKinds', 'hidden'], ['marksOnly', 'only'], ['unplacedMarks', 'unplaced']];
    for (const [name, own] of members) {
      const set = Object.hasOwn(viewer, name) ? viewer[name] : undefined;
      Object.defineProperty(viewer, name, {
        configurable: true,
        get: () => installed[own],
        set: (value) => { installed[own] = value; },
      });
      if (set !== undefined) viewer[name] = set;
    }
    viewer.marksIn = (range: string) => installed.in(range);
  });
}

/**
 * Installs the comparison from the watch part, as a page would, and gives the element the
 * members a test talks to, each forwarding to the extension.
 */
export async function installChanges(page: Page): Promise<void> {
  await serveRecorded(page);
  await page.evaluate(async () => {
    const [source, results] = ['./watch.js', './recorded.js'];
    const { changes } = await import(source) as { changes(options: { compare: unknown }): Record<string, unknown> };
    const { recorded } = await import(results) as { recorded: unknown };
    await customElements.whenDefined('sectile-viewer');
    const viewer = document.querySelector('sectile-viewer') as unknown as Record<string, unknown> & { use<T>(extension: T): T };
    const installed = viewer.use(changes({ compare: recorded }));
    const members = [['baseCacheKey', 'baseCacheKey'], ['base', 'base'], ['changesOnly', 'only'], ['changes', 'result']];
    for (const [name, own] of members) {
      Object.defineProperty(viewer, name, {
        configurable: true,
        get: () => installed[own],
        set: (value) => { installed[own] = value; },
      });
    }
  });
}

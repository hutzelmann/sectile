import type { Page } from '@playwright/test';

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
  await page.evaluate(async () => {
    const source = './watch.js';
    const { changes } = await import(source) as { changes(): Record<string, unknown> };
    await customElements.whenDefined('sectile-viewer');
    const viewer = document.querySelector('sectile-viewer') as unknown as Record<string, unknown> & { use<T>(extension: T): T };
    const installed = viewer.use(changes());
    const members = [['baseCacheKey', 'baseCacheKey'], ['base', 'base'], ['changesOnly', 'only'], ['spotlight', 'spotlight'], ['changes', 'result']];
    for (const [name, own] of members) {
      Object.defineProperty(viewer, name, {
        configurable: true,
        get: () => installed[own],
        set: (value) => { installed[own] = value; },
      });
    }
  });
}

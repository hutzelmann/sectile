/* "Keep on this device" and the browser's storage: a later visit with the same profile, a crash in a write, no room, storage refused, two tabs, what the browser removed, other formats. */
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomFillSync } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DB, OS, asks, grouped, keepOn, kept, line, note, offer, openKept, stored, toggle } from './keep-helpers.js';
import { cards, covered, fixture, group, open, pick, status, test } from './web-helpers.js';

const MB = 1024 * 1024;

/** A file that begins as a PDF and holds nothing: it gets a card that says so, and is kept as any other. */
function hollow(folder: string, name: string, size: number): string {
  mkdirSync(folder, { recursive: true });
  // Random: a browser that compresses what it stores gains nothing.
  const bytes = randomFillSync(Buffer.alloc(size));
  bytes.write('%PDF-1.7\n');
  writeFileSync(join(folder, name), bytes);
  return join(folder, name);
}

/**
 * Counts the PDFs put into the store and read from it, and can make the store refuse: no room, or not at all.
 * With `hold`, a write that puts a PDF never ends: its transaction is kept busy, as a write that
 * takes long is, until the browser is killed or `hold` is taken back.
 */
const hooks = () => {
  const state = { puts: 0, reads: 0, full: false, refused: false, hold: false, still: false, slow: 0, stall: sessionStorage.getItem('stall') === 'yes' };
  Object.assign(window, { __store: state });
  // With `still`, the page's wait for a next change (120 ms, WAIT in web/keeping.js) never ends:
  // what is changed then reaches the store only as the tab is closed.
  const later = window.setTimeout.bind(window);
  window.setTimeout = ((run: TimerHandler, ms?: number, ...args: unknown[]) => (state.still && ms === 120 ? 0 : later(run, ms, ...args))) as typeof window.setTimeout;
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
    if (value instanceof ArrayBuffer) {
      if (state.full) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      state.puts++;
      if (state.hold) {
        const busy = () => { if (state.hold) this.count().onsuccess = busy; };
        busy();
      }
    }
    return put.call(this, value, key);
  };
  // With `slow`, what is read of the store before a write comes that many ms late, as on a busy machine.
  const get = IDBObjectStore.prototype.get;
  IDBObjectStore.prototype.get = function (this: IDBObjectStore, key: IDBValidKey | IDBKeyRange) {
    if (this.name === 'pdfs') state.reads++;
    const request = get.call(this, key);
    if (state.slow === 0 || this.transaction.mode !== 'readonly') return request;
    const late = { result: undefined as unknown, error: null, onerror: null, set onsuccess(tell: () => void) {
      request.onsuccess = () => { late.result = request.result; setTimeout(tell, state.slow); };
    } };
    return late as unknown as IDBRequest;
  };
  // A write that takes long has not ended when the page says that nothing more comes.
  const commit = IDBTransaction.prototype.commit;
  IDBTransaction.prototype.commit = function (this: IDBTransaction) {
    if (!state.hold) commit.call(this);
  };
  const openDb = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (this: IDBFactory, name: string, version?: number) {
    if (state.refused) throw new DOMException('The operation is insecure.', 'SecurityError');
    return openDb.call(this, name, version);
  };
  const databases = IDBFactory.prototype.databases;
  IDBFactory.prototype.databases = function (this: IDBFactory) {
    if (state.refused) return Promise.reject(new DOMException('The operation is insecure.', 'SecurityError'));
    // With `stall`, the store says nothing of what it holds until that is taken back.
    const answer = (resolve: (list: Promise<IDBDatabaseInfo[]>) => void): void => {
      if (state.stall) setTimeout(() => answer(resolve), 20);
      else resolve(databases.call(this));
    };
    return new Promise(answer);
  };
};
const setStore = (page: Page, change: { puts?: number; reads?: number; full?: boolean; refused?: boolean; hold?: boolean; still?: boolean; slow?: number; stall?: boolean }) => page.evaluate((change) => {
  Object.assign((window as unknown as { __store: object }).__store, change);
}, change);

/** Writes a record by hand, as another release or a broken write might have left it. */
const plant = (page: Page, record: unknown, bytes = 0) => page.evaluate(async ([name, record, bytes]) => {
  const db = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open(name as string, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('pdfs'); request.result.createObjectStore('set'); };
    request.onsuccess = () => resolve(request.result);
  });
  const transaction = db.transaction(['pdfs', 'set'], 'readwrite');
  if (record !== null) transaction.objectStore('set').put(record, 'set');
  for (let key = 0; key < (bytes as number); key++) transaction.objectStore('pdfs').put(new ArrayBuffer(8), key);
  await new Promise((resolve) => { transaction.oncomplete = resolve; });
  db.close();
}, [DB, record, bytes] as const);

/** Deletes bytes from the store by hand, as a browser that makes room might. */
const lose = (page: Page, keys: number[] | 'all') => page.evaluate(async ([name, keys]) => {
  if (keys === 'all') return new Promise<void>((resolve) => { indexedDB.deleteDatabase(name as string).onsuccess = () => resolve(); });
  const db = await new Promise<IDBDatabase>((resolve) => { const request = indexedDB.open(name as string); request.onsuccess = () => resolve(request.result); });
  const transaction = db.transaction('pdfs', 'readwrite');
  for (const key of keys as number[]) transaction.objectStore('pdfs').delete(key);
  await new Promise((resolve) => { transaction.oncomplete = resolve; });
  db.close();
}, [DB, keys] as const);

async function renameGroup(page: Page, name: string): Promise<void> {
  await page.getByTestId('lecture-rename').first().click();
  await page.getByTestId('lecture-name').fill(name);
  await page.getByTestId('lecture-name').press('Enter');
}

/**
 * The reader closes the tab and, where the browser asks first, leaves: resolves once the page is
 * gone. Without the answer Playwright stays on the page, and the browser is closed around it.
 */
async function leave(page: Page): Promise<void> {
  page.on('dialog', (dialog) => { void dialog.accept().catch(() => {}); });
  const gone = page.waitForEvent('close');
  await page.close({ runBeforeUnload: true });
  await gone;
}

// ---------------------------------------------------------------- a profile that lasts

/** A browser with a profile on the disk, started as often as a test likes: each start is a later visit. */
const profile = base.extend<{ visit: () => Promise<{ context: BrowserContext; page: Page; dir: string }> }>({
  visit: async ({ playwright, browserName, baseURL }, use) => {
    const dir = mkdtempSync(join(tmpdir(), 'sectile-keep-'));
    const contexts: BrowserContext[] = [];
    const errors: string[] = [];
    await use(async () => {
      const context = await playwright[browserName].launchPersistentContext(dir, { baseURL, viewport: { width: 1280, height: 800 } });
      contexts.push(context);
      await context.addInitScript(hooks);
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      return { context, page, dir };
    });
    for (const context of contexts) await context.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
    expect(errors).toEqual([]);
  },
});

profile.describe('a later visit', () => {
  // Each visit starts a browser of its own: that takes its time on a busy machine.
  profile.describe.configure({ timeout: 120000 });

  profile('the browser closed and started again with the same profile: the list is offered and opens', async ({ visit }) => {
    let { context, page } = await visit();
    await grouped(page);
    await keepOn(page);
    await renameGroup(page, 'Systems');
    await kept(page);
    await context.close();

    ({ context, page } = await visit());
    await open(page);
    await expect(page.getByTestId('kept-name')).toHaveText('Systems');
    await openKept(page, 4);
    await expect(page.getByTestId('lecture').getByRole('heading')).toHaveText('Systems');
    await page.getByTestId('lecture-open').click();
    await expect(page.locator('sectile-viewer:not([hidden]) canvas.preview[data-ready]').first()).toBeVisible({ timeout: 20000 });
    // That the overview is open is written a moment later: a browser closed before would not have it.
    await kept(page);
    await context.close();

    // Switched off in the second visit: the third finds nothing, in the profile itself.
    ({ context, page } = await visit());
    await open(page);
    // The overview was open when the browser was closed: it is open again.
    await page.getByTestId('kept-open').click();
    await expect(page.locator('sectile-viewer:not([hidden]) canvas.preview[data-ready]').first()).toBeVisible({ timeout: 20000 });
    await page.getByTestId('all-pdfs').click();
    await covered(page, 4);
    await toggle(page).click();
    await expect(status(page)).toHaveText('No longer kept on this device.');
    await context.close();
    ({ page } = await visit());
    await open(page);
    await expect(page.getByTestId('choose')).toBeVisible();
    await expect(offer(page)).toBeHidden();
    expect((await stored(page)).databases).toEqual([]);
  });

  profile('the browser is killed in the middle of a write: the earlier list is there, whole', async ({ visit }, testInfo) => {
    let { context, page, dir } = await visit();
    await grouped(page);
    await keepOn(page);
    const before = await stored(page);
    // 60 MB more, in a write that is still under way when the browser is killed.
    const big = Array.from({ length: 6 }, (_, at) => hollow(testInfo.outputDir, `large-${at + 1}.pdf`, 10 * MB));
    await setStore(page, { hold: true });
    await page.getByTestId('picker').setInputFiles(big);
    await expect(page.locator('#shelves li')).toHaveCount(10, { timeout: 60000 });
    await expect(page.getByTestId('keep')).toHaveAttribute('data-state', 'writing');
    await page.waitForFunction(() => (window as unknown as { __store: { puts: number } }).__store.puts >= 10, null, { polling: 5, timeout: 60000 });
    // The bytes are on their way into the store, and the write has not ended.
    await page.waitForTimeout(500);
    await expect(page.getByTestId('keep')).toHaveAttribute('data-state', 'writing');
    // Every process of this profile, at once: no chance to finish anything.
    execFileSync('pkill', ['-9', '-f', dir]);
    await context.close().catch(() => {});

    ({ context, page, dir } = await visit());
    await open(page);
    await expect(page.getByTestId('kept-name')).toHaveText('Offshore Sailings');
    await expect(page.getByTestId('kept-facts')).toContainText('4 PDFs');
    const after = await stored(page);
    expect(after.record).toEqual(before.record);
    expect(after.sizes).toEqual(before.sizes);
    await openKept(page, 4);
    await kept(page);
    await page.getByTestId('lecture-open').click();
    await expect(page.locator('sectile-viewer:not([hidden]) canvas.preview[data-ready]').first()).toBeVisible({ timeout: 20000 });
  });

  profile('a change made in the last moment before the tab closes: kept, and never claimed before it is', async ({ visit }) => {
    let { context, page } = await visit();
    await grouped(page);
    await keepOn(page);
    // In the very moment of a change the line does not say "Kept".
    await page.getByTestId('lecture-rename').first().click();
    await page.getByTestId('lecture-name').fill('First name');
    const claimed = await page.evaluate(() => {
      (document.querySelector('[data-testid="lecture-name"]') as HTMLInputElement).form!.requestSubmit();
      return [document.querySelector('[data-testid="keep"]')!.getAttribute('data-state'), document.querySelector('[data-testid="keep-line"]')!.textContent];
    });
    expect(claimed).toEqual(['writing', 'Keeping…']);
    await kept(page);
    expect((await stored(page)).record!.label).toBe('First name');
    // A second change, and the tab is closed at once: the page writes it as it goes.
    await page.getByTestId('lecture-rename').first().click();
    await page.getByTestId('lecture-name').fill('Last name');
    await setStore(page, { still: true });
    await page.getByTestId('lecture-name').press('Enter');
    await leave(page);
    const next = await context.newPage();
    await open(next);
    await expect(offer(next)).toBeVisible();
    // Whole in any case; and it is the change made last.
    const record = (await stored(next)).record!;
    expect(record.pdfs).toHaveLength(4);
    expect(record.label).toBe('Last name');
    await context.close();
    ({ context, page } = await visit());
    await open(page);
    await expect(page.getByTestId('kept-name')).toHaveText('Last name');
  });

  profile('the tab closed when the write of a change has just begun, on a machine where reading the store takes long: the change is kept', async ({ visit }) => {
    let { context, page } = await visit();
    await grouped(page);
    await keepOn(page);
    // What a write reads of the store first comes two seconds late: nothing of a new name may wait for it.
    await setStore(page, { slow: 2000 });
    await renameGroup(page, 'Late name');
    // Past the moment the page waits for a next change, and within those two seconds.
    await page.waitForTimeout(500);
    await leave(page);
    const next = await context.newPage();
    await open(next);
    await expect(offer(next)).toBeVisible();
    const record = (await stored(next)).record!;
    expect(record.pdfs).toHaveLength(4);
    expect(record.label).toBe('Late name');
    // Two changes, the second while the first is on its way, and closed at once: the store has the second.
    await openKept(next, 4);
    await kept(next);
    await next.evaluate(() => new Promise<void>((resolve) => {
      const rename = (name: string): void => {
        (document.querySelector('[data-testid="lecture-rename"]') as HTMLElement).click();
        const input = document.querySelector('[data-testid="lecture-name"]') as HTMLInputElement;
        input.value = name;
        input.form!.requestSubmit();
      };
      rename('One before');
      // Just after the page has begun to write the first.
      setTimeout(() => {
        (window as unknown as { __store: { still: boolean } }).__store.still = true;
        rename('The last');
        resolve();
      }, 125);
    }));
    await leave(next);
    await context.close();
    ({ context, page } = await visit());
    await open(page);
    await expect(page.getByTestId('kept-name')).toHaveText('The last');
    expect((await stored(page)).record!.pdfs).toHaveLength(4);
  });

  profile('a change right after a kept list was opened, on a machine where reading the store takes long: kept, also where the tab is closed at once', async ({ visit }) => {
    let { context, page } = await visit();
    await grouped(page);
    await keepOn(page);
    await context.close();
    ({ context, page } = await visit());
    await open(page);
    // What a write reads of the store first would come two seconds late.
    await setStore(page, { slow: 2000 });
    await openKept(page, 4);
    await setStore(page, { still: true });
    await renameGroup(page, 'At once');
    await leave(page);
    await context.close();
    ({ page } = await visit());
    await open(page);
    await expect(page.getByTestId('kept-name')).toHaveText('At once');
    expect((await stored(page)).record!.pdfs).toHaveLength(4);
  });

  profile('the tab closed right after scrolling: the place is read in that moment, and the overview opens there', async ({ visit }) => {
    const { context, page } = await visit();
    await grouped(page);
    await keepOn(page);
    await page.getByTestId('lecture-open').click();
    const shown = 'sectile-viewer:not([hidden])';
    await expect(page.locator(`${shown} canvas.preview[data-ready]`).first()).toBeVisible({ timeout: 20000 });
    // That the overview is open is kept, and nothing is being written: the last moment has the store to itself.
    await expect.poll(async () => (await stored(page)).record?.open).toEqual({ group: OS });
    await kept(page);
    // Scrolled, and closed before the page looks at the place by itself.
    const left = await page.evaluate((shown) => {
      const viewer = document.querySelector(shown) as HTMLElement & { place: { slide: string; fraction: number; offset: number } };
      const scroller = viewer.shadowRoot!.querySelector('.scroller')!;
      scroller.scrollTop = 1111;
      return { top: scroller.scrollTop, place: viewer.place };
    }, shown);
    await page.close({ runBeforeUnload: true });
    const next = await context.newPage();
    await open(next);
    await expect(offer(next)).toBeVisible();
    expect((await stored(next)).record!.places.find((one) => one.group)?.place).toEqual(left.place);
    await next.getByTestId('kept-open').click();
    await expect(next.locator(`${shown} canvas.preview[data-ready]`).first()).toBeVisible({ timeout: 20000 });
    await expect.poll(() => next.evaluate((shown) => document.querySelector(shown)!.shadowRoot!.querySelector('.scroller')!.scrollTop, shown)).toBe(left.top);
    await context.close();
  });

  profile('no room, the real thing in Chromium: 20 MB allowed, and more than that added', async ({ visit, browserName }, testInfo) => {
    profile.skip(browserName !== 'chromium', 'only Chromium lets a test set the room of an origin');
    const { context, page } = await visit();
    await open(page);
    const session = await context.newCDPSession(page);
    await session.send('Storage.overrideQuotaForOrigin', { origin: new URL(page.url()).origin, quotaSize: 20 * MB });
    await pick(page, ...OS);
    await covered(page, 4);
    await group(page);
    await keepOn(page);
    const before = await stored(page);
    await page.getByTestId('picker').setInputFiles(hollow(testInfo.outputDir, 'large.pdf', 25 * MB));
    await expect(page.locator('#shelves li')).toHaveCount(5);
    await expect(note(page)).toHaveText('Your last changes are not kept: no room in this browser.', { timeout: 30000 });
    expect(await stored(page)).toEqual(before);
    expect(await asks(page)).toBe(true);
    await session.send('Storage.overrideQuotaForOrigin', { origin: new URL(page.url()).origin });
    await page.getByTestId('keep-retry').click();
    await kept(page);
    expect(Object.values((await stored(page)).sizes)).toContain(25 * MB);
  });
});

// ---------------------------------------------------------------- no room, refused

test.describe('storage that is full or refused', () => {
  test.beforeEach(async ({ page }) => { await page.addInitScript(hooks); });

  test('no room for a later change: the earlier list stays whole, the line says what is not kept, and the browser asks again', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    const before = await stored(page);
    await setStore(page, { full: true });
    await pick(page, 'plain.pdf');
    await covered(page, 5);
    await expect(page.getByTestId('keep')).toHaveAttribute('data-state', 'behind');
    await expect(note(page)).toHaveText('Your last changes are not kept: no room in this browser.');
    await expect(page.getByTestId('keep-retry')).toBeVisible();
    // The switch stays on: the earlier list is still kept. Leaving would lose the change.
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'true');
    expect(await asks(page)).toBe(true);
    expect(await stored(page)).toEqual(before);
    await page.getByTestId('keep-retry').click();
    await expect(page.getByTestId('keep')).toHaveAttribute('data-state', 'behind');
    expect(await stored(page)).toEqual(before);
    // Room again: "Try again" keeps everything.
    await setStore(page, { full: false });
    await page.getByTestId('keep-retry').click();
    await kept(page);
    await expect(line(page)).toContainText('Kept on this device: 5 PDFs');
    expect(await asks(page)).toBe(false);
    expect(Object.keys((await stored(page)).sizes)).toHaveLength(5);
  });

  test('no room, and the PDF that did not fit is removed again: kept as before, without a press', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    await setStore(page, { full: true });
    await pick(page, 'plain.pdf');
    await covered(page, 5);
    await expect(page.getByTestId('keep')).toHaveAttribute('data-state', 'behind');
    await page.reload();
    // The next visit is offered the list as it was kept last, not a broken one.
    await expect(page.getByTestId('kept-facts')).toContainText('4 PDFs');
    await openKept(page, 4);
    await kept(page);
  });

  test('no room when switching on: nothing is kept, the switch is off and says why', async ({ page }) => {
    await grouped(page);
    await setStore(page, { full: true });
    await toggle(page).click();
    await expect(note(page)).toHaveText(/^Not kept: no room in this browser for [\d.,]+\s[kM]B\.$/);
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('keep')).toHaveAttribute('data-state', 'failed');
    expect((await stored(page)).databases).toEqual([]);
    await page.reload();
    await expect(page.getByTestId('choose')).toBeVisible();
    await expect(offer(page)).toBeHidden();
  });

  test('a browser that refuses its storage: a plain start page, and the switch says that it cannot keep', async ({ page }) => {
    await page.addInitScript(() => { (window as unknown as { __store: { refused: boolean } }).__store.refused = true; });
    await open(page);
    await expect(page.getByTestId('choose')).toBeVisible();
    await expect(offer(page)).toBeHidden();
    await pick(page, ...OS);
    await covered(page, 4);
    await group(page);
    await toggle(page).click();
    await expect(note(page)).toHaveText('Not kept: this browser does not allow it here.');
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false');
    // The list works as ever.
    await page.getByTestId('lecture-open').click();
    await expect(page.locator('sectile-viewer:not([hidden]) canvas.preview[data-ready]').first()).toBeVisible({ timeout: 20000 });
  });

  test('a browser without locks between tabs is not offered the switch', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'locks', { get: () => undefined }); });
    await grouped(page);
    await expect(page.getByTestId('keep')).toBeHidden();
    await expect(toggle(page)).toBeHidden();
  });

  // In Firefox the request for persistence opens a question of the browser that no test answers:
  // every test of this file runs there with that question open. These are the other answers.
  for (const [answer, persist] of [
    ['never answers', () => new Promise<boolean>(() => {})], ['says no', () => Promise.resolve(false)],
    ['says yes', () => Promise.resolve(true)], ['fails', () => Promise.reject(new TypeError('no storage'))],
  ] as const) {
    test(`the browser's own question about lasting storage ${answer}: kept all the same, and the page says only that`, async ({ page }) => {
      await page.addInitScript(`navigator.storage.persist = ${persist.toString()};`);
      await grouped(page);
      await keepOn(page);
      await expect(line(page)).toHaveText(/^Kept on this device: 4 PDFs, .*Anyone who uses this browser can open them\.$/);
      expect((await stored(page)).record!.count).toBe(4);
      await page.reload();
      await openKept(page, 4);
    });
  }
});

// ---------------------------------------------------------------- two tabs

test.describe('two tabs', () => {
  test('the second tab is told that the list is open in another one, cannot replace it, and is offered it once the first is closed', async ({ page, context }) => {
    await grouped(page);
    await keepOn(page);
    const second = await context.newPage();
    await open(second);
    await expect(second.getByTestId('kept-name')).toHaveText('Offshore Sailings');
    await expect(second.getByTestId('kept-facts')).toContainText('Open in another tab.');
    await expect(second.getByTestId('kept-open')).toBeHidden();
    await expect(second.getByTestId('kept-remove')).toBeHidden();
    // A third tab works with PDFs of its own, and cannot take the place of the kept list.
    const third = await context.newPage();
    await open(third);
    await pick(third, 'plain.pdf');
    await covered(third, 1);
    await expect(note(third)).toHaveText('Kept so far: “Offshore Sailings”, 4 PDFs. Not these PDFs.');
    await toggle(third).click();
    await third.getByTestId('keep-replace').click();
    await expect(note(third)).toHaveText('Not kept: another tab keeps its PDFs on this device.');
    await expect(toggle(third)).toHaveAttribute('aria-checked', 'false');
    expect((await stored(third)).record!.pdfs.map((pdf) => pdf.name)).toEqual(OS);

    // The first tab goes on keeping what it changes.
    await renameGroup(page, 'Systems');
    await kept(page);
    await page.close();
    // The lock is free: the second tab offers by itself, with the name as it is now.
    await expect(second.getByTestId('kept-open')).toBeVisible();
    await expect(second.getByTestId('kept-name')).toHaveText('Systems');
    await openKept(second, 4);
    await kept(second);
  });

  test('removed in one tab while another still offers it: "Open" there finds nothing and says nothing wrong', async ({ page, context }) => {
    await grouped(page);
    await keepOn(page);
    await page.getByTestId('remove-all').click();
    await expect.poll(async () => (await stored(page)).databases).toEqual([]);
    await page.getByTestId('undo').click();
    await kept(page);
    await page.reload();
    await expect(offer(page)).toBeVisible();
    const second = await context.newPage();
    await open(second);
    await expect(second.getByTestId('kept-open')).toBeVisible();
    await page.getByTestId('kept-remove').click();
    await page.getByTestId('kept-remove-yes').click();
    await expect(offer(page)).toBeHidden();
    await second.getByTestId('kept-open').click();
    await expect(offer(second)).toBeHidden();
    await expect(cards(second)).toHaveCount(0);
    expect((await stored(second)).databases).toEqual([]);
  });
});

// ---------------------------------------------------------------- what the browser removed, other formats

test.describe('what is in the store is not what was written', () => {
  test('a PDF the browser removed: the others open, a note says so, and the record is right again', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    const { record } = await stored(page);
    await page.reload();
    await lose(page, [record!.pdfs[1].key]);
    await openKept(page, 3);
    await expect(status(page)).toHaveText('1 kept PDF is no longer there: the browser removed it.');
    await kept(page);
    const now = await stored(page);
    expect(now.record!.pdfs.map((pdf) => pdf.name)).toEqual([OS[0], OS[2], OS[3]]);
    expect(Object.keys(now.sizes)).toHaveLength(3);
  });

  test('all PDFs removed by the browser: nothing is offered that cannot be opened, and nothing is left', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    const { record } = await stored(page);
    await page.reload();
    await lose(page, record!.pdfs.map((pdf) => pdf.key));
    await page.getByTestId('kept-open').click();
    await expect(status(page)).toHaveText('What was kept is no longer there: the browser removed it.');
    await expect(offer(page)).toBeHidden();
    await expect(page.getByTestId('choose')).toBeVisible();
    expect((await stored(page)).databases).toEqual([]);
  });

  test('the whole store cleared while the list is open: the next change writes all of it anew', async ({ page }) => {
    await grouped(page);
    await keepOn(page);
    await lose(page, 'all');
    expect((await stored(page)).databases).toEqual([]);
    await renameGroup(page, 'Systems');
    await kept(page);
    const now = await stored(page);
    expect(now.record!.label).toBe('Systems');
    expect(Object.keys(now.sizes)).toHaveLength(4);
  });

  for (const [what, record] of [
    ['a later format', { format: 2, rev: 3, label: 'Tides', count: 2, bytes: 16, pdfs: [{ key: 0, name: 'a.pdf', size: 8 }, { key: 1, name: 'b.pdf', size: 8 }], sections: null }],
    ['something that is no record', { hello: 'there' }],
  ] as const) {
    test(`${what} in the store: the start page says that it cannot be opened, offers only to remove it, and drops nothing in silence`, async ({ page }) => {
      await open(page);
      await plant(page, record, 2);
      await page.reload();
      await expect(page.getByTestId('kept-name')).toHaveText('Kept by another version of this page');
      await expect(page.getByTestId('kept-facts')).toHaveText('It cannot be opened here.');
      await expect(page.getByTestId('kept-open')).toBeHidden();
      await expect(page.getByTestId('choose')).toBeVisible();
      expect((await stored(page)).databases).toEqual([DB]);
      // PDFs of its own beside it: the line says that something else is kept, and the question names it.
      await pick(page, 'plain.pdf');
      await covered(page, 1);
      await expect(note(page)).toHaveText('Kept so far: what another version of this page kept. Not these PDFs.');
      await page.getByTestId('remove-all').click();
      await page.getByTestId('kept-remove').click();
      await expect(page.getByTestId('kept-ask-text')).toHaveText('Remove it from this device? This cannot be undone.');
      await page.getByTestId('kept-remove-yes').click();
      await expect(offer(page)).toBeHidden();
      expect((await stored(page)).databases).toEqual([]);
    });
  }

  test('a database whose first write never ended: nothing is offered, and it is gone', async ({ page }) => {
    await open(page);
    await plant(page, null, 3);
    await page.reload();
    await expect(page.getByTestId('choose')).toBeVisible();
    await expect(offer(page)).toBeHidden();
    await expect.poll(async () => (await stored(page)).databases).toEqual([]);
  });
});

// ---------------------------------------------------------------- a large set

test.describe('nine PDFs of 30 MB together', () => {
  /** Nine PDFs that can be read, each filled up to 3.3 MB after its end. */
  function large(folder: string): string[] {
    mkdirSync(folder, { recursive: true });
    const names = [...OS, 'Offshore-Sailings-5-Wide.pdf', 'talk_part1.pdf', 'talk_part2.pdf', 'plain.pdf', 'thesis.pdf'];
    return names.map((name) => {
      const pdf = readFileSync(fixture(name));
      writeFileSync(join(folder, name), Buffer.concat([pdf, Buffer.from('\n%'), Buffer.alloc(Math.round(3.34 * MB) - pdf.length, 0x61), Buffer.from('\n')]));
      return join(folder, name);
    });
  }
  /** What the hooks counted: PDFs put into the store, and PDFs read from it. */
  const counted = (page: Page) => page.evaluate(() => {
    const { puts, reads } = (window as unknown as { __store: { puts: number; reads: number } }).__store;
    return { puts, reads };
  });
  /** Whether the page has drawn something. */
  const drawn = (page: Page) => page.evaluate(() => performance.getEntriesByType('paint').some((entry) => entry.name === 'first-contentful-paint'));

  test.beforeEach(async ({ page }) => { await page.addInitScript(hooks); });

  // No clock: what the page waits for and how much it reads is told by a store that is held back, and by counting.
  test('kept, the start page and the list wait for nothing of them: drawn while the store is silent, each PDF read once, a card before its bytes, an edit without them', async ({ page }, testInfo) => {
    test.setTimeout(180000);
    const files = large(testInfo.outputDir);
    await open(page);
    await page.getByTestId('picker').setInputFiles(files.slice(0, 8));
    await expect(page.locator('#shelves li')).toHaveCount(8, { timeout: 30000 });
    await page.getByTestId('picker').setInputFiles(files.slice(8));
    await covered(page, 9);
    // The two groups the names suggest: the chapters and the parts of the talk.
    await group(page, 2);
    await keepOn(page);
    const { record, sizes } = await stored(page);
    expect(record!.bytes).toBeGreaterThan(30 * MB);
    expect(Object.values(sizes).reduce((sum, size) => sum + size, 0)).toBe(record!.bytes);

    // An edit writes the record alone: the bytes are not touched.
    await setStore(page, { puts: 0 });
    await renameGroup(page, 'Systems');
    await kept(page);
    expect((await counted(page)).puts).toBe(0);

    // The start page with 30 MB kept, and a store that says nothing yet: it is drawn all the same, without the offer.
    await page.evaluate(() => sessionStorage.setItem('stall', 'yes'));
    await page.reload();
    await expect(page.getByTestId('choose')).toBeVisible();
    await expect.poll(() => drawn(page)).toBe(true);
    await expect(offer(page)).toBeHidden();
    // The store answers: the offer comes, and no PDF was read for it.
    await page.evaluate(() => sessionStorage.removeItem('stall'));
    await setStore(page, { stall: false });
    await expect(page.getByTestId('kept-name')).toHaveText('Systems, talk and 2 more PDFs');
    expect(await counted(page)).toEqual({ puts: 0, reads: 0 });

    // The list from what is kept: each PDF is read once, and none is written again.
    await page.getByTestId('kept-open').click();
    await expect(page.locator('#shelves li')).toHaveCount(9, { timeout: 30000 });
    await covered(page, 9);
    await kept(page);
    expect(await counted(page)).toEqual({ puts: 0, reads: 9 });

    // Adding to a kept list: the card is there while its bytes are still on their way into the store.
    await removeOne(page);
    await kept(page);
    await setStore(page, { hold: true });
    await page.getByTestId('picker').setInputFiles(files.slice(8));
    await covered(page, 9);
    await expect.poll(async () => (await counted(page)).puts).toBe(1);
    await expect(page.getByTestId('keep')).toHaveAttribute('data-state', 'writing');
    await setStore(page, { hold: false });
    await kept(page);
    expect(Object.keys((await stored(page)).sizes)).toHaveLength(9);
    // One PDF was written and no other, and none was read again.
    expect(await counted(page)).toEqual({ puts: 1, reads: 9 });
  });

  async function removeOne(page: Page): Promise<void> {
    const item = page.locator('#shelves li', { has: page.locator('[data-name="thesis.pdf"]') });
    if (await item.getByTestId('move').count() > 0) await item.getByTestId('move').click();
    await item.getByTestId('remove').click();
    await expect(page.locator('#shelves li')).toHaveCount(8);
  }
});

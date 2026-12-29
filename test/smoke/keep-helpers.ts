/* Shared by the tests of "Keep on this device". */
import { expect, type Page } from '@playwright/test';
import { covered, group, open, pick } from './web-helpers.js';

/** Four chapters that the list proposes as one group, "Offshore Sailings". */
export const OS = ['Offshore-Sailings-1-Networks.pdf', 'Offshore-Sailings-2-Storage.pdf', 'Offshore-Sailings-3-Passages.pdf', 'Offshore-Sailings-4-Backups.pdf'];
/** The database of the page as the tests serve it. */
export const DB = 'sectile-page:/sectile/';

export const toggle = (page: Page) => page.getByTestId('keep-switch');
/** The line in the footer: how much is kept, and who can open it. */
export const line = (page: Page) => page.getByTestId('keep-line');
/** What stands at the switch: a warning, or nothing. */
export const note = (page: Page) => page.getByTestId('keep-note');
/** What the switch says of itself while nothing is said beside it. */
export const WHAT = 'Offers these PDFs and your work on them again next time, kept in this browser. Not for shared devices.';
/** The offer of the start page. */
export const offer = (page: Page) => page.getByTestId('kept');
export const save = (page: Page) => page.getByTestId('save-all');

export interface Stored {
  /** The databases of the origin, by name. */
  databases: string[];
  /** The record, or null where there is none. */
  record: null | {
    format: number; rev: number; label: string | null; count: number; bytes: number; sections: string | null; unsaved: boolean;
    pdfs: { key: number; name: string; size: number }[]; open: { pdf?: string; group?: string[] } | null;
    places: { pdf?: string; group?: string[]; place: { slide: string } }[];
  };
  /** The sizes of the bytes kept, by key. */
  sizes: Record<string, number>;
}

/** The storage itself, read without the page's own code. A database is only opened where one is listed. */
export const stored = (page: Page): Promise<Stored> => page.evaluate(async (name) => {
  const databases = (await indexedDB.databases()).map((database) => database.name ?? '');
  if (!databases.includes(name)) return { databases, record: null, sizes: {} };
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const get = <T>(request: IDBRequest<T>) => new Promise<T>((resolve) => { request.onsuccess = () => resolve(request.result); });
  const transaction = db.transaction(['pdfs', 'set']);
  const record = (await get(transaction.objectStore('set').get('set'))) ?? null;
  const keys = await get(transaction.objectStore('pdfs').getAllKeys());
  const values = await get(transaction.objectStore('pdfs').getAll());
  db.close();
  return { databases, record, sizes: Object.fromEntries(keys.map((key, at) => [String(key), (values[at] as ArrayBuffer).byteLength])) };
}, DB) as Promise<Stored>;

/** Switches the keeping on and waits until the page says that all is kept. */
export async function keepOn(page: Page): Promise<void> {
  await toggle(page).click();
  await kept(page);
}

/** The line says that everything is kept: only then it is in the store. */
export async function kept(page: Page): Promise<void> {
  await expect(page.getByTestId('keep')).toHaveAttribute('data-state', 'on', { timeout: 20000 });
}

/** The four chapters in the list, read. */
export async function chapters(page: Page): Promise<void> {
  await open(page);
  await pick(page, ...OS);
  await covered(page, 4);
}

/** The four chapters as the group the list proposes, taken with one press. */
export async function grouped(page: Page): Promise<void> {
  await chapters(page);
  await group(page);
}

/** Whether the browser would ask before the page is left or reloaded. */
export const asks = (page: Page) => page.evaluate(() => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
});

/** Opens what the start page offers and waits for its cards. */
export async function openKept(page: Page, count: number): Promise<void> {
  await page.getByTestId('kept-open').click();
  await covered(page, count);
}

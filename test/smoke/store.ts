/* What the viewer keeps in the browser, as tests look at it. */
import type { Page } from '@playwright/test';

/** Pages whose text and whose picture signature are kept under a key. */
export const keptFacts = (page: Page, key: string) => page.evaluate((key) => new Promise<{ texts: number; pictures: number }>((resolve) => {
  const request = indexedDB.open('sectile-kept');
  request.onsuccess = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains('facts')) return resolve({ texts: 0, pictures: 0 });
    const get = db.transaction('facts').objectStore('facts').get(key);
    get.onsuccess = () => {
      db.close();
      const record = get.result as { texts: unknown[]; pictures: unknown[] } | undefined;
      resolve({
        texts: record ? record.texts.filter((text) => typeof text === 'string').length : 0,
        pictures: record ? record.pictures.filter((picture) => picture !== undefined).length : 0,
      });
    };
  };
  request.onerror = () => resolve({ texts: -1, pictures: -1 });
}), key);

/** Pages whose lines are kept under a key. */
export const keptHeads = (page: Page, key: string) => page.evaluate((key) => new Promise<number>((resolve) => {
  const request = indexedDB.open('sectile-kept');
  request.onsuccess = () => {
    const db = request.result;
    const get = db.transaction('facts').objectStore('facts').get(key);
    get.onsuccess = () => {
      db.close();
      resolve((get.result as { heads?: unknown[] } | undefined)?.heads?.filter(Boolean).length ?? 0);
    };
  };
  request.onerror = () => resolve(-1);
}), key);

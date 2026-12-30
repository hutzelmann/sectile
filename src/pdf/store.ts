import { DEFAULT_KEPT_BYTES, keysToDrop, type KeptKey } from '../core/keep.js';
import type { PageLines } from '../core/titles.js';

/**
 * What the viewer keeps of a PDF in the browser, under a key that names the PDF's content:
 * pictures (previews, first pages) and facts (per page the text, the lines its title is read
 * from, the links and a picture signature). Only a host page that gives a key gets anything kept. Every method swallows
 * errors: a store that fails is a store that holds nothing.
 */

/** Per page, as far as known: text, lines, links (target pages, 0-based) and picture signature. */
export interface KeptFacts {
  texts: (string | null)[];
  heads: (PageLines | null)[];
  links: (number[] | null)[];
  pictures: (Uint8Array | null)[];
}

/**
 * A kept picture: its encoded bytes and their type. Safari does not store a `Blob` in every
 * window (not in a private one), so the bytes are kept as a buffer. Records written before
 * that hold a `blob` instead and are still read.
 */
interface PictureRecord {
  id: string;
  key: string;
  bytes?: ArrayBuffer;
  type?: string;
  blob?: Blob;
  size: number;
}

interface FactsRecord extends KeptFacts {
  key: string;
  size: number;
}

const DB_NAME = 'sectile-kept';
const PICTURES = 'pictures';
const FACTS = 'facts';
const KEYS = 'keys';
/** Writes are followed by a look at the bound, at most this often. */
const TRIM_MS = 5000;
/** How long the pages wait for the storage to open, before they are shown without it. */
const OPEN_MS = 5000;

const done = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const finished = (transaction: IDBTransaction): Promise<void> => new Promise((resolve, reject) => {
  transaction.oncomplete = () => resolve();
  transaction.onerror = () => reject(transaction.error);
  transaction.onabort = () => reject(transaction.error);
});

let opening: Promise<RenderStore | null> | null = null;

export class RenderStore {
  /** Bytes that may be kept, all keys together. */
  bound = DEFAULT_KEPT_BYTES;
  #db: IDBDatabase;
  #inUse = new Map<string, number>();
  #trim = 0;

  private constructor(db: IDBDatabase) {
    this.#db = db;
    // Another tab with a newer version of sectile wants the database: let it.
    db.onversionchange = () => db.close();
  }

  /**
   * The store of this browser, opened once per page; null where there is none, or where it has
   * not opened in time: some browsers have been seen to answer an open with neither success nor
   * error. One that opens later serves whatever asks from then on.
   */
  static open(): Promise<RenderStore | null> {
    if (opening) return opening;
    const connected = RenderStore.#connect();
    opening = new Promise((resolve) => {
      const giveUp = setTimeout(() => resolve(null), OPEN_MS);
      void connected.then((store) => {
        clearTimeout(giveUp);
        opening = connected;
        resolve(store);
      });
    });
    return opening;
  }

  static async #connect(): Promise<RenderStore | null> {
    try {
      if (typeof indexedDB === 'undefined') return null;
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        db.createObjectStore(PICTURES, { keyPath: 'id' }).createIndex('key', 'key');
        db.createObjectStore(FACTS, { keyPath: 'key' });
        db.createObjectStore(KEYS, { keyPath: 'key' });
      };
      return new RenderStore(await done(request));
    } catch {
      return null;
    }
  }

  /** Marks a key as used now and in use by this page until `release` is called. */
  use(key: string): () => void {
    this.#inUse.set(key, (this.#inUse.get(key) ?? 0) + 1);
    void this.#touch(key);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const count = (this.#inUse.get(key) ?? 1) - 1;
      if (count > 0) this.#inUse.set(key, count);
      else this.#inUse.delete(key);
    };
  }

  async picture(key: string, kind: string, page: number, width: number, variant: string): Promise<Blob | null> {
    try {
      const record = await done(this.#db.transaction(PICTURES).objectStore(PICTURES)
        .get(pictureId(key, kind, page, width, variant)) as IDBRequest<PictureRecord | undefined>);
      if (!record) return null;
      return record.bytes ? new Blob([record.bytes], { type: record.type ?? '' }) : record.blob ?? null;
    } catch {
      return null;
    }
  }

  async putPicture(key: string, kind: string, page: number, width: number, variant: string, blob: Blob): Promise<void> {
    try {
      const id = pictureId(key, kind, page, width, variant);
      // Read before the transaction opens: it would end while the bytes are awaited.
      const bytes = await blob.arrayBuffer();
      const transaction = this.#db.transaction([PICTURES, KEYS], 'readwrite');
      const pictures = transaction.objectStore(PICTURES);
      const old = await done(pictures.get(id) as IDBRequest<PictureRecord | undefined>);
      pictures.put({ id, key, bytes, type: blob.type, size: blob.size } satisfies PictureRecord);
      await this.#count(transaction, key, blob.size - (old?.size ?? 0));
      await finished(transaction);
      this.#scheduleTrim();
    } catch {
      // Not kept: rendered again next time.
    }
  }

  async facts(key: string): Promise<KeptFacts | null> {
    try {
      const record = await done(this.#db.transaction(FACTS).objectStore(FACTS).get(key) as IDBRequest<FactsRecord | undefined>);
      // A record written before lines were kept has none.
      return record ? { texts: record.texts, heads: record.heads ?? [], links: record.links, pictures: record.pictures } : null;
    } catch {
      return null;
    }
  }

  async putFacts(key: string, facts: KeptFacts): Promise<void> {
    try {
      const size = factsSize(facts);
      const transaction = this.#db.transaction([FACTS, KEYS], 'readwrite');
      const store = transaction.objectStore(FACTS);
      const old = await done(store.get(key) as IDBRequest<FactsRecord | undefined>);
      const { texts, heads, links, pictures } = facts;
      store.put({ key, size, texts, heads, links, pictures } satisfies FactsRecord);
      await this.#count(transaction, key, size - (old?.size ?? 0));
      await finished(transaction);
      this.#scheduleTrim();
    } catch {
      // Not kept: read again next time.
    }
  }

  /** Bytes kept, all keys together; for tests and diagnostics. */
  async keptBytes(): Promise<number> {
    try {
      const keys = await done(this.#db.transaction(KEYS).objectStore(KEYS).getAll() as IDBRequest<KeptKey[]>);
      return keys.reduce((sum, entry) => sum + entry.bytes, 0);
    } catch {
      return 0;
    }
  }

  /** Drops what is kept under the keys used longest ago until the rest fits into the bound. */
  async trim(): Promise<void> {
    try {
      const keys = await done(this.#db.transaction(KEYS).objectStore(KEYS).getAll() as IDBRequest<KeptKey[]>);
      for (const key of keysToDrop(keys, this.bound, new Set(this.#inUse.keys()))) await this.#drop(key);
    } catch {
      // Tried again after the next write.
    }
  }

  async #drop(key: string): Promise<void> {
    const transaction = this.#db.transaction([PICTURES, FACTS, KEYS], 'readwrite');
    const pictures = transaction.objectStore(PICTURES);
    for (const id of await done(pictures.index('key').getAllKeys(IDBKeyRange.only(key)))) pictures.delete(id);
    transaction.objectStore(FACTS).delete(key);
    transaction.objectStore(KEYS).delete(key);
    await finished(transaction);
  }

  async #touch(key: string): Promise<void> {
    try {
      const transaction = this.#db.transaction(KEYS, 'readwrite');
      const keys = transaction.objectStore(KEYS);
      const old = await done(keys.get(key) as IDBRequest<KeptKey | undefined>);
      keys.put({ key, used: Date.now(), bytes: old?.bytes ?? 0 } satisfies KeptKey);
      await finished(transaction);
    } catch {
      // A key not marked as used goes earlier; nothing worse.
    }
  }

  /** Adds to the bytes counted for a key, within a transaction that writes to `keys`. */
  async #count(transaction: IDBTransaction, key: string, change: number): Promise<void> {
    const keys = transaction.objectStore(KEYS);
    const old = await done(keys.get(key) as IDBRequest<KeptKey | undefined>);
    keys.put({ key, used: old?.used ?? Date.now(), bytes: Math.max(0, (old?.bytes ?? 0) + change) } satisfies KeptKey);
  }

  #scheduleTrim(): void {
    if (this.#trim) return;
    this.#trim = window.setTimeout(() => {
      this.#trim = 0;
      void this.trim();
    }, TRIM_MS);
  }
}

const pictureId = (key: string, kind: string, page: number, width: number, variant: string): string =>
  `${key}|${kind}|${page}|${width}|${variant}`;

/** Roughly the bytes a record of facts takes. */
function factsSize(facts: KeptFacts): number {
  let size = 0;
  for (const text of facts.texts) size += text ? text.length * 2 : 0;
  for (const head of facts.heads) for (const line of head?.lines ?? []) size += line.text.length * 2 + 24;
  for (const links of facts.links) size += links ? links.length * 8 + 8 : 0;
  for (const picture of facts.pictures) size += picture ? picture.length + 8 : 0;
  return size;
}

/** Encodes a picture for the store: lossless WebP where the browser writes it, else PNG. */
export function encodePicture(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/webp', 1);
    } catch {
      resolve(null);
    }
  });
}

/** Decodes a kept picture into a canvas; null when it cannot be read. */
export async function decodePicture(blob: Blob): Promise<HTMLCanvasElement | null> {
  try {
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
    bitmap.close();
    return canvas;
  } catch {
    return null;
  }
}

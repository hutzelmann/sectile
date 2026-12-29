// What "Keep on this device" writes into the browser: the bytes of the PDFs, and one record that
// says what is kept. The record is the truth: a PDF counts only if the record names it, and the
// record is written in the transaction that writes or deletes its PDFs, so that what is there is
// always whole. Nothing here is called unless the reader switched the keeping on, or looks at
// what an earlier visit kept; looking creates nothing.
//
// The browser's storage belongs to the origin, not to the folder of the page: the name holds the
// folder, so that a second copy of the page on the same site keeps its own.

/** The database, and the lock of the tab whose list is the kept one. */
export const NAME = `sectile-page:${new URL('.', document.baseURI).pathname}`;
/** The version of the record. A release reads its own and every earlier one. */
const FORMAT = 1;
const PDFS = 'pdfs';
const SET = 'set';

/** Whether this browser has what the keeping needs: a database, and locks between tabs. */
export const supported = () => typeof indexedDB !== 'undefined' && typeof navigator.locks?.request === 'function';

const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const finished = (transaction) => new Promise((resolve, reject) => {
  transaction.oncomplete = () => resolve();
  transaction.onabort = () => reject(transaction.error ?? new DOMException('The write was aborted.', 'AbortError'));
});

/** Why a write failed, as the page says it: no room, kept by another tab meanwhile, or refused. */
export class KeepError extends Error {
  constructor(why, cause) {
    super(`not kept: ${why}`, { cause });
    this.why = why;
  }
}
const whyOf = (error) => (error instanceof KeepError ? error : new KeepError(error?.name === 'QuotaExceededError' ? 'full' : 'refused', error));

/**
 * The connection of the last write, left open while the list is kept: a change in the last
 * moment before the tab closes is written through it at once ({@link writeLast}).
 */
let conn = null;
function hang(db) {
  conn = db;
  db.onclose = () => { if (conn === db) conn = null; };
  // Another tab removes everything kept: it must not wait for this one.
  db.onversionchange = () => {
    db.close();
    if (conn === db) conn = null;
  };
}
function unhang() {
  conn?.close();
  conn = null;
}

/** The database; with `create` false only one that is there: null else, and none is left behind. */
function open(create) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      // Only looking: the database made by this very call is given up again.
      if (!create) return request.transaction.abort();
      request.result.createObjectStore(PDFS);
      request.result.createObjectStore(SET);
    };
    request.onsuccess = () => {
      // Another tab removes everything kept: it must not wait for this one.
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = (event) => {
      event.preventDefault();
      if (create) reject(request.error);
      else resolve(null);
    };
  });
}

/** Whether the database is there, without opening it; null where the browser does not tell. */
async function listed() {
  if (typeof indexedDB.databases !== 'function') return null;
  return (await indexedDB.databases()).some((database) => database.name === NAME);
}

const text = (value) => typeof value === 'string';
const whole = (value) => Number.isInteger(value) && value >= 0;
/** Whether this release can read a record: its format or an earlier one, and all that is read from it in place. */
const readable = (record) => whole(record?.format) && record.format >= 1 && record.format <= FORMAT && whole(record.rev)
  && Array.isArray(record.pdfs) && record.pdfs.length > 0
  && record.pdfs.every((pdf) => whole(pdf?.key) && text(pdf.name) && whole(pdf.size))
  && (record.sections === null || text(record.sections));

/**
 * What is kept: the record; `{ unreadable: true }` for one this release cannot read (a later
 * format, or not a record); null where nothing is kept or the storage cannot be used.
 */
export async function look() {
  try {
    if (!supported() || (await listed()) === false) return null;
    const db = await open(false);
    if (!db) return null;
    let record;
    try {
      // A database without its stores is none of this page's making.
      if (!db.objectStoreNames.contains(SET)) return { unreadable: true };
      record = await done(db.transaction(SET).objectStore(SET).get(SET));
    } finally {
      db.close();
    }
    // A database without a record: its first write never ended. Nothing is kept, and nothing is left.
    if (record === undefined) return clear().then(() => null);
    return readable(record) ? record : { unreadable: true };
  } catch {
    return null;
  }
}

/** The bytes of the PDFs a record names, by their keys; a key whose bytes are gone is missing. */
export async function readPdfs(record) {
  const db = await open(false);
  if (!db) return new Map();
  try {
    const store = db.transaction(PDFS).objectStore(PDFS);
    const found = await Promise.all(record.pdfs.map(({ key }) => done(store.get(key))));
    return new Map(record.pdfs.flatMap(({ key }, at) => (found[at] instanceof ArrayBuffer ? [[key, found[at]]] : [])));
  } finally {
    db.close();
  }
}

/** What the store holds now: the record, and the keys of the bytes. */
async function held(transaction) {
  const [record, keys] = await Promise.all([done(transaction.objectStore(SET).get(SET)), done(transaction.objectStore(PDFS).getAllKeys())]);
  return { rev: whole(record?.rev) ? record.rev : null, keys };
}

/** The bytes of the PDFs that are not in the store, read one after the other: before the transaction, which would end while they are awaited. */
async function bytesOf(files, keys) {
  const there = new Set(keys);
  const bytes = new Map();
  for (const item of files) if (item.stored === undefined || !there.has(item.stored)) bytes.set(item, await item.file.arrayBuffer());
  return bytes;
}

/** Puts the bytes that are new, deletes those no longer named, and puts the record: all in this transaction. */
function putAll(transaction, { files, make, bytes }, now) {
  let next = Math.max(-1, ...now.keys.filter(whole)) + 1;
  const keys = files.map((item) => (bytes.has(item) ? next++ : item.stored));
  const pdfs = transaction.objectStore(PDFS);
  files.forEach((item, at) => { if (bytes.has(item)) pdfs.put(bytes.get(item), keys[at]); });
  const named = new Set(keys);
  for (const key of now.keys) if (!named.has(key)) pdfs.delete(key);
  const rev = (now.rev ?? 0) + 1;
  transaction.objectStore(SET).put({ ...make(keys), format: FORMAT, rev, written: Date.now() }, SET);
  return { rev, keys };
}

/** A write broke off: nothing of it is written, the connection is given up, and a database made for it is not left empty. */
async function giveUp(transaction, db, fresh) {
  try {
    // Without this, what was put before the error would be written.
    transaction?.abort();
  } catch {
    // It is over already.
  }
  unhang();
  db?.close();
  if (fresh) await clear();
}

/**
 * Writes the list as it stands. `files`: `{ file, stored }` for each PDF, `stored` its key where
 * it was written before; `make(keys)` gives the record for these keys; `expect` is the revision
 * this tab wrote or read last, null where it expects nothing kept, 'any' to replace whatever is.
 * Bytes that are there are not written again; those no longer named are deleted. One transaction:
 * all of it or nothing. Returns `{ rev, keys }`, or throws a `KeepError`.
 */
export async function write({ files, make, expect }) {
  let db = null;
  let fresh = false;
  let transaction = null;
  try {
    fresh = !conn && (await listed()) === false;
    db = conn ?? await open(true);
    const before = await held(db.transaction([PDFS, SET]));
    // Kept by another tab since: this one does not write over it. Cleared by the browser: written anew.
    if (expect !== 'any' && before.rev !== null && before.rev !== expect) throw new KeepError('elsewhere');
    const bytes = await bytesOf(files, before.keys);
    transaction = db.transaction([PDFS, SET], 'readwrite');
    const now = await held(transaction);
    if (now.rev !== before.rev || now.keys.length !== before.keys.length) throw new KeepError('elsewhere');
    const result = putAll(transaction, { files, make, bytes }, now);
    const written = finished(transaction);
    // All of it is on its way: the browser finishes it, also where the tab is closed meanwhile.
    transaction.commit?.();
    await written;
    hang(db);
    return result;
  } catch (error) {
    await giveUp(transaction, db, fresh);
    throw whyOf(error);
  }
}

/**
 * Opens the connection {@link writeLast} writes through, for a kept list that was just opened:
 * else its first write would have to read the store before a change is on its way.
 */
export async function connect() {
  const db = conn ? null : await open(false);
  if (db) hang(db);
}

/**
 * The record alone, at once, and with it the bytes of PDFs that left the list (`gone`, their
 * keys): for a change that adds no PDF, also in the last moment before the tab is hidden or
 * closed. Nothing is awaited before the write is on its way, and the browser is told to finish
 * it without this page. Null where it cannot be done so; the promise tells whether it was written.
 */
export function writeLast(record, rev, gone = []) {
  if (!conn) return null;
  try {
    const transaction = conn.transaction([PDFS, SET], 'readwrite');
    for (const key of gone) transaction.objectStore(PDFS).delete(key);
    transaction.objectStore(SET).put({ ...record, format: FORMAT, rev, written: Date.now() }, SET);
    const written = finished(transaction).then(() => true, () => false);
    transaction.commit?.();
    return written;
  } catch {
    return null;
  }
}

/** Removes everything kept: the database itself. Resolves when it is gone, also where it was not there. */
export function clear() {
  unhang();
  return new Promise((resolve) => {
    try {
      const request = indexedDB.deleteDatabase(NAME);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

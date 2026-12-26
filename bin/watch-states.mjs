// The states `sectile watch` keeps of each PDF: when a PDF may be taken up, and the copy of it
// that becomes the current state, a build of its own or the rest of the one before.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { copyFile, mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { constants } from 'node:os';
import { join, resolve } from 'node:path';
import { getSystemErrorMap } from 'node:util';

/** The system's words for why a file operation failed. It has none of Node's for a full quota. */
const reasonOf = (error) => (error.errno === -constants.errno.EDQUOT
  ? 'disk quota exceeded' : getSystemErrorMap().get(error.errno)?.[1] ?? error.message);

async function hashOf(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

async function edges(file, size) {
  const handle = await open(file, 'r');
  try {
    const head = Buffer.alloc(Math.min(8, size));
    const tail = Buffer.alloc(Math.min(1024, size));
    await handle.read(head, 0, head.length, 0);
    await handle.read(tail, 0, tail.length, size - tail.length);
    return { head, tail };
  } finally {
    await handle.close();
  }
}

/**
 * Whether the build of a PDF still runs, by the files the options name: `done`, which a build
 * writes last, and `busy`, which exists while it runs. Both take `{name}` for the PDF's name
 * without ".pdf". Without them nothing but the PDF itself counts.
 */
export function buildWatcher({ done, busy }, stillBuilding) {
  const signals = [];
  if (done) signals.push({ kind: 'done', path: done });
  if (busy) signals.push({ kind: 'busy', path: busy });
  return (name, pdfTime) => {
    const stem = name.replace(/\.pdf$/i, '');
    return signals.some((signal) => {
      let file = { exists: false, mtimeMs: 0 };
      try {
        file = { exists: true, mtimeMs: statSync(resolve(signal.path.replaceAll('{name}', stem))).mtimeMs };
      } catch {
        // no such file
      }
      return stillBuilding(signal, pdfTime, file);
    });
  };
}

/**
 * The kept states of the PDFs of `folder`, as copies under `store`. `logic` is the built pure
 * logic; `appeared(name)` and `built(name, snapshot)` tell of a PDF seen for the first time
 * and of a new state of one; `log` is told why a PDF could not be copied.
 */
export function stateStore({ logic, folder, store, keep, merge: mergeSeconds, appeared, built, log }) {
  const { SnapshotRing, looksComplete, sameBuild, MERGE_MS } = logic;
  const mergeMs = mergeSeconds === undefined ? MERGE_MS : mergeSeconds * 1000;
  /**
   * `taken`: when the current state was taken up.
   * @type {Map<string, { name: string, dir: string, ring: any, settling: any, busy: boolean, next: number, taken: number, fields: any, failure: string | null }>}
   */
  const files = new Map();
  let dirs = 0;
  const pathOf = (entry, snapshot) => join(entry.dir, `${snapshot.id}.pdf`);

  async function entryOf(name) {
    let entry = files.get(name);
    if (entry) return entry;
    entry = { name, dir: join(store, String(dirs++)), ring: null, settling: undefined, busy: false, next: 0, taken: 0, fields: null, failure: null };
    await mkdir(entry.dir, { recursive: true });
    files.set(name, entry);
    return entry;
  }

  /** The copy of the file as it is now, or null while it is unfinished or written to. */
  async function copyOf(name, stamp, part) {
    await copyFile(join(folder, name), part);
    const copied = await stat(part);
    const after = await stat(join(folder, name));
    // Written to while it was copied: the next look takes it up again.
    if (after.size !== stamp.size || after.mtimeMs !== stamp.mtimeMs || copied.size !== stamp.size) return null;
    const { head, tail } = await edges(part, copied.size);
    if (!looksComplete(head, tail)) return null;
    return { hash: await hashOf(part), time: Math.round(stamp.mtimeMs) };
  }

  /** Records the copy as the current state, unless it holds nothing new. */
  async function record(entry, snapshot, part, atStart) {
    const now = Date.now();
    // What lay there at the start is a build of its own, however soon the next one follows.
    const taken = atStart ? -Infinity : now;
    if (!entry.ring) {
      entry.ring = new SnapshotRing(snapshot, keep);
      entry.next++;
      entry.taken = taken;
      await rename(part, pathOf(entry, snapshot));
      appeared(entry.name);
      return true;
    }
    const merge = sameBuild(entry, now, mergeMs);
    const { added, dropped } = merge ? entry.ring.replaceHead(snapshot) : entry.ring.add(snapshot);
    // The same bytes as before: no build, no notice.
    if (!added) return false;
    entry.next++;
    entry.taken = taken;
    await rename(part, pathOf(entry, snapshot));
    for (const old of dropped) await rm(pathOf(entry, old), { force: true });
    built(entry.name, snapshot);
    return true;
  }

  /** Copies the file as it is now and records it. True when a state was taken up. */
  async function capture(name, stamp, atStart) {
    if (files.get(name)?.busy) return false;
    const entry = await entryOf(name);
    entry.busy = true;
    const part = join(entry.dir, 'incoming.part');
    try {
      const copy = await copyOf(name, stamp, part);
      if (!copy) return false;
      const taken = await record(entry, { id: String(entry.next), ...copy }, part, atStart);
      entry.failure = null;
      return taken;
    } catch (error) {
      // A PDF that a build has just removed is no failure. Each other cause is told once.
      const reason = reasonOf(error);
      if (reason !== entry.failure && existsSync(join(folder, name))) {
        entry.failure = reason;
        log(`could not take up ${name}: ${reason}`);
      }
      return false;
    } finally {
      await rm(part, { force: true }).catch(() => {});
      entry.busy = false;
    }
  }

  return { files, pathOf, capture };
}

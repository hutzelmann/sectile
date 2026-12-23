/**
 * Bookkeeping for `sectile watch`: which states of a PDF are kept to compare with, and
 * when a file that is being rewritten has come to rest. Pure logic; the server in
 * `bin/sectile.mjs` does the file work.
 */

/** One kept state of a PDF. */
export interface Snapshot {
  id: string;
  /** Hash of the file's bytes. */
  hash: string;
  /** When the state was seen, in milliseconds since the epoch. */
  time: number;
}

/** Number of builds kept per PDF unless asked otherwise. */
export const DEFAULT_KEEP = 8;

/**
 * The states kept of one PDF: the state at the start, the last few builds, and one that
 * the reader pinned. A working view, not a history: old builds fall out.
 */
export class SnapshotRing {
  #start: Snapshot;
  readonly keep: number;
  #builds: Snapshot[] = [];
  #pinned: Snapshot | null = null;

  /** `keep` is the number of builds after the start that are kept; at least two. */
  constructor(start: Snapshot, keep: number = DEFAULT_KEEP) {
    this.#start = start;
    this.keep = Math.max(2, Math.floor(keep) || DEFAULT_KEEP);
  }

  /** The state the comparison "since the start" refers to. */
  get start(): Snapshot {
    return this.#start;
  }

  /**
   * Forgets everything but the current state, which becomes the new start: no builds, no
   * pin. Returns the states that fell out.
   */
  reset(): { dropped: Snapshot[] } {
    const head = this.head;
    const dropped = this.list().filter((snapshot) => snapshot !== head);
    this.#start = head;
    this.#builds = [];
    this.#pinned = null;
    return { dropped };
  }

  /** The current state of the file. */
  get head(): Snapshot {
    return this.#builds[this.#builds.length - 1] ?? this.#start;
  }

  /** The state before the current one, or null when nothing was built yet. */
  get previous(): Snapshot | null {
    if (this.#builds.length === 0) return null;
    return this.#builds[this.#builds.length - 2] ?? this.#start;
  }

  get pinned(): Snapshot | null {
    return this.#pinned;
  }

  /** All kept states, oldest first. */
  list(): Snapshot[] {
    const all = [this.#start, ...this.#builds];
    if (this.#pinned && !all.includes(this.#pinned)) all.splice(1, 0, this.#pinned);
    return all;
  }

  find(id: string): Snapshot | null {
    return this.list().find((snapshot) => snapshot.id === id) ?? null;
  }

  /**
   * Records a new state of the file. A state with the bytes of the current one is no
   * build and changes nothing. Returns whether it was added and which states fell out.
   */
  add(snapshot: Snapshot): { added: boolean; dropped: Snapshot[] } {
    if (snapshot.hash === this.head.hash) return { added: false, dropped: [] };
    this.#builds.push(snapshot);
    const dropped: Snapshot[] = [];
    while (this.#builds.length > this.keep) {
      const oldest = this.#builds.shift()!;
      if (oldest !== this.#pinned) dropped.push(oldest);
    }
    return { added: true, dropped };
  }

  /**
   * Takes a new state in the place of the current one, which belonged to the same build and is
   * no build of its own: what came before it and a pinned state stay. Returns whether it was
   * added and which state fell out.
   */
  replaceHead(snapshot: Snapshot): { added: boolean; dropped: Snapshot[] } {
    const head = this.head;
    if (snapshot.hash === head.hash) return { added: false, dropped: [] };
    if (this.#builds.length === 0) this.#start = snapshot;
    else this.#builds[this.#builds.length - 1] = snapshot;
    return { added: true, dropped: head === this.#pinned ? [] : [head] };
  }

  /**
   * Pins a kept state, so that it stays when it grows old. Pinning again moves the pin;
   * the state pinned before falls out if it is older than the builds kept. Returns null
   * when there is no state with this id.
   */
  pin(id: string): { dropped: Snapshot[] } | null {
    const snapshot = this.find(id);
    if (!snapshot) return null;
    const before = this.#pinned;
    this.#pinned = snapshot;
    const dropped = before && before !== snapshot && before !== this.#start && !this.#builds.includes(before)
      ? [before] : [];
    return { dropped };
  }
}

/** Size and modification time of a file, as far as they tell whether it is still written. */
export interface FileStamp {
  size: number;
  mtimeMs: number;
}

/** What is remembered about a watched file between two looks at it. */
export interface Settling {
  stamp: FileStamp;
  /** When this stamp was first seen. */
  since: number;
  /** True once this stamp has been reported as settled. */
  reported: boolean;
}

/** How long a file must stay as it is before it counts as written, in milliseconds. */
export const QUIET_MS = 500;

/**
 * Looks at a file again. `ready` is true exactly once per state of the file: when size and
 * modification time have not changed for `quietMs`. A build writes its PDF bit by bit;
 * announcing it earlier would show a broken file.
 */
export function settle(
  before: Settling | undefined, stamp: FileStamp, now: number, quietMs: number = QUIET_MS,
): { state: Settling; ready: boolean } {
  if (!before || before.stamp.size !== stamp.size || before.stamp.mtimeMs !== stamp.mtimeMs) {
    return { state: { stamp, since: now, reported: false }, ready: false };
  }
  if (before.reported || now - before.since < quietMs) return { state: before, ready: false };
  return { state: { ...before, reported: true }, ready: true };
}

/**
 * True when the first and the last bytes of a file look like a whole PDF: `%PDF-` at the
 * start and `%%EOF` near the end. `tail` is the last kilobyte or so.
 */
export function looksComplete(head: Uint8Array, tail: Uint8Array): boolean {
  const text = (bytes: Uint8Array) => String.fromCharCode(...bytes);
  return text(head.subarray(0, 5)) === '%PDF-' && text(tail.subarray(Math.max(0, tail.length - 1024))).includes('%%EOF');
}

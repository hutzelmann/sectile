import { describe, expect, it } from 'vitest';
import { isPlainPdfName } from '../../src/core/fileparam.js';
import { SnapshotRing, looksComplete, settle, type Snapshot } from '../../src/watch/logic/snapshots.js';

const snap = (id: string, hash = `hash-${id}`): Snapshot => ({ id, hash, time: Number(id) * 1000 });
const ids = (ring: SnapshotRing): string[] => ring.list().map((snapshot) => snapshot.id);

describe('snapshot ring', () => {
  it('starts with the start state as the current one and no previous build', () => {
    const ring = new SnapshotRing(snap('0'));
    expect(ring.head.id).toBe('0');
    expect(ring.previous).toBeNull();
    expect(ring.pinned).toBeNull();
    expect(ids(ring)).toEqual(['0']);
  });

  it('knows the current and the previous build', () => {
    const ring = new SnapshotRing(snap('0'));
    expect(ring.add(snap('1'))).toEqual({ added: true, dropped: [] });
    expect([ring.head.id, ring.previous?.id]).toEqual(['1', '0']);
    ring.add(snap('2'));
    expect([ring.head.id, ring.previous?.id]).toEqual(['2', '1']);
  });

  it('adds nothing for a build with the bytes of the current state', () => {
    const ring = new SnapshotRing(snap('0', 'same'));
    expect(ring.add(snap('1', 'same'))).toEqual({ added: false, dropped: [] });
    expect(ids(ring)).toEqual(['0']);
    ring.add(snap('2', 'other'));
    expect(ring.add(snap('3', 'other')).added).toBe(false);
    // The bytes of an older state are a build again: the file went back.
    expect(ring.add(snap('4', 'same')).added).toBe(true);
    expect(ids(ring)).toEqual(['0', '2', '4']);
  });

  it('is bounded: the oldest builds fall out, the start state stays', () => {
    const ring = new SnapshotRing(snap('0'), 3);
    const dropped: string[] = [];
    for (let i = 1; i <= 6; i++) dropped.push(...ring.add(snap(String(i))).dropped.map((s) => s.id));
    expect(ids(ring)).toEqual(['0', '4', '5', '6']);
    expect(dropped).toEqual(['1', '2', '3']);
    expect(ring.find('2')).toBeNull();
    expect(ring.find('0')?.id).toBe('0');
  });

  it('keeps a pinned state when it grows older than the builds kept', () => {
    const ring = new SnapshotRing(snap('0'), 2);
    ring.add(snap('1'));
    expect(ring.pin('1')).toEqual({ dropped: [] });
    const dropped: string[] = [];
    for (let i = 2; i <= 5; i++) dropped.push(...ring.add(snap(String(i))).dropped.map((s) => s.id));
    expect(ids(ring)).toEqual(['0', '1', '4', '5']);
    expect(dropped).toEqual(['2', '3']);
    expect(ring.pinned?.id).toBe('1');
  });

  it('resets to the current state: no builds, no pin, a new start', () => {
    const ring = new SnapshotRing(snap('0'), 2);
    ring.add(snap('1'));
    ring.pin('1');
    for (const id of ['2', '3', '4']) ring.add(snap(id));
    expect(ring.reset().dropped.map((s) => s.id)).toEqual(['0', '1', '3']);
    expect(ring.list().map((s) => s.id)).toEqual(['4']);
    expect(ring.start.id).toBe('4');
    expect(ring.head.id).toBe('4');
    expect(ring.previous).toBeNull();
    expect(ring.pinned).toBeNull();
    // Life goes on from there.
    ring.add(snap('5'));
    expect(ring.previous?.id).toBe('4');
    expect(new SnapshotRing(snap('0')).reset().dropped).toEqual([]);
  });

  it('moves the pin and lets the old pinned state go when it is out of the ring', () => {
    const ring = new SnapshotRing(snap('0'), 2);
    ring.add(snap('1'));
    ring.pin('1');
    for (let i = 2; i <= 4; i++) ring.add(snap(String(i)));
    expect(ring.pin('4')).toEqual({ dropped: [snap('1')] });
    expect(ids(ring)).toEqual(['0', '3', '4']);
    // A pin moved between states that are still kept drops nothing.
    expect(ring.pin('3')).toEqual({ dropped: [] });
    expect(ring.pin('0')).toEqual({ dropped: [] });
    expect(ring.pin('0')).toEqual({ dropped: [] });
  });

  it('refuses to pin what it does not hold', () => {
    const ring = new SnapshotRing(snap('0'));
    expect(ring.pin('7')).toBeNull();
    expect(ring.pinned).toBeNull();
  });

  it('keeps at least two builds, so that there is a previous one', () => {
    const ring = new SnapshotRing(snap('0'), 0);
    for (let i = 1; i <= 4; i++) ring.add(snap(String(i)));
    expect(ring.keep).toBeGreaterThanOrEqual(2);
    expect(ring.previous?.id).toBe('3');
  });
});

describe('waiting for a file to be written', () => {
  const stamp = (size: number, mtimeMs = 1) => ({ size, mtimeMs });

  it('reports a file once, after it has been quiet', () => {
    let { state, ready } = settle(undefined, stamp(10), 0);
    expect(ready).toBe(false);
    ({ state, ready } = settle(state, stamp(10), 300));
    expect(ready).toBe(false);
    ({ state, ready } = settle(state, stamp(10), 500));
    expect(ready).toBe(true);
    ({ state, ready } = settle(state, stamp(10), 5000));
    expect(ready).toBe(false);
  });

  it('starts waiting again whenever size or time change', () => {
    let { state, ready } = settle(undefined, stamp(10), 0);
    ({ state, ready } = settle(state, stamp(20), 400));
    ({ state, ready } = settle(state, stamp(20), 800));
    expect(ready).toBe(false);
    ({ state, ready } = settle(state, stamp(20, 2), 900));
    ({ state, ready } = settle(state, stamp(20, 2), 1399));
    expect(ready).toBe(false);
    ({ state, ready } = settle(state, stamp(20, 2), 1400));
    expect(ready).toBe(true);
    // The next build of the same file is reported again.
    ({ state, ready } = settle(state, stamp(30, 3), 2000));
    ({ state, ready } = settle(state, stamp(30, 3), 2600));
    expect(ready).toBe(true);
  });

  it('tells a whole PDF from a half-written one', () => {
    const bytes = (text: string) => new TextEncoder().encode(text);
    expect(looksComplete(bytes('%PDF-1.5\n'), bytes('trailer\nstartxref\n123\n%%EOF\n'))).toBe(true);
    expect(looksComplete(bytes('%PDF-1.5\n'), bytes('endstream\nendobj\n12 0 obj'))).toBe(false);
    expect(looksComplete(bytes('<html>'), bytes('%%EOF\n'))).toBe(false);
    expect(looksComplete(bytes(''), bytes(''))).toBe(false);
    // The end mark must be near the end, not anywhere.
    expect(looksComplete(bytes('%PDF-1.5\n'), bytes(`%%EOF\n${'x'.repeat(2000)}`))).toBe(false);
  });
});

describe('file names the watch server serves', () => {
  it('accepts plain PDF names only', () => {
    expect(isPlainPdfName('deck.pdf')).toBe(true);
    expect(isPlainPdfName('crs handout.PDF')).toBe(true);
    for (const name of ['../deck.pdf', 'a/b.pdf', 'a\\b.pdf', '.hidden.pdf', 'deck.txt', 'deck.pdf?x', '%2e%2e.pdf', 'c:deck.pdf', '']) {
      expect(isPlainPdfName(name)).toBe(false);
    }
  });
});

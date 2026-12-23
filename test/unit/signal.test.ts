import { describe, expect, it } from 'vitest';
import { MERGE_MS, sameBuild, stillBuilding } from '../../src/watch/logic/signal.js';
import { SnapshotRing, type Snapshot } from '../../src/watch/logic/snapshots.js';

const missing = { exists: false, mtimeMs: 0 };
const at = (mtimeMs: number) => ({ exists: true, mtimeMs });

describe('the build signal', () => {
  it('waits for nothing but the PDF by default', () => {
    expect(stillBuilding({ kind: 'quiet' }, 100, at(50))).toBe(false);
  });

  it('waits while the PDF is newer than the file written last', () => {
    const done = { kind: 'done', path: '{name}.done' } as const;
    expect(stillBuilding(done, 100, at(50))).toBe(true);
    expect(stillBuilding(done, 100, at(100))).toBe(false);
    expect(stillBuilding(done, 100, missing)).toBe(false);
  });

  it('waits while the busy file exists, however old', () => {
    const busy = { kind: 'busy', path: '.building' } as const;
    expect(stillBuilding(busy, 100, at(50))).toBe(true);
    expect(stillBuilding(busy, 100, missing)).toBe(false);
  });

  it('counts states close together as one build', () => {
    expect(sameBuild({ taken: 1000 }, 1000 + MERGE_MS - 1, MERGE_MS)).toBe(true);
    expect(sameBuild({ taken: 1000 }, 1000 + MERGE_MS, MERGE_MS)).toBe(false);
    expect(sameBuild({ taken: 1000 }, 1000, 0)).toBe(false);
    expect(sameBuild({ taken: -Infinity }, 1000, MERGE_MS)).toBe(false);
  });
});

describe('replacing the current state', () => {
  const state = (id: string, hash = id): Snapshot => ({ id, hash, time: Number(id) });
  const ids = (ring: SnapshotRing) => ring.list().map((snapshot) => snapshot.id);

  it('keeps what came before and counts no further build', () => {
    const ring = new SnapshotRing(state('0'));
    ring.add(state('1'));
    ring.add(state('2'));
    const { added, dropped } = ring.replaceHead(state('3'));
    expect([added, dropped.map((snapshot) => snapshot.id)]).toEqual([true, ['2']]);
    expect(ids(ring)).toEqual(['0', '1', '3']);
    expect(ring.previous?.id).toBe('1');
    expect(ring.find('2')).toBeNull();
  });

  it('takes the place of a first state that was no build yet', () => {
    const ring = new SnapshotRing(state('0'));
    expect(ring.replaceHead(state('1')).dropped.map((snapshot) => snapshot.id)).toEqual(['0']);
    expect(ids(ring)).toEqual(['1']);
    expect(ring.previous).toBeNull();
  });

  it('keeps a pinned state', () => {
    const ring = new SnapshotRing(state('0'));
    ring.add(state('1'));
    ring.pin('1');
    expect(ring.replaceHead(state('2')).dropped).toEqual([]);
    expect(ring.pinned?.id).toBe('1');
    expect(ring.find('1')).not.toBeNull();
    expect(ring.head.id).toBe('2');
  });

  it('changes nothing for the same bytes', () => {
    const ring = new SnapshotRing(state('0'));
    expect(ring.replaceHead(state('1', '0'))).toEqual({ added: false, dropped: [] });
    expect(ring.head.id).toBe('0');
  });
});

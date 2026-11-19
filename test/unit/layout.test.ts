import { describe, expect, it } from 'vitest';
import { buildModel, type RawDocument, type RawOutlineItem } from '../../src/core/model.js';
import { computeLayout, rowAt, type LayoutInput, type Row } from '../../src/core/layout.js';

const leaf = (title: string, page: number): RawOutlineItem => ({ title, page, children: [] });
const labels = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));

/** Chapter A with two sections of three slides, chapter B with two slides, one top-level slide at the end. */
const doc: RawDocument = {
  numPages: 10, labels: ['1', '2', '3', '3', '3', '4', '5', '6', '7', '8'], title: null,
  outline: [
    { title: 'A', page: 0, children: [
      { title: 'A1', page: 0, children: [leaf('a', 0), leaf('b', 1), leaf('c', 2)] },
      { title: 'A2', page: 5, children: [leaf('d', 5)] },
      leaf('e', 6),
    ] },
    { title: 'B', page: 7, children: [leaf('f', 7)] },
    leaf('g', 9),
  ],
};
const model = buildModel(doc, { leafBookmarks: 'title' });

const layout = (over: Partial<LayoutInput> = {}) => computeLayout({
  model, rowWidth: 430, tileWidth: 100, gap: 10, aspect: 0.5, captionHeight: 20,
  headingHeights: [40, 30], breakHeight: 10, collapsed: new Set(), unfolded: new Set(), expandAll: false,
  matches: null, shownHeadings: null, ...over,
});
const describeRows = (rows: Row[]) => rows.map((row) =>
  row.kind === 'heading' ? `H:${row.heading.title}` : row.kind === 'break' ? '--'
    : row.kind === 'ghost' ? `(none in ${row.heading.title})` : row.tiles.map((t) => t.frame.label + (t.whole ? '' : `.${t.step}`)).join(' '));

describe('layout', () => {
  it('places headings and tiles in reading order with exact positions', () => {
    const result = layout();
    expect(result.columns).toBe(4);
    expect(result.tileHeight).toBe(70);
    expect(describeRows(result.rows)).toEqual(['H:A', 'H:A1', '1 2 3', 'H:A2', '4', '--', '5', 'H:B', '6 7', '--', '8']);
    expect(result.rows.map((row) => row.top)).toEqual([0, 40, 70, 150, 180, 260, 270, 350, 390, 470, 480]);
    expect(result.height).toBe(560);
    expect(result.rowOfFrame[2]).toBe(2);
    expect(result.rowOfHeading[model.headings.find((h) => h.title === 'B')!.id]).toBe(7);
  });

  it('separates frames that return to an outer section or to none (scenario: Slide after the last subsection)', () => {
    const rows = describeRows(layout().rows);
    // Slide 5 belongs to chapter A, not to section A2; slide 8 belongs to no section.
    expect(rows.slice(4, 7)).toEqual(['4', '--', '5']);
    expect(rows.slice(-2)).toEqual(['--', '8']);
    expect(describeRows(layout({ breakHeight: 0 }).rows).includes('--')).toBe(false);
  });

  it('hides what lies under a collapsed heading, but not what belongs to its parent', () => {
    const a2 = model.headings.find((h) => h.title === 'A2')!;
    expect(describeRows(layout({ collapsed: new Set([a2.id]) }).rows))
      .toEqual(['H:A', 'H:A1', '1 2 3', 'H:A2', '--', '5', 'H:B', '6 7', '--', '8']);
    const a = model.headings.find((h) => h.title === 'A')!;
    const collapsed = layout({ collapsed: new Set([a.id]) });
    expect(describeRows(collapsed.rows)).toEqual(['H:A', 'H:B', '6 7', '--', '8']);
    expect(collapsed.rowOfFrame[0]).toBe(-1);
    expect(collapsed.rows[0]).toMatchObject({ collapsed: true });
  });

  it('unfolds overlay steps across rows (scenarios: Unfolding one frame, Expand all)', () => {
    const one = layout({ unfolded: new Set([2]) });
    expect(describeRows(one.rows).slice(2, 4)).toEqual(['1 2 3.0 3.1', '3.2']);
    expect(one.rowOfFrame[2]).toBe(2);
    const all = layout({ expandAll: true });
    expect(all.rows.flatMap((row) => (row.kind === 'tiles' ? row.tiles : []))).toHaveLength(10);
  });

  it('shows the last step on a collapsed frame (scenario: Collapsed frame)', () => {
    const row = layout().rows[2];
    expect(row.kind === 'tiles' && row.tiles[2]).toMatchObject({ step: 2, whole: true });
  });

  it('keeps only matching frames and their headings', () => {
    const b = model.headings.find((h) => h.title === 'B')!;
    const result = layout({ matches: new Set([6]), shownHeadings: new Set([b.id]) });
    expect(describeRows(result.rows)).toEqual(['H:B', '7']);
    expect(layout({ matches: new Set(), shownHeadings: new Set() }).rows).toEqual([]);
  });

  it('keeps empty sections with a placeholder when asked (scenario: Sections kept)', () => {
    // Slide 7 (index 6) of chapter B matches; nothing in A1, A2 or A itself does.
    const result = layout({ matches: new Set([6]), shownHeadings: new Set(), keepEmptySections: true });
    expect(describeRows(result.rows)).toEqual([
      'H:A', 'H:A1', '(none in A1)', 'H:A2', '(none in A2)', '--', '(none in A)', 'H:B', '7',
    ]);
    const ghost = result.rows[2];
    expect(ghost.height).toBe(result.tileHeight);
    expect(result.rows[3].top).toBe(ghost.top + result.tileHeight + 10);
    // A section with one matching slide of its own gets no placeholder; slide 6 is just hidden.
    expect(describeRows(result.rows).filter((r) => r.includes('none in B'))).toEqual([]);
  });

  it('gives a kept section one placeholder, not one per slide, and none when collapsed', () => {
    const none = layout({ matches: new Set(), shownHeadings: new Set(), keepEmptySections: true });
    expect(describeRows(none.rows)).toEqual([
      'H:A', 'H:A1', '(none in A1)', 'H:A2', '(none in A2)', '--', '(none in A)', 'H:B', '(none in B)',
    ]);
    const a1 = model.headings.find((h) => h.title === 'A1')!;
    const folded = layout({ matches: new Set(), shownHeadings: new Set(), keepEmptySections: true, collapsed: new Set([a1.id]) });
    expect(describeRows(folded.rows).slice(0, 4)).toEqual(['H:A', 'H:A1', 'H:A2', '(none in A2)']);
    // Without a filter the option changes nothing.
    expect(describeRows(layout({ keepEmptySections: true }).rows)).toEqual(describeRows(layout().rows));
  });

  it('gives each chapter one band from its heading to the next chapter (scenario: Chapter sizes)', () => {
    const result = layout();
    // Rows: H:A H:A1 [1 2 3] H:A2 [4] -- [5] H:B [6 7] -- [8]
    expect(result.bands.map((b) => [b.chapter.title, b.index, b.top, b.height])).toEqual([
      ['A', 0, 0, 350],   // up to the heading of B, the divider before slide 5 included
      ['B', 1, 350, 120], // ends at the divider before the top-level slide 8
    ]);
    // Slide 8 belongs to no chapter: nothing covers it.
    expect(result.bands[1].top + result.bands[1].height).toBe(result.rows[9].top);
  });

  it('keeps the colour index of a chapter under a filter and when folded', () => {
    const b = model.headings.find((h) => h.title === 'B')!;
    const filtered = layout({ matches: new Set([6]), shownHeadings: new Set([b.id]) });
    expect(filtered.bands.map((band) => [band.chapter.title, band.index])).toEqual([['B', 1]]);
    expect(filtered.bands[0]).toMatchObject({ top: 0, height: filtered.height });
    const a = model.headings.find((h) => h.title === 'A')!;
    const folded = layout({ collapsed: new Set([a.id]) });
    expect(folded.bands[0]).toMatchObject({ top: 0, height: 40, index: 0 });
    expect(layout({ model: buildModel({ numPages: 2, labels: null, outline: [], title: null }) }).bands).toEqual([]);
  });

  it('finds the row at a height', () => {
    const { rows } = layout();
    expect(rowAt(rows, -5)).toBe(0);
    expect(rowAt(rows, 0)).toBe(0);
    expect(rowAt(rows, 69)).toBe(1);
    expect(rowAt(rows, 70)).toBe(2);
    expect(rowAt(rows, 10_000)).toBe(rows.length - 1);
  });

  it('handles an empty document and a single page', () => {
    const empty = buildModel({ numPages: 0, labels: null, outline: [], title: null });
    expect(layout({ model: empty })).toMatchObject({ rows: [], height: 0 });
    const single = buildModel({ numPages: 1, labels: labels(1), outline: [], title: null });
    expect(describeRows(layout({ model: single }).rows)).toEqual(['1']);
    // A row narrower than one tile still holds one tile per row.
    expect(layout({ model: single, rowWidth: 50 }).columns).toBe(1);
  });
});

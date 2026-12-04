import { describe, expect, it } from 'vitest';
import { buildModel, type RawDocument, type RawOutlineItem } from '../../src/core/model.js';
import { computeLayout, fitsFolder, inFolder, isGroup, rowAt, rowOwner, titleNumber, type LayoutInput, type Row } from '../../src/core/layout.js';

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
  headingHeights: [24, 40, 30], breakHeight: 10, collapsed: new Set(), unfolded: new Set(), expandAll: false,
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

  it('gives each chapter a band of its own across parts; a part stands on the plain background', () => {
    const parted = buildModel({
      numPages: 8, labels: labels(8), title: null,
      outline: [
        { title: '0. Organization', page: 0, children: [leaf('0.1 Contact', 1)] },
        { title: 'Part I · Basics', page: 2, children: [
          { title: '1. Principles', page: 2, children: [leaf('1.1 Terms', 3)] },
          { title: '2. Methods', page: 4, children: [leaf('2.1 Reviews', 4)] },
        ] },
        { title: 'Part II · Practice', page: 5, children: [
          { title: '3. Tools', page: 5, children: [leaf('3.1 Sextants', 5)] },
        ] },
        { title: '4. Wrap-Up', page: 6, children: [leaf('4.1 Review', 7)] },
      ],
    }, { leafBookmarks: 'heading' });
    expect(parted.parts).toBe(true);
    expect(parted.headings.map((h) => [h.title, h.rank])).toEqual([
      ['0. Organization', 1], ['0.1 Contact', 2], ['Part I · Basics', 0], ['1. Principles', 1], ['1.1 Terms', 2],
      ['2. Methods', 1], ['2.1 Reviews', 2], ['Part II · Practice', 0], ['3. Tools', 1], ['3.1 Sextants', 2],
      ['4. Wrap-Up', 1], ['4.1 Review', 2],
    ]);
    const result = layout({ model: parted, headingHeights: [24, 40, 30, 20] });
    expect(result.bands.map((b) => [b.chapter.title, b.index])).toEqual([
      ['0. Organization', 0], ['1. Principles', 1], ['2. Methods', 2], ['3. Tools', 3], ['4. Wrap-Up', 4],
    ]);
    // The band of "2. Methods" ends where the row of the second part begins.
    const part2 = parted.headings.find((h) => h.title === 'Part II · Practice')!;
    expect(result.bands[2].top + result.bands[2].height).toBe(result.rows[result.rowOfHeading[part2.id]].top);
    // A deck without parts keeps ranks equal to depths.
    expect(model.parts).toBe(false);
    expect(model.headings.every((h) => h.rank === h.level)).toBe(true);
    expect(model.chapters).toEqual(model.roots);
  });

  it('makes groups of subsections only, also below a part: a section without subsections keeps its row', () => {
    // Part I > 1. Intro > 1.1 Setup > 1.1.1, 1.1.2; 1.2 Law (no subsections). Outline levels are
    // one deeper than without the part, so 1.2 stands at the level a subsection has elsewhere.
    const parted = buildModel({
      numPages: 7, labels: labels(7), title: null,
      outline: [
        { title: 'Part I · Foundations', page: 0, children: [
          { title: '1. Intro', page: 0, children: [
            { title: '1.1 Setup', page: 0, children: [
              { title: '1.1.1 Sandbox', page: 1, children: [leaf('s', 1), leaf('t', 2)] },
              { title: '1.1.2 Examples', page: 3, children: [leaf('u', 3)] },
            ] },
            { title: '1.2 Law', page: 4, children: [leaf('v', 4), leaf('w', 5), leaf('x', 6)] },
          ] },
        ] },
      ],
    }, { leafBookmarks: 'title' });
    const law = parted.headings.find((h) => h.title === '1.2 Law')!;
    const sandbox = parted.headings.find((h) => h.title === '1.1.1 Sandbox')!;
    expect([law.level, law.rank]).toEqual([3, 2]);
    expect(isGroup(law)).toBe(false);
    expect(isGroup(sandbox)).toBe(true);
    const result = layout({ model: parted, rowWidth: 1000, headingHeights: [24, 40, 30, 20] });
    // 1.2 gets a heading row like 1.1, no tray; 1.1.1 and 1.1.2 lie on trays in one row.
    expect(describeRows(result.rows)).toEqual(['H:Part I · Foundations', 'H:1. Intro', 'H:1.1 Setup', '1 2 3 4', 'H:1.2 Law', '5 6 7']);
    const tiles = result.rows.filter((row) => row.kind === 'tiles');
    expect(tiles[0].kind === 'tiles' && tiles[0].parts.map((p) => p.heading.title)).toEqual(['1.1.1 Sandbox', '1.1.2 Examples']);
    expect(tiles[1].kind === 'tiles' && tiles[1].parts).toEqual([]);
  });

  it('finds the row at a height', () => {
    const { rows } = layout();
    expect(rowAt(rows, -5)).toBe(0);
    expect(rowAt(rows, 0)).toBe(0);
    expect(rowAt(rows, 69)).toBe(1);
    expect(rowAt(rows, 70)).toBe(2);
    expect(rowAt(rows, 10_000)).toBe(rows.length - 1);
  });

  it('gives a deck without level 3 no lanes and no trays (scenario: Deck without level 3)', () => {
    for (const row of layout({ laneHeight: 24 }).rows) {
      if (row.kind === 'tiles') expect(row).toMatchObject({ lane: 0, parts: [], height: 70 });
    }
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

/**
 * Chapter C with section S: `own` slides of the section, then groups G1, G2, … of the given
 * sizes at level 3, then `tail` slides that belong to the section again.
 */
function grouped(own: number, sizes: number[], tail = 0): RawDocument {
  let page = 0;
  const slides = (n: number) => Array.from({ length: n }, () => leaf(`s${page + 1}`, page++));
  const section: RawOutlineItem = { title: 'S', page: 0, children: slides(own) };
  sizes.forEach((size, i) => {
    const first = page;
    section.children.push({ title: `G${i + 1}`, page: first, children: slides(size) });
  });
  section.children.push(...slides(tail));
  return { numPages: page, labels: labels(page), title: null, outline: [{ title: 'C', page: 0, children: [section] }] };
}

describe('layout of groups', () => {
  const lay = (raw: RawDocument, columns: number, over: Partial<LayoutInput> = {}) => {
    const model = buildModel(raw, { leafBookmarks: 'title' });
    const result = computeLayout({
      model, rowWidth: columns * 110 - 10, tileWidth: 100, gap: 10, aspect: 0.5, captionHeight: 20,
      headingHeights: [24, 40, 30], breakHeight: 10, laneHeight: 24, collapsed: new Set(), unfolded: new Set(),
      expandAll: false, matches: null, shownHeadings: null, ...over,
    });
    const id = (title: string) => model.headings.find((h) => h.title === title)!.id;
    return { model, result, id, rows: describeRows(result.rows), tiles: result.rows.filter((row) => row.kind === 'tiles') };
  };
  const parts = (row: Row) => (row.kind === 'tiles' ? row.parts : [])
    .map((p) => `${p.heading.title} ${p.from}-${p.to}${p.first ? ' first' : ''}${p.last ? ' last' : ''}${p.joined >= 0 ? ` joined ${p.joined}` : ''}`);

  it('puts short groups into one row (scenario: Two groups in one row)', () => {
    const { result, rows, id } = lay(grouped(0, [2, 2]), 5);
    expect(result.columns).toBe(5);
    expect(rows).toEqual(['H:C', 'H:S', '1 2 3 4']);
    expect(parts(result.rows[2])).toEqual(['G1 0-1 first last', 'G2 2-3 first last']);
    // The row carries a lane for the names; the names are no rows.
    expect(result.rows[2]).toMatchObject({ top: 70, lane: 24, height: 94 });
    expect(result.height).toBe(70 + 94 + 10);
    expect([result.rowOfHeading[id('G1')], result.rowOfHeading[id('G2')]]).toEqual([2, 2]);
    expect(result.rowOfFrame[2]).toBe(2);
  });

  it('lets the first group follow the slides of its section (scenario: After the section\'s own slides)', () => {
    const { result, rows, id } = lay(grouped(4, [2]), 5);
    expect(rows).toEqual(['H:C', 'H:S', '1 2 3 4 5', '6']);
    expect(parts(result.rows[2])).toEqual(['G1 4-4 first']);
    expect(parts(result.rows[3])).toEqual(['G1 0-0 last']);
    expect(result.rows.slice(2).map((row) => [row.top, row.height])).toEqual([[70, 94], [174, 94]]);
    expect(result.rowOfHeading[id('G1')]).toBe(2);
  });

  it('keeps a lane out of rows that hold no part of a group (scenario: Row without a group)', () => {
    const { result, rows } = lay(grouped(6, [2]), 5);
    expect(rows).toEqual(['H:C', 'H:S', '1 2 3 4 5', '6 7 8']);
    expect(result.rows[2]).toMatchObject({ lane: 0, height: 70, parts: [] });
    expect(result.rows[3]).toMatchObject({ top: 150, lane: 24, height: 94 });
    expect(parts(result.rows[3])).toEqual(['G1 1-2 first last']);
  });

  it('gives a heading of level 3 with sub-headings a row (scenario: Heading of level 3 with sub-headings)', () => {
    const raw: RawDocument = {
      numPages: 6, labels: labels(6), title: null,
      outline: [{ title: 'C', page: 0, children: [{ title: 'S', page: 0, children: [
        { title: 'T', page: 0, children: [
          { title: 'U1', page: 0, children: [leaf('a', 0), leaf('b', 1)] },
          { title: 'U2', page: 2, children: [leaf('c', 2), leaf('d', 3)] },
        ] },
        { title: 'G', page: 4, children: [leaf('e', 4), leaf('f', 5)] },
      ] }] }],
    };
    const { result, rows } = lay(raw, 5);
    // Scenario "Group after a deeper heading": G does not go on in the row of U2.
    expect(rows).toEqual(['H:C', 'H:S', 'H:T', '1 2 3 4', '5 6']);
    expect(parts(result.rows[3])).toEqual(['U1 0-1 first last', 'U2 2-3 first last']);
    expect(parts(result.rows[4])).toEqual(['G 0-1 first last']);
    // A heading of level 3 takes the height of the deepest level given.
    expect(result.rows[2]).toMatchObject({ kind: 'heading', top: 70, height: 30 });
  });

  it('keeps a heading without slides of its own in a row', () => {
    // X points at the slide that G takes; its only bookmark leads nowhere.
    const raw: RawDocument = {
      numPages: 2, labels: labels(2), title: null,
      outline: [{ title: 'C', page: 0, children: [{ title: 'S', page: 0, children: [
        { title: 'X', page: 0, children: [{ title: 'gone', page: null, children: [] }] },
        { title: 'G', page: 0, children: [leaf('a', 0), leaf('b', 1)] },
      ] }] }],
    };
    const { result, rows } = lay(raw, 5);
    expect(rows).toEqual(['H:C', 'H:S', 'H:X', '1 2']);
    expect(parts(result.rows[3])).toEqual(['G 0-1 first last']);
  });

  it('starts a row below a divider for a slide of the section after its last group', () => {
    const { result, rows } = lay(grouped(0, [2, 2], 1), 5);
    expect(rows).toEqual(['H:C', 'H:S', '1 2 3 4', '--', '5']);
    expect(result.rows[4]).toMatchObject({ lane: 0, parts: [] });
  });

  it('goes on at the start of the next row (scenario: Line break inside a group)', () => {
    const { result, rows } = lay(grouped(0, [2, 2]), 3);
    expect(rows).toEqual(['H:C', 'H:S', '1 2 3', '4']);
    expect(parts(result.rows[2])).toEqual(['G1 0-1 first last', 'G2 2-2 first']);
    // The second part stands under the first group, not under its own first part.
    expect(parts(result.rows[3])).toEqual(['G2 0-0 last']);
    expect(result.rows[2]).toMatchObject({ parts: [{ joinsNext: false }, { joinsNext: false }] });
  });

  it('joins the parts of a group over several rows (scenario: Group longer than a row)', () => {
    const { result, rows, id } = lay(grouped(0, [2, 12, 1]), 5);
    expect(rows).toEqual(['H:C', 'H:S', '1 2 3 4 5', '6 7 8 9 10', '11 12 13 14 15']);
    expect(parts(result.rows[2])).toEqual(['G1 0-1 first last', 'G2 2-4 first']);
    expect(parts(result.rows[3])).toEqual(['G2 0-4 joined 2']);
    expect(parts(result.rows[4])).toEqual(['G2 0-3 last joined 0', 'G3 4-4 first last']);
    // The second row lies wholly below the group's first part: no lane, no name, a gap below
    // the tiles above as between any two rows of tiles. The third names the group that starts.
    expect(result.rows.slice(2).map((row) => (row.kind === 'tiles' ? row.lane : -1))).toEqual([24, 0, 24]);
    expect(result.rows.slice(2).map((row) => [row.top, row.height])).toEqual([[70, 94], [174, 70], [254, 94]]);
    // Each part knows whether the one below is joined to it.
    const long = result.rows.slice(2).map((row) => (row.kind === 'tiles' ? row.parts : []).find((p) => p.heading.title === 'G2')!);
    expect(long.map((p) => p.joinsNext)).toEqual([true, true, false]);
    expect([result.rowOfHeading[id('G2')], result.rowOfHeading[id('G3')]]).toEqual([2, 4]);
    expect(result.bands).toMatchObject([{ top: 0, height: result.height }]);
  });

  it('names a group again where it goes on apart from its start (scenario: Name repeated after a line break)', () => {
    // G2 starts in the last place of a row and goes on in the first of the next: not below itself.
    const { result } = lay(grouped(0, [4, 2]), 5);
    expect(parts(result.rows[2])).toEqual(['G1 0-3 first last', 'G2 4-4 first']);
    expect(parts(result.rows[3])).toEqual(['G2 0-0 last']);
    expect(result.rows[3]).toMatchObject({ lane: 24, height: 94 });
    // One place more and it stands below its start: joined, and it needs no name.
    const below = lay(grouped(0, [4, 6]), 5);
    expect(parts(below.result.rows[3])).toEqual(['G2 0-4 last joined 4']);
    expect(below.result.rows[3]).toMatchObject({ lane: 0, height: 70 });
  });

  it('draws a row with a lane closer to the tiles above it, not to a heading', () => {
    const { result } = lay(grouped(6, [2, 12, 1]), 5, { lanePull: 4 });
    // H:C, H:S, five slides of the section, then a row with its sixth slide and two groups.
    expect(describeRows(result.rows)).toEqual(['H:C', 'H:S', '1 2 3 4 5', '6 7 8 9 10', '11 12 13 14 15', '16 17 18 19 20', '21']);
    const rows = result.rows.slice(2).map((row) => (row.kind === 'tiles' ? [row.top, row.lane, row.height] : []));
    expect(rows).toEqual([
      [70, 0, 70],     // below the heading
      [146, 24, 94],   // 70 + 70 + 10 - 4: a lane, pulled up by 4
      [250, 0, 70],    // wholly inside G2: the plain gap
      [330, 0, 70],
      [406, 24, 94],   // G3 starts: pulled up again
    ]);
    expect(result.height).toBe(406 + 94 + 10);
    // Right below a heading there is no gap to give up.
    const first = lay(grouped(0, [2, 2]), 5, { lanePull: 4 });
    expect(first.result.rows[2]).toMatchObject({ top: 70, lane: 24 });
    // The pull is never more than the gap.
    const much = lay(grouped(6, [2]), 5, { lanePull: 99 });
    expect(much.result.rows[3]).toMatchObject({ top: 140, lane: 24 });
  });

  it('keeps the unfolded steps of a slide on the tray of its group', () => {
    const raw = grouped(0, [2, 2]);
    // The second slide of G1 gets three steps.
    const stepped: RawDocument = { ...raw, numPages: 6, labels: ['1', '2', '2', '2', '3', '4'],
      outline: [{ title: 'C', page: 0, children: [{ title: 'S', page: 0, children: [
        { title: 'G1', page: 0, children: [leaf('a', 0), leaf('b', 1)] },
        { title: 'G2', page: 4, children: [leaf('c', 4), leaf('d', 5)] },
      ] }] }] };
    const { result, rows } = lay(stepped, 5, { unfolded: new Set([1]) });
    expect(rows).toEqual(['H:C', 'H:S', '1 2.0 2.1 2.2 3', '4']);
    expect(parts(result.rows[2])).toEqual(['G1 0-3 first last', 'G2 4-4 first']);
  });

  const cells = (row: Row) => (row.kind === 'tiles' ? row.cells : [])
    .map((cell) => (cell.kind === 'tile' ? cell.tile.frame.label
      : `${cell.kind === 'stub' && cell.own ? 'pile' : cell.kind}:${cell.heading.title}`));

  it('folds a group into a stub of one place (scenario: Folded group)', () => {
    const open = lay(grouped(0, [2, 2]), 5);
    const { result, rows, id } = lay(grouped(0, [2, 2]), 5, { collapsed: new Set([open.id('G1')]) });
    expect(cells(result.rows[2])).toEqual(['stub:G1', '3', '4']);
    // Rows are described by their tiles: the two slides of G2 moved up beside the stub.
    expect(rows).toEqual(['H:C', 'H:S', '3 4']);
    expect(parts(result.rows[2])).toEqual(['G1 0-0 first last', 'G2 1-2 first last']);
    expect(result.rows[2]).toMatchObject({ lane: 24, height: 94 });
    expect(result.rowOfHeading[id('G1')]).toBe(2);
    expect([result.rowOfFrame[0], result.rowOfFrame[1], result.rowOfFrame[2]]).toEqual([-1, -1, 2]);
  });

  it('hides groups with their folded section (scenario: Folded section)', () => {
    const open = lay(grouped(0, [2, 2]), 5);
    const { result, rows, id } = lay(grouped(0, [2, 2]), 5, { collapsed: new Set([open.id('S')]) });
    expect(rows).toEqual(['H:C', 'H:S']);
    expect(result.rowOfHeading[id('G1')]).toBe(-1);
    // Folded themselves as well, they still show nothing.
    expect(lay(grouped(0, [2, 2]), 5, { collapsed: new Set([open.id('S'), open.id('G1')]) }).rows).toEqual(['H:C', 'H:S']);
  });

  it('holds a row of stubs only', () => {
    const open = lay(grouped(0, [2, 2]), 5);
    const { result, id } = lay(grouped(0, [2, 2]), 5, { collapsed: new Set([open.id('G1'), open.id('G2')]) });
    expect(cells(result.rows[2])).toEqual(['stub:G1', 'stub:G2']);
    expect(result.rows[2]).toMatchObject({ kind: 'tiles', tiles: [], top: 70, height: 94 });
    expect([result.rowOfHeading[id('G1')], result.rowOfHeading[id('G2')]]).toEqual([2, 2]);
    // The row belongs to the chapter of its stubs, and is found by its height.
    expect(rowOwner(result.rows[2])?.title).toBe('G1');
    expect(result.bands).toMatchObject([{ top: 0, height: result.height, index: 0 }]);
    expect(rowAt(result.rows, 100)).toBe(2);
  });

  it('closes up when a group holds no match (scenario: Group hidden)', () => {
    const open = lay(grouped(0, [2, 2]), 5);
    const shown = new Set([open.id('C'), open.id('S'), open.id('G2')]);
    const { result, rows, id } = lay(grouped(0, [2, 2]), 5, { matches: new Set([2]), shownHeadings: shown });
    expect(rows).toEqual(['H:C', 'H:S', '3']);
    expect(parts(result.rows[2])).toEqual(['G2 0-0 first last']);
    expect(result.rowOfHeading[id('G1')]).toBe(-1);
  });

  it('keeps a group without a match as a placeholder in the row (scenario: Group kept)', () => {
    const { result, rows } = lay(grouped(0, [2, 2]), 5, { matches: new Set([2]), shownHeadings: new Set(), keepEmptySections: true });
    expect(cells(result.rows[2])).toEqual(['ghost:G1', '3']);
    expect(rows).toEqual(['H:C', 'H:S', '3']);
    expect(parts(result.rows[2])).toEqual(['G1 0-0 first last', 'G2 1-1 first last']);
    // A section keeps its placeholder row; the groups after it start their own.
    const own = lay(grouped(2, [2]), 5, { matches: new Set([2]), shownHeadings: new Set(), keepEmptySections: true });
    expect(own.rows).toEqual(['H:C', 'H:S', '(none in S)', '3']);
  });

  it('shows the stub, not a placeholder, for a folded group (scenario: Folded group under a kept search)', () => {
    const open = lay(grouped(0, [2, 2]), 5);
    const { result } = lay(grouped(0, [2, 2]), 5, {
      matches: new Set([2]), shownHeadings: new Set(), keepEmptySections: true, collapsed: new Set([open.id('G1')]),
    });
    expect(cells(result.rows[2])).toEqual(['stub:G1', '3']);
  });
});

describe('layout of piles without a name', () => {
  const lay = (raw: RawDocument, columns: number, piled: string[], over: Partial<LayoutInput> = {}) => {
    const model = buildModel(raw, { leafBookmarks: 'title' });
    const id = (title: string) => model.headings.find((h) => h.title === title)!.id;
    const result = computeLayout({
      model, rowWidth: columns * 110 - 10, tileWidth: 100, gap: 10, aspect: 0.5, captionHeight: 20,
      headingHeights: [24, 40, 30], breakHeight: 10, laneHeight: 24, tabLane: 8, collapsed: new Set(), unfolded: new Set(),
      expandAll: false, matches: null, shownHeadings: null, piled: new Set(piled.map(id)), ...over,
    });
    return { model, result, id, rows: describeRows(result.rows) };
  };
  const cells = (row: Row) => (row.kind === 'tiles' ? row.cells : [])
    .map((cell) => (cell.kind === 'tile' ? cell.tile.frame.label
      : `${cell.kind === 'stub' && cell.own ? 'pile' : cell.kind}:${cell.heading.title}`));

  it('folds the slides of a section without groups into one pile below its heading (scenario: Section without groups)', () => {
    const { result, id, model } = lay(grouped(6, []), 5, ['S']);
    expect(result.rows.map((row) => row.kind)).toEqual(['heading', 'heading', 'tiles']);
    expect(cells(result.rows[2])).toEqual(['pile:S']);
    // No names in the row: the narrow lane for the tab of the folder, right below the heading.
    expect(result.rows[2]).toMatchObject({ top: 70, lane: 8, height: 78, tiles: [], parts: [] });
    expect(result.height).toBe(70 + 78 + 10);
    expect(result.rowOfPile[id('S')]).toBe(2);
    expect(result.rowOfHeading[id('S')]).toBe(1);
    expect([...result.rowOfFrame]).toEqual(model.frames.map(() => -1));
    expect(rowOwner(result.rows[2])?.title).toBe('S');
    // Not piled: the slides as before, and no pile.
    const open = lay(grouped(6, []), 5, []);
    expect(open.rows).toEqual(['H:C', 'H:S', '1 2 3 4 5', '6']);
    expect(open.result.rowOfPile[open.id('S')]).toBe(-1);
  });

  it('puts the pile before the groups of its section, in one row with a lane for names (scenario: Section with groups)', () => {
    const groups = ['G1', 'G2', 'G3'];
    const plain = lay(grouped(4, [2, 2, 2]), 5, []);
    const folded = lay(grouped(4, [2, 2, 2]), 5, ['S'], { collapsed: new Set(groups.map(plain.id)) });
    expect(cells(folded.result.rows[2])).toEqual(['pile:S', 'stub:G1', 'stub:G2', 'stub:G3']);
    expect(folded.result.rows[2]).toMatchObject({ lane: 24, height: 94 });
    expect(folded.result.rows[2].kind === 'tiles' && folded.result.rows[2].parts.map((p) => `${p.heading.title} ${p.from}`))
      .toEqual(['G1 1', 'G2 2', 'G3 3']);
    // With its groups open, they follow the pile in the same row.
    const open = lay(grouped(4, [2, 2, 2]), 5, ['S']);
    expect(cells(open.result.rows[2])).toEqual(['pile:S', '5', '6', '7', '8']);
    expect(cells(open.result.rows[3])).toEqual(['9', '10']);
  });

  it('makes no pile for a section without slides of its own, or for a group (scenario: Section without slides of its own)', () => {
    const { result, id, rows } = lay(grouped(0, [2, 2]), 5, ['S', 'G1']);
    expect(rows).toEqual(['H:C', 'H:S', '1 2 3 4']);
    expect(cells(result.rows[2]).some((cell) => cell.startsWith('pile'))).toBe(false);
    expect([result.rowOfPile[id('S')], result.rowOfPile[id('G1')]]).toEqual([-1, -1]);
  });

  it('leaves the slides of a chapter open (scenario: Slides of a chapter)', () => {
    const raw: RawDocument = {
      numPages: 4, labels: labels(4), title: null,
      outline: [{ title: 'C', page: 0, children: [leaf('a', 0), leaf('b', 1), { title: 'S', page: 2, children: [leaf('c', 2), leaf('d', 3)] }] }],
    };
    const { result, rows } = lay(raw, 5, ['C', 'S']);
    expect(rows.slice(0, 3)).toEqual(['H:C', '1 2', 'H:S']);
    expect(cells(result.rows[3])).toEqual(['pile:S']);
  });

  it('puts the pile where its first slide that passes a filter would stand', () => {
    const shown = (ids: number[]) => ({ matches: new Set(ids), shownHeadings: null });
    const { result, id } = lay(grouped(6, []), 5, ['S'], shown([3, 4]));
    expect(cells(result.rows[2])).toEqual(['pile:S']);
    expect(result.rowOfPile[id('S')]).toBe(2);
    // No slide of the section passes, and empty sections are kept: its placeholder, no pile.
    const none = lay(grouped(6, []), 5, ['S'], { matches: new Set(), shownHeadings: new Set(), keepEmptySections: true });
    expect(none.rows).toEqual(['H:C', 'H:S', '(none in S)']);
    expect(none.result.rowOfPile[none.id('S')]).toBe(-1);
  });

  it('takes own slides after the sub-headings into the same pile, with no divider for them', () => {
    const { result, rows } = lay(grouped(2, [2], 1), 5, ['S']);
    expect(rows).toEqual(['H:C', 'H:S', '3 4']);
    expect(cells(result.rows[2])).toEqual(['pile:S', '3', '4']);
    // A section whose own slides all come after its groups: the pile stands there, after a divider.
    const late = lay(grouped(0, [2], 1), 5, ['S']);
    expect(late.rows).toEqual(['H:C', 'H:S', '1 2', '--', '']);
    expect(cells(late.result.rows[4])).toEqual(['pile:S']);
  });

  it('gives the tab lane without pulling the row up', () => {
    const { result } = lay(grouped(0, [2], 1), 5, ['S'], { lanePull: 4 });
    // H:C 0-40, H:S 40-70, the group's row at 70 with its lane (94 high), a divider at 174.
    expect(result.rows[2]).toMatchObject({ top: 70, lane: 24, height: 94 });
    expect(result.rows[3]).toMatchObject({ kind: 'break', top: 174 });
    expect(result.rows[4]).toMatchObject({ top: 184, lane: 8, height: 78 });
    // Without a tab lane, a row with a pile has no lane.
    const flat = lay(grouped(6, []), 5, ['S'], { tabLane: 0 });
    expect(flat.result.rows[2]).toMatchObject({ lane: 0, height: 70 });
  });
});

/**
 * Like the fixture of groups: chapter "1. Principles" with its title slide; "1.1 Design
 * Principles" with four slides of its own and three groups of two; "1.2 Case Studies" with no
 * slides of its own and groups of two, twelve and one; "1.3 Summary" with six slides of its own.
 * Labels run from 1:01 to 1:32.
 */
function principles(): RawDocument {
  let page = 0;
  const slides = (n: number) => Array.from({ length: n }, () => leaf(`s${page + 1}`, page++));
  const item = (title: string, children: () => RawOutlineItem[]): RawOutlineItem => {
    const first = page;
    return { title, page: first, children: children() };
  };
  const chapter = item('1. Principles', () => [
    ...slides(1),
    item('1.1 Docking Principles', () => [...slides(4),
      item('Economy of movements', () => slides(2)),
      item('Lengthy group name / one that has to wrap twice', () => slides(2)),
      item('Open decks', () => slides(2))]),
    item('1.2 Case Studies', () => [
      item('Warm-up', () => slides(2)), item('A long case study', () => slides(12)), item('Wrap-up', () => slides(1))]),
    item('1.3 Summary', () => slides(6)),
  ]);
  return { numPages: page, labels: Array.from({ length: page }, (_, i) => `1:${String(i + 1).padStart(2, '0')}`), title: null, outline: [chapter] };
}

describe('sections in folders', () => {
  const model = buildModel(principles(), { leafBookmarks: 'title' });
  const heading = (title: string) => model.headings.find((h) => h.title === title)!;
  const ids = (...titles: string[]) => new Set(titles.map((title) => heading(title).id));
  const groups = ['Economy of movements', 'Lengthy group name / one that has to wrap twice', 'Open decks', 'Warm-up', 'A long case study', 'Wrap-up'];
  const sections = ['1.1 Docking Principles', '1.2 Case Studies', '1.3 Summary'];

  it('knows which headings fit a folder', () => {
    expect(sections.map((title) => fitsFolder(heading(title)))).toEqual([true, true, true]);
    // A chapter, a group: no.
    expect([fitsFolder(heading('1. Principles')), fitsFolder(heading('Open decks'))]).toEqual([false, false]);
    // A heading with a sub-heading that is not a group: no; the sub-heading holding groups: yes.
    const deeper = buildModel({
      numPages: 4, labels: labels(4), title: null,
      outline: [{ title: 'C', page: 0, children: [{ title: 'S', page: 0, children: [leaf('a', 0),
        { title: 'T', page: 1, children: [{ title: 'U', page: 1, children: [leaf('b', 1), leaf('c', 2)] }, { title: 'V', page: 3, children: [leaf('d', 3)] }] }] }] }],
    }, { leafBookmarks: 'title' });
    const find = (title: string) => deeper.headings.find((h) => h.title === title)!;
    expect([fitsFolder(find('S')), fitsFolder(find('T'))]).toEqual([false, true]);
  });

  it('puts a section into a folder only when all of it is folded by the fold step', () => {
    const all = ids(...groups);
    const piled = ids(...sections);
    expect(sections.map((title) => inFolder(heading(title), all, piled))).toEqual([true, true, true]);
    // One group open: its section has its row; the others stay in folders.
    const open = ids(...groups.filter((title) => title !== 'Open decks'));
    expect(sections.map((title) => inFolder(heading(title), open, piled))).toEqual([false, true, true]);
    // The section folded itself: a folded heading row, no folder.
    expect(inFolder(heading('1.3 Summary'), ids(...groups, '1.3 Summary'), piled)).toBe(false);
    // Groups folded by hand, the section never marked by the fold step: no folder.
    expect(inFolder(heading('1.2 Case Studies'), all, ids('1.1 Docking Principles'))).toBe(false);
  });

  const lay = (columns: number, over: Partial<LayoutInput> = {}) => computeLayout({
    model, rowWidth: columns * 110 - 10, tileWidth: 100, gap: 10, aspect: 0.5, captionHeight: 20,
    headingHeights: [24, 40, 30], breakHeight: 10, laneHeight: 24, lanePull: 4, tabLane: 8, unfolded: new Set(),
    expandAll: false, matches: null, shownHeadings: null, folders: true,
    collapsed: ids(...groups), piled: ids(...sections), ...over,
  });
  /** Each row as its cells: a label, `pile:` and `stub:` with the first word of the heading, `H:` for a heading row. */
  const describe = (rows: Row[]) => rows.map((row) => {
    if (row.kind === 'heading') return `H:${row.heading.title}`;
    if (row.kind !== 'tiles') return row.kind;
    return row.cells.map((cell) => (cell.kind === 'tile' ? cell.tile.frame.label
      : `${cell.kind === 'stub' && cell.own ? 'pile' : cell.kind}:${cell.heading.title.split(' ')[0]}`)).join(' ');
  });
  const folders = (row: Row) => (row.kind === 'tiles' ? row.parts : [])
    .map((p) => `${p.kind} ${p.heading.title.split(' ')[0]} ${p.from}-${p.to}${p.first ? ' first' : ''}${p.last ? ' last' : ''}${p.joined >= 0 ? ` joined ${p.joined}` : ''}`);

  it('puts sections side by side in folders, after the slides of the chapter (scenarios: Sections side by side, Chapters keep their rows)', () => {
    const result = lay(5);
    expect(describe(result.rows)).toEqual([
      'H:1. Principles',
      '1:01 pile:1.1 stub:Economy stub:Lengthy stub:Open',
      'stub:Warm-up stub:A stub:Wrap-up pile:1.3',
    ]);
    expect(folders(result.rows[1])).toEqual(['folder 1.1 1-4 first last']);
    expect(folders(result.rows[2])).toEqual(['folder 1.2 0-2 first last', 'folder 1.3 3-3 first last']);
    // Rows with the names of folders: a lane, pulled up below a row of tiles.
    expect(result.rows.slice(1).map((row) => [row.top, row.kind === 'tiles' ? row.lane : -1, row.height])).toEqual([[40, 24, 94], [140, 24, 94]]);
    // A section and its groups are found in the row of their folder.
    expect(['1.1 Docking Principles', 'Open decks', '1.2 Case Studies', '1.3 Summary'].map((title) => result.rowOfHeading[heading(title).id])).toEqual([1, 1, 2, 2]);
    expect(result.rowOfPile[heading('1.3 Summary').id]).toBe(2);
    expect(rowOwner(result.rows[2])?.title).toBe('Warm-up');
    // Without the input, the layout of piles below heading rows.
    expect(describe(lay(5, { folders: false }).rows)).toEqual([
      'H:1. Principles', '1:01', 'H:1.1 Docking Principles', 'pile:1.1 stub:Economy stub:Lengthy stub:Open',
      'H:1.2 Case Studies', 'stub:Warm-up stub:A stub:Wrap-up', 'H:1.3 Summary', 'pile:1.3',
    ]);
  });

  it('gives a section its row back while one of its groups is open (scenarios: One group open, Folded back by hand)', () => {
    const result = lay(5, { collapsed: ids(...groups.filter((title) => title !== 'Open decks')) });
    expect(describe(result.rows)).toEqual([
      'H:1. Principles', '1:01', 'H:1.1 Docking Principles', 'pile:1.1 stub:Economy stub:Lengthy 1:10 1:11',
      'stub:Warm-up stub:A stub:Wrap-up pile:1.3',
    ]);
    // The pile of 1.1 below its heading lies in a folder of its own, not in a section's folder.
    expect(folders(result.rows[3])).toEqual(['tray Economy 1-1 first last', 'tray Lengthy 2-2 first last', 'tray Open 3-4 first last']);
    // Folded again: in its folder again.
    expect(describe(lay(5).rows)[1]).toBe('1:01 pile:1.1 stub:Economy stub:Lengthy stub:Open');
  });

  it('keeps the rows of sections not marked by the fold step, and of folded sections (scenarios: Groups folded by hand only, Folded sections keep their rows)', () => {
    const byHand = lay(5, { piled: new Set() });
    expect(describe(byHand.rows)).toContain('H:1.2 Case Studies');
    const folded = lay(5, { collapsed: ids(...groups, ...sections) });
    expect(describe(folded.rows)).toEqual(['H:1. Principles', '1:01', 'H:1.1 Docking Principles', 'H:1.2 Case Studies', 'H:1.3 Summary']);
  });

  it('starts a folder where two places are left and goes on apart from its start (scenario: Two places left)', () => {
    const result = lay(4);
    expect(describe(result.rows)).toEqual([
      'H:1. Principles', '1:01 pile:1.1 stub:Economy stub:Lengthy', 'stub:Open stub:Warm-up stub:A stub:Wrap-up', 'pile:1.3',
    ]);
    expect(folders(result.rows[1])).toEqual(['folder 1.1 1-3 first']);
    // The rest of 1.1 does not stand below its start: not joined, so its row has a lane for the name again.
    expect(folders(result.rows[2])).toEqual(['folder 1.1 0-0 last', 'folder 1.2 1-3 first last']);
    expect(result.rows[2]).toMatchObject({ lane: 24 });
    expect(folders(result.rows[3])).toEqual(['folder 1.3 0-0 first last']);
  });

  it('leaves a single place free before a folder that does not fit it (scenario: One place left)', () => {
    const result = lay(3);
    // 1.1 starts where two places are left; 1.2, three piles, does not take the one place after it.
    expect(describe(result.rows).slice(1, 4)).toEqual(['1:01 pile:1.1 stub:Economy', 'stub:Lengthy stub:Open', 'stub:Warm-up stub:A stub:Wrap-up']);
    expect(folders(result.rows[2])).toEqual(['folder 1.1 0-1 last joined 1']);
    expect(folders(result.rows[3])).toEqual(['folder 1.2 0-2 first last']);
  });

  /** A chapter with four slides of its own, then a section of one pile or of seven (a pile and six groups). */
  const afterFour = (groupCount: number) => {
    const pages = 4 + 2 + 2 * groupCount;
    let page = 4;
    const section: RawOutlineItem = { title: 'S', page, children: [leaf('s1', page++), leaf('s2', page++)] };
    for (let g = 1; g <= groupCount; g++) {
      section.children.push({ title: `G${g}`, page, children: [leaf(`g${g}a`, page++), leaf(`g${g}b`, page++)] });
    }
    const built = buildModel({
      numPages: pages, labels: labels(pages), title: null,
      outline: [{ title: 'C', page: 0, children: [leaf('a', 0), leaf('b', 1), leaf('c', 2), leaf('d', 3), section] }],
    }, { leafBookmarks: 'title' });
    const s = built.headings.find((h) => h.title === 'S')!;
    return computeLayout({
      model: built, rowWidth: 5 * 110 - 10, tileWidth: 100, gap: 10, aspect: 0.5, captionHeight: 20,
      headingHeights: [24, 40, 30], breakHeight: 10, laneHeight: 24, lanePull: 4, tabLane: 8, unfolded: new Set(),
      expandAll: false, matches: null, shownHeadings: null, folders: true,
      collapsed: new Set(s.children.map((h) => h.id)), piled: new Set([s.id]),
    });
  };

  it('puts a folder of one pile into a single place (scenario: One pile in the last place)', () => {
    const result = afterFour(0);
    expect(describe(result.rows)).toEqual(['H:C', '1 2 3 4 pile:S']);
    expect(folders(result.rows[1])).toEqual(['folder S 4-4 first last']);
  });

  it('starts a long folder in the next row when a single place is left (scenario: Long section and a single place)', () => {
    const result = afterFour(6);
    expect(describe(result.rows)).toEqual(['H:C', '1 2 3 4', 'pile:S stub:G1 stub:G2 stub:G3 stub:G4', 'stub:G5 stub:G6']);
    expect(folders(result.rows[2])).toEqual(['folder S 0-4 first']);
    expect(folders(result.rows[3])).toEqual(['folder S 0-1 last joined 0']);
  });

  it('splits a folder longer than a row, joined to its part above (scenario: Longer than a row)', () => {
    const result = lay(3);
    expect(describe(result.rows)).toEqual([
      'H:1. Principles', '1:01 pile:1.1 stub:Economy', 'stub:Lengthy stub:Open', 'stub:Warm-up stub:A stub:Wrap-up', 'pile:1.3',
    ]);
    expect(folders(result.rows[1])).toEqual(['folder 1.1 1-2 first']);
    expect(folders(result.rows[2])).toEqual(['folder 1.1 0-1 last joined 1']);
    // Wholly below its part above: no lane, the plain gap.
    expect(result.rows[2]).toMatchObject({ lane: 0, height: 70 });
  });

  it('counts only the groups a filter shows, and keeps a placeholder in the folder', () => {
    // Under a filter the long case study is gone: 1.2 takes two places and fits beside 1.1 at seven.
    const long = heading('A long case study');
    const shown = new Set(model.headings.filter((h) => h !== long).map((h) => h.id));
    const matches = new Set(model.frames.filter((f) => f.heading !== long).map((f) => f.index));
    const filtered = lay(7, { matches, shownHeadings: shown });
    expect(describe(filtered.rows)).toEqual(['H:1. Principles', '1:01 pile:1.1 stub:Economy stub:Lengthy stub:Open stub:Warm-up stub:Wrap-up', 'pile:1.3']);
    // Kept empty sections: 1.3 without a match keeps one placeholder in its folder.
    const summary = heading('1.3 Summary');
    const kept = lay(5, { matches: new Set(model.frames.filter((f) => f.heading !== summary).map((f) => f.index)), shownHeadings: new Set(), keepEmptySections: true });
    expect(describe(kept.rows)[2]).toBe('stub:Warm-up stub:A stub:Wrap-up ghost:1.3');
    expect(folders(kept.rows[2])).toEqual(['folder 1.2 0-2 first last', 'folder 1.3 3-3 first last']);
  });

  it('leaves the tab lane to a pile below a heading row (scenario: Room for the tab)', () => {
    // S holds four slides of its own, then T, whose sub-heading V holds two groups.
    const deep = buildModel({
      numPages: 8, labels: labels(8), title: null,
      outline: [{ title: 'C', page: 0, children: [{ title: 'S', page: 0, children: [leaf('a', 0), leaf('b', 1), leaf('c', 2), leaf('d', 3),
        { title: 'T', page: 4, children: [{ title: 'V', page: 4, children: [
          { title: 'W1', page: 4, children: [leaf('e', 4), leaf('f', 5)] },
          { title: 'W2', page: 6, children: [leaf('g', 6), leaf('h', 7)] }] }] }] }] }],
    }, { leafBookmarks: 'title' });
    const of = (title: string) => deep.headings.find((h) => h.title === title)!.id;
    const result = computeLayout({
      model: deep, rowWidth: 540, tileWidth: 100, gap: 10, aspect: 0.5, captionHeight: 20,
      headingHeights: [24, 40, 30], breakHeight: 10, laneHeight: 24, lanePull: 4, tabLane: 8, unfolded: new Set(),
      expandAll: false, matches: null, shownHeadings: null, folders: true,
      collapsed: new Set([of('W1'), of('W2')]), piled: new Set([of('S'), of('V')]),
    });
    expect(describe(result.rows)).toEqual(['H:C', 'H:S', 'pile:S', 'H:T', 'stub:W1 stub:W2']);
    // The pile below S: the tab lane only, right below the heading, 8 px lower than its first slide stood.
    expect(result.rows[2]).toMatchObject({ top: 70, lane: 8, height: 78 });
    // V lies in a folder, after the heading row of T.
    expect(folders(result.rows[4])).toEqual(['folder V 0-1 first last']);
  });

  it('splits a leading number off a title (scenario: Numbered name)', () => {
    expect(titleNumber('2.1.1 B Knots')).toEqual({ number: '2.1.1', rest: 'B Knots' });
    expect(titleNumber('2. Tidal Modelling part 2')).toEqual({ number: '2.', rest: 'Tidal Modelling part 2' });
    expect(titleNumber('Open decks')).toEqual({ number: null, rest: 'Open decks' });
    expect(titleNumber('2024 in review')).toEqual({ number: '2024', rest: 'in review' });
    expect(titleNumber('42')).toEqual({ number: null, rest: '42' });
  });
});

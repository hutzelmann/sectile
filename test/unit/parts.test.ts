import { describe, expect, it } from 'vitest';
import { buildModel, chapterOf, headingPath, outlinePrefix, findFrameByLabel, type DocumentModel, type RawOutlineItem } from '../../src/core/model.js';
import { computeLayout, fitsFolder, hasOwnPile, inFolder, isGroup, type Layout, type Row } from '../../src/core/layout.js';
import { deckStatistics, type StatisticsCounts } from '../../src/core/statistics.js';
import { rawFixture } from './helpers.js';

const RANKS = ['part', 'chapter', 'section', 'subsection'];
const ranks = (model: DocumentModel) => model.headings.map((h) => `${RANKS[Math.min(3, h.rank)]} ${h.title}`);
const outlineOf = (outline: RawOutlineItem[], numPages = 12) => buildModel({
  numPages, labels: Array.from({ length: numPages }, (_, i) => String(i + 1)), outline, title: null,
}, { leafBookmarks: 'heading' });
const entry = (title: string, page: number, children: RawOutlineItem[] = []): RawOutlineItem => ({ title, page, children });

describe('rank of a heading', () => {
  it('finds parts, chapters, sections and subsections (scenario: Deck with parts)', async () => {
    const model = buildModel(await rawFixture('parts.pdf'));
    expect(model.frames).toHaveLength(32);
    expect(model.leafBookmarks).toBe('title');
    expect(model.parts).toBe(true);
    expect(model.headings.filter((h) => h.rank === 0).map((h) => h.title)).toEqual(['Part I · Basics', 'Part II · Practice']);
    expect(model.chapters.map((h) => h.title)).toEqual(
      ['0. Organization', '1. Principles', '2. Methods', '3. Tools', '4. Cases', '5. Wrap-Up']);
    const rank = (title: string) => model.headings.find((h) => h.title === title)!.rank;
    expect([rank('0.1 Contact'), rank('1.1 Terms'), rank('1.2.1 Tidal Models')]).toEqual([2, 2, 3]);
    // The level stays the depth in the outline.
    const level = (title: string) => model.headings.find((h) => h.title === title)!.level;
    expect([level('0.1 Contact'), level('1.1 Terms'), level('1.2.1 Tidal Models'), level('Part I · Basics')]).toEqual([2, 3, 4, 1]);
    // A part has no slides of its own and points where its first chapter points.
    const part = model.headings.find((h) => h.title === 'Part I · Basics')!;
    expect(part.frames).toEqual([]);
    expect(model.frames[part.frameIndex].label).toBe('1:01');
    expect(headingPath(findFrameByLabel(model, '1:03')!.heading).map((h) => h.title))
      .toEqual(['Part I · Basics', '1. Principles', '1.1 Terms']);
    expect(chapterOf(part)).toBeNull();
    expect(chapterOf(findFrameByLabel(model, '1:07')!.heading)!.title).toBe('1. Principles');
  });

  it('equals the depth without parts (scenario: Deck without parts)', async () => {
    for (const name of ['deck.pdf', 'groups.pdf', 'sections.pdf', 'contents.pdf', 'small.pdf', 'sheet.pdf']) {
      const model = buildModel(await rawFixture(name));
      expect(model.parts, name).toBe(false);
      expect(model.headings.every((h) => h.rank === h.level), name).toBe(true);
      expect(model.chapters, name).toEqual(model.roots);
    }
    const deck = buildModel(await rawFixture('deck.pdf'));
    expect(deck.headings.filter((h) => h.title.startsWith('Topic')).map((h) => h.rank)).toEqual([3, 3]);
  });

  it('does not take a section numbered like a chapter for one (scenario: Section numbered like a chapter)', async () => {
    const model = buildModel(await rawFixture('deck.pdf'));
    const rank = (title: string) => model.headings.find((h) => h.title === title)!.rank;
    expect([rank('0. Organization'), rank('1. Organization part 1')]).toEqual([1, 2]);
  });
});

describe('parts by the numbers of their chapters', () => {
  it('needs numbered sub-headings (scenario: Heading without a number at the top)', () => {
    expect(ranks(outlineOf([entry('Appendix', 0, [entry('Proofs', 0, [entry('a', 0)]), entry('Tables', 1, [entry('b', 1)])])])))
      .toEqual(['chapter Appendix', 'section Proofs', 'subsection a', 'section Tables', 'subsection b']);
  });

  it('needs numbers of one component (scenario: Sub-headings numbered as sections)', () => {
    expect(ranks(outlineOf([entry('Overview', 0, [entry('1.1 Scope', 0), entry('1.2 Goals', 1)])])))
      .toEqual(['chapter Overview', 'section 1.1 Scope', 'section 1.2 Goals']);
  });

  it('holds chapters without a number too (scenario: Chapter without a number in a part)', () => {
    expect(ranks(outlineOf([entry('Part I', 0, [entry('1. Basics', 0, [entry('1.1 Terms', 0)]), entry('Excursus', 1)])])))
      .toEqual(['part Part I', 'chapter 1. Basics', 'section 1.1 Terms', 'chapter Excursus']);
  });

  it('takes a numbered heading for no part, whatever it holds', () => {
    expect(ranks(outlineOf([entry('1. Basics', 0, [entry('1. Terms', 0), entry('2. Models', 1)])])))
      .toEqual(['chapter 1. Basics', 'section 1. Terms', 'section 2. Models']);
  });

  it('finds a part in a part, and no part below a chapter', () => {
    expect(ranks(outlineOf([
      entry('Volume A', 0, [entry('Part I', 0, [entry('1. Basics', 0)]), entry('2. Extras', 1)]),
      entry('3. More', 2, [entry('Topics', 2, [entry('1. First', 2)])]),
    ]))).toEqual(['part Volume A', 'part Part I', 'chapter 1. Basics', 'chapter 2. Extras',
      'chapter 3. More', 'section Topics', 'subsection 1. First']);
  });

  it('waits for the chapters of a part (scenario: Outline partly read)', async () => {
    const raw = await rawFixture('parts.pdf');
    const flat: string[] = [];
    const walk = (items: readonly RawOutlineItem[]) => items.forEach((item) => { flat.push(item.title); walk(item.children); });
    walk(raw.outline);
    const upTo = (title: string) => buildModel({ ...raw, outline: outlinePrefix(raw.outline, flat.indexOf(title) + 1) });
    const rank = (model: DocumentModel, title: string) => model.headings.find((h) => h.title === title)!.rank;
    const early = upTo('Part I · Basics');
    expect(rank(early, 'Part I · Basics')).toBe(1);
    expect(early.parts).toBe(false);
    const later = upTo('1. Principles');
    expect([rank(later, 'Part I · Basics'), rank(later, '1. Principles')]).toEqual([0, 1]);
  });
});

const HEIGHTS = [24, 40, 30, 20];
const lay = (model: DocumentModel, columns: number, piles = false, collapsed: number[] = []): Layout => computeLayout({
  model, rowWidth: columns * 110 - 10, tileWidth: 100, gap: 10, aspect: 0.5, captionHeight: 20,
  headingHeights: HEIGHTS, breakHeight: 10, laneHeight: 24, lanePull: 4, tabLane: 8, folders: true,
  collapsed: new Set([...(piles ? model.headings.filter(isGroup).map((h) => h.id) : []), ...collapsed]),
  piled: new Set(piles ? model.headings.filter((h) => hasOwnPile(h) || fitsFolder(h)).map((h) => h.id) : []),
  unfolded: new Set(), expandAll: false, matches: null, shownHeadings: null,
});
const show = (rows: Row[]) => rows.map((row) => (row.kind === 'heading' ? `H:${row.heading.title}` : row.kind === 'break' ? '--'
  : row.kind === 'ghost' ? 'ghost' : row.cells.map((cell) => (cell.kind === 'tile' ? cell.tile.frame.label
    : `${cell.kind === 'stub' && cell.own ? 'pile' : 'stub'}(${cell.heading.title})`)).join(' ')));

describe('layout by rank', () => {
  it('gives a section in a part its row (scenario: Section without subsections in a part)', async () => {
    const rows = show(lay(buildModel(await rawFixture('parts.pdf')), 5).rows);
    const after = (title: string) => rows[rows.indexOf(`H:${title}`) + 1];
    expect(after('1.1 Terms')).toBe('1:02 1:03 1:04');
    expect(after('0.1 Contact')).toBe('0:02 0:03');
    expect(after('2.2 Tests')).toBe('2:04 2:05');
  });

  it('makes groups of subsections only (scenario: Subsections in a part)', async () => {
    const model = buildModel(await rawFixture('parts.pdf'));
    expect(model.headings.filter(isGroup).map((h) => h.title)).toEqual(['1.2.1 Tidal Models', '1.2.2 Trawl Models']);
    const layout = lay(model, 5);
    const rows = show(layout.rows);
    const at = rows.indexOf('H:1.2 Models');
    expect(rows[at + 1]).toBe('1:05 1:06 1:07 1:08 1:09');
    const row = layout.rows[at + 1];
    expect(row.kind === 'tiles' && row.parts.map((p) => `${p.kind} ${p.heading.title} ${p.from}-${p.to}`))
      .toEqual(['tray 1.2.1 Tidal Models 1-2', 'tray 1.2.2 Trawl Models 3-4']);
  });

  it('keeps a chapter open and puts its sections into folders (scenario: Folded into piles)', async () => {
    const model = buildModel(await rawFixture('parts.pdf'));
    const layout = lay(model, 5, true);
    const rows = show(layout.rows);
    const after = (title: string) => rows[rows.indexOf(`H:${title}`) + 1];
    expect(after('1. Principles')).toBe('1:01 pile(1.1 Terms) pile(1.2 Models) stub(1.2.1 Tidal Models) stub(1.2.2 Trawl Models)');
    expect(after('0. Organization')).toBe('0:01 pile(0.1 Contact) pile(0.2 Exam)');
    const row = layout.rows[rows.indexOf('H:1. Principles') + 1];
    expect(row.kind === 'tiles' && row.parts.map((p) => `${p.kind} ${p.heading.title} ${p.from}-${p.to}`))
      .toEqual(['folder 1.1 Terms 1-1', 'folder 1.2 Models 2-4']);
    // No section keeps a row, every chapter does.
    expect(rows.filter((r) => r.startsWith('H:'))).toEqual(['H:0. Organization', 'H:Part I · Basics', 'H:1. Principles',
      'H:2. Methods', 'H:Part II · Practice', 'H:3. Tools', 'H:4. Cases', 'H:5. Wrap-Up']);
  });

  it('puts no chapter into a folder or a pile (scenario: Chapter whose sections hold no subsections)', async () => {
    const model = buildModel(await rawFixture('parts.pdf'));
    for (const chapter of model.chapters) {
      expect(fitsFolder(chapter), chapter.title).toBe(false);
      expect(hasOwnPile(chapter), chapter.title).toBe(false);
    }
    const piled = new Set(model.headings.map((h) => h.id));
    const methods = model.headings.find((h) => h.title === '2. Methods')!;
    expect(inFolder(methods, new Set(), piled)).toBe(false);
    expect(show(lay(model, 5, true).rows)).toContain('2:01 pile(2.1 Reviews) pile(2.2 Tests)');
  });
});

describe('the row of a part', () => {
  it('gives each chapter a band, in turn across parts (scenario: Chapters in parts)', async () => {
    const layout = lay(buildModel(await rawFixture('parts.pdf')), 5);
    expect(layout.bands.map((band) => [band.chapter.title, band.index])).toEqual([
      ['0. Organization', 0], ['1. Principles', 1], ['2. Methods', 2], ['3. Tools', 3], ['4. Cases', 4], ['5. Wrap-Up', 5]]);
  });

  it('stands between two bands, in none (scenario: Part between two chapters)', async () => {
    const model = buildModel(await rawFixture('parts.pdf'));
    const layout = lay(model, 5);
    const part = layout.rows[layout.rowOfHeading[model.headings.find((h) => h.title === 'Part II · Practice')!.id]];
    const [, , methods, tools] = layout.bands;
    expect(methods.top + methods.height).toBe(part.top);
    expect(tools.top).toBe(part.top + part.height);
  });

  it('stands directly above its first chapter and is lower (scenario: Above the first chapter)', async () => {
    const layout = lay(buildModel(await rawFixture('parts.pdf')), 5);
    const rows = show(layout.rows);
    const at = rows.indexOf('H:Part I · Basics');
    expect(rows.slice(at - 1, at + 2)).toEqual(['0:04 0:05', 'H:Part I · Basics', 'H:1. Principles']);
    expect(layout.rows[at].height).toBe(24);
    expect(layout.rows[at + 1].height).toBe(40);
    expect(layout.rows[at + 1].top).toBe(layout.rows[at].top + 24);
  });

  it('is not repeated for a chapter after the parts (scenario: Chapter after the last part)', async () => {
    const rows = show(lay(buildModel(await rawFixture('parts.pdf')), 5).rows);
    const at = rows.indexOf('H:5. Wrap-Up');
    expect(rows.slice(at - 1, at + 2)).toEqual(['4:02 4:03', 'H:5. Wrap-Up', '5:01']);
  });

  it('hides its chapters when folded, and nothing else', async () => {
    const model = buildModel(await rawFixture('parts.pdf'));
    const part = model.headings.find((h) => h.title === 'Part II · Practice')!;
    const rows = show(lay(model, 5, false, [part.id]).rows);
    const at = rows.indexOf('H:Part II · Practice');
    expect(rows.slice(at, at + 3)).toEqual(['H:Part II · Practice', 'H:5. Wrap-Up', '5:01']);
  });
});

describe('statistics of a deck with parts', () => {
  const cells = (row: StatisticsCounts) => [row.sections, row.subsections, row.slides];
  const names = (model: DocumentModel) => deckStatistics(model).rows.map((row) => `${row.part ? 'part ' : ''}${row.heading?.title ?? row.place}`);

  it('has one row per chapter (scenario: Deck with parts)', async () => {
    const stats = deckStatistics(buildModel(await rawFixture('parts.pdf')));
    expect(stats.kind).toBe('chapter');
    const chapters = stats.rows.filter((row) => row.heading && !row.part);
    expect(chapters.map((row) => row.heading!.title)).toEqual(
      ['0. Organization', '1. Principles', '2. Methods', '3. Tools', '4. Cases', '5. Wrap-Up']);
    expect(chapters.map((row) => row.slides)).toEqual([5, 9, 5, 5, 3, 3]);
    expect(stats.rows[0]).toMatchObject({ heading: null, place: 'before', slides: 2 });
    expect(stats.total.headings).toBe(6);
    expect(stats.total.slides).toBe(32);
  });

  it('counts sections and subsections by rank (scenario: Deck with parts)', async () => {
    const stats = deckStatistics(buildModel(await rawFixture('parts.pdf')));
    expect(stats.columns).toEqual({ sections: true, subsections: true, pages: false });
    const row = (title: string) => stats.rows.find((each) => each.heading?.title === title)!;
    expect(cells(row('1. Principles'))).toEqual([2, 2, 9]);
    expect(cells(row('0. Organization'))).toEqual([2, 0, 5]);
    expect(cells(stats.total)).toEqual([10, 2, 32]);
  });

  it('puts the row of a part above its chapters, with their sums (scenario: Sums of a part)', async () => {
    const model = buildModel(await rawFixture('parts.pdf'));
    expect(names(model)).toEqual(['before', '0. Organization', 'part Part I · Basics', '1. Principles', '2. Methods',
      'part Part II · Practice', '3. Tools', '4. Cases', '5. Wrap-Up']);
    const row = (title: string) => deckStatistics(model).rows.find((each) => each.heading?.title === title)!;
    expect(cells(row('Part I · Basics'))).toEqual([4, 2, 14]);
    expect(cells(row('Part II · Practice'))).toEqual([3, 0, 8]);
  });

  it('keeps the rows of parts out of the totals (scenario: Not in the totals)', async () => {
    const stats = deckStatistics(buildModel(await rawFixture('parts.pdf')));
    expect([stats.total.sections, stats.total.subsections, stats.total.slides, stats.total.headings]).toEqual([10, 2, 32, 6]);
  });

  it('has no row of a part without parts (scenario: Deck without parts)', async () => {
    for (const name of ['deck.pdf', 'groups.pdf', 'small.pdf']) {
      expect(deckStatistics(buildModel(await rawFixture(name))).rows.some((row) => row.part), name).toBe(false);
    }
  });
});

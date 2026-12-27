import { describe, expect, it } from 'vitest';
import { buildDeckModel, buildModel, type DocumentModel, type RawDocument, type RawOutlineItem } from '../../src/core/model.js';
import {
  canStart, entriesOf, entriesProblem, loneTop, outlineOfEntries, ownHeadings, removeHeading, renameEntry, shiftLevel, startSection,
  type Edited, type OutlineEntry,
} from '../../src/core/outlineedit.js';
import { formatSections, outlineOf, parseSections } from '../../src/core/sections.js';
import { rawFixture } from './helpers.js';

const item = (title: string, page: number, children: RawOutlineItem[] = []): RawOutlineItem => ({ title, page, children });
const pdf = (pages: number, outline: RawOutlineItem[], title: string | null = null): RawDocument =>
  ({ numPages: pages, labels: null, outline, title });

/** A deck of 12 pages: two chapters, sections, and a title on every page. */
const DECK = pdf(12, [
  item('Networks', 0, [
    item('Networks', 0), item('Agenda', 1),
    item('Layers', 2, [item('The layer model', 2), item('Frames', 3), item('Packets', 4)]),
    item('Rigging', 5, [item('Rigging tables', 5), item('A static route', 6)]),
  ]),
  item('Storage', 7, [
    item('Storage', 7),
    item('Disks', 8, [item('Blocks', 8), item('Awnings', 9)]),
    item('File systems', 10, [item('Trees', 10), item('Journals', 11)]),
  ]),
]);

/** A text of 40 pages with headings only. */
const TEXT = pdf(40, [
  item('Introduction', 0),
  item('Methods', 4, [item('Sampling', 5), item('Analysis', 12)]),
  item('Results', 20),
  item('Discussion', 31),
]);

/** What a model says of its headings and pages: enough to tell two models apart. */
const shape = (model: DocumentModel) => ({
  headings: model.headings.map((heading) => [heading.level, heading.title, heading.frameIndex, heading.frames.map((frame) => frame.index), heading.rank]),
  titles: model.frames.map((frame) => frame.title),
  owners: model.frames.map((frame) => frame.heading?.title ?? null),
});

const lines = (entries: readonly OutlineEntry[]) => entries.map(({ level, page, title, heading }) => `${'  '.repeat(level - 1)}${heading ? '#' : '-'} ${page + 1} ${title}`.trimEnd());
const done = (edited: Edited): OutlineEntry[] => {
  if ('why' in edited) throw new Error(edited.why);
  return edited.entries;
};
const why = (edited: Edited): string | null => ('why' in edited ? edited.why : null);
const at = (entries: readonly OutlineEntry[], title: string) => entries.findIndex((entry) => entry.heading && entry.title === title);
const fileOf = (raw: RawDocument, entries: readonly OutlineEntry[]) => formatSections({ files: [{ file: 'a.pdf', pages: raw.numPages, items: outlineOfEntries(entries) }] });
/** The model a list gives, read through a sections file as the web page saves and adds it. */
function saved(raw: RawDocument, entries: readonly OutlineEntry[]): DocumentModel {
  const text = fileOf(raw, entries);
  const { items, problems } = outlineOf(parseSections(text).files[0], { pages: raw.numPages, slides: raw.numPages });
  expect(problems).toEqual([]);
  return buildModel({ ...raw, outline: items });
}
const rebuilt = (raw: RawDocument, entries: readonly OutlineEntry[]) => buildModel({ ...raw, outline: outlineOfEntries(entries) });

describe('the entries of a PDF', () => {
  it('list headings and titled pages in reading order', () => {
    const { entries, ofHeading } = entriesOf(buildModel(DECK));
    expect(lines(entries).slice(0, 7)).toEqual([
      '# 1 Networks', '  - 1 Networks', '  - 2 Agenda', '  # 3 Layers', '    - 3 The layer model', '    - 4 Frames', '    - 5 Packets',
    ]);
    expect(entries).toHaveLength(6 + 12);
    expect([...ofHeading.values()].map((index) => entries[index].title)).toEqual(['Networks', 'Layers', 'Rigging', 'Storage', 'Disks', 'File systems']);
    expect(entriesProblem(entries, 12)).toBeNull();
  });

  it('of a text with headings only hold no page', () => {
    const { entries } = entriesOf(buildModel(TEXT));
    expect(lines(entries)).toEqual(['# 1 Introduction', '# 5 Methods', '  # 6 Sampling', '  # 13 Analysis', '# 21 Results', '# 32 Discussion']);
  });

  it('say where pages lie under the heading above again', () => {
    // Page 4 lies under the chapter, after its section.
    const raw = pdf(5, [item('Chapter', 0, [item('', 0), item('Section', 1, [item('', 1), item('', 2)]), item('', 3)])]);
    const model = buildModel(raw);
    expect(model.frames.map((frame) => frame.heading?.title)).toEqual(['Chapter', 'Section', 'Section', 'Chapter', 'Chapter']);
    const { entries } = entriesOf(model);
    expect(lines(entries)).toEqual(['# 1 Chapter', '  # 2 Section', '  - 4']);
    expect(shape(rebuilt(raw, entries))).toEqual(shape(model));
  });

  it.each([['a deck with titles', DECK], ['a text with headings', TEXT]])('give the same model again: %s', (_, raw) => {
    const model = buildModel(raw);
    const { entries } = entriesOf(model);
    expect(shape(rebuilt(raw, entries))).toEqual(shape(model));
    expect(shape(saved(raw, entries))).toEqual(shape(model));
  });

  it.each(['deck.pdf', 'flat-deck.pdf', 'talk_notes.pdf'])('give the same model again: the fixture %s', async (name) => {
    const raw = await rawFixture(name);
    const model = buildModel(raw);
    if (model.leafBookmarks === 'part') return;
    const { entries } = entriesOf(model);
    expect(entriesProblem(entries, raw.numPages)).toBeNull();
    expect(shape(rebuilt(raw, entries))).toEqual(shape(model));
    if (model.headings.length > 0) expect(shape(saved(raw, entries))).toEqual(shape(model));
  });

  it('keep a heading without pages a heading in a saved file', () => {
    const { entries } = entriesOf(buildModel(TEXT));
    const text = formatSections({ files: [{ file: 'a.pdf', pages: 40, items: outlineOfEntries(entries) }] });
    expect(text).toContain('\n5 Methods\n  6 Sampling\n    6\n');
  });
});

describe('what is wrong with a list', () => {
  const heading = (level: number, page: number, title = 'A'): OutlineEntry => ({ level, page, title, heading: true });
  const page = (level: number, at: number): OutlineEntry => ({ level, page: at, title: '', heading: false });

  it.each([
    ['a level that is skipped', [heading(1, 0), heading(3, 1)], 'Entry 2: level 3 does not follow the heading above it.'],
    ['a first entry below the first level', [heading(2, 0)], 'Entry 1: level 2 does not follow the heading above it.'],
    ['an entry below a page', [heading(1, 0), page(2, 0), page(3, 1)], 'Entry 3: level 3 does not follow the heading above it.'],
    ['pages that go back', [heading(1, 3), heading(1, 2)], 'Entry 2: page 3 comes after page 4.'],
    ['a page the PDF does not have', [heading(1, 9)], 'Entry 1: page 10, but the PDF has 5 pages.'],
    ['a heading without a name', [heading(1, 0, ' ')], 'Entry 1: a heading needs a name.'],
  ])('is %s', (_, entries, problem) => expect(entriesProblem(entries, 5)).toBe(problem));
});

describe('renaming a heading', () => {
  const { entries } = entriesOf(buildModel(DECK));

  it('changes its title alone', () => {
    const next = renameEntry(entries, at(entries, 'Layers'), '  The   layer model ')!;
    expect(shape(rebuilt(DECK, next)).headings.map(([, title]) => title)).toEqual(['Networks', 'The layer model', 'Rigging', 'Storage', 'Disks', 'File systems']);
    expect(shape(rebuilt(DECK, next)).titles).toEqual(shape(buildModel(DECK)).titles);
  });

  it('does nothing with an empty name, the same name, or a page', () => {
    expect(renameEntry(entries, at(entries, 'Layers'), '   ')).toBeNull();
    expect(renameEntry(entries, at(entries, 'Layers'), 'Layers')).toBeNull();
    expect(renameEntry(entries, 1, 'New')).toBeNull();
  });
});

describe('moving a heading one level', () => {
  const model = buildModel(DECK);
  const { entries } = entriesOf(model);

  it('up takes what is below it along, and what followed it lies below it', () => {
    const next = done(shiftLevel(entries, at(entries, 'Layers'), -1));
    expect(entriesProblem(next, 12)).toBeNull();
    const after = shape(rebuilt(DECK, next));
    expect(after.headings.map(([level, title]) => [level, title])).toEqual([
      [1, 'Networks'], [1, 'Layers'], [2, 'Rigging'], [1, 'Storage'], [2, 'Disks'], [2, 'File systems'],
    ]);
    // No page changed its place or its title.
    expect(after.titles).toEqual(shape(model).titles);
    expect(after.owners).toEqual(['Networks', 'Networks', 'Layers', 'Layers', 'Layers', 'Rigging', 'Rigging', 'Storage', 'Disks', 'Disks', 'File systems', 'File systems']);
  });

  it('down puts it below the heading before it on its level', () => {
    const next = done(shiftLevel(entries, at(entries, 'Storage'), 1));
    expect(entriesProblem(next, 12)).toBeNull();
    expect(shape(rebuilt(DECK, next)).headings.map(([level, title]) => [level, title])).toEqual([
      [1, 'Networks'], [2, 'Layers'], [2, 'Rigging'], [2, 'Storage'], [3, 'Disks'], [3, 'File systems'],
    ]);
  });

  it('up and then down gives the list as it was', () => {
    const up = done(shiftLevel(entries, at(entries, 'Rigging'), -1));
    expect(done(shiftLevel(up, at(up, 'Rigging'), 1))).toEqual(entries);
  });

  it('is refused on the first level, without a heading before it, and for a page', () => {
    expect(why(shiftLevel(entries, at(entries, 'Networks'), -1))).toBe('It stands on the first level.');
    expect(why(shiftLevel(entries, at(entries, 'Networks'), 1))).toBe('No heading stands before it on this level.');
    // Pages of the chapter stand before its first section.
    expect(why(shiftLevel(entries, at(entries, 'Layers'), 1))).toBe('No heading stands before it on this level.');
    expect(why(shiftLevel(entries, 1, 1))).toBe('This is no heading.');
  });

  it('is refused below the deepest level', () => {
    const deep: OutlineEntry[] = [1, 2, 3, 4, 5, 6].map((level) => ({ level, page: 0, title: `H${level}`, heading: true }));
    const list = [{ level: 1, page: 0, title: 'First', heading: true }, ...deep];
    expect(why(shiftLevel(list, 1, 1))).toBe('Headings go 6 levels deep.');
  });
});

describe('removing a heading', () => {
  const model = buildModel(DECK);
  const { entries } = entriesOf(model);

  it('gives its pages to what stands before', () => {
    const next = done(removeHeading(entries, at(entries, 'Rigging')));
    expect(entriesProblem(next, 12)).toBeNull();
    const after = shape(rebuilt(DECK, next));
    expect(after.headings.map(([level, title, , frames]) => [level, title, frames])).toEqual([
      [1, 'Networks', [0, 1]], [2, 'Layers', [2, 3, 4, 5, 6]], [1, 'Storage', [7]], [2, 'Disks', [8, 9]], [2, 'File systems', [10, 11]],
    ]);
    expect(after.titles).toEqual(shape(model).titles);
  });

  it('of the first chapter puts its pages before the first heading and its sections on its level', () => {
    const next = done(removeHeading(entries, at(entries, 'Networks')));
    expect(entriesProblem(next, 12)).toBeNull();
    const after = shape(rebuilt(DECK, next));
    expect(after.headings.map(([level, title]) => [level, title])).toEqual([[1, 'Layers'], [1, 'Rigging'], [1, 'Storage'], [2, 'Disks'], [2, 'File systems']]);
    expect(after.owners.slice(0, 3)).toEqual([null, null, 'Layers']);
  });

  it('of a chapter after another puts its sections below that one', () => {
    const next = done(removeHeading(entries, at(entries, 'Storage')));
    expect(entriesProblem(next, 12)).toBeNull();
    const after = shape(rebuilt(DECK, next));
    expect(after.headings.map(([level, title]) => [level, title])).toEqual([[1, 'Networks'], [2, 'Layers'], [2, 'Rigging'], [2, 'Disks'], [2, 'File systems']]);
    // The page of the chapter joins the section before it.
    expect(after.owners[7]).toBe('Rigging');
  });

  it('in a text keeps every page, and its sections go below the heading before it', () => {
    const text = entriesOf(buildModel(TEXT)).entries;
    const next = done(removeHeading(text, at(text, 'Methods')));
    expect(lines(next)).toEqual(['# 1 Introduction', '  # 6 Sampling', '  # 13 Analysis', '# 21 Results', '# 32 Discussion']);
    expect(rebuilt(TEXT, next).frames.map((frame) => frame.heading?.title).slice(3, 6)).toEqual(['Introduction', 'Introduction', 'Sampling']);
  });

  it('is refused for the last heading and for a page', () => {
    const one: OutlineEntry[] = [{ level: 1, page: 0, title: 'Only', heading: true }, { level: 2, page: 0, title: '', heading: false }];
    expect(why(removeHeading(one, 0))).toContain('The last heading stays.');
    expect(why(removeHeading(entries, 1))).toBe('This is no heading.');
  });
});

describe('starting a section at a page', () => {
  const model = buildModel(DECK);
  const { entries } = entriesOf(model);

  it('puts a heading on the level of the one the page lies under', () => {
    const next = done(startSection(entries, 3, 'Frames and packets'));
    expect(entriesProblem(next, 12)).toBeNull();
    const after = shape(rebuilt(DECK, next));
    expect(after.headings.slice(0, 4).map(([level, title, , frames]) => [level, title, frames])).toEqual([
      [1, 'Networks', [0, 1]], [2, 'Layers', [2]], [2, 'Frames and packets', [3, 4]], [2, 'Rigging', [5, 6]],
    ]);
    expect(after.titles).toEqual(shape(model).titles);
  });

  it('before the first section of a chapter is a section too, and the chapter keeps its sections', () => {
    const next = done(startSection(entries, 1, 'Overview'));
    expect(entriesProblem(next, 12)).toBeNull();
    const after = shape(rebuilt(DECK, next));
    expect(after.headings.slice(0, 4).map(([level, title, , frames]) => [level, title, frames])).toEqual([
      [1, 'Networks', [0]], [2, 'Overview', [1]], [2, 'Layers', [2, 3, 4]], [2, 'Rigging', [5, 6]],
    ]);
    expect(after.titles).toEqual(shape(model).titles);
  });

  it('before the first heading holds the pages up to it', () => {
    const raw = pdf(6, [item('One', 0), item('Two', 1), item('Three', 2), item('Chapter', 3, [item('Four', 3), item('Five', 4), item('Six', 5)])]);
    const list = entriesOf(buildModel(raw)).entries;
    const next = done(startSection(list, 1, 'Opening'));
    expect(entriesProblem(next, 6)).toBeNull();
    expect(rebuilt(raw, next).frames.map((frame) => frame.heading?.title ?? null)).toEqual([null, 'Opening', 'Opening', 'Chapter', 'Chapter', 'Chapter']);
  });

  it('in a text stands between the headings around the page', () => {
    const text = entriesOf(buildModel(TEXT)).entries;
    const next = done(startSection(text, 8, 'Strata'));
    expect(lines(next)).toEqual(['# 1 Introduction', '# 5 Methods', '  # 6 Sampling', '  # 9 Strata', '  # 13 Analysis', '# 21 Results', '# 32 Discussion']);
    const after = done(startSection(text, 39, 'Outlook'));
    expect(lines(after).at(-1)).toBe('# 40 Outlook');
  });

  it('is refused where a section begins, and without a name', () => {
    expect(canStart(entries, 2)).toBe(false);
    expect(why(startSection(entries, 2, 'Again'))).toBe('A section begins here already.');
    expect(why(startSection(entries, 3, '  '))).toBe('A heading needs a name.');
  });
});

describe('every change keeps the list valid', () => {
  it.each([['a deck', DECK], ['a text', TEXT]])('for every heading and page of %s', (_, raw) => {
    const model = buildModel(raw);
    const { entries } = entriesOf(model);
    const results: Edited[] = [];
    entries.forEach((entry, index) => {
      if (entry.heading) results.push(shiftLevel(entries, index, -1), shiftLevel(entries, index, 1), removeHeading(entries, index));
    });
    for (let page = 0; page < raw.numPages; page++) results.push(startSection(entries, page, 'New section'));
    const changed = results.flatMap((result) => ('entries' in result ? [result.entries] : []));
    expect(changed.length).toBeGreaterThan(10);
    for (const list of changed) {
      expect(entriesProblem(list, raw.numPages)).toBeNull();
      const after = rebuilt(raw, list);
      // No page is lost and none changes its title; what is written is read the same.
      expect(after.frames.map((frame) => frame.title)).toEqual(model.frames.map((frame) => frame.title));
      expect(shape(saved(raw, list))).toEqual(shape(after));
      expect(entriesOf(after).entries).toEqual(list);
    }
  });
});

describe('the heading of a PDF in an overview', () => {
  const chapter = pdf(6, [item('Networks', 0, [item('Title', 0), item('Layers', 1, [item('Frames', 1), item('Packets', 2)]), item('Rigging', 3, [item('Tables', 3), item('Routes', 4), item('End', 5)])])]);
  const plain = pdf(4, [item('Disks', 0, [item('Blocks', 0), item('Awnings', 1)]), item('File systems', 2, [item('Trees', 2), item('Journals', 3)])]);

  it('finds the one heading that holds all of a PDF', () => {
    expect(loneTop(entriesOf(buildModel(chapter)).entries)).toBe(0);
    expect(loneTop(entriesOf(buildModel(plain)).entries)).toBe(-1);
    expect(loneTop(entriesOf(buildModel(DECK)).entries)).toBe(-1);
  });

  it('matches the headings of the overview with those of the PDF alone', () => {
    const deck = buildDeckModel([{ raw: chapter, key: '1', title: 'Offshore Sailings in Practice' }, { raw: plain, key: '2', title: 'Storage' }]);
    expect(deck.headings.map((heading) => `${heading.level} ${heading.title}`)).toEqual([
      '1 Offshore Sailings in Practice', '2 Networks', '3 Layers', '3 Rigging', '1 Storage', '2 Disks', '2 File systems',
    ]);
    const first = ownHeadings(deck, 0, buildModel(chapter))!;
    expect([first.top.title, first.merged]).toEqual(['Offshore Sailings in Practice', false]);
    expect([...first.own]).toEqual([[1, 0], [2, 1], [3, 2]]);
    const second = ownHeadings(deck, 1, buildModel(plain))!;
    expect([second.top.title, second.merged, [...second.own]]).toEqual(['Storage', false, [[5, 0], [6, 1]]]);
  });

  it('knows a heading of the PDF that is the heading of the overview', () => {
    // Called by its one heading, the PDF has one heading where it would have two.
    const deck = buildDeckModel([{ raw: chapter, key: '1', title: 'Networks' }, { raw: plain, key: '2', title: 'Storage' }]);
    expect(deck.headings.map((heading) => `${heading.level} ${heading.title}`).slice(0, 3)).toEqual(['1 Networks', '2 Layers', '2 Rigging']);
    const first = ownHeadings(deck, 0, buildModel(chapter))!;
    expect(first.merged).toBe(true);
    expect([...first.own]).toEqual([[1, 1], [2, 2], [0, 0]]);
  });

  it('gives null for a PDF that is not in the overview', () => {
    const deck = buildDeckModel([{ raw: chapter, key: '1' }, { raw: plain, key: '2' }]);
    expect(ownHeadings(deck, 5, buildModel(chapter))).toBeNull();
  });
});

describe('a change by hand keeps what each heading is', () => {
  const ranks = (model: DocumentModel) => model.headings.map((heading) => `${heading.rank} ${heading.title}`);
  /** The ranks after a change, with the names the change gave. */
  const after = (raw: RawDocument, entries: readonly OutlineEntry[]) => ranks(rebuilt(raw, entries));
  const renamed = (model: DocumentModel, from: string, to: string) => ranks(model).map((line) => (line.slice(2) === from ? `${line.slice(0, 2)}${to}` : line));

  it.each([
    ['0. Organization', 'Getting organised', 'parts: -'],
    ['1. Introduction', 'Basics', 'parts: -'],
    ['1. Introduction', '1. Basics', null],
  ])('a chapter above numbered sections stays one when "%s" is called "%s", also in the file, which says it where needed: %s', async (from, to, line) => {
    const raw = await rawFixture('deck.pdf');
    const model = buildModel(raw);
    const { entries } = entriesOf(model);
    const next = renameEntry(entries, at(entries, from), to)!;
    expect(after(raw, next)).toEqual(renamed(model, from, to));
    expect(rebuilt(raw, next).parts).toBe(false);
    expect(ranks(saved(raw, next))).toEqual(after(raw, next));
    expect(fileOf(raw, next).split('\n').filter((each) => each.startsWith('parts'))).toEqual(line ? [line] : []);
    // And the next change starts from what is shown.
    expect(entriesOf(rebuilt(raw, next)).entries).toEqual(next);
  });

  it('a section given a number makes no part of its chapter', () => {
    const { entries } = entriesOf(buildModel(DECK));
    const next = renameEntry(entries, at(entries, 'Layers'), '1. Layers')!;
    expect(after(DECK, next)).toEqual(['1 Networks', '2 1. Layers', '2 Rigging', '1 Storage', '2 Disks', '2 File systems']);
  });

  it('a part given a number stays a part, and its chapters stay chapters', async () => {
    const raw = await rawFixture('parts.pdf');
    const model = buildModel(raw);
    const { entries } = entriesOf(model);
    const next = renameEntry(entries, at(entries, 'Part I · Basics'), '1. Basics')!;
    expect(after(raw, next)).toEqual(renamed(model, 'Part I · Basics', '1. Basics'));
    expect(after(raw, next)).toContain('0 1. Basics');
    // The file names the pages of both parts; without the change it has no such line.
    expect(ranks(saved(raw, next))).toEqual(after(raw, next));
    expect(fileOf(raw, next)).toMatch(/\npages: \d+\nparts: \d+, \d+\n\d/);
    expect(ranks(saved(raw, entries))).toEqual(ranks(model));
    expect(fileOf(raw, entries)).not.toContain('parts');
  });

  it('the line is read as written: "-" for none, pages for the first level only, and a block without it by its names', () => {
    const read = (head: string) => {
      const [block] = parseSections(`sectile: 1\nfile: a.pdf\npages: 9\n${head}1 Start\n  1 1. Dates\n    1\n  3 2. Rooms\n    3\n5 Soil\n  5 1. Sand\n    5\n`).files;
      return ranks(buildModel({ ...pdf(9, []), outline: outlineOf(block, { pages: 9, slides: 9 }).items }));
    };
    expect(read('')).toEqual(['0 Start', '1 1. Dates', '1 2. Rooms', '0 Soil', '1 1. Sand']);
    expect(read('parts: -\n')).toEqual(['1 Start', '2 1. Dates', '2 2. Rooms', '1 Soil', '2 1. Sand']);
    expect(read('parts: 5\n')).toEqual(['1 Start', '2 1. Dates', '2 2. Rooms', '0 Soil', '1 1. Sand']);
    expect(read('Parts : 1,5\n')).toEqual(['0 Start', '1 1. Dates', '1 2. Rooms', '0 Soil', '1 1. Sand']);
  });

  it('a heading moved by hand is no part, and one started by hand neither', async () => {
    const raw = await rawFixture('parts.pdf');
    const { entries } = entriesOf(buildModel(raw));
    // Below the part before it, a part is a chapter with its chapters as sections.
    const down = after(raw, done(shiftLevel(entries, at(entries, 'Part II · Practice'), 1)));
    expect(down).toEqual(expect.arrayContaining(['0 Part I · Basics', '1 Part II · Practice', '2 3. Tools', '2 4. Cases']));
    // Out of its part, a chapter is a chapter beside it.
    const up = after(raw, done(shiftLevel(entries, at(entries, '1. Principles'), -1)));
    expect(up).toEqual(expect.arrayContaining(['0 Part I · Basics', '1 1. Principles', '2 2. Methods', '0 Part II · Practice']));
    const deck = entriesOf(buildModel(DECK)).entries;
    const started = done(startSection(deck, 1, 'Overview'));
    const numbered = renameEntry(started, at(started, 'Layers'), '1. Layers')!;
    expect(after(DECK, numbered).slice(0, 3)).toEqual(['1 Networks', '2 Overview', '2 1. Layers']);
  });
});

import { describe, expect, it } from 'vitest';
import { buildModel, type RawDocument } from '../../src/core/model.js';
import {
  entriesOf, entriesProblem, levelChoices, levelWord, outlineOfEntries, reachOf, removeHeading, shiftLevel, startHeading, startPart, startSection,
  type Edited, type OutlineEntry,
} from '../../src/core/outlineedit.js';
import { formatSections, outlineOf, parseSections } from '../../src/core/sections.js';

/** A heading by level, page from 1 and name; `part` for one that wraps chapters. */
const h = (level: number, page: number, title: string, part = false): OutlineEntry => ({ level, page: page - 1, title, heading: true, ...(part ? { part: true as const } : {}) });
/** A page that lies on a level without a heading of its own before it. */
const p = (level: number, page: number): OutlineEntry => ({ level, page: page - 1, title: '', heading: false });
const lines = (entries: readonly OutlineEntry[]) => entries.map(({ level, page, title, heading, part }) => `${'  '.repeat(level - 1)}${part ? 'P' : heading ? '#' : '-'} ${page + 1} ${title}`.trimEnd());
const done = (edited: Edited): OutlineEntry[] => {
  if ('why' in edited) throw new Error(edited.why);
  return edited.entries;
};
const why = (edited: Edited): string | null => ('why' in edited ? edited.why : null);
const raw = (pages: number): RawDocument => ({ numPages: pages, labels: null, outline: [], title: null });
/** The ranks and names a list gives when it is shown. */
const shown = (entries: readonly OutlineEntry[], pages = 40) => buildModel({ ...raw(pages), outline: outlineOfEntries(entries) }).headings.map((heading) => `${heading.rank} ${heading.title}`);

/** Two chapters with sections, the first with a subsection; 40 pages. */
const BOOK = [
  h(1, 1, 'Flour'), h(2, 3, 'Types'), h(3, 5, 'Rye'), h(2, 8, 'Choosing'),
  h(1, 12, 'Water'), h(2, 14, 'Hard and soft'),
  h(1, 20, 'Salt'),
];

describe('a heading started on a chosen level', () => {
  it('as a section in the middle of a section stands beside it', () => {
    expect(lines(done(startHeading(BOOK, 9, 'Cost', 2)))).toEqual([
      '# 1 Flour', '  # 3 Types', '    # 5 Rye', '  # 8 Choosing', '  # 10 Cost', '# 12 Water', '  # 14 Hard and soft', '# 20 Salt',
    ]);
  });

  it('as a subsection lies in the section of the page', () => {
    expect(lines(done(startHeading(BOOK, 9, 'Cost', 3))).slice(3, 5)).toEqual(['  # 8 Choosing', '    # 10 Cost']);
  });

  it('as a chapter takes the sections after it, and a subsection after it becomes its section', () => {
    const next = done(startHeading(BOOK, 3, 'Grain', 1));
    expect(lines(next)).toEqual(['# 1 Flour', '  # 3 Types', '# 4 Grain', '  # 5 Rye', '  # 8 Choosing', '# 12 Water', '  # 14 Hard and soft', '# 20 Salt']);
    expect(entriesProblem(next, 40)).toBeNull();
  });

  it('skips no level, and says which one is missing', () => {
    expect(why(startHeading(BOOK, 1, 'Deep', 3))).toBe('No section stands above this page.');
    expect(why(startHeading([], 4, 'Deep', 2))).toBe('No chapter stands above this page.');
  });

  it('where a heading begins stands above it, which it then takes, or is its first sub-heading', () => {
    expect(why(startHeading(BOOK, 7, 'Again', 2))).toBe('“Choosing” begins at this page.');
    expect(lines(done(startHeading(BOOK, 7, 'Baking', 1))).slice(0, 5)).toEqual(['# 1 Flour', '  # 3 Types', '    # 5 Rye', '# 8 Baking', '  # 8 Choosing']);
    expect(lines(done(startHeading(BOOK, 7, 'By taste', 3))).slice(3, 6)).toEqual(['  # 8 Choosing', '    # 8 By taste', '# 12 Water']);
    expect(why(startHeading(BOOK, 7, 'Deep', 4))).toBe('No subsection stands above this page.');
    expect(why(startHeading(BOOK, 11, 'Again', 1))).toBe('“Water” begins at this page.');
    // The first section of a chapter that begins there keeps the sections that follow beside it.
    expect(lines(done(startHeading(BOOK, 11, 'Sources', 2))).slice(4)).toEqual(['# 12 Water', '  # 12 Sources', '  # 14 Hard and soft', '# 20 Salt']);
    // A chapter on the page of its part, and a section on the page of both.
    const part = done(startPart([], 2, 'Basics'));
    const chapter = done(startHeading(part, 2, 'Grain', 2));
    expect(lines(done(startHeading(chapter, 2, 'Wheat', 3)))).toEqual(['P 3 Basics', '  # 3 Grain', '    # 3 Wheat']);
    expect(shown(done(startHeading(chapter, 2, 'Wheat', 3)))).toEqual(['0 Basics', '1 Grain', '2 Wheat']);
  });

  it('keeps pages with entries of their own under the heading they follow', () => {
    // Page 4 lies directly in the chapter, after its section.
    const list = [h(1, 1, 'One'), h(2, 2, 'Inner'), p(2, 4), h(1, 5, 'Two')];
    expect(lines(done(startHeading(list, 2, 'Sub', 3)))).toEqual(['# 1 One', '  # 2 Inner', '    # 3 Sub', '  - 4', '# 5 Two']);
    expect(lines(done(startHeading(list, 3, 'Late', 2)))).toEqual(['# 1 One', '  # 2 Inner', '  # 4 Late', '    - 4', '# 5 Two']);
  });

  it('without a level is "Section here", and directly in a part a chapter of it', () => {
    expect(done(startHeading(BOOK, 9, 'Cost'))).toEqual(done(startSection(BOOK, 9, 'Cost')));
    const parts = [h(1, 1, 'First', true), h(1, 20, 'Second', true)];
    expect(lines(done(startSection(parts, 4, 'Grain')))).toEqual(['P 1 First', '  # 5 Grain', 'P 20 Second']);
    expect(shown(done(startSection(parts, 4, 'Grain')))).toEqual(['0 First', '1 Grain', '0 Second']);
  });

  it('is valid on every level at every page', () => {
    for (let page = 0; page < 40; page++) {
      for (const { result } of levelChoices(BOOK, page, 'New')) {
        if ('entries' in result) expect(entriesProblem(result.entries, 40)).toBeNull();
      }
    }
  });
});

describe('a part started at a page', () => {
  it('where a chapter begins takes the chapters up to the next part, and those before stay outside', () => {
    const first = done(startPart(BOOK, 11, 'Liquids'));
    expect(lines(first)).toEqual(['# 1 Flour', '  # 3 Types', '    # 5 Rye', '  # 8 Choosing', 'P 12 Liquids', '  # 12 Water', '    # 14 Hard and soft', '  # 20 Salt']);
    expect(shown(first)).toEqual(['1 Flour', '2 Types', '3 Rye', '2 Choosing', '0 Liquids', '1 Water', '2 Hard and soft', '1 Salt']);
    const both = done(startPart(first, 0, 'Solids'));
    expect(lines(both).slice(0, 6)).toEqual(['P 1 Solids', '  # 1 Flour', '    # 3 Types', '      # 5 Rye', '    # 8 Choosing', 'P 12 Liquids']);
    expect(shown(both)).toEqual(['0 Solids', '1 Flour', '2 Types', '3 Rye', '2 Choosing', '0 Liquids', '1 Water', '2 Hard and soft', '1 Salt']);
  });

  it('in a part takes the chapters from there on', () => {
    const one = done(startPart(BOOK, 0, 'All'));
    const two = done(startPart(one, 19, 'Rest'));
    expect(shown(two)).toEqual(['0 All', '1 Flour', '2 Types', '3 Rye', '2 Choosing', '1 Water', '2 Hard and soft', '0 Rest', '1 Salt']);
  });

  it('in a PDF without headings holds the pages, and chapters are then started in it', () => {
    const one = done(startPart([], 0, 'Basics'));
    const two = done(startPart(one, 20, 'Practice'));
    expect(lines(two)).toEqual(['P 1 Basics', 'P 21 Practice']);
    const chapters = done(startHeading(done(startHeading(two, 2, 'Grain')), 24, 'Ovens'));
    expect(shown(chapters)).toEqual(['0 Basics', '1 Grain', '0 Practice', '1 Ovens']);
    expect(why(startHeading(chapters, 30, 'Outside', 1))).toBe('It would end the part “Practice”.');
  });

  it('is refused where the chapter goes on with a section, and where a part begins', () => {
    expect(why(startPart(BOOK, 1, 'No'))).toBe('The chapter “Flour” goes on with “Types”: a part starts where a chapter starts.');
    expect(why(startPart(BOOK, 5, 'No'))).toBe('The chapter “Flour” goes on with “Choosing”: a part starts where a chapter starts.');
    // Where a section begins the chapter is still open.
    expect(why(startPart(BOOK, 7, 'No'))).toBe('The chapter “Flour” goes on with “Choosing”: a part starts where a chapter starts.');
    const one = done(startPart(BOOK, 11, 'Liquids'));
    expect(why(startPart(one, 11, 'Again'))).toBe('The part “Liquids” begins at this page.');
  });

  it('after the last section of a chapter ends the chapter, as a new chapter would: working through a PDF page by page', () => {
    // Pages 9 to 11 are the last of "Choosing" and of "Flour".
    const mid = done(startPart(BOOK, 9, 'Liquids'));
    expect(lines(mid)).toEqual(['# 1 Flour', '  # 3 Types', '    # 5 Rye', '  # 8 Choosing', 'P 10 Liquids', '  # 12 Water', '    # 14 Hard and soft', '  # 20 Salt']);
    expect(entriesProblem(mid, 40)).toBeNull();
    // Part, chapter, chapter, then the next part in the last chapter, also with entries for its pages.
    let list = done(startPart([], 0, 'One'));
    list = done(startHeading(list, 2, 'A'));
    list = done(startHeading(list, 10, 'B'));
    list = done(startPart(list, 20, 'Two'));
    expect(lines(list)).toEqual(['P 1 One', '  # 3 A', '  # 11 B', 'P 21 Two']);
    const titled = [h(1, 1, 'A'), p(2, 1), p(2, 2), p(2, 3), h(1, 4, 'B'), p(2, 4)];
    expect(lines(done(startPart(titled, 1, 'Late')))).toEqual(['# 1 A', '  - 1', 'P 2 Late', '  - 2', '  - 3', '  # 4 B', '    - 4']);
  });

  it('is said in the sections file where the names would not say it, and read again', () => {
    const parts = done(startPart(done(startPart(BOOK, 11, 'Liquids')), 0, 'Solids'));
    const text = formatSections({ files: [{ file: 'a.pdf', pages: 40, items: outlineOfEntries(parts) }] });
    expect(text).toMatch(/^parts: 1, 12$/m);
    const { items, problems } = outlineOf(parseSections(text).files[0], { pages: 40, slides: 40 });
    expect(problems).toEqual([]);
    const model = buildModel({ ...raw(40), outline: items });
    expect(model.headings.map((heading) => `${heading.rank} ${heading.title}`)).toEqual(shown(parts));
    // What is shown is the list again: a part stays one through the next change.
    expect(lines(entriesOf(model).entries)).toEqual(lines(parts));
  });

  it('removed leaves its chapters chapters: in the part before, else outside any', () => {
    const one = done(startPart(BOOK, 11, 'Liquids'));
    const both = done(startPart(one, 0, 'Solids'));
    const second = both.findIndex((entry) => entry.title === 'Liquids');
    expect(shown(done(removeHeading(both, second)))).toEqual(['0 Solids', '1 Flour', '2 Types', '3 Rye', '2 Choosing', '1 Water', '2 Hard and soft', '1 Salt']);
    expect(shown(done(removeHeading(both, 0)))).toEqual(['1 Flour', '2 Types', '3 Rye', '2 Choosing', '0 Liquids', '1 Water', '2 Hard and soft', '1 Salt']);
    // A chapter stands before it: the chapters do not become its sections.
    expect(lines(done(removeHeading(one, one.findIndex((entry) => entry.title === 'Liquids'))))).toEqual(lines(BOOK));
  });

  it('keeps its chapters from moving up beside it', () => {
    const one = done(startPart(BOOK, 11, 'Liquids'));
    expect(why(shiftLevel(one, one.findIndex((entry) => entry.title === 'Salt'), -1))).toBe('A chapter is the first level in a part.');
    expect(why(shiftLevel(one, one.findIndex((entry) => entry.title === 'Hard and soft'), -1))).toBeNull();
  });
});

describe('the levels to choose from', () => {
  const words = (choices: ReturnType<typeof levelChoices>) => choices.map(({ rank, usual, result }) => `${levelWord(rank)}${usual ? '*' : ''}${'why' in result ? ': ' + result.why : ''}`);

  it('are a part, a chapter, a section and a subsection, and deeper where the page allows', () => {
    expect(words(levelChoices(BOOK, 1, 'x'))).toEqual([
      'Part: The chapter “Flour” goes on with “Types”: a part starts where a chapter starts.', 'Chapter', 'Section*', 'Subsection: No section stands above this page.',
    ]);
    expect(words(levelChoices(BOOK, 5, 'x'))).toEqual([
      'Part: The chapter “Flour” goes on with “Choosing”: a part starts where a chapter starts.', 'Chapter', 'Section', 'Subsection*', 'Sub-subsection',
    ]);
  });

  it('at a page where a chapter begins leave the part', () => {
    expect(words(levelChoices(BOOK, 11, 'x'))).toEqual(['Part', 'Chapter: “Water” begins at this page.', 'Section', 'Subsection: No section stands above this page.']);
    // Where a part begins, the levels count from it.
    const part = done(startPart(BOOK, 11, 'Liquids'));
    expect(words(levelChoices(part, 11, 'x'))).toEqual(['Part: The part “Liquids” begins at this page.', 'Chapter: “Water” begins at this page.', 'Section', 'Subsection: No section stands above this page.']);
    expect(words(levelChoices(done(startPart([], 2, 'Basics')), 2, 'x'))).toEqual(['Part: The part “Basics” begins at this page.', 'Chapter', 'Section: No chapter stands above this page.', 'Subsection: No section stands above this page.']);
  });

  it('in a part begin below it', () => {
    const one = done(startPart(BOOK, 11, 'Liquids'));
    expect(words(levelChoices(one, 15, 'x'))).toEqual([
      'Part', 'Chapter', 'Section*', 'Subsection',
    ]);
    expect(levelChoices(one, 15, 'x').map(({ level }) => level)).toEqual([0, 2, 3, 4]);
  });

  it('say what the heading would hold', () => {
    const chapter = startHeading(BOOK, 3, 'Grain', 1);
    if (!('entries' in chapter)) throw new Error('refused');
    expect(reachOf(chapter.entries, chapter.at, 40)).toEqual({ last: 10, under: null, over: ['Rye', 'Choosing'] });
    const section = startHeading(BOOK, 9, 'Cost', 2);
    if (!('entries' in section)) throw new Error('refused');
    expect(reachOf(section.entries, section.at, 40)).toEqual({ last: 10, under: 'Flour', over: [] });
    const part = startPart(BOOK, 11, 'Liquids');
    if (!('entries' in part)) throw new Error('refused');
    expect(reachOf(part.entries, part.at, 40)).toEqual({ last: 39, under: null, over: ['Water', 'Salt'] });
  });

  it('name the ranks', () => {
    expect([0, 1, 2, 3, 4, 5].map(levelWord)).toEqual(['Part', 'Chapter', 'Section', 'Subsection', 'Sub-subsection', 'Level 5 heading']);
  });
});

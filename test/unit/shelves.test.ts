import { describe, expect, it } from 'vitest';
import { DEFAULT_KINDS, LECTURE_KINDS, kindLabel, parseKinds, shelfOf, shelve, type ShelfInput } from '../../src/core/shelves.js';

const files = (...names: string[]): ShelfInput[] => names.map((name) => ({ name }));
/** Shelves as "key: kind, kind" lines, for short expectations. */
const outline = (input: ShelfInput[], kinds?: string[]) =>
  shelve(input, kinds ?? LECTURE_KINDS).map((shelf) => `${shelf.key ?? '-'}: ${shelf.entries.map((entry) => entry.kind || entry.name).join(', ')}`);

describe('shelves from file names', () => {
  it('groups courses by the longest prefix another file shares', () => {
    expect(outline(files('crs-presentation.pdf', 'crs-handout.pdf', 'crs-sheets.pdf', 'crs-glossary-terms.pdf',
      'crs-lab-sheets.pdf', 'crs-lab-solutions.pdf', 'deck.pdf'))).toEqual([
      'crs: presentation, handout, sheets, glossary-terms',
      'crs-lab: sheets, solutions',
      '-: deck.pdf',
    ]);
  });

  it('puts a file named like its shelf first, without a kind', () => {
    expect(outline(files('deck-v2.pdf', 'deck.pdf'))).toEqual(['deck: deck.pdf, v2']);
    expect(shelve(files('deck-v2.pdf', 'deck.pdf'))[0].entries.map((entry) => entry.label)).toEqual(['deck.pdf', 'V2']);
  });

  it('takes underscores as separators', () => {
    expect(outline(files('carto_slides.pdf', 'carto_notes.pdf'))).toEqual(['carto: slides, notes']);
  });

  it('matches a prefix only up to a separator', () => {
    // "crs" is not a prefix of "crsX-..." and "crs-lab" not of "crs-labs".
    expect(shelfOf('crs-handout', ['crsx-handout'])).toEqual({ key: 'crs', kind: 'handout' });
    expect(shelfOf('crs-lab-sheets', ['crs-labs', 'crs-handout'])).toEqual({ key: 'crs', kind: 'lab-sheets' });
  });

  it('sorts a folder of many PDFs into seven courses', () => {
    const names = ['alg', 'bio', 'cal', 'crs', 'crs-lab', 'dsc', 'eco']
      .flatMap((course) => ['handout', 'sheets', 'solutions'].map((kind) => `${course}-${kind}.pdf`))
      .concat('cal-presentation.pdf', 'dsc-presentation.pdf', 'cal-instruction-reference.pdf');
    expect(outline(files(...names))).toEqual([
      'alg: handout, sheets, solutions',
      'bio: handout, sheets, solutions',
      'cal: presentation, handout, sheets, solutions, instruction-reference',
      'crs: handout, sheets, solutions',
      'crs-lab: handout, sheets, solutions',
      'dsc: presentation, handout, sheets, solutions',
      'eco: handout, sheets, solutions',
    ]);
  });
});

describe('names with spaces', () => {
  const exam = '20240101 Test XYZ_Lab-Work';

  it('shares a whole name that another continues after a space, without cutting inside it', () => {
    const input = files(`${exam} with answers.pdf`, `${exam}.pdf`);
    expect(outline(input)).toEqual([`${exam}: ${exam}.pdf, with answers`]);
    expect(shelve(input)[0].entries.map((entry) => entry.label)).toEqual([`${exam}.pdf`, 'With answers']);
  });

  it('keeps it whole beside names that share only its beginning', () => {
    expect(outline(files(`${exam}.pdf`, `${exam} with answers.pdf`, '20240101 Test XYZ_Theory.pdf'))).toEqual([
      '20240101 Test XYZ: Theory',
      `${exam}: ${exam}.pdf, with answers`,
    ]);
  });

  it('puts every continuation on the shelf of the shortest whole name', () => {
    expect(outline(files('Big Talk.pdf', 'Big Talk draft.pdf', 'Big Talk draft old.pdf')))
      .toEqual(['Big Talk: Big Talk.pdf, draft, draft old']);
  });

  it('takes a dash between spaces as no part of the kind', () => {
    expect(outline(files('Big Talk - b.pdf', 'Big Talk - a.pdf', 'Big Talk.pdf'))).toEqual(['Big Talk: Big Talk.pdf, a, b']);
  });

  it('does not share words where no whole name ends', () => {
    expect(shelfOf('lecture one', ['lecture two'])).toBeNull();
    expect(shelfOf('abc-week one', ['abc-week two'])).toEqual({ key: 'abc', kind: 'week one' });
    expect(outline(files('Big Talk.pdf', 'Big Talks.pdf'))).toEqual(['-: Big Talk.pdf, Big Talks.pdf']);
  });

  it('does not take a numbered copy as a continuation', () => {
    expect(outline(files('deck.pdf', 'deck (2).pdf'))).toEqual(['-: deck (2).pdf, deck.pdf']);
    expect(outline(files('crs-handout.pdf', 'crs-handout (2).pdf', 'crs-sheets.pdf')))
      .toEqual(['crs: handout, sheets, handout (2)']);
  });
});

describe('PDFs that share no prefix', () => {
  it('shelves a lone name with a separator by its name without the last part', () => {
    expect(outline(files('crs-lab-solutions.pdf', 'deck.pdf'))).toEqual(['crs-lab: solutions', '-: deck.pdf']);
  });

  it('collects names without a separator on the last shelf', () => {
    const shelves = shelve(files('small.pdf', 'deck.pdf'));
    expect(shelves).toHaveLength(1);
    expect(shelves[0]).toMatchObject({ key: null, name: 'Other PDFs', title: null, subject: null });
    expect(shelves[0].entries.map((entry) => entry.label)).toEqual(['deck.pdf', 'small.pdf']);
  });

  it('orders shelves by prefix, the last shelf last', () => {
    expect(shelve(files('zeta.pdf', 'Beta-a.pdf', 'beta-b.pdf', 'alpha-a.pdf', 'alpha-b.pdf', 'item10-a.pdf', 'item9-a.pdf'))
      .map((shelf) => shelf.key)).toEqual(['alpha', 'Beta', 'beta', 'item9', 'item10', null]);
  });
});

describe('shelf headings from the documents', () => {
  const course = (name: string, keywords: string | null = 'CRS') =>
    ({ name, keywords, title: 'Fixture Course', subject: 'B.Sc. Fixtures' });

  it('names a shelf by its Keywords, with Title and Subject', () => {
    const [shelf] = shelve([course('crs-handout.pdf'), course('crs-sheets.pdf')]);
    expect(shelf).toMatchObject({ key: 'crs', name: 'CRS', title: 'Fixture Course', subject: 'B.Sc. Fixtures' });
  });

  it('falls back to the prefix without fields', () => {
    expect(shelve(files('crs-handout.pdf', 'crs-sheets.pdf'))[0]).toMatchObject({ name: 'crs', title: null, subject: null });
  });

  it('does not take a list of keywords as a name', () => {
    for (const keywords of ['security, networks', 'security; networks', 'security networks', 'x'.repeat(25)]) {
      expect(shelve([course('crs-handout.pdf', keywords)])[0].name).toBe('crs');
    }
  });

  it('takes what most PDFs carry, on a tie the first in kind order', () => {
    const shelf = shelve([
      { name: 'abc-instruction-reference.pdf', keywords: 'FixC', title: 'Mini Reference' },
      { name: 'abc-handout.pdf', keywords: 'FixC', title: 'Fixture Course' },
      { name: 'abc-sheets.pdf', keywords: 'FC', title: 'Fixture Course' },
    ])[0];
    expect([shelf.name, shelf.title]).toEqual(['FixC', 'Fixture Course']);
    expect(shelve([{ name: 'a-sheets.pdf', keywords: 'S' }, { name: 'a-handout.pdf', keywords: 'H' }])[0].name).toBe('H');
  });
});

describe('kinds in a fixed order', () => {
  const crs = files('crs-glossary-terms.pdf', 'crs-sheets.pdf', 'crs-handout.pdf', 'crs-presentation.pdf');

  it('is alphabetical by default, and the lecture order is a list of its own', () => {
    expect(DEFAULT_KINDS).toEqual([]);
    expect(LECTURE_KINDS).toEqual(['presentation', 'handout', 'slides', 'notes', 'sheets', 'exercises', 'solutions']);
    expect(parseKinds('lecture')).toEqual(LECTURE_KINDS);
    expect(shelve(crs)[0].entries.map((entry) => entry.label)).toEqual(['Glossary terms', 'Handout', 'Presentation', 'Sheets']);
    expect(shelve(crs, LECTURE_KINDS)[0].entries.map((entry) => entry.label)).toEqual(['Presentation', 'Handout', 'Sheets', 'Glossary terms']);
  });

  it('follows an own list', () => {
    expect(shelve(crs, parseKinds('sheets, Handout'))[0].entries.map((entry) => entry.label))
      .toEqual(['Sheets', 'Handout', 'Glossary terms', 'Presentation']);
  });

  it('parses a list and words a kind', () => {
    expect(parseKinds(' sheets,,Handout ,')).toEqual(['sheets', 'handout']);
    expect(kindLabel('instruction-reference')).toBe('Instruction reference');
    expect(kindLabel('lab_sheets')).toBe('Lab sheets');
  });
});

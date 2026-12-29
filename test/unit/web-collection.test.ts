import { describe, expect, it } from 'vitest';
import {
  HASH_LIMIT, cardName, intake, intakeNote, looksLikePdf, looksLikeSections, problemText, sectionsNote, uniqueName, choiceTexts, type Candidate, readyNote, placeAmong, placeIn, namesAmong } from '../../web/collection.js';

const bytes = (text: string) => new TextEncoder().encode(text);
const at = (offset: number) => bytes(`${' '.repeat(offset)}%PDF-1.7`);
const file = (name: string, key: string | null, extra: Partial<Candidate> = {}): Candidate =>
  ({ name, key, size: 1, pdf: true, fromFolder: false, ...extra });

describe('what a file is', () => {
  it('finds the header within the first 1024 bytes', () => {
    expect(looksLikePdf(bytes('%PDF-1.7\n'))).toBe(true);
    expect(looksLikePdf(at(1019))).toBe(true);
    expect(looksLikePdf(at(1020))).toBe(false);
    expect(looksLikePdf(bytes(''))).toBe(false);
    expect(looksLikePdf(bytes('hello'))).toBe(false);
  });

  it('hashes files up to 256 MiB', () => {
    expect(HASH_LIMIT).toBe(268435456);
  });
});

describe('names', () => {
  it('numbers a name that is taken, without case', () => {
    expect(uniqueName('a.pdf', [])).toBe('a.pdf');
    expect(uniqueName('a.pdf', ['a.pdf'])).toBe('a (2).pdf');
    expect(uniqueName('a.pdf', ['A.PDF', 'a (2).pdf'])).toBe('a (3).pdf');
    expect(uniqueName('notes', ['notes'])).toBe('notes (2)');
  });
});

describe('intake', () => {
  it('keeps two different files of one name', () => {
    expect(intake([], [file('x.pdf', '1'), file('x.pdf', '2')]).accepted)
      .toEqual([{ index: 0, name: 'x.pdf' }, { index: 1, name: 'x (2).pdf' }]);
  });

  it('takes the same file once', () => {
    expect(intake([], [file('a.pdf', '1'), file('b.pdf', '1')])).toEqual({
      accepted: [{ index: 0, name: 'a.pdf' }], refused: [{ name: 'b.pdf', reason: 'duplicate', of: 'a.pdf' }], ignored: 0, sections: [],
    });
    expect(intake([{ name: 'a.pdf', key: '1' }], [file('a.pdf', '1')]).accepted).toEqual([]);
  });

  it('accepts both of two files without a key', () => {
    expect(intake([], [file('a.pdf', null), file('a.pdf', null)]).accepted).toHaveLength(2);
  });

  it('refuses what is no PDF, and only counts it from a folder', () => {
    expect(intake([], [file('notes.txt', null, { pdf: false })]).refused)
      .toEqual([{ name: 'notes.txt', reason: 'not-pdf' }]);
    expect(intake([], [file('notes.txt', null, { pdf: false, fromFolder: true })]))
      .toEqual({ accepted: [], refused: [], ignored: 1, sections: [] });
  });
});

describe('sections files', () => {
  it('are known by their version line', () => {
    expect(looksLikeSections(bytes('sectile: 1\nfile: a.pdf\n'))).toBe(true);
    expect(looksLikeSections(bytes('\uFEFFsectile: 1\r\n'))).toBe(true);
    expect(looksLikeSections(bytes('Here:\n```\nsectile: 2\n```\n'))).toBe(true);
    expect(looksLikeSections(bytes('about sectile: 1\n'))).toBe(false);
    expect(looksLikeSections(bytes('sectile: one\n'))).toBe(false);
    expect(looksLikeSections(bytes(`${'x\n'.repeat(1100)}sectile: 1\n`))).toBe(false);
  });

  it('are taken as a kind of their own, also from a folder', () => {
    const sections = file('sections.txt', null, { pdf: false, sections: true, fromFolder: true });
    expect(intake([], [file('a.pdf', '1'), sections]))
      .toEqual({ accepted: [{ index: 0, name: 'a.pdf' }], refused: [], ignored: 0, sections: [sections] });
    expect(intake([], [file('big.txt', null, { pdf: false, sections: true, size: 1024 * 1024 })]).refused)
      .toEqual([{ name: 'big.txt', reason: 'not-pdf' }]);
  });

  it('are said to be for the PDFs here, and for those that are not', () => {
    expect(sectionsNote(['a.pdf', 'b.pdf'], ['a.pdf', 'B.PDF', 'c.pdf'])).toBe('Sections for 2 PDFs added.');
    expect(sectionsNote(['a.pdf'], ['a.pdf'])).toBe('Sections for 1 PDF added.');
    expect(sectionsNote(['os-4-backups.pdf'], [])).toBe('Sections for os-4-backups.pdf added; that PDF is not here yet.');
    expect(sectionsNote(['a.pdf', 'b.pdf', 'c.pdf'], ['a.pdf']))
      .toBe('Sections for 1 PDF added. Sections for b.pdf and c.pdf added; those PDFs are not here yet.');
    expect(sectionsNote([], ['a.pdf'])).toBe('');
  });
});

describe('wording', () => {
  it('says why a PDF cannot be opened', () => {
    expect(problemText('password')).toBe('needs a password. sectile cannot open protected PDFs.');
    expect(problemText('damaged')).toBe('is damaged or incomplete.');
    expect(problemText('unreadable')).toBe('could not be read.');
  });

  it('says what was added and what not', () => {
    const refused = [{ name: 'notes.txt', reason: 'not-pdf' as const }, { name: 'week1.pdf', reason: 'duplicate' as const }];
    expect(intakeNote(1, [], 0)).toBe('1 PDF added.');
    expect(intakeNote(7, [], 0)).toBe('7 PDFs added.');
    expect(intakeNote(2, refused, 0)).toBe('2 PDFs added. Not added: notes.txt (not a PDF), week1.pdf (already in the list).');
    expect(intakeNote(0, refused.slice(0, 1), 0)).toBe('No PDF added. Not added: notes.txt (not a PDF).');
    expect(intakeNote(1, [], 12)).toBe('1 PDF added. 12 other files in the folder were ignored.');
    expect(intakeNote(1, [], 1)).toBe('1 PDF added. 1 other file in the folder was ignored.');
    expect(intakeNote(0, [], 0, 2)).toBe('No PDF added. 2 files cannot be opened: see their cards.');
    expect(intakeNote(0, [], 0)).toBe('');
    // Over an overview the PDFs added are not seen: the sentence says where they are.
    expect(intakeNote(2, [], 0, 0, true)).toBe('2 PDFs added to the list: All PDFs.');
    expect(intakeNote(1, refused.slice(0, 1), 0, 0, true)).toBe('1 PDF added to the list: All PDFs. Not added: notes.txt (not a PDF).');
    expect(intakeNote(0, refused.slice(0, 1), 0, 0, true)).toBe('No PDF added. Not added: notes.txt (not a PDF).');
  });

  it('names a card', () => {
    expect(cardName('Handout', 12, '1.2 MB')).toBe('Handout, 12 pages, 1.2 MB');
    expect(cardName('Handout', 1, '1 kB')).toBe('Handout, 1 page, 1 kB');
    expect(cardName('Handout', null, '1.2 MB')).toBe('Handout, 1.2 MB');
  });
});

describe('choiceTexts', () => {
  const choices = (shelf: string, ...labels: string[]) => labels.map((label) => ({ name: `${shelf} ${label}`, label, shelf }));

  it('keeps labels that part early', () => {
    expect(choiceTexts(choices('crs', 'Handout', 'Sheets'))).toEqual(['Handout', 'Sheets']);
  });

  it('leaves out a long common beginning, up to the word in which they part', () => {
    expect(choiceTexts(choices('Other PDFs', 'Spring term report one.pdf', 'Spring term report two.pdf', 'x.pdf')))
      .toEqual(['…one.pdf', '…two.pdf', 'x.pdf']);
    expect(choiceTexts(choices('Other PDFs', 'Spring term week1.pdf', 'Spring term week2.pdf'))).toEqual(['…week1.pdf', '…week2.pdf']);
  });

  it('names the shelf where two would read the same', () => {
    expect(choiceTexts([...choices('abc', 'Handout'), ...choices('xyz', 'Handout', 'Sheets')]))
      .toEqual(['Handout · abc', 'Handout · xyz', 'Sheets']);
  });

  it('takes the file name where the shelf does not tell them apart either', () => {
    const labels = ['Spring report one.pdf', 'Spring report two.pdf', 'Autumn report one.pdf', 'Autumn report two.pdf'];
    const all = choices('Other PDFs', ...labels);
    expect(choiceTexts(all)).toEqual(all.map(({ name }) => name));
  });
});

describe('readyNote', () => {
  it('says what is being read, then that all is ready, and never "upload"', () => {
    expect(readyNote(0, 0, 0)).toBe('');
    expect(readyNote(1, 0, 0)).toBe('Reading 1 PDF…');
    expect(readyNote(9, 3, 0)).toBe('Reading 9 PDFs…');
    expect(readyNote(1, 1, 0)).toBe('1 PDF is ready.');
    expect(readyNote(40, 40, 0)).toBe('All 40 PDFs are ready.');
  });

  it('counts apart what cannot be opened', () => {
    expect(readyNote(2, 2, 1)).toBe('1 of 2 PDFs is ready. 1 cannot be opened: see its card.');
    expect(readyNote(9, 9, 2)).toBe('7 of 9 PDFs are ready. 2 cannot be opened: see their cards.');
    expect(readyNote(1, 1, 1)).toBe('This PDF cannot be opened: see its card.');
    expect(readyNote(3, 3, 3)).toBe('None of the 3 PDFs can be opened: see their cards.');
  });
});

describe('a place that was kept, in a PDF or a group that changed since', () => {
  const place = { slide: '7', fraction: 0.25, offset: 12 };

  it('is the same in a PDF with the pages it had', () => {
    expect(placeIn(place, 20, 20)).toBe(place);
    expect(placeIn(place, null, 20)).toBe(place);
    expect(placeIn(null, 20, 20)).toBeNull();
  });

  it('in a PDF with fewer pages is the page where it still is, else the last page', () => {
    expect(placeIn(place, 20, 12)).toBe(place);
    expect(placeIn(place, 20, 5)).toEqual({ slide: '5', fraction: 0, offset: 0 });
    // A page called otherwise than by its number cannot be told: the start, not somewhere wrong.
    expect(placeIn({ slide: 'iv' }, 20, 5)).toBeNull();
  });

  const parts: [string, string][] = [['a.pdf', '1'], ['b.pdf', '2'], ['c.pdf', '3']];
  const among = { place: { slide: '2/7', fraction: 0.5, offset: 3 }, parts };

  it('is the same in a group of the same PDFs in the same order', () => {
    expect(placeAmong(among, parts)).toBe(among.place);
  });

  it('follows its PDF to another position, with where it stood in the row', () => {
    expect(placeAmong(among, [['b.pdf', '1'], ['a.pdf', '2'], ['c.pdf', '3']])).toEqual({ slide: '1/7', fraction: 0.5, offset: 3 });
    expect(placeAmong(among, [['a.pdf', '1'], ['x.pdf', '2'], ['b.pdf', '3']])?.slide).toBe('3/7');
  });

  it('is the page alone where its PDF is the only one left, and the other way round', () => {
    expect(placeAmong(among, [['b.pdf', '1']])?.slide).toBe('7');
    expect(placeAmong({ place: { slide: '7' }, parts: [['b.pdf', '1']] }, parts)?.slide).toBe('2/7');
  });

  it('is nowhere, so the start, where its PDF left the group or the place cannot be read', () => {
    expect(placeAmong(among, [['a.pdf', '1'], ['c.pdf', '2']])).toBeNull();
    expect(placeAmong({ place: { slide: '7' }, parts }, parts.slice(0, 2))).toBeNull();
    expect(placeAmong(null, parts)).toBeNull();
    expect(placeAmong(undefined, parts)).toBeNull();
  });
});

describe('what a group and its PDFs are called by their file names alone', () => {
  const pdf = (names: string[]) => names.map((name) => `${name}.pdf`);
  const table: [string, string[], string | null, string[]][] = [
    ['a running number is dropped', ['bread-1-ingredients', 'bread-2-dough'], 'bread', ['ingredients', 'dough']],
    ['a year stays: it tells the PDFs apart', ['Exam-2025-Winter', 'Exam-2026-Summer'], 'Exam', ['2025 Winter', '2026 Summer']],
    ['the exams of two winters stay apart', ['Exam-2025-Winter', 'Exam-2026-Winter'], 'Exam', ['2025 Winter', '2026 Winter']],
    ['no number is dropped where two would be called alike', ['week-1-notes', 'week-2-notes', 'week-3-slides'], 'week', ['1 notes', '2 notes', '3 slides']],
    ['a number that not all have stays', ['talk-1-intro', 'talk-outlook'], 'talk', ['1 intro', 'outlook']],
    ['the same number twice is none that counts', ['set-2-a', 'set-2-b'], 'set 2', ['a', 'b']],
    ['a number alone is no name: each keeps its whole name', ['Module_1', 'Module_2'], 'Module', ['Module_1', 'Module_2']],
    ['names that share nothing keep their whole names', ['plain', 'Exam-2025-Winter'], null, ['plain', 'Exam-2025-Winter']],
    ['one PDF is called as itself', ['Exam-2025-Winter'], null, ['Exam-2025-Winter']],
    ['words are compared without case and marks', ['Ku\u0308ste 1 Sand', 'K\u00FCste 2 Fels'], 'Ku\u0308ste', ['Sand', 'Fels']],
    ['no PDF', [], null, []],
  ];
  it.each(table)('%s', (_, names, title, titles) => {
    expect(namesAmong(pdf(names))).toEqual({ title, titles });
  });
});

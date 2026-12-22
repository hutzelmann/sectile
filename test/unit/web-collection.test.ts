import { describe, expect, it } from 'vitest';
import {
  HASH_LIMIT, cardName, intake, intakeNote, looksLikePdf, problemText, uniqueName, choiceTexts, type Candidate } from '../../web/collection.js';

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
      accepted: [{ index: 0, name: 'a.pdf' }], refused: [{ name: 'b.pdf', reason: 'duplicate' }], ignored: 0,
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
      .toEqual({ accepted: [], refused: [], ignored: 1 });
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
    expect(intakeNote(2, refused, 0)).toBe('2 PDFs added. Not added: notes.txt (not a PDF), week1.pdf (already open).');
    expect(intakeNote(0, refused.slice(0, 1), 0)).toBe('No PDF added. Not added: notes.txt (not a PDF).');
    expect(intakeNote(1, [], 12)).toBe('1 PDF added. 12 other files in the folder were ignored.');
    expect(intakeNote(1, [], 1)).toBe('1 PDF added. 1 other file in the folder was ignored.');
    expect(intakeNote(0, [], 0)).toBe('');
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

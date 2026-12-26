/* A name spelled composed (NFC) or decomposed (NFD, as macOS writes names) is the same name. */
import { describe, expect, it } from 'vitest';
import { groupTitle, type TitledPdf } from '../../src/core/grouptitle.js';
import { lectureOfSections, lecturesOfSections, proposeLectures } from '../../src/core/lectures.js';
import { blockFor, parseSections, readAnswer } from '../../src/core/sections.js';
import { shelve } from '../../src/core/shelves.js';
import { keepSections, sectionsFor, sectionsNote, uniqueName } from '../../web/collection.js';

const COMPOSED = 'K\u00FCstenkunde';
const DECOMPOSED = 'Ku\u0308stenkunde';
const BOTH_WAYS = [
  { way: 'decomposed on disk, composed in the text', disk: DECOMPOSED, text: COMPOSED },
  { way: 'composed on disk, decomposed in the text', disk: COMPOSED, text: DECOMPOSED },
];

const block = (name: string, more = '') => `file: ${name}.pdf\npages: 5\n${more}1 Start\n  2 First\n3 End\n  4 Last\n`;

describe.each(BOTH_WAYS)('$way', ({ disk, text }) => {
  const pdfs = [{ name: `${disk}.pdf`, pages: 5 }, { name: 'tides.pdf', pages: 5 }];
  const file = parseSections(`sectile: 1\n${block(text)}${block('tides')}`);

  it('gives every PDF of several its sections from an answer', () => {
    const read = readAnswer(`sectile: 1\n${block(text)}${block('tides')}`, pdfs);
    expect(read.problems).toEqual([]);
    expect(read.fits.map((fit) => fit.name)).toEqual([`${disk}.pdf`, 'tides.pdf']);
  });

  it('says that an answer names a PDF that was not asked about, and that entries for a PDF with its own sections are not taken', () => {
    const read = readAnswer(`sectile: 1\n${block(text)}${block('tides')}${block('harbour')}`, [pdfs[0], { ...pdfs[1], sectioned: true }]);
    expect(read.fits.map((fit) => fit.name)).toEqual([`${disk}.pdf`]);
    expect(read.warnings).toEqual(['tides.pdf has sections of its own: those of the answer are not taken for it.', 'The answer names harbour.pdf: that is none of the PDFs asked about.']);
  });

  it('says of a wrong page count what it is', () => {
    const read = readAnswer(`sectile: 1\n${block(text).replace('pages: 5', 'pages: 7')}${block('tides')}`, pdfs);
    expect(read.problems).toEqual([`${disk}.pdf: The answer counts 7 pages; this PDF has 5.`]);
  });

  it('takes the block of the PDF, and calls it no other name', () => {
    expect(blockFor(file, { name: `${disk}.pdf`, pages: 5 }, true)).toMatchObject({ renamed: null, note: null, block: { file: `${text}.pdf` } });
  });

  it('forms a group of a text, under the name on disk', () => {
    expect(lectureOfSections(file, [`${disk}.pdf`, 'tides.pdf'])?.sources.map((source) => source.name)).toEqual([`${disk}.pdf`, 'tides.pdf']);
  });

  it('counts a PDF named twice once', () => {
    const twice = parseSections(`sectile: 1\n${block(disk)}${block(text)}${block('tides')}`);
    expect(lectureOfSections(twice, [`${disk}.pdf`, 'tides.pdf'])).toMatchObject({ missing: 0, sources: [{ key: '1' }, { key: '3' }] });
    const grouped = parseSections(`sectile: 1\n${block(disk, 'group: One\n')}${block('tides', 'group: One\n')}${block(text, 'group: Two\n')}${block('reefs', 'group: Two\n')}`);
    expect(lecturesOfSections(grouped, [`${disk}.pdf`, 'tides.pdf', 'reefs.pdf']).map((lecture) => lecture.title)).toEqual(['One']);
  });

  it('is one group for the same words', () => {
    const grouped = parseSections(`sectile: 1\n${block('tides', `group: ${disk}\n`)}${block('reefs', `group: ${text}\n`)}`);
    expect(lecturesOfSections(grouped, ['tides.pdf', 'reefs.pdf'])).toHaveLength(1);
  });

  it('keeps and finds sections on the web page', () => {
    const kept = keepSections(new Map(), `sectile: 1\n${block(text)}${block('tides')}`).kept;
    expect(sectionsFor(kept, { name: `${disk}.pdf`, pages: 5, alone: false })).toMatchObject({ items: [{}, {}] });
    expect(sectionsNote([`${text}.pdf`], [`${disk}.pdf`])).toBe('Sections for 1 PDF added.');
  });

  it('takes the name as taken', () => {
    expect(uniqueName(`${disk}.pdf`, [`${text}.pdf`])).toBe(`${disk} (2).pdf`);
  });

  it('puts the PDFs of one course into one run of numbers and on one shelf', () => {
    const slides = [`${disk}-1.pdf`, `${text}-2.pdf`].map((name) => ({ name, pages: 5, width: 16, height: 9 }));
    expect(proposeLectures(slides).lectures).toHaveLength(1);
    expect(shelve(slides).map((shelf) => [shelf.entries.map((entry) => entry.name)])).toEqual([[slides.map((slide) => slide.name)]]);
  });
});

describe('the title of a group', () => {
  const pdf = (name: string, more: Partial<TitledPdf> = {}): TitledPdf => ({ name, metaTitle: null, firstTitle: null, lines: [], ...more });

  it('is a line the first pages share in either spelling', () => {
    const pdfs = [COMPOSED, DECOMPOSED].map((text, n) => pdf(`c${n}.pdf`, { lines: [{ text, size: 0.08 }] }));
    expect(groupTitle(pdfs)?.by).toBe('pages');
  });

  it('is no metadata title that only repeats a file name', () => {
    const pdfs = [pdf(`${DECOMPOSED}.pdf`, { metaTitle: COMPOSED }), pdf('tides.pdf', { metaTitle: COMPOSED })];
    expect(groupTitle(pdfs)).toBeNull();
  });

  it('is that of an opening PDF whose name holds a decomposed letter', () => {
    const pdfs = [pdf('Einfu\u0308hrung.pdf', { firstTitle: 'Harbours' }), pdf('tides.pdf', { firstTitle: 'Tides' })];
    expect(groupTitle(pdfs)).toEqual({ title: 'Harbours', by: 'pages' });
  });
});

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readTitles, runningLines, type PageLines, type TextLine } from '../../src/core/titles.js';
import { extractPage, type PdfTextSource } from '../../src/pdf/text.js';
import { headedTitles, titlebarTitles } from '../fixtures/titles.mjs';
import { openFixture } from './helpers.js';

async function pagesOf(name: string): Promise<PageLines[]> {
  const doc = await openFixture(name);
  const pages: PageLines[] = [];
  for (let page = 0; page < doc.numPages; page++) pages.push((await extractPage(doc as unknown as PdfTextSource, page)).head);
  await doc.loadingTask.destroy();
  return pages;
}

const titlesOf = async (name: string) => readTitles(await pagesOf(name)).map((read) => read.title);
const bare = existsSync(fileURLToPath(new URL('../fixtures/out/bare-deck.pdf', import.meta.url)));

describe('titles read from a deck', () => {
  it('reads the heading of every slide that has one, and says how', async () => {
    const read = readTitles(await pagesOf('headed-deck.pdf'));
    expect(read.map((each) => each.title)).toEqual(headedTitles);
    expect(read.map((each) => each.why)).toEqual([
      'size', ...Array(9).fill('place'), 'doubtful', 'doubtful', 'no text', 'place',
    ]);
  });

  it('reads a small title bar', async () => {
    expect(await titlesOf('titlebar-deck.pdf')).toEqual(titlebarTitles);
  });

  it.skipIf(!bare)('reads the deck without bookmarks', async () => {
    const titles = await titlesOf('bare-deck.pdf');
    expect(titles).toHaveLength(36);
    expect(titles[0]).toBe('Offshore Sailings in Practice');
    expect(titles.slice(2, 6)).toEqual(['Networks', 'The layer model', 'Frames and packets', 'Addresses']);
    expect(titles).not.toContain(null);
  });

  it('takes no source line beside a figure for a title', async () => {
    const titles = await titlesOf('untitled-deck.pdf');
    expect(titles.flatMap((title, page) => (title === null ? [page + 1] : []))).toEqual([5, 17, 30]);
    expect(titles).not.toContain('Source: generated data');
  });

  it('gives a text document none', async () => {
    const read = readTitles(await pagesOf('article.pdf'));
    expect(read).toHaveLength(14);
    expect(new Set(read.map((each) => each.why))).toEqual(new Set(['text document']));
  });

  it('gives nothing for nothing', () => {
    expect(readTitles([])).toEqual([]);
  });
});

describe('the rule, on lines made by hand', () => {
  const line = (text: string, size = 0.06, top = 0.08): TextLine => ({ text, size, top, left: 0.05 });
  const below = (text: string) => line(text, 0.03, 0.4);
  const page = (...lines: TextLine[]): PageLines => ({ portrait: false, lines });
  const first = (...lines: TextLine[]) => readTitles([page(...lines)])[0].title;

  it('takes the largest text for running when most pages carry it', () => {
    const pages = Array.from({ length: 10 }, (_, i) => page(line(i < 7 ? 'Course name' : `Other ${i}`), below(`Text ${'abcdefghij'[i]}`), line(`More ${'abcdefghij'[i]}`, 0.03, 0.5)));
    expect(runningLines(pages)).toContain('course name@3');
    expect(readTitles(pages)[0].title).toBeNull();
    expect(readTitles(pages)[8].title).toBe('Other 8');
    // On 6 of 10 it is a heading that slides share.
    pages[6] = page(line('Other six'), below('Text g'), line('More g', 0.03, 0.5));
    expect(runningLines(pages)).not.toContain('course name@3');
  });

  it('gives none for a heading too long or without a word', () => {
    expect(first(line('word '.repeat(24) + 'w'), below('Body'))).toBeNull();
    expect(first(line('word '.repeat(24).trim()), below('Body'))).not.toBeNull();
    expect(first(line('X X'), below('Body'))).toBeNull();
    expect(first(line('12 34'), below('a'))).toBeNull();
  });

  it('leaves out characters of the private use area', () => {
    expect(first(line('Disk \uE088SSD\uE081'), below('Body'))).toBe('Disk SSD');
  });

  it('takes by size only what is large for the deck', () => {
    const body = (letter: string) => line(`Body text of page ${letter}`, 0.03, 0.4);
    // Pages of text, and then one with a single line, too low for the place of headings.
    const read = (size: number) => readTitles([
      ...['a', 'b', 'c'].map((letter) => page(line(`Heading ${letter}`), body(letter), body(`${letter} again`))),
      page(line('A lone line', size, 0.8)),
    ])[3];
    expect(read(0.02)).toEqual({ title: null, why: 'doubtful' });
    expect(read(0.03)).toEqual({ title: null, why: 'doubtful' });
    expect(read(0.034)).toEqual({ title: 'A lone line', why: 'size' });
  });

  it('has no usual size in a deck of single lines', () => {
    expect(readTitles([page(line('Only a heading', 0.03))])[0].title).toBe('Only a heading');
  });

  it('gives a page of much text none', () => {
    expect(readTitles([page(line('A heading'), below('x'.repeat(1501)))])[0].why).toBe('text document');
  });

  it('gives none when nothing is clearly the largest', () => {
    expect(first(line('One line'), line('Another line', 0.058, 0.5))).toBeNull();
  });
});

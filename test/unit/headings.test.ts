import { describe, expect, it } from 'vitest';
import { headingWords, ownParts } from '../../src/core/headings.js';
import { buildDeckModel } from '../../src/core/model.js';

const chapters = ['Course_Chapter1.pdf', 'Course_Chapter2.pdf', 'Course_Chapter3.pdf'];
const raw = (title: string | null) => ({ numPages: 2, labels: null, outline: [], title });
const chapterHeads = (titles: (string | null)[], first: (string | null)[] = []) => buildDeckModel(
  titles.map((title, i) => ({ raw: raw(title), key: String(i + 1), name: chapters[i], firstTitle: first[i] ?? null })),
).headings.filter((heading) => heading.rank === 1).map((heading) => heading.title);

describe('the headings of the PDFs of a lecture', () => {
  it('take the file name where all PDFs carry the title of the program', () => {
    expect(chapterHeads(['PowerPoint Presentation', 'PowerPoint Presentation', 'PowerPoint Presentation']))
      .toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3']);
  });

  it('take the file name where the PDFs have no title at all', () => {
    expect(chapterHeads([null, null, null])).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3']);
  });

  it('take the title of the first page where that tells the PDFs apart', () => {
    expect(chapterHeads(['Course', 'Course', 'Course'], ['Networks', 'Storage', 'Backups'])).toEqual(['Networks', 'Storage', 'Backups']);
    expect(chapterHeads(['Course', 'Course', 'Course'], ['Course', 'Course', 'Course'])).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3']);
  });

  it('keep the words that do tell them apart', () => {
    expect(chapterHeads(['Networks', 'PowerPoint Presentation', 'Backups'])).toEqual(['Networks', 'Chapter 2', 'Backups']);
  });

  it('give a number of a file name the word it belongs to', () => {
    expect(ownParts(['lecture1.pdf', 'lecture2.pdf'])).toEqual(['lecture 1', 'lecture 2']);
    expect(ownParts(['os-1-networks.pdf', 'os-2-storage.pdf'])).toEqual(['1 networks', '2 storage']);
    expect(ownParts(['Part 3 handout.pdf', 'Part 4 handout.pdf'])).toEqual(['Part 3', 'Part 4']);
    expect(headingWords([{ words: 'a', name: 'x.pdf', first: null }, { words: 'b', name: 'y.pdf', first: null }])).toEqual(['a', 'b']);
  });
});

import { describe, expect, it } from 'vitest';
import { lectureOfSections, lecturesOfSections, proposeLectures, shelfLecture } from '../../src/core/lectures.js';
import { parseSections } from '../../src/core/sections.js';
import { lectureFiles } from '../fixtures/lecture.mjs';
import { openFixture } from './helpers.js';

describe('the files of the generated lecture', () => {
  it('have the page counts and formats the tests count on', async () => {
    expect(lectureFiles.map((file) => file.pages)).toEqual([16, 13, 11, 10, 4, 5, 6, 6]);
    for (const file of lectureFiles) {
      const doc = await openFixture(file.name);
      expect(doc.numPages).toBe(file.pages);
      const [, , width, height] = (await doc.getPage(1)).view;
      expect([width, height]).toEqual(file.doc.size);
      await doc.loadingTask.destroy();
    }
  });
});

const slides = (...names: string[]) => names.map((name) => ({ name, pages: 10, width: 16, height: 9 }));
const sheets = (...names: string[]) => names.map((name) => ({ name, pages: 2, width: 595, height: 842 }));
const names = (...files: string[]) => proposeLectures(slides(...files)).lectures.map((lecture) => lecture.sources.map((source) => source.name));

describe('proposing lectures', () => {
  it('takes chapters and leaves exams', () => {
    const files = lectureFiles.filter((file) => !/Wide|Single/.test(file.name));
    const { lectures, single } = proposeLectures(files.map((file) => ({ name: file.name, pages: file.pages, width: file.doc.size[0], height: file.doc.size[1] })));
    expect(lectures).toHaveLength(1);
    expect(lectures[0]).toMatchObject({ title: 'Offshore Sailings', by: 'names' });
    expect(lectures[0].sources.map(({ key, title }) => [key, title])).toEqual([['1', 'Networks'], ['2', 'Storage'], ['3', 'Passages'], ['4', 'Backups']]);
    expect(single).toEqual(['Exam-2025-Winter.pdf', 'Exam-2026-Summer.pdf']);
  });

  it('orders by the number as a number', () => {
    expect(names('lecture10.pdf', 'lecture2.pdf', 'lecture1.pdf')).toEqual([['lecture1.pdf', 'lecture2.pdf', 'lecture10.pdf']]);
  });

  it('takes no number that all share for a running one', () => {
    expect(names('talk-2026-intro.pdf', 'talk-2026-outlook.pdf')).toEqual([]);
  });

  it('knows leading numbers, without a title of the lecture', () => {
    const [lecture] = proposeLectures(slides('02 Storage.pdf', '01 Networks.pdf', '03 Passages.pdf')).lectures;
    expect(lecture.title).toBeNull();
    expect(lecture.sources.map(({ key, title }) => [key, title])).toEqual([['1', 'Networks'], ['2', 'Storage'], ['3', 'Passages']]);
  });

  it('gives a PDF without words after its number no title', () => {
    expect(proposeLectures(slides('unit_1.pdf', 'unit_2.PDF')).lectures[0]).toMatchObject({
      title: 'unit', sources: [{ key: '1', title: null }, { key: '2', title: null }],
    });
  });

  it('takes another page format of the same orientation', () => {
    const files = [...slides('net-1.pdf', 'net-2.pdf'), { name: 'net-3.pdf', pages: 4, width: 4, height: 3 }];
    expect(proposeLectures(files).lectures[0].sources).toHaveLength(3);
  });

  it('takes no portrait PDF', () => {
    expect(proposeLectures([...slides('net-1.pdf'), ...sheets('net-2.pdf', 'net-3.pdf')]).lectures).toEqual([]);
  });

  it('tells two lectures apart, the larger first', () => {
    const { lectures } = proposeLectures(slides('db-1.pdf', 'db-2.pdf', 'net-1.pdf', 'net-2.pdf', 'net-3.pdf'));
    expect(lectures.map((lecture) => [lecture.title, lecture.sources.length])).toEqual([['net', 3], ['db', 2]]);
    expect(new Set(lectures.map((lecture) => lecture.key)).size).toBe(2);
  });

  it('makes no lecture of one PDF', () => {
    expect(proposeLectures(slides('net-1.pdf'))).toEqual({ lectures: [], single: ['net-1.pdf'] });
  });

  it('takes two yearly reports for a lecture', () => {
    // The known weakness of the rule: a year is a running number. "Separate" corrects it.
    expect(names('report 2023.pdf', 'report 2024.pdf')).toEqual([['report 2023.pdf', 'report 2024.pdf']]);
  });

  it('groups by the number that differs', () => {
    expect(names('course-2026-02-b.pdf', 'course-2026-01-a.pdf')).toEqual([['course-2026-01-a.pdf', 'course-2026-02-b.pdf']]);
  });
});

describe('combining a shelf by hand', () => {
  it('orders the names with numbers as numbers and keys them by position', () => {
    expect(shelfLecture(['a10.pdf', 'a2.pdf'])).toEqual({
      key: 'shelf:a2.pdf', title: null, by: 'names',
      sources: [{ name: 'a2.pdf', key: '1', title: null }, { name: 'a10.pdf', key: '2', title: null }],
    });
  });
});

describe('the lecture of a sections file', () => {
  const file = (...names: string[]) => parseSections(['sectile: 1', 'title: Course', ...names.flatMap((name) => ['', `file: ${name}`, `title: Part ${name}`, '1 Start'])].join('\n'));

  it('takes the order and the titles of the file', () => {
    expect(lectureOfSections(file('b.pdf', 'a.pdf'), ['a.pdf', 'B.PDF'])).toEqual({
      key: 'sections', title: 'Course', by: 'sections', missing: 0, apart: false,
      sources: [{ name: 'B.PDF', key: '1', title: 'Part b.pdf' }, { name: 'a.pdf', key: '2', title: 'Part a.pdf' }],
    });
  });

  it('counts the PDFs that are not there, and keeps the keys of the others', () => {
    const lecture = lectureOfSections(file('a', 'b', 'c'), ['a.pdf', 'c.pdf']);
    expect(lecture?.missing).toBe(1);
    expect(lecture?.sources.map((source) => source.key)).toEqual(['1', '3']);
  });

  it('is none with one PDF there or one block', () => {
    expect(lectureOfSections(file('a.pdf', 'b.pdf'), ['a.pdf'])).toBeNull();
    expect(lectureOfSections(file('a.pdf'), ['a.pdf', 'b.pdf'])).toBeNull();
    expect(lectureOfSections(file('a.pdf', 'a.pdf'), ['a.pdf', 'b.pdf'])).toBeNull();
  });
});

describe('the groups a sections file names', () => {
  const names = ['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf', 'e.pdf'];
  const block = (name: string, group?: string) => `file: ${name}\npages: 3\n${group === undefined ? '' : `group: ${group}\n`}1 A\n`;
  const groups = (text: string) => lecturesOfSections(parseSections(text), names).map(({ key, title, sources }) => [key, title, sources.map((source) => source.name).join(' ')]);

  it('are all its PDFs as one where no block says where it belongs', () => {
    expect(groups(`title: Course\n${block('a.pdf')}${block('b.pdf')}`)).toEqual([['sections', 'Course', 'a.pdf b.pdf']]);
  });

  it('are those of the same words, as the first block writes them; a PDF alone or unsaid is in none', () => {
    const text = `title: Ignored\n${block('a.pdf', 'Harbour  Logistics')}${block('b.pdf', '-')}${block('c.pdf', 'harbour logistics')}${block('d.pdf', 'Exams')}${block('e.pdf')}`;
    // One PDF is no group.
    expect(groups(text)).toEqual([['sections:harbour logistics', 'Harbour Logistics', 'a.pdf c.pdf']]);
    expect(groups(`${text}${block('e.pdf', 'Exams')}`).map(([, title, pdfs]) => [title, pdfs])).toEqual([['Harbour Logistics', 'a.pdf c.pdf'], ['Exams', 'd.pdf e.pdf']]);
  });

  it('puts a PDF two groups claim into the first', () => {
    const text = `${block('a.pdf', 'One')}${block('b.pdf', 'One')}${block('a.pdf', 'Two')}${block('c.pdf', 'Two')}${block('d.pdf', 'Two')}`;
    expect(groups(text).map(([, title, pdfs]) => [title, pdfs])).toEqual([['One', 'a.pdf b.pdf'], ['Two', 'c.pdf d.pdf']]);
  });
});

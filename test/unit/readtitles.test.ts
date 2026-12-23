import { describe, expect, it } from 'vitest';
import { buildDeckModel, type RawDocument } from '../../src/core/model.js';
import { readTitles, type PageLines } from '../../src/core/titles.js';
import { titlesBySource } from '../../src/viewer/util.js';

const raw = (pages: number): RawDocument =>
  ({ numPages: pages, labels: Array.from({ length: pages }, (_, i) => String(i + 1)), outline: [], title: null });
const line = (text: string, size: number, top: number) => ({ text, size, top, left: 0.05 });
const page = (...lines: PageLines['lines'][number][]): PageLines => ({ portrait: false, lines });

describe('titles read in a deck of several PDFs', () => {
  // A short PDF whose pages carry nothing but their header, and a long one with headings.
  const header = Array.from({ length: 4 }, () => page(line('Running header', 0.03, 0.02), line('Body text', 0.025, 0.4)));
  const headed = Array.from({ length: 20 }, (_, i) =>
    page(line(`Topic ${'abcdefghijklmnopqrst'[i].repeat(3)}`, 0.06, 0.1), line('Body text', 0.025, 0.4)));
  const model = buildDeckModel([{ raw: raw(4), key: 'a' }, { raw: raw(20), key: 'b' }]);

  it('takes headers and places from each PDF on its own', () => {
    // Read together, the header of the short PDF is on too few pages to be seen as one.
    expect(readTitles([...header, ...headed])[0].title).toBe('Running header');
    const titles = titlesBySource(model, [...header, ...headed]);
    expect(titles.slice(0, 5)).toEqual([null, null, null, null, 'Topic aaa']);
    expect(titles).toHaveLength(24);
  });
});

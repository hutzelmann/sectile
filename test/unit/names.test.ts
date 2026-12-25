import { describe, expect, it } from 'vitest';
import { buildModel, type RawOutlineItem } from '../../src/core/model.js';
import { BETTER_NAMES, DITTO, captionName, nameBefore, nameParts, repeatedNames } from '../../src/core/names.js';

const entry = (title: string, page: number, children: RawOutlineItem[] = []): RawOutlineItem => ({ title, page, children });

describe('the words added to a printed title', () => {
  it('follow a bar with spaces around it', () => {
    expect(nameParts('Kneading | the window test')).toEqual({ printed: 'Kneading', added: 'the window test' });
    expect(nameParts('  Kneading  |  by hand ')).toEqual({ printed: 'Kneading', added: 'by hand' });
    expect(nameParts('A | b | c')).toEqual({ printed: 'A', added: 'b | c' });
  });

  it('may stand alone, for a slide that prints no title', () => {
    expect(nameParts('| a figure of the oven')).toEqual({ printed: '', added: 'a figure of the oven' });
  });

  it('are none in a title without such a bar', () => {
    for (const title of ['Kneading', 'Read|write locks', 'Pipes: a | b', 'Kneading |', '']) {
      expect(nameParts(title).added, title).toBe(title === 'Pipes: a | b' ? 'b' : '');
    }
    expect(nameParts('Read|write locks').printed).toBe('Read|write locks');
    expect(nameParts('Kneading |').printed).toBe('Kneading |');
  });
});

describe('the caption of a slide', () => {
  it('is its title', () => {
    expect(captionName('Scoring', null)).toBe('Scoring');
    expect(captionName('Scoring', 'The oven')).toBe('Scoring');
    expect(captionName(null, 'The oven')).toBe('');
  });

  it('has the added words first', () => {
    expect(captionName('Kneading | by hand', null)).toBe('by hand – Kneading');
    expect(captionName('| a figure', null)).toBe('a figure');
  });

  it('does not say again what stands before it', () => {
    expect(captionName('Kneading', 'Kneading')).toBe(DITTO);
    expect(captionName('kneading ', 'Kneading')).toBe(DITTO);
    expect(captionName('Kneading | with a machine', 'Kneading | by hand')).toBe('with a machine');
    expect(captionName('Kneading | by hand', 'Kneading')).toBe('by hand');
    expect(captionName('Kneading', 'Kneading | by hand')).toBe(DITTO);
  });
});

describe('what stands before a slide', () => {
  // Pages 0 and 1 before the chapters; "Dough" begins with the slide of page 2, "Kneading" with page 4.
  const model = buildModel({
    numPages: 7, labels: null, title: null,
    outline: [
      entry('Bread', 0), entry('Agenda', 1),
      entry('Dough', 2, [entry('Dough', 2), entry('Ingredients', 3), entry('Kneading', 4, [entry('Kneading', 4), entry('Kneading', 5)])]),
      entry('Questions', 6),
    ],
  });
  const before = (index: number, shown?: (frame: { index: number }) => boolean) =>
    nameBefore(model, model.frames[index], (frame) => frame.title, shown);

  it('is the slide before it under the same heading', () => {
    expect(before(0)).toBeNull();
    expect(before(1)).toBe('Bread');
    expect(before(3)).toBe('Dough');
    expect(before(5)).toBe('Kneading');
  });

  it('is the heading that begins with the slide', () => {
    expect(before(2)).toBe('Dough');
    expect(before(4)).toBe('Kneading');
  });

  it('is nothing after a slide under another heading, or one the grid leaves out', () => {
    expect(model.frames[6].heading).not.toBe(model.frames[5].heading);
    expect(before(6)).toBeNull();
    expect(before(5, (frame) => frame.index !== 4)).toBeNull();
    expect(before(4, () => false)).toBe('Kneading');
  });

  it('makes a run read once: every slide is there, the name is said once', () => {
    const captions = model.frames.map((frame) => captionName(frame.title, before(frame.index)));
    expect(captions).toEqual(['Bread', 'Agenda', DITTO, 'Ingredients', DITTO, DITTO, 'Questions']);
  });
});

describe('names that repeat in an outline', () => {
  const run = (title: string, from: number, n: number) => Array.from({ length: n }, (_, i) => entry(title, from + i));

  it('counts headings named like their first slide, and slides named like a neighbour', () => {
    const outline = [
      entry('Bread', 0),
      entry('Dough', 1, [entry('Kneading', 1, run('Kneading', 1, 4)), entry('Resting', 5, run('Resting', 5, 3))]),
      entry('Baking', 8, [entry('The oven', 8, run('The oven', 8, 3)), entry('Scoring', 11), entry('Cooling', 12)]),
    ];
    const found = repeatedNames(outline);
    expect(found).toMatchObject({ headings: 3, ofHeadings: 5, slides: 10, ofSlides: 13 });
    expect(found.finding).toBe('3 of 5 headings are named exactly like the first page below, and 10 of 13 slides have the same title as the page beside. The assistant can name them better.');
  });

  it('finds nothing where words were added, or the heading names more than its first slide', () => {
    const outline = [
      entry('Dough', 0, [
        entry('Kneading', 0, [entry('Kneading | by hand', 0), entry('Kneading | with a machine', 1)]),
        entry('Rising and resting', 2, [entry('Why does it rise?', 2), entry('Resting', 3)]),
      ]),
      entry('Baking', 4, [entry('The oven', 4), entry('Scoring', 5), entry('', 6), entry('', 7)]),
    ];
    expect(repeatedNames(outline)).toEqual({ headings: 0, ofHeadings: 4, slides: 0, ofSlides: 6, finding: null });
  });

  it('says nothing of a few', () => {
    const outline = [
      entry('Dough', 0, [entry('Dough', 0), entry('Ingredients', 1), entry('Kneading', 2), entry('Kneading', 3)]),
      entry('Baking', 4, [entry('The oven', 4), entry('Scoring', 5), entry('Cooling', 6), entry('Summary', 7), entry('Questions', 8), entry('Thanks', 9)]),
    ];
    expect(repeatedNames(outline)).toMatchObject({ headings: 1, slides: 2, finding: null });
  });

  it('says one of the two alone', () => {
    const outline = [entry('Dough', 0, [...run('Kneading', 0, 3), entry('Ingredients', 3)]), entry('Baking', 4, [entry('The oven', 4)])];
    expect(repeatedNames(outline).finding).toBe('3 of 5 slides have the same title as the page beside. The assistant can name them better.');
  });

  it('has a sentence for the assistant that keeps the form', () => {
    expect(BETTER_NAMES).toContain('after " | "');
    expect(BETTER_NAMES).toContain('every page number, level and line stays');
    expect(BETTER_NAMES).toContain('A number printed with a heading stays in front of it.');
  });
});

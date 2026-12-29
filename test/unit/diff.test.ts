import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  carryOver, diffSlides, labelTokens, maskCitations, normalizeText, pictureSignature, picturesDiffer, slideSignatures, summarizeChanges,
  textSimilarity, withVisualChanges, type SlideSignature,
} from '../../src/watch/logic/diff.js';
import { buildModel } from '../../src/core/model.js';
import { readRawDocument, type PdfDocumentLike } from '../../src/pdf/load.js';
import { extractFrameText } from '../../src/pdf/text.js';
import { openFixture } from './helpers.js';

const slide = (title: string | null, text: string): SlideSignature => ({ title, text });
/** A deck of slides with distinct titles and texts. */
const deck = (...names: string[]): SlideSignature[] =>
  names.map((name) => slide(`Title ${name}`, `Title ${name} body of slide ${name} with words ${name}1 ${name}2 ${name}3`));

describe('normalizing slide text', () => {
  const tokens = labelTokens(['1', '2', '0:01', '0:02', '3:02', 'A-1']);

  it('takes only labels with a symbol as label tokens', () => {
    expect([...tokens].sort()).toEqual(['0:01', '0:02', '3:02', 'A-1']);
  });

  it('drops page labels, also with punctuation around them, and keeps plain numbers', () => {
    expect(normalizeText('Slide 3:02, step 1 of 3', tokens)).toBe('Slide step 1 of 3');
    expect(normalizeText('see (0:02) and A-1.', tokens)).toBe('see and');
    expect(normalizeText('2 apples and 1 pear', tokens)).toBe('2 apples and 1 pear');
  });

  it('drops a range of labels and keeps other words with a colon', () => {
    expect(normalizeText('Section 0:01–0:02 at 12:30', tokens)).toBe('Section at 12:30');
    expect(normalizeText('ratio 3:02:1', tokens)).toBe('ratio 3:02:1');
  });

  it('collapses white space', () => {
    expect(normalizeText('  a \n b\t\tc ', new Set())).toBe('a b c');
  });

  it('builds signatures without the labels of the own document', () => {
    const frames = [{ label: '0:01', title: 'Intro' }, { label: '0:02', title: null }];
    expect(slideSignatures(frames, ['Intro 0:01 hello', undefined])).toEqual([
      { title: 'Intro', text: 'Intro hello' }, { title: null, text: '' },
    ]);
  });

  it('drops a plain label only on its own slide, and only once', () => {
    const frames = [{ label: '7', title: null }, { label: '8', title: null }, { label: '9', title: null }];
    const signatures = slideSignatures(frames, ['7 lucky number 7', 'eight 7 8', 'no number here']);
    expect(signatures.map((signature) => signature.text)).toEqual(['lucky number 7', 'eight 7', 'no number here']);
  });
});

describe('citation numbers', () => {
  const none = new Set<string>();
  const same = (before: string, after: string) => normalizeText(before, none) === normalizeText(after, none);
  /** Two decks of three slides that differ in the text of the second. */
  const status = (before: string, after: string) => {
    const frames = [{ label: '1', title: 'A' }, { label: '2', title: 'B' }, { label: '3', title: 'C' }];
    const texts = (middle: string) => ['A first slide with words', middle, 'C last slide with other words'];
    return diffSlides(slideSignatures(frames, texts(before)), slideSignatures(frames, texts(after))).status[1];
  };

  it('masks the number of a citation (scenario: Citation renumbered)', () => {
    expect(maskCitations('Reed (1953) [41]')).toBe('Reed (1953) [#]');
    expect(normalizeText('Reed (1953) [41]', none)).toBe(normalizeText('Reed (1953) [40]', none));
    expect(status('B Reed (1953) [41] proved it', 'B Reed (1953) [40] proved it')).toBe('same');
  });

  it('masks the labels of the entries of a reference slide (scenario: Reference slide renumbered)', () => {
    expect(status('B [41] H. G. Reed, Charts of tides [42] P. Goodwind, Dredging', 'B [42] H. G. Reed, Charts of tides [43] P. Goodwind, Dredging')).toBe('same');
    expect(maskCitations('[41] H. G. Reed\n[42] P. Goodwind')).toBe('[#] H. G. Reed\n[#] P. Goodwind');
  });

  it('masks lists and ranges, with punctuation around them (scenario: Lists, ranges and punctuation)', () => {
    expect(same('see [3, 4].', 'see [5, 6].')).toBe(true);
    expect(same('see [3,4].', 'see [5, 6].')).toBe(true);
    expect(same('as in [7–9] and', 'as in [8–10] and')).toBe(true);
    expect(same('known ([41])', 'known ([42])')).toBe(true);
    expect(same('more [40]…', 'more [39]…')).toBe(true);
    expect(same('Sailor [1], Reed [41]: both', 'Sailor [2], Reed [42]: both')).toBe(true);
    expect(maskCitations('[7–9] ([41]) [3, 4, 5]')).toBe('[#–#] ([#]) [#, #, #]');
  });

  it('counts a reference more in a citation (scenario: A reference added to a citation)', () => {
    expect(same('Reed (1953) [41]', 'Reed (1953) [41, 42]')).toBe(false);
    expect(same('see [7–9]', 'see [7, 9]')).toBe(false);
    expect(status('B Reed (1953) [41] proved it', 'B Reed (1953) [41, 42] proved it')).toBe('changed');
  });

  it('counts a citation more on a slide (scenario: A citation added)', () => {
    expect(status('B one sentence here.', 'B one sentence here. And one more [12]')).toBe('changed');
    expect(same('one sentence', 'one sentence [12]')).toBe(false);
  });

  it('leaves indices, intervals and character classes alone (scenario: Indices and intervals stay)', () => {
    for (const text of ['key[0]', 'buffer[512] = 0', 'XREF[1]', 'argv[0]', 'k = [1 , 25]', 'match [0-9]', '[41]x', '[41, p. 5]', '[Sal75]', 'a[1][2]']) {
      expect(maskCitations(text), text).toBe(text);
    }
    expect(status('B code key[0] here', 'B code key[1] here')).toBe('changed');
    expect(status('B formula k = [1 , 25] here', 'B formula k = [1 , 26] here')).toBe('changed');
  });
});

describe('text similarity', () => {
  it('is the share of common words', () => {
    expect(textSimilarity('a b c d', 'a b c d')).toBe(1);
    expect(textSimilarity('a b c d', 'A, b; e f')).toBeCloseTo(2 / 6);
    expect(textSimilarity('', '')).toBe(0);
    expect(textSimilarity('a', '')).toBe(0);
  });
});

describe('comparing two versions', () => {
  it('finds nothing in identical decks', () => {
    const diff = diffSlides(deck('a', 'b', 'c'), deck('a', 'b', 'c'));
    expect(diff).toEqual({ status: ['same', 'same', 'same'], baseOf: [0, 1, 2], removed: [] });
  });

  it('handles empty decks', () => {
    expect(diffSlides([], [])).toEqual({ status: [], baseOf: [], removed: [] });
    expect(diffSlides([], deck('a'))).toEqual({ status: ['added'], baseOf: [-1], removed: [] });
    expect(diffSlides(deck('a', 'b'), [])).toEqual({
      status: [], baseOf: [], removed: [{ base: 0, after: -1 }, { base: 1, after: -1 }],
    });
  });

  it('flags only the inserted slide, not the slides after it', () => {
    const diff = diffSlides(deck('a', 'b', 'c', 'd', 'e'), deck('a', 'b', 'new', 'c', 'd', 'e'));
    expect(diff.status).toEqual(['same', 'same', 'added', 'same', 'same', 'same']);
    expect(diff.baseOf).toEqual([0, 1, -1, 2, 3, 4]);
    expect(diff.removed).toEqual([]);
  });

  it('flags slides inserted at the start and at the end', () => {
    const diff = diffSlides(deck('a', 'b'), deck('x', 'a', 'b', 'y'));
    expect(diff.status).toEqual(['added', 'same', 'same', 'added']);
  });

  it('reports a removed slide with the slide it followed', () => {
    const diff = diffSlides(deck('a', 'b', 'c', 'd'), deck('a', 'b', 'd'));
    expect(diff.status).toEqual(['same', 'same', 'same']);
    expect(diff.removed).toEqual([{ base: 2, after: 1 }]);
  });

  it('places removed slides at the start, in a run and at the end', () => {
    const diff = diffSlides(deck('a', 'b', 'c', 'd', 'e', 'f'), deck('b', 'e'));
    expect(diff.status).toEqual(['same', 'same']);
    expect(diff.removed).toEqual([
      { base: 0, after: -1 }, { base: 2, after: 0 }, { base: 3, after: 0 }, { base: 5, after: 1 },
    ]);
  });

  it('pairs an edited slide by its title', () => {
    const base = deck('a', 'b', 'c');
    const current = deck('a', 'b', 'c');
    current[1] = slide('Title b', 'entirely different words now');
    const diff = diffSlides(base, current);
    expect(diff.status).toEqual(['same', 'changed', 'same']);
    expect(diff.baseOf).toEqual([0, 1, 2]);
    expect(diff.removed).toEqual([]);
  });

  it('pairs an edited slide without a title by similar text', () => {
    const base = [slide(null, 'one two three four five six'), slide(null, 'alpha beta gamma')];
    const current = [slide(null, 'one two three four five seven'), slide(null, 'alpha beta gamma')];
    expect(diffSlides(base, current).status).toEqual(['changed', 'same']);
  });

  it('treats a retitled slide with little common text as removed and added', () => {
    const base = [...deck('a'), slide('Old', 'one two three four'), ...deck('z')];
    const current = [...deck('a'), slide('New', 'five six seven eight'), ...deck('z')];
    const diff = diffSlides(base, current);
    expect(diff.status).toEqual(['same', 'added', 'same']);
    expect(diff.removed).toEqual([{ base: 1, after: 0 }]);
  });

  it('pairs each edited slide with its best partner when titles repeat', () => {
    const base = [...deck('a'), slide('Example', 'red green blue yellow'), ...deck('z')];
    const current = [
      ...deck('a'), slide('Example', 'wholly unrelated example text'), slide('Example', 'red green blue purple'), ...deck('z'),
    ];
    const diff = diffSlides(base, current);
    expect(diff.status).toEqual(['same', 'added', 'changed', 'same']);
    expect(diff.baseOf[2]).toBe(1);
  });

  it('finds a moved slide and flags nothing else', () => {
    const diff = diffSlides(deck('a', 'b', 'c', 'd', 'e'), deck('a', 'e', 'b', 'c', 'd'));
    expect(diff.status).toEqual(['same', 'moved', 'same', 'same', 'same']);
    expect(diff.baseOf).toEqual([0, 4, 1, 2, 3]);
    expect(diff.removed).toEqual([]);
  });

  it('tells moved, changed, added and removed apart in one comparison', () => {
    const base = deck('a', 'b', 'c', 'd', 'e', 'f', 'g');
    const current = deck('a', 'f', 'b', 'new', 'c', 'e', 'g');
    current[4] = slide('Title c', `${current[4].text} and one more word`);
    const diff = diffSlides(base, current);
    expect(diff.status).toEqual(['same', 'moved', 'same', 'added', 'changed', 'same', 'same']);
    expect(diff.removed).toEqual([{ base: 3, after: 4 }]);
  });

  it('reports completely different decks as all added and all removed', () => {
    const diff = diffSlides(deck('a', 'b'), deck('x', 'y', 'z'));
    expect(diff.status).toEqual(['added', 'added', 'added']);
    expect(diff.removed).toEqual([{ base: 0, after: -1 }, { base: 1, after: -1 }]);
  });

  it('matches slides without title and text by position only, never as moved', () => {
    const blank = slide(null, '');
    expect(diffSlides([blank, ...deck('a')], [blank, ...deck('a')]).status).toEqual(['same', 'same']);
    const diff = diffSlides([blank, ...deck('a', 'b')], [...deck('a', 'b'), blank]);
    expect(diff.status).toEqual(['same', 'same', 'added']);
    expect(diff.removed).toEqual([{ base: 0, after: -1 }]);
  });

  it('marks slides with a changed picture, and only unchanged ones', () => {
    const diff = diffSlides(deck('a', 'b'), deck('a', 'new', 'b'));
    const visual = withVisualChanges(diff, [0, 1]);
    expect(visual.status).toEqual(['changed', 'added', 'same']);
    expect(diff.status).toEqual(['same', 'added', 'same']);
  });

  it('summarizes by page label', () => {
    const base = deck('a', 'b', 'c', 'd').map((signature, i) => ({ ...signature, label: `0:0${i + 1}` }));
    const current = deck('a', 'new', 'd', 'b').map((signature, i) => ({ ...signature, label: `0:0${i + 1}` }));
    const summary = summarizeChanges(diffSlides(base, current), current, base);
    expect(summary).toEqual({
      counts: { same: 2, changed: 0, added: 1, moved: 1, removed: 1 },
      changed: [], added: ['0:02'], moved: ['0:04'],
      removed: [{ label: '0:03', title: 'Title c', after: '0:01' }],
    });
  });

  it('compares 1000 slides quickly', () => {
    const names = Array.from({ length: 1000 }, (_, i) => `s${i}`);
    const edited = names.filter((_, i) => i % 97 !== 5).flatMap((name, i) => (i % 113 === 7 ? [name, `n${i}`] : [name]));
    // Processor time of this process, not the clock: waiting for a busy machine does not count.
    const start = process.cpuUsage();
    const diff = diffSlides(deck(...names), deck(...edited));
    const used = process.cpuUsage(start);
    expect((used.user + used.system) / 1000).toBeLessThan(1000);
    expect(diff.status.filter((status) => status === 'added').length).toBe(edited.length - names.length + diff.removed.length);
    expect(diff.removed.length).toBe(names.filter((_, i) => i % 97 === 5).length);
  });
});

describe('comparing the fixture decks', () => {
  async function read(name: string) {
    const doc = await openFixture(name);
    try {
      const model = buildModel(await readRawDocument(doc as unknown as PdfDocumentLike));
      const texts: string[] = [];
      for (const frame of model.frames) texts.push(await extractFrameText(doc, frame.pages));
      return { model, signatures: slideSignatures(model.frames, texts) };
    } finally {
      await doc.loadingTask.destroy();
    }
  }

  it('finds the known edits and ignores the shifted labels', async () => {
    const base = await read('deck.pdf');
    const current = await read('deck-v2.pdf');
    const summary = summarizeChanges(diffSlides(base.signatures, current.signatures), current.model.frames, base.model.frames);
    // The citations renumbered on 0:10 and 0:12 are no change (scenario: Citation renumbered).
    const texts = (deck: typeof base, label: string) => deck.signatures[deck.model.frames.findIndex((frame) => frame.label === label)].text;
    expect(texts(base, '0:10')).toContain('Reed (1953) [#]');
    expect(texts(current, '0:12')).toBe(texts(base, '0:12'));
    expect(texts(base, '0:12')).toContain('[#] H. G. Reed [#] P. Goodwind');
    // The rectangle drawn on 2:06 changes no text; the picture comparison finds it.
    expect(summary).toEqual({
      counts: { same: 51, changed: 1, added: 1, moved: 1, removed: 1 },
      changed: ['0:04'], added: ['1:04'], moved: ['3:07'],
      removed: [{ label: '3:04', title: 'Anchorage Models 3.1.3', after: '3:03' }],
    });
  });

  it('finds nothing between two builds that differ only in metadata', async () => {
    const bytes = (name: string) => readFileSync(fileURLToPath(new URL(`../fixtures/out/${name}`, import.meta.url)));
    expect(bytes('deck.pdf').equals(bytes('deck-meta.pdf'))).toBe(false);
    const base = await read('deck.pdf');
    const current = await read('deck-meta.pdf');
    const diff = diffSlides(base.signatures, current.signatures);
    expect(diff.status.every((status) => status === 'same')).toBe(true);
    expect(diff.baseOf).toEqual(base.model.frames.map((frame) => frame.index));
    expect(diff.removed).toEqual([]);
  });

  it('finds nothing between a deck and itself', async () => {
    const deckA = await read('deck.pdf');
    const diff = diffSlides(deckA.signatures, deckA.signatures);
    expect(diff.status.every((status) => status === 'same')).toBe(true);
    expect(diff.removed).toEqual([]);
  });
});

describe('carrying state over to a new version', () => {
  const frame = (label: string, title: string | null) => ({ label, title });

  it('keeps every slide of an unchanged deck', () => {
    const frames = [frame('1', 'A'), frame('2', 'B'), frame('3', null)];
    expect(carryOver(frames, frames)).toEqual([0, 1, 2]);
  });

  it('follows a slide whose label shifted by its title', () => {
    const old = [frame('0:01', 'A'), frame('0:02', 'B'), frame('0:03', 'C')];
    const now = [frame('0:01', 'A'), frame('0:02', 'New'), frame('0:03', 'B'), frame('0:04', 'C')];
    expect(carryOver(old, now)).toEqual([0, 2, 3]);
  });

  it('follows a slide whose title changed by its label', () => {
    const old = [frame('0:01', 'A'), frame('0:02', 'B')];
    const now = [frame('0:01', 'A'), frame('0:02', 'B, revised')];
    expect(carryOver(old, now)).toEqual([0, 1]);
  });

  it('does not guess among slides that share a title', () => {
    const old = [frame('0:01', 'Example'), frame('0:02', 'Example')];
    const now = [frame('0:05', 'Example'), frame('0:06', 'Example'), frame('0:07', 'Example')];
    expect(carryOver(old, now)).toEqual([-1, -1]);
  });

  it('reports a slide that is gone', () => {
    const old = [frame('0:01', 'A'), frame('0:02', 'B'), frame('0:03', 'C')];
    const now = [frame('0:01', 'A'), frame('0:02', 'C')];
    expect(carryOver(old, now)).toEqual([0, -1, 1]);
  });

  it('matches untitled slides by label', () => {
    expect(carryOver([frame('1', null), frame('2', null)], [frame('2', null), frame('3', null)])).toEqual([-1, 0]);
  });
});

describe('picture signatures', () => {
  /** A white picture with rectangles (x, y, width, height, brightness; black by default), as RGBA. */
  function picture(width: number, height: number, rects: number[][] = []): Uint8Array {
    const data = new Uint8Array(width * height * 4).fill(255);
    for (const [x0, y0, w, h, shade = 0] of rects) {
      for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) data.fill(shade, (y * width + x) * 4, (y * width + x) * 4 + 3);
      }
    }
    return data;
  }

  it('reduces a picture to a grid of mean brightness', () => {
    const grid = pictureSignature(picture(64, 36, [[0, 0, 4, 4], [60, 32, 2, 4]]), 64, 36);
    expect(grid.length).toBe(16 * 9);
    expect(grid[0]).toBe(0);
    expect(grid[1]).toBe(255);
    // Half a cell dark.
    expect(grid[16 * 9 - 1]).toBe(128);
  });

  it('calls equal pictures equal', () => {
    const a = pictureSignature(picture(64, 36, [[10, 10, 20, 10]]), 64, 36);
    expect(picturesDiffer(a, a)).toBe(false);
  });

  it('tolerates a page number that changed, but not a figure that did', () => {
    const plain = pictureSignature(picture(64, 36, [[10, 10, 20, 10]]), 64, 36);
    // A little more ink in a corner: a digit that became another, as small as it is drawn.
    const digit = pictureSignature(picture(64, 36, [[10, 10, 20, 10], [61, 34, 2, 1, 200]]), 64, 36);
    const figure = pictureSignature(picture(64, 36, [[10, 10, 20, 10], [40, 16, 12, 8]]), 64, 36);
    expect(picturesDiffer(plain, digit)).toBe(false);
    expect(picturesDiffer(plain, figure)).toBe(true);
  });

  it('calls grids of different size different', () => {
    expect(picturesDiffer(new Uint8Array(4), new Uint8Array(6))).toBe(true);
  });
});

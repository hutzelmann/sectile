import { describe, expect, it } from 'vitest';
import { coverOf, coverStart, pictureShare } from '../../src/core/cover.js';
import { PICTURE_GRID, pictureSignature } from '../../src/core/pixels.js';

/**
 * A slide as pixels, 64 by 36: a ground of one brightness and filled rectangles on it, each
 * `[left, top, right, bottom, brightness]` in shares of the slide. The same reduction the
 * viewer takes its signatures from.
 */
function signatureOf(ground: number, rects: [number, number, number, number, number][] = []): Uint8Array {
  const width = 64;
  const height = 36;
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let value = ground;
      for (const [left, top, right, bottom, brightness] of rects) {
        if (x >= left * width && x < right * width && y >= top * height && y < bottom * height) value = brightness;
      }
      rgba.set([value, value, value, 255], (y * width + x) * 4);
    }
  }
  return pictureSignature(rgba, width, height);
}

/**
 * Lines of text: rows one pixel high, as dark as letters are once a line of them is reduced
 * to this size. They darken the cells they cross only a little.
 */
const text = (ground: number) => signatureOf(ground, [7, 13, 18, 24].map(
  (row) => [0.08, (row - 0.5) / 36, 0.7, (row + 0.5) / 36, ground > 128 ? ground - 95 : ground + 95] as [number, number, number, number, number]));

describe('how much picture a slide shows', () => {
  it('finds none on an empty slide, light or dark, and next to none on text', () => {
    expect(pictureShare(signatureOf(255))).toBe(0);
    expect(pictureShare(signatureOf(24))).toBe(0);
    expect(pictureShare(text(245))).toBeLessThan(0.06);
    expect(pictureShare(text(30))).toBeLessThan(0.06);
  });

  it('gives the share of the slide a figure covers', () => {
    // A figure over three eighths of the width and two thirds of the height: a quarter.
    const figure = signatureOf(245, [[0.5, 2 / 9, 0.875, 8 / 9, 70]]);
    expect(figure).toHaveLength(PICTURE_GRID.columns * PICTURE_GRID.rows);
    expect(pictureShare(figure)).toBeCloseTo(0.25, 2);
    // A photograph over nearly the whole slide: most of it, the ground then being the picture.
    const photo = signatureOf(245, [[0.05, 0.1, 0.5, 0.95, 60], [0.5, 0.1, 0.95, 0.95, 150]]);
    expect(pictureShare(photo)).toBeGreaterThan(0.5);
  });

  it('takes a missing signature for an empty slide', () => {
    expect(pictureShare(null)).toBe(0);
    expect(pictureShare(undefined)).toBe(0);
    expect(pictureShare(new Uint8Array(0))).toBe(0);
  });
});

describe('the slide on the pile', () => {
  const plain = pictureShare(text(245));
  const figure = pictureShare(signatureOf(245, [[0.33, 0.1, 0.95, 0.75, 70]]));

  it('takes a later slide that holds a figure (scenario: A later slide with a figure)', () => {
    expect(figure).toBeGreaterThan(1 / 3);
    expect(coverOf([plain, figure])).toBe(1);
  });

  it('stays with the first where no slide stands out (scenario: No slide stands out)', () => {
    expect(coverOf([plain, plain])).toBe(0);
    expect(coverOf([0.05, 0.04, 0.06, 0.12])).toBe(0);
  });

  it('takes the earliest of the slides with the most picture (scenario: Two slides with a figure)', () => {
    const shares = Array.from({ length: 12 }, (_, i) => (i === 4 || i === 8 ? figure : plain));
    expect(coverOf(shares)).toBe(4);
    // A little less than the most still counts as the most; clearly less does not.
    expect(coverOf([0.06, 0.15, 0.23, 0.19, 0.24])).toBe(2);
    expect(coverOf([0.06, 0.15, 0.18, 0.19, 0.24])).toBe(3);
  });

  it('stays with a first slide that holds a figure (scenario: First slide with a figure)', () => {
    expect(coverOf([0.30, 0.34])).toBe(0);
    expect(coverOf([0.30, 0.05, 0.39])).toBe(0);
    expect(coverOf([0.30, 0.05, 0.41])).toBe(2);
  });

  it('needs a tenth of the slide more, no less', () => {
    expect(coverOf([0.05, 0.15])).toBe(1);
    expect(coverOf([0.05, 0.149])).toBe(0);
    expect(coverOf([7 / 144, 22 / 144])).toBe(1);
  });

  it('has an answer for a group of one slide and for none', () => {
    expect(coverOf([0.4])).toBe(0);
    expect(coverOf([])).toBe(0);
  });
});

describe('the slide to start from', () => {
  const plain = pictureShare(text(245));
  const figure = pictureShare(signatureOf(245, [[0.33, 0.1, 0.95, 0.75, 70]]));

  it('is the first slide with a title of its own, or the first of all', () => {
    expect(coverStart([false, true, true, true])).toBe(1);
    expect(coverStart([true, false, true])).toBe(0);
    // No titles at all, a pile of one, none: the first.
    expect(coverStart([false, false])).toBe(0);
    expect(coverStart([false])).toBe(0);
    expect(coverStart([])).toBe(0);
  });

  it('passes over an overview before slides of text (scenario: Overview first)', () => {
    // The overview of the chapter's sections is text, as the slides after it.
    expect(coverOf([plain, plain, plain, plain], coverStart([false, true, true, true]))).toBe(1);
  });

  it('still takes a figure after the overview (scenario: Overview before a figure)', () => {
    expect(coverOf([plain, plain, figure], coverStart([false, true, true]))).toBe(2);
  });

  it('takes an untitled slide that shows clearly more picture (scenario: Untitled slide with a figure)', () => {
    expect(coverOf([plain, figure, plain], coverStart([true, false, true]))).toBe(1);
  });

  it('stays with the first where no slide has a title (scenario: No titles at all)', () => {
    expect(coverOf([plain, plain, plain], coverStart([false, false, false]))).toBe(0);
  });

  it('measures the margin from the slide to start from', () => {
    // The bar is the start's share plus the margin; a slide before the start that shows the
    // most still wins, as the earliest of those that show the most.
    expect(coverOf([0.2, 0.05, 0.16], 1)).toBe(0);
    expect(coverOf([0.02, 0.05, 0.14], 1)).toBe(1);
    expect(coverOf([0.02, 0.05, 0.16], 1)).toBe(2);
    // A start beyond the slides is the last one.
    expect(coverOf([0.05, 0.05], 5)).toBe(1);
  });
});

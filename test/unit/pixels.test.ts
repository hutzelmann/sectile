import { describe, expect, it } from 'vitest';
import { PIXEL_TOLERANCE, pictureSignature, picturesDiffer, samePixels } from '../../src/core/pixels.js';

const picture = (width: number, height: number, value = 200): Uint8ClampedArray =>
  new Uint8ClampedArray(width * height * 4).fill(value);

describe('whether two renderings look the same', () => {
  it('takes equal bytes as the same', () => {
    expect(samePixels(picture(3, 2), 3, 2, picture(3, 2), 3, 2)).toBe(true);
  });

  it('takes noise within the tolerance as the same', () => {
    const noisy = picture(3, 2);
    noisy[5] += PIXEL_TOLERANCE;
    noisy[9] -= PIXEL_TOLERANCE;
    expect(samePixels(picture(3, 2), 3, 2, noisy, 3, 2)).toBe(true);
  });

  it('sees one changed pixel', () => {
    const edited = picture(3, 2);
    edited[13] = 0;
    expect(samePixels(picture(3, 2), 3, 2, edited, 3, 2)).toBe(false);
    edited[13] = 200 + PIXEL_TOLERANCE + 1 > 255 ? 200 - PIXEL_TOLERANCE - 1 : 200 + PIXEL_TOLERANCE + 1;
    expect(samePixels(picture(3, 2), 3, 2, edited, 3, 2)).toBe(false);
  });

  it('takes pictures of another size as different', () => {
    expect(samePixels(picture(3, 2), 3, 2, picture(2, 3), 2, 3)).toBe(false);
    expect(samePixels(picture(3, 2), 3, 2, picture(4, 2), 4, 2)).toBe(false);
    // Data that does not fit the size given.
    expect(samePixels(picture(3, 2), 3, 2, picture(3, 3), 3, 2)).toBe(false);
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

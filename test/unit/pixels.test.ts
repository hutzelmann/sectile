import { describe, expect, it } from 'vitest';
import { PIXEL_TOLERANCE, samePixels } from '../../src/core/pixels.js';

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

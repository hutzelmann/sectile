import { describe, expect, it } from 'vitest';
import { darken, enhance, enhanceStrength, sharpen } from '../../src/pdf/enhance.js';

/** A grey picture of w×h with one value per pixel. */
const picture = (w: number, h: number, value: (x: number, y: number) => number) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = value(x, y);
    data[i + 3] = 255;
  }
  return data;
};
const at = (data: Uint8ClampedArray, w: number, x: number, y: number) => data[(y * w + x) * 4];

describe('preview enhancement', () => {
  it('is strongest for small previews and absent for large ones', () => {
    expect(enhanceStrength(220)).toBe(1);
    expect(enhanceStrength(450)).toBe(1);
    expect(enhanceStrength(675)).toBeCloseTo(0.5);
    expect(enhanceStrength(900)).toBe(0);
    expect(enhanceStrength(2000)).toBe(0);
  });

  it('leaves flat areas alone and raises the contrast of a thin stroke', () => {
    const flat = picture(5, 5, () => 200);
    expect([...sharpen(flat, 5, 5, 0.6)]).toEqual([...flat]);
    // A grey line, one pixel wide, on white.
    const line = picture(5, 5, (x) => (x === 2 ? 120 : 255));
    const sharp = sharpen(line, 5, 5, 0.6);
    expect(at(sharp, 5, 2, 2)).toBeLessThan(120); // the stroke gets darker
    expect(at(sharp, 5, 1, 2)).toBe(255); // its surroundings stay white (clamped)
    expect(at(sharp, 5, 2, 0)).toBe(120); // edge pixels are not touched
    expect(sharp[3]).toBe(255); // alpha is kept
    expect(line[(2 * 5 + 2) * 4]).toBe(120); // the input is not changed
  });

  it('darkens in-between tones and keeps black and white', () => {
    const tones = picture(3, 1, (x) => [0, 128, 255][x]);
    darken(tones, 1.4);
    expect([at(tones, 3, 0, 0), at(tones, 3, 2, 0)]).toEqual([0, 255]);
    expect(at(tones, 3, 1, 0)).toBeLessThan(128);
    expect(at(tones, 3, 1, 0)).toBe(Math.round(255 * Math.pow(128 / 255, 1.4)));
  });

  it('does nothing to a large preview', () => {
    const data = picture(4, 4, (x) => x * 60);
    expect(enhance(data, 1200, 4)).toBe(data);
  });
});

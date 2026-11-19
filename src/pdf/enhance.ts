/**
 * Makes small previews easier to read. Slide text in a thin font turns pale grey when a
 * slide is shrunk to a card; a light sharpening and a darkening of the in-between tones
 * bring it back. test/lab/readability.html shows it beside other
 * ways of drawing a preview (variant E).
 *
 * The functions work on plain RGBA bytes, so they run without a canvas.
 */

/** Full strength up to this width in device pixels, … */
export const ENHANCE_FULL_BELOW = 450;
/** … fading out to none at this width: large previews have enough pixels per letter. */
export const ENHANCE_NONE_FROM = 900;

const SHARPEN = 0.6;
const GAMMA = 1.4;

/** How strongly a preview of this width is treated, 0 (not at all) to 1. */
export function enhanceStrength(width: number): number {
  if (width <= ENHANCE_FULL_BELOW) return 1;
  if (width >= ENHANCE_NONE_FROM) return 0;
  return (ENHANCE_NONE_FROM - width) / (ENHANCE_NONE_FROM - ENHANCE_FULL_BELOW);
}

/**
 * Unsharp mask with a 3×3 neighbourhood: every pixel moves away from the average around
 * it by `amount` times their difference. Returns new bytes; the edge pixels stay as they are.
 */
export function sharpen(data: Uint8ClampedArray, width: number, height: number, amount: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  if (amount <= 0) return out;
  const row = width * 4;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * row + x * 4;
      for (let c = 0; c < 3; c++) {
        const j = i + c;
        const sum = data[j - row - 4] + data[j - row] + data[j - row + 4]
          + data[j - 4] + data[j] + data[j + 4]
          + data[j + row - 4] + data[j + row] + data[j + row + 4];
        out[j] = data[j] + amount * (data[j] - sum / 9);
      }
    }
  }
  return out;
}

/** Darkens the tones between black and white in place; `gamma` above 1 darkens. */
export function darken(data: Uint8ClampedArray, gamma: number): Uint8ClampedArray {
  if (gamma === 1) return data;
  const table = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) table[i] = Math.round(255 * Math.pow(i / 255, gamma));
  for (let i = 0; i < data.length; i += 4) {
    data[i] = table[data[i]];
    data[i + 1] = table[data[i + 1]];
    data[i + 2] = table[data[i + 2]];
  }
  return data;
}

/** Sharpens and darkens the bytes of a preview of this size, by the strength for its width. */
export function enhance(data: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const strength = enhanceStrength(width);
  if (strength === 0) return data;
  return darken(sharpen(data, width, height, SHARPEN * strength), 1 + (GAMMA - 1) * strength);
}

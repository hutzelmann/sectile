import { describe, expect, it } from 'vitest';
import { clampZoom, columnsFor, fitWidth, gapFor, sliderToZoom, snapZoom, zoomRange, zoomToSlider } from '../../src/core/zoom.js';

const W = 1000;
const GAP = 10;

describe('zoom arithmetic', () => {
  it('fills the row exactly at a fit width', () => {
    for (let n = 1; n <= 8; n++) {
      const width = fitWidth(n, W, GAP);
      expect(columnsFor(width, W, GAP)).toBe(n);
      expect(n * width + (n - 1) * GAP).toBeCloseTo(W);
    }
  });

  it('offers at least eight tiles per row on a desktop and one tile at full width', () => {
    const range = zoomRange(1280, GAP);
    expect(columnsFor(range.min, 1280, GAP)).toBeGreaterThanOrEqual(8);
    expect(range.max).toBe(1280);
    expect(clampZoom(5000, 1280, GAP)).toBe(1280);
    expect(clampZoom(1, 1280, GAP)).toBe(range.min);
  });

  it('zoom-in from a free width fills the row with the columns that fit (scenario: Stepping from a free zoom level)', () => {
    const free = 300; // three fit, with space left
    expect(columnsFor(free, W, GAP)).toBe(3);
    expect(snapZoom(free, W, GAP, 'in')).toBeCloseTo(fitWidth(3, W, GAP));
  });

  it('zoom-in from an exact fit takes one column fewer', () => {
    expect(snapZoom(fitWidth(3, W, GAP), W, GAP, 'in')).toBeCloseTo(fitWidth(2, W, GAP));
    expect(snapZoom(fitWidth(1, W, GAP), W, GAP, 'in')).toBeCloseTo(fitWidth(1, W, GAP));
  });

  it('zoom-out takes the next smaller fit', () => {
    expect(snapZoom(300, W, GAP, 'out')).toBeCloseTo(fitWidth(4, W, GAP));
    expect(snapZoom(fitWidth(3, W, GAP), W, GAP, 'out')).toBeCloseTo(fitWidth(4, W, GAP));
    const { min } = zoomRange(W, GAP);
    expect(snapZoom(min, W, GAP, 'out')).toBe(min);
    // Just above the smallest tile no fit width is left: the button still reaches the smallest.
    const wide = zoomRange(1920, GAP);
    expect(snapZoom(wide.min + 2, 1920, GAP, 'out')).toBe(wide.min);
  });

  it('maps the slider both ways', () => {
    const range = zoomRange(W, GAP);
    expect(zoomToSlider(range.min, range)).toBeCloseTo(0);
    expect(zoomToSlider(range.max, range)).toBeCloseTo(1);
    expect(sliderToZoom(zoomToSlider(333, range), range)).toBeCloseTo(333);
  });

  it('spaces tiles in proportion to their width (scenario: Dense overview)', () => {
    expect(gapFor(220)).toBe(16);
    expect(gapFor(110)).toBe(8);
    expect(gapFor(56)).toBe(4);
    expect(gapFor(30)).toBe(4); // never touching
    expect(gapFor(600)).toBe(24); // and never lost in space
    expect(gapFor(600, 12)).toBe(12);
  });

  it('fills the row exactly when the gap depends on the width', () => {
    for (const n of [1, 2, 3, 5, 8, 10]) {
      const width = fitWidth(n, 1164, gapFor);
      expect(n * width + (n - 1) * gapFor(width)).toBeCloseTo(1164, 1);
      expect(columnsFor(width, 1164, gapFor)).toBe(n);
    }
    // Smaller tiles, smaller gaps: ten columns stand closer than three.
    expect(gapFor(fitWidth(10, 1164, gapFor))).toBeLessThan(gapFor(fitWidth(3, 1164, gapFor)));
    expect(snapZoom(fitWidth(5, 1164, gapFor), 1164, gapFor, 'in')).toBeCloseTo(fitWidth(4, 1164, gapFor), 1);
    expect(snapZoom(fitWidth(5, 1164, gapFor), 1164, gapFor, 'out')).toBeCloseTo(fitWidth(6, 1164, gapFor), 1);
  });
});

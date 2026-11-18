import { describe, expect, it } from 'vitest';
import { clampZoom, columnsFor, fitWidth, sliderToZoom, snapZoom, zoomRange, zoomToSlider } from '../../src/core/zoom.js';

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
});

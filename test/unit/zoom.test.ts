import { describe, expect, it } from 'vitest';
import {
  clampZoom, columnsFor, fillNearest, fills, fitWidth, gapFor, sliderToZoom, snapZoom, zoomRange, zoomToSlider,
} from '../../src/core/zoom.js';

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

  it('takes the largest width that fits where the gap jumps across the exact fit', () => {
    // Three columns in 852 px: at 270.8 px the gap jumps from 19 to 20 px, so 271.3 px with
    // gaps of 19 is no longer possible and 270.7 px with gaps of 20 leaves space.
    const width = fitWidth(3, 852, gapFor);
    expect(3 * width + 2 * gapFor(width)).toBeLessThanOrEqual(852);
    expect(width).toBeCloseTo(19.5 / 0.072, 2);
    // Snapped to whole pixels the three columns still fit, and the zoom-in step leaves them.
    expect(columnsFor(Math.floor(width), 852, gapFor)).toBe(3);
    expect(columnsFor(Math.floor(snapZoom(fitWidth(4, 852, gapFor), 852, gapFor, 'in')), 852, gapFor)).toBe(3);
    for (let row = 600; row <= 1600; row++) {
      for (const n of [2, 3, 4, 5, 8]) {
        const fit = fitWidth(n, row, gapFor);
        expect(columnsFor(Math.floor(fit), row, gapFor)).toBe(n);
      }
    }
  });
});

describe('filled rows', () => {
  const narrowGap = (width: number) => gapFor(width, 12);

  it('tells a width that fills the row from one that leaves space', () => {
    for (const n of [1, 3, 5, 10]) expect(fills(fitWidth(n, 1149, gapFor), 1149, gapFor)).toBe(true);
    // A tile snapped down to whole pixels still fills.
    expect(fills(Math.floor(fitWidth(5, 1149, gapFor)), 1149, gapFor)).toBe(true);
    expect(fills(200, 1149, gapFor)).toBe(false);
    expect(fills(fitWidth(5, 1149, gapFor) - 3, 1149, gapFor)).toBe(false);
  });

  it('fills a narrower row with the columns nearest the wish, and the old row with the old tiles (scenarios: Contents opened, Contents closed again)', () => {
    const wish = fitWidth(5, 1149, gapFor);
    const open = fillNearest(wish, 1149 - 296, gapFor);
    expect(columnsFor(open, 853, gapFor)).toBe(4);
    expect(fills(open, 853, gapFor)).toBe(true);
    expect(open).toBeGreaterThan(wish * 0.9);
    // The wish stays: the old row brings back the old width.
    expect(fillNearest(wish, 1149, gapFor)).toBeCloseTo(wish, 6);
  });

  it('keeps the size after zooming in the narrower row (scenario: Zoomed with the contents open)', () => {
    const three = fitWidth(3, 853, gapFor);
    const closed = fillNearest(three, 1149, gapFor);
    expect(fills(closed, 1149, gapFor)).toBe(true);
    expect(Math.abs(closed - three) / three).toBeLessThan(0.1);
  });

  it('takes the nearer of the two counts around the wish', () => {
    // 300 px in a row of 1000 with 10 px gaps: three columns of 326.7 or four of 242.5.
    expect(fillNearest(300, 1000, 10)).toBeCloseTo(fitWidth(3, 1000, 10));
    expect(fillNearest(270, 1000, 10)).toBeCloseTo(fitWidth(4, 1000, 10));
    // A wish wider than the row: one tile at full width.
    expect(fillNearest(5000, 1000, 10)).toBe(1000);
  });

  it('compares widths by their factor, and with shrink at 2 lets large tiles lose a column rather than shrink (design F2)', () => {
    // Rows of the viewer at 1280, 1920 and 1440 px with the map, then with the contents open.
    const columns = (wish: number, row: number) => columnsFor(fillNearest(wish, row, gapFor, 2), row, gapFor);
    // Contents opened: two columns of 562 px become one, three of 580 px become two.
    expect(columns(fitWidth(2, 1148, gapFor), 852)).toBe(1);
    expect(columns(fitWidth(3, 1788, gapFor), 1492)).toBe(2);
    expect(columns(fitWidth(4, 2428, gapFor), 2132)).toBe(3);
    // Smaller changes stay small: five of 216 px become four of 201, six of 205 become five.
    expect(columns(fitWidth(5, 1148, gapFor), 852)).toBe(4);
    expect(columns(fitWidth(6, 1308, gapFor), 1012)).toBe(5);
    expect(columns(fitWidth(8, 1788, gapFor), 1492)).toBe(7);
    // The map turned on: five of 231 px stay five, three of 392 stay three.
    expect(columns(fitWidth(5, 1224, gapFor), 1148)).toBe(5);
    expect(columns(fitWidth(3, 1224, gapFor), 1148)).toBe(3);
    // Both alike, the count whose width is the nearer factor: two columns of 414 px.
    expect(columnsFor(fillNearest(fitWidth(2, 1148, gapFor), 852, gapFor), 852, gapFor)).toBe(2);
    // The row back at its old width: the old tiles, whichever the weight.
    const wish = fitWidth(2, 1148, gapFor);
    expect(fillNearest(wish, 1148, gapFor, 2)).toBeCloseTo(wish, 6);
  });

  it('does not take a count whose tiles are below the smallest zoom', () => {
    const { min } = zoomRange(1000, 10);
    const width = fillNearest(min, 1000, 10);
    expect(width).toBeGreaterThanOrEqual(min);
    expect(fills(width, 1000, 10)).toBe(true);
  });

  it('gives the starting zoom: five columns at 1280 px, two at 390 px (scenarios: First visit)', () => {
    // Rows of the viewer at those widths: map and padding taken off, with and without a scroll bar.
    for (const row of [1149, 1164]) expect(columnsFor(fillNearest(220, row, gapFor), row, gapFor)).toBe(5);
    for (const row of [351, 366]) expect(columnsFor(fillNearest(220, row, narrowGap), row, narrowGap)).toBe(2);
  });
});

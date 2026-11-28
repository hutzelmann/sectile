import { describe, expect, it } from 'vitest';
import { trayOutline, type TrayRect } from '../../src/core/tray.js';

const rect = (left: number, right: number, top: number, bottom: number, over: Partial<TrayRect> = {}): TrayRect =>
  ({ left, right, top, bottom, openLeft: false, openRight: false, joined: false, ...over });

describe('outline of a tray', () => {
  it('goes once around a group in one row, with four round corners', () => {
    expect(trayOutline([rect(10, 110, 0, 50)], 6)).toBe(
      'M10 6A6 6 0 0 1 16 0L104 0A6 6 0 0 1 110 6L110 44A6 6 0 0 1 104 50L16 50A6 6 0 0 1 10 44Z');
    // Without a radius: a plain rectangle.
    expect(trayOutline([rect(10, 110, 0, 50)], 0)).toBe('M10 0L110 0L110 50L10 50Z');
  });

  it('closes each part of a group at a line break, square where it is cut', () => {
    const path = trayOutline([
      rect(400, 520, 0, 50, { openRight: true }),
      rect(0, 110, 60, 110, { openLeft: true }),
    ], 6);
    expect(path).toBe(
      // The first part: round at its left end, square at the right.
      'M400 6A6 6 0 0 1 406 0L520 0L520 50L406 50A6 6 0 0 1 400 44Z'
      // The second: square at its left end, round at the right.
      + 'M0 60L104 60A6 6 0 0 1 110 66L110 104A6 6 0 0 1 104 110L0 110Z');
    expect(path.match(/Z/g)).toHaveLength(2);
  });

  it('draws one shape around the joined parts of a group over three rows', () => {
    // Starts in the third place of five, a whole row, ends after the fourth place.
    const path = trayOutline([
      rect(200, 520, 0, 50, { openRight: true }),
      rect(0, 520, 54, 104, { openLeft: true, openRight: true, joined: true }),
      rect(0, 410, 108, 158, { openLeft: true, joined: true }),
    ], 6);
    expect(path).toBe(
      // Along the top of the first row and down the right side to the end of the second,
      'M200 6A6 6 0 0 1 206 0L520 0L520 104'
      // the step in to where the third row ends, round at the end of the group,
      + 'L410 104L410 152A6 6 0 0 1 404 158'
      // along its bottom, up the left side, and the step in to where the first row began.
      + 'L0 158L0 54L200 54Z');
    expect(path.match(/M/g)).toHaveLength(1);
  });

  it('goes straight down where the rows of a group end and begin alike', () => {
    const path = trayOutline([
      rect(0, 520, 0, 50, { openRight: true }),
      rect(0, 520, 54, 104, { openLeft: true, joined: true }),
    ], 6);
    expect(path).toBe('M0 6A6 6 0 0 1 6 0L520 0L520 98A6 6 0 0 1 514 104L0 104Z');
  });

  it('has nothing to draw without parts and keeps the radius within a small part', () => {
    expect(trayOutline([], 6)).toBe('');
    expect(trayOutline([rect(0, 8, 0, 8)], 6)).toContain('A4 4 0 0 1');
  });
});

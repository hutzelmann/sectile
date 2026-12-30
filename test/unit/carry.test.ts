import { describe, expect, it } from 'vitest';
import { carryOver } from '../../src/core/carry.js';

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

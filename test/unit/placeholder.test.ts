import { describe, expect, it } from 'vitest';
import { calledBy } from '../../src/core/titles.js';

describe('what a slide is called', () => {
  it('lets a placeholder bookmark give way to the title read', () => {
    for (const own of ['Slide 7', 'slide7', 'Folie 7', 'Slide number 4', 'Title goes here']) {
      expect(calledBy(own, 'Rigging')).toBe('Rigging');
    }
  });

  it('keeps it where nothing was read, and keeps every real title', () => {
    expect(calledBy('Slide 7', null)).toBe('Slide 7');
    expect(calledBy('Slide rules', 'Rigging')).toBe('Slide rules');
    expect(calledBy(null, 'Rigging')).toBe('Rigging');
    expect(calledBy(null, undefined)).toBeNull();
  });
});

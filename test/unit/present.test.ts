import { describe, expect, it } from 'vitest';
import { placeAmong, presentKey, type PresentState } from '../../src/core/present.js';
import { presentFirst, presentStart } from '../../src/viewer/start.js';

const plain: PresentState = { typed: '', blank: null, labels: ['iv', '0:01', '2:14', 'A-1', 'B-1'] };
const press = (key: string, state: Partial<PresentState> = {}, shift = false) => presentKey(key, shift, { ...plain, ...state });

describe('keys of the presentation', () => {
  it('steps as presentation programs do (scenario: Keys)', () => {
    for (const key of ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n', 'N']) {
      expect(press(key), key).toEqual({ kind: 'step', direction: 1 });
    }
    for (const key of ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p', 'P']) {
      expect(press(key), key).toEqual({ kind: 'step', direction: -1 });
    }
    expect(press(' ', {}, true)).toEqual({ kind: 'step', direction: -1 });
    expect(press('ArrowDown', {}, true)).toEqual({ kind: 'slide', direction: 1 });
    expect(press('ArrowUp', {}, true)).toEqual({ kind: 'slide', direction: -1 });
    expect(press('ArrowRight', {}, true)).toEqual({ kind: 'slide', direction: 1 });
    expect(press('ArrowLeft', {}, true)).toEqual({ kind: 'slide', direction: -1 });
    // With Shift the page keys and Home and End do as without.
    expect(press('PageDown', {}, true)).toEqual({ kind: 'step', direction: 1 });
    expect(press('PageUp', {}, true)).toEqual({ kind: 'step', direction: -1 });
    expect(press('Home', {}, true)).toEqual({ kind: 'first' });
    expect(press('ArrowRight', { typed: '2' }, true)).toEqual({ kind: 'slide', direction: 1 });
    expect(press('Home')).toEqual({ kind: 'first' });
    expect(press('End')).toEqual({ kind: 'last' });
  });

  it('blanks the screen, and any key but those that leave brings it back (scenario: Black and back)', () => {
    for (const key of ['b', 'B', '.']) expect(press(key)).toEqual({ kind: 'blank', blank: 'black' });
    for (const key of ['w', 'W', ',']) expect(press(key)).toEqual({ kind: 'blank', blank: 'white' });
    for (const key of ['b', 'w', 'ArrowRight', 'Enter', 'x', '2']) {
      expect(press(key, { blank: 'black' }), key).toEqual({ kind: 'resume' });
    }
    for (const key of ['Escape', 'f']) expect(press(key, { blank: 'white' })).toEqual({ kind: 'leave' });
    expect(press('Shift', { blank: 'black' })).toBeNull();
  });

  it('takes a label (scenario: Known label)', () => {
    expect(press('2')).toEqual({ kind: 'type', text: '2' });
    expect(press(':', { typed: '2' })).toEqual({ kind: 'type', text: '2:' });
    expect(press('Backspace', { typed: '2:' })).toEqual({ kind: 'type', text: '2' });
    expect(press('Backspace', { typed: '2' })).toEqual({ kind: 'type', text: '' });
    expect(press('Enter', { typed: '2:14' })).toEqual({ kind: 'goto', label: '2:14' });
    // Commands are characters like others once a label is begun.
    expect(press('.', { typed: '2' })).toEqual({ kind: 'type', text: '2.' });
    expect(press('b', { typed: '2' })).toEqual({ kind: 'type', text: '2b' });
    expect(press('ArrowRight', { typed: '2' })).toEqual({ kind: 'step', direction: 1 });
  });

  it('starts a label with a letter only where the deck has one, and no command is meant', () => {
    expect(press('i')).toEqual({ kind: 'type', text: 'i' });
    expect(press('A')).toEqual({ kind: 'type', text: 'A' });
    expect(press('x')).toBeNull();
    expect(press('B')).toEqual({ kind: 'blank', blank: 'black' });
  });

  it('leaves with Escape and F, and other keys to the browser', () => {
    expect(press('Escape')).toEqual({ kind: 'leave' });
    expect(press('Escape', { typed: '2' })).toEqual({ kind: 'leave' });
    expect(press('f')).toEqual({ kind: 'leave' });
    for (const key of ['F5', 'F11', 'Shift', 'Tab', 'AudioVolumeUp']) {
      expect(press(key), key).toBeNull();
      expect(press(key, { typed: '2' }), key).toBeNull();
      expect(press(key, { blank: 'black' }), key).toBeNull();
    }
  });
});

describe('where a presentation from the overview starts', () => {
  const found = [3, 8, 20];

  it('at the one page selected, also one that was not found', () => {
    expect(presentStart(found, new Set([8]), 0)).toBe(8);
    expect(presentStart(found, new Set([5]), 0)).toBe(5);
  });

  it('at the first page found in view or after it, with none or several selected', () => {
    expect(presentStart(found, new Set(), 4)).toBe(8);
    expect(presentStart(found, new Set(), 8)).toBe(8);
    expect(presentStart(found, new Set([3, 20]), 9)).toBe(20);
    expect(presentStart(found, new Set(), null)).toBe(3);
  });

  it('at the last page found when none follows, and nowhere when none was found', () => {
    expect(presentStart(found, new Set(), 30)).toBe(20);
    expect(presentStart([], new Set(), 0)).toBeNull();
  });
});

describe('which of the pages stepped through is shown', () => {
  it('counts among those shown or found, and says where a page is none of them', () => {
    expect(placeAmong([3, 8, 20], 8, 'shown')).toBe('2 of the 3 shown');
    expect(placeAmong([3, 8, 20], 20, 'found')).toBe('3 of the 3 found');
    expect(placeAmong([3, 8, 20], 9, 'found')).toBe('not among the 3 found');
    expect(placeAmong([3], 3, 'shown')).toBe('the only one shown');
    expect(placeAmong([3], 4, 'shown')).toBe('not the one shown');
    expect(placeAmong([], 4, 'shown')).toBe('');
  });

  it('says at the end that it is the last, and counts plainly where all pages are stepped through', () => {
    expect(placeAmong([3, 8, 20], 20, 'shown', true)).toBe('the last of the 3 shown');
    expect(placeAmong([0, 1, 2, 3], 1, '')).toBe('2 of 4');
    expect(placeAmong([0, 1, 2, 3], 3, '', true)).toBe('the last of 4');
    expect(placeAmong([0], 0, '', true)).toBe('the only one');
    // A page from outside has no step that leads on either, and is not the last.
    expect(placeAmong([3, 8], 9, 'shown', true)).toBe('not among the 2 shown');
  });
});

describe('where "Present these" starts', () => {
  const found = [3, 8, 20];

  it('at the first page found, wherever the view stands', () => {
    expect(presentFirst(found, new Set(), null)).toBe(3);
    expect(presentFirst(found, new Set([3, 20]), null)).toBe(3);
    expect(presentFirst([], new Set(), null)).toBeNull();
  });

  it('where a talk through these pages stopped; a place that is not among them does not count', () => {
    expect(presentFirst(found, new Set(), 8)).toBe(8);
    expect(presentFirst(found, new Set(), 9)).toBe(3);
  });

  it('at the first again after a talk that ran to the last of them, which is selected by leaving there', () => {
    expect(presentFirst(found, new Set(), 20)).toBe(3);
    expect(presentFirst(found, new Set([20]), 20)).toBe(3);
    expect(presentFirst(found, new Set([8]), 8)).toBe(8);
    expect(presentFirst([3], new Set(), 3)).toBe(3);
  });

  it('at the one page selected before all else, where it is one of them', () => {
    expect(presentFirst(found, new Set([8]), 3)).toBe(8);
    expect(presentFirst(found, new Set([20]), null)).toBe(20);
  });

  it('a page selected that was not found does not count: on where the talk stopped, else at the first', () => {
    expect(presentFirst(found, new Set([5]), 8)).toBe(8);
    expect(presentFirst(found, new Set([5]), null)).toBe(3);
  });
});

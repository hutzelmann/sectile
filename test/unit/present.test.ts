import { describe, expect, it } from 'vitest';
import { presentKey, type PresentState } from '../../src/core/present.js';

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

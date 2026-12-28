/*
 * The keys that move through the slides, one mapping for the presentation and the lightbox.
 */

/** What the screen shows instead of the slide. */
export type Blank = 'black' | 'white';

/** What a key does in the presentation; in the lightbox too, where the screen is never blank. */
export type PresentAction =
  | { kind: 'step'; direction: 1 | -1 }
  | { kind: 'slide'; direction: 1 | -1 }
  | { kind: 'first' }
  | { kind: 'last' }
  | { kind: 'blank'; blank: Blank }
  /** Brings the slide back after a blank screen. */
  | { kind: 'resume' }
  /** The label typed so far; empty when nothing is left of it. */
  | { kind: 'type'; text: string }
  | { kind: 'goto'; label: string }
  | { kind: 'leave' };

export interface PresentState {
  /** The page label typed so far. */
  typed: string;
  blank: Blank | null;
  /** The page labels of the deck: a character that starts one may start typing. */
  labels: readonly string[];
}

/**
 * Which of the pages that stepping moves through the one shown is: "2 of the 4 shown", "the only
 * one shown", "not among the 4 shown"; with `end`, where no step leads on, "the last of the 4 shown".
 * `word` says what the pages are ("shown", "found"), or nothing where they are all pages: "2 of 54".
 * Empty where there are none.
 */
export function placeAmong(order: readonly number[], frame: number, word: string, end = false): string {
  const { length } = order;
  const at = order.indexOf(frame);
  const all = word ? `the ${length} ${word}` : `${length}`;
  if (length === 0) return '';
  if (length === 1) return `${at < 0 ? 'not the' : 'the only'} one ${word}`.trim();
  if (at < 0) return `not among ${all}`;
  return `${end ? 'the last' : at + 1} of ${all}`;
}

const forward: PresentAction = { kind: 'step', direction: 1 };
const back: PresentAction = { kind: 'step', direction: -1 };

/** The way each arrow key goes: forward or back. */
const ARROWS: Readonly<Record<string, 1 | -1>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Keys that step, go to an end or leave, whatever was typed. */
function move(key: string, shift: boolean): PresentAction | null {
  // With Shift an arrow goes by a whole slide.
  if (Object.hasOwn(ARROWS, key)) return { kind: shift ? 'slide' : 'step', direction: ARROWS[key] };
  switch (key) {
    case 'PageDown': return forward;
    case 'PageUp': return back;
    case ' ': return shift ? back : forward;
    case 'Home': return { kind: 'first' };
    case 'End': return { kind: 'last' };
    case 'Escape': return { kind: 'leave' };
    default: return null;
  }
}

/** Keys that are commands only while no label is being typed. */
function command(key: string): PresentAction | null {
  switch (key.toLowerCase()) {
    case 'enter': case 'n': return forward;
    case 'backspace': case 'p': return back;
    case 'b': case '.': return { kind: 'blank', blank: 'black' };
    case 'w': case ',': return { kind: 'blank', blank: 'white' };
    case 'f': return { kind: 'leave' };
    default: return null;
  }
}

/**
 * The action of a key (`KeyboardEvent.key`) in the presentation and the lightbox, as in
 * presentation programs;
 * null for a key that means nothing there, such as Shift alone or F5.
 */
export function presentKey(key: string, shift: boolean, state: PresentState): PresentAction | null {
  // Counts code points on purpose: one typed character, whatever it takes to encode it.
  // oxlint-disable-next-line typescript/no-misused-spread
  const character = [...key].length === 1;
  const moved = move(key, shift);
  if (state.blank !== null) {
    const action = moved ?? command(key);
    if (action?.kind === 'leave') return action;
    return action || character ? { kind: 'resume' } : null;
  }
  if (moved) return moved;
  if (state.typed !== '') {
    if (key === 'Enter') return { kind: 'goto', label: state.typed };
    if (key === 'Backspace') return { kind: 'type', text: state.typed.slice(0, -1) };
    return character ? { kind: 'type', text: state.typed + key } : null;
  }
  const action = command(key);
  if (action) return action;
  const starts = character && (/\d/.test(key) || state.labels.some((label) => label.startsWith(key)));
  return starts ? { kind: 'type', text: key } : null;
}

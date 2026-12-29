// The status line.
import { $, byTest, element } from './dom.js';

const NOTE_MS = 8000;
const status = byTest('status');

let noteTimer = 0;
/** What had the focus before the line got it: a line closed gives it back. */
let from = null;
status.addEventListener('focusin', (event) => { if (!status.contains(event.relatedTarget)) from = event.relatedTarget; });

const CROSS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/** What the line says when it has nothing else to say, and what Ctrl+Z takes back when it offers nothing: set by the list, for what was removed. */
export const resting = { say: () => {}, undo: () => {} };

/**
 * Writes the one status line, which shows it for a while, or as long as the pointer or the
 * focus is on it. With `undo` it offers to take back what it says (a function, or a button of
 * another name: `{ label, testId, run }`). Such a line does not go by itself: it stays until the
 * collection changes again, or, with `stays` false, until the next thing is done, and it has a
 * cross. So has a line with `closed`, which is called when the reader closes it, after the focus
 * went back to where it was before. Over an overview the viewer says it, in its own note, so that
 * there is one note in one place; a line with `undo` is about the list and waits for the list.
 */
export function say(text, undo, stays = Boolean(undo), closed = null) {
  clearTimeout(noteTimer);
  status.replaceChildren();
  status.classList.remove('unseen');
  status.dataset.stays = String(stays);
  if (!text) return resting.say();
  if (!undo) $('main sectile-viewer:not([hidden])')?.notify(text);
  status.append(element('span', {}, text));
  const action = typeof undo === 'function' ? { label: 'Undo', testId: 'undo', run: undo } : undo;
  if (action) {
    // The one place that names the key of the list: see the listener below.
    const button = element('button', { type: 'button', 'data-testid': action.testId, ...(action.testId === 'undo' ? { title: 'Undo (Ctrl+Z)' } : {}) }, action.label);
    button.addEventListener('click', action.run);
    status.append(button);
  }
  if (action || closed) {
    const cross = element('button', { type: 'button', class: 'close', 'data-testid': 'status-close', 'aria-label': 'Close this message', title: 'Close' });
    cross.innerHTML = CROSS;
    cross.addEventListener('click', () => {
      from?.focus();
      closed?.();
      say('');
    });
    status.append(cross);
    return;
  }
  const fade = () => {
    if (status.matches(':hover, :focus-within')) noteTimer = setTimeout(fade, NOTE_MS);
    else say('');
  };
  noteTimer = setTimeout(fade, NOTE_MS);
}

/** The focus on the line itself: it is read, and the next Tab is on what it offers. */
export function toNote() {
  status.tabIndex = -1;
  status.focus({ preventScroll: true });
}

// Escape closes a message that has a cross.
status.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') status.querySelector('.close')?.click();
});
// Ctrl+Z, or Cmd+Z, presses the "Undo" that is shown, and takes back the last removal where none is. Not
// in a text field, which takes back what was typed, and not over a PDF, where the line waits and the viewer has its own.
document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
  if (getComputedStyle(status).display === 'none' || $('dialog[open]') || event.composedPath()[0].matches?.('input, textarea, [contenteditable]')) return;
  event.preventDefault();
  (status.querySelector('[data-testid="undo"]') ?? { click: resting.undo }).click();
});

/** Ends a note that offers to take something back: the work was changed elsewhere since, and that would be lost with it. */
export function unoffer() {
  if (status.querySelector('[data-testid="undo"], [data-testid="redo"]')) say('');
}

/** Ends a note that only says something; one that offers to take something back stays. */
export function hush() {
  if (!status.querySelector('button') || status.dataset.stays === 'false') say('');
}

/** Says what the screen shows anyway: announced to a screen reader, and no note is seen. */
export function announce(text) {
  say(text);
  status.classList.add('unseen');
}

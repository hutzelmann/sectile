// The status line.
import { $, byTest, element } from './dom.js';

const NOTE_MS = 8000;
const status = byTest('status');

let noteTimer = 0;
/** What had the focus before the line got it: a line closed gives it back. */
let from = null;
status.addEventListener('focusin', (event) => { if (!status.contains(event.relatedTarget)) from = event.relatedTarget; });

const CROSS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/**
 * Writes the one status line, which shows it for a while, or as long as the pointer or the
 * focus is on it. With `undo` it offers to take back what it says (a function, or a button of
 * another name: `{ label, testId, run }`). Such a line does not go by itself: it stays until the
 * collection changes again, or, with `stays` false, until the next thing is done, and it has a
 * cross. So has a line with `closed`, which is called when the reader closes it; without it the
 * focus goes back to where it was.
 */
export function say(text, undo, stays = Boolean(undo), closed = null) {
  clearTimeout(noteTimer);
  status.replaceChildren();
  status.dataset.stays = String(stays);
  if (!text) return;
  status.append(element('span', {}, text));
  const action = typeof undo === 'function' ? { label: 'Undo', testId: 'undo', run: undo } : undo;
  if (action) {
    const button = element('button', { type: 'button', 'data-testid': action.testId }, action.label);
    button.addEventListener('click', action.run);
    status.append(button);
  }
  if (action || closed) {
    const cross = element('button', { type: 'button', class: 'close', 'data-testid': 'status-close', 'aria-label': 'Close this message', title: 'Close' });
    cross.innerHTML = CROSS;
    cross.addEventListener('click', () => {
      say('');
      if (closed) closed();
      else from?.focus();
    });
    status.append(cross);
    return;
  }
  const fade = () => {
    if (status.matches(':hover, :focus-within')) noteTimer = setTimeout(fade, NOTE_MS);
    else status.replaceChildren();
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
// Ctrl+Z, or Cmd+Z, presses the "Undo" that is shown. Not in a text field, which takes back what
// was typed, and not over a PDF, where the line waits and the viewer has its own.
document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
  const undo = status.querySelector('[data-testid="undo"]');
  if (!undo?.offsetParent || $('dialog[open]') || event.composedPath()[0].matches?.('input, textarea, [contenteditable]')) return;
  event.preventDefault();
  undo.click();
});

/** Ends a note that offers to take something back: the work was changed elsewhere since, and that would be lost with it. */
export function unoffer() {
  if (status.querySelector('[data-testid="undo"], [data-testid="redo"]')) say('');
}

/** Ends a note that only says something; one that offers to take something back stays. */
export function hush() {
  if (!status.querySelector('button') || status.dataset.stays === 'false') say('');
}

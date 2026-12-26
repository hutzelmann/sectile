// The status line.
import { byTest, element } from './dom.js';

const NOTE_MS = 8000;
/** A note that offers to take something back stays longer. */
const UNDO_MS = 30000;
const status = byTest('status');

let noteTimer = 0;

const CROSS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/**
 * Writes the one status line, which shows it for a while, or as long as the pointer or the
 * focus is on it. With `undo` it offers to take back what it says (a function, or a button of
 * another name: `{ label, testId, run }`), and stays longer, or until the collection changes
 * again; with `stays` false the next thing done ends it as any note. With `closed` it does not
 * go by itself: it has a cross, and `closed` is called when the reader closes it.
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
  if (closed) {
    const cross = element('button', { type: 'button', class: 'close', 'data-testid': 'status-close', 'aria-label': 'Close this message', title: 'Close' });
    cross.innerHTML = CROSS;
    cross.addEventListener('click', () => { say(''); closed(); });
    status.append(cross);
    return;
  }
  const fade = () => {
    if (status.matches(':hover, :focus-within')) noteTimer = setTimeout(fade, NOTE_MS);
    else status.replaceChildren();
  };
  // Undo needs time to be reached, on a phone with the thumb.
  noteTimer = setTimeout(fade, action ? UNDO_MS : NOTE_MS);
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

/** Ends a note that offers to take something back: the work was changed elsewhere since, and that would be lost with it. */
export function unoffer() {
  if (status.querySelector('[data-testid="undo"], [data-testid="redo"]')) say('');
}

/** Ends a note that only says something; one that offers to take something back stays. */
export function hush() {
  if (!status.querySelector('button') || status.dataset.stays === 'false') say('');
}

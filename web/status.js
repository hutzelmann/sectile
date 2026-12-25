// The status line.
import { byTest, element } from './dom.js';

const NOTE_MS = 8000;
/** A note that offers to take something back stays longer. */
const UNDO_MS = 30000;
const status = byTest('status');

let noteTimer = 0;

/**
 * Writes the one status line, which shows it for a while, or as long as the pointer or the
 * focus is on it. With `undo` it offers to take back what it says, and stays longer, or until
 * the collection changes again; with `stays` false the next thing done ends it as any note.
 */
export function say(text, undo, stays = Boolean(undo)) {
  clearTimeout(noteTimer);
  status.replaceChildren();
  status.dataset.stays = String(stays);
  if (!text) return;
  status.append(element('span', {}, text));
  if (undo) {
    const button = element('button', { type: 'button', 'data-testid': 'undo' }, 'Undo');
    button.addEventListener('click', undo);
    status.append(button);
  }
  const fade = () => {
    if (status.matches(':hover, :focus-within')) noteTimer = setTimeout(fade, NOTE_MS);
    else status.replaceChildren();
  };
  // Undo needs time to be reached, on a phone with the thumb.
  noteTimer = setTimeout(fade, undo ? UNDO_MS : NOTE_MS);
}

/** Ends a note that only says something; one that offers to take something back stays. */
export function hush() {
  if (!status.querySelector('button') || status.dataset.stays === 'false') say('');
}

// The status line.
import { byTest, element } from './dom.js';

const NOTE_MS = 8000;
const status = byTest('status');

let noteTimer = 0;

/**
 * Writes the one status line, which shows it for a while, or as long as the pointer or the
 * focus is on it. With `undo` it offers to take back what it says, and stays until the
 * collection changes again.
 */
export function say(text, undo) {
  clearTimeout(noteTimer);
  status.replaceChildren();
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
  if (!undo) noteTimer = setTimeout(fade, NOTE_MS);
}

/** Ends a note that only says something; one that offers to take something back stays. */
export function hush() {
  if (!status.querySelector('button')) say('');
}

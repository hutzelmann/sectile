// What the pages are compared with: the words for it, the menu to choose it and the button
// that marks a state as seen.
import { CARET, menuButton } from './menu.js';
import { clock } from './util.js';

/**
 * What the reader has chosen, kept in the tab: 'last' (the build before the one shown), 'seen'
 * (the state marked as seen; the server's pin), 'start', 'base', or 'build:<id>'.
 */
export function choiceFor(file, fallback) {
  const stored = `sectile-watch-since:${file}`;
  let mode;
  try {
    mode = sessionStorage.getItem(stored) ?? fallback();
  } catch {
    mode = fallback();
  }
  return {
    get mode() {
      return mode;
    },
    set mode(next) {
      mode = next;
    },
    remember() {
      try {
        sessionStorage.setItem(stored, mode);
      } catch {
        // A tab without storage starts from the default.
      }
    },
  };
}

/** The state compared with, or null when there is none (yet). */
export function targetOf(state, mode) {
  if (mode === 'last') return state.previous;
  if (mode === 'seen') return state.pinned;
  if (mode === 'start') return state.start;
  return state.builds.find((build) => `build:${build.id}` === mode) ?? null;
}

/** The words that complete "Changes …". */
export function phraseOf(state, which) {
  if (which === 'last') return 'in the last build';
  if (which === 'seen') return 'since you marked as seen';
  if (which === 'start') return 'since the start of the session';
  if (which === 'base') return 'against the base folder';
  return `since the build of ${clock(state.builds.find((build) => `build:${build.id}` === which)?.time ?? 0)}`;
}

/** The items of the menu of choices, as they are when it opens. */
function fillChoices(add, { state, mode, choose, forget }) {
  const at = (snapshot) => (snapshot ? clock(snapshot.time) : '');
  const radio = (value, detail, more = {}) => add.item({
    role: 'menuitemradio', text: phraseOf(state, value), detail, value, checked: mode === value,
    onChoose: () => choose(value), ...more,
  });
  if (state.baseFolder) radio('base', '');
  // The last build's own time: its changes are what this choice shows.
  radio('last', state.previous ? at(state.head) : '', state.previous ? {} : { hint: 'none yet' });
  radio('seen', at(state.pinned), state.pinned ? {} : { disabled: true, hint: 'press "Mark as seen" first' });
  radio('start', at(state.start));
  // Older builds that are still kept and have no name of their own, newest first.
  const named = new Set([state.head.id, state.start.id, state.previous?.id, state.pinned?.id]);
  const older = [...state.builds].reverse().filter((build) => !named.has(build.id));
  if (older.length) add.heading('Earlier builds');
  for (const build of older) radio(`build:${build.id}`, '');
  add.separator();
  add.item({
    text: 'Forget earlier builds', hint: 'What you see becomes the start', value: 'forget',
    onChoose: () => void forget(),
  });
}

/**
 * "Changes in the last build", with its menu, at the start of the changes bar, and the button
 * "Mark as seen" at its end. `current` gives the state and the choice as they are.
 */
export function sinceControls(current) {
  const sentence = document.createElement('span');
  sentence.slot = 'changes-start';
  sentence.className = 'sw-since';
  const word = document.createElement('span');
  word.textContent = 'Changes';
  const since = menuButton({
    testid: 'since', label: 'What the pages are compared with',
    fill: (add) => fillChoices(add, current()),
  });
  since.button.title = 'What the pages are compared with';
  const note = document.createElement('span');
  note.className = 'sw-note';
  note.dataset.testid = 'since-note';
  sentence.append(word, since.wrap, note);

  const seen = document.createElement('button');
  seen.slot = 'changes-actions';
  seen.dataset.testid = 'mark-seen';
  seen.textContent = '\u2713 Mark as seen';
  seen.title = 'Compare later builds with what you see now, until you mark again';

  /** Shows the choice as it stands. */
  const show = () => {
    const { state, mode } = current();
    since.button.dataset.mode = mode;
    const words = document.createElement('span');
    words.className = 'text';
    words.textContent = phraseOf(state, mode);
    since.button.replaceChildren(words);
    since.button.insertAdjacentHTML('beforeend', CARET);
    note.textContent = mode === 'last' && !state.previous ? 'none yet: they show after your next build'
      : mode === 'seen' && !state.pinned ? 'nothing marked as seen yet' : '';
    note.hidden = note.textContent === '';
    seen.disabled = mode === 'seen' && state.pinned?.id === state.head.id;
  };
  return { sentence, seen, menu: since.menu, show };
}

/** In place of the menu when the server has no difftych: why no page is flagged, and the way to it. */
export function noComparison(reason) {
  const sentence = document.createElement('span');
  sentence.slot = 'changes-start';
  sentence.className = 'sw-since';
  sentence.dataset.testid = 'not-compared';
  const words = document.createElement('span');
  words.textContent = `Changed pages are not flagged: ${reason}.`;
  const link = document.createElement('a');
  link.href = 'https://github.com/hutzelmann/sectile/blob/main/docs/watch.md#changed-pages-need-difftych';
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = 'How to get it';
  sentence.append(words, link);
  return sentence;
}

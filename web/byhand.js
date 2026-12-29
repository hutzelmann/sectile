// What the reader changes by hand: sections edited in the viewer, and what a PDF is called in
// the list. Both are kept as sections are, and count as work that only a saved file keeps.
import { editing } from './edit.js';
import { parseSections } from './sectile.js';
import { sectionsFor, stemOf, tagsFor } from './collection.js';
import { $, element } from './dom.js';
import { entryById, state, touch } from './state.js';
import { say, unoffer } from './status.js';

/** The block kept for a PDF, with what a change by hand says of it now. */
function blockAfter({ name, title, outline, text }) {
  const old = state.sections.get(stemOf(name));
  const [said] = parseSections(text).files;
  // What it is and where it belongs stay; a title is said only where it was set.
  // Its tags are those said, also where none are left.
  return { ...old, ...said, file: old?.file ?? name, title: title ?? old?.title ?? null, lines: outline ? said.lines : [], tags: said.tags };
}

/** The viewer has the sections the page keeps for its PDF: they are not given a second time. */
function given(viewer) {
  const entry = entryById(Number(viewer.dataset.entry));
  const pages = viewer.model?.numPages ?? entry?.pages;
  if (!entry || !pages) return;
  const pdf = { name: entry.name, pages, alone: state.entries.length === 1 };
  viewer.dataset.sections = JSON.stringify(sectionsFor(state.sections, pdf));
  viewer.dataset.tags = JSON.stringify(tagsFor(state.sections, pdf));
}

/**
 * Installs editing on a viewer of the page. Every change there is kept for its PDF and counts
 * as work; a change taken back there is taken back here, down to nothing to save.
 */
export function editIn(viewer) {
  // Ending editing says once where the changes are kept, while they are not.
  const edit = viewer.use(editing({ afterDone: () => (state.work === state.saved ? null : 'Not saved yet. “Save” in the list of your PDFs keeps your changes as a file.') }));
  const before = [];
  viewer.addEventListener('sectionsedit', ({ detail }) => {
    // One step may tell of several PDFs, each with the same count of what can be taken back:
    // the state before a step is kept once, and a step taken back brings that state back.
    if (detail.undoable > before.length) before.push({ sections: state.sections, work: state.work });
    let was = null;
    while (before.length > detail.undoable) was = before.pop();
    if (was) Object.assign(state, was);
    else if (detail.change !== 'undo') {
      state.sections = new Map(state.sections).set(stemOf(detail.name), blockAfter(detail));
      touch();
    }
    given(viewer);
    // "Undo" of the list would bring back the list as it was before this change.
    unoffer();
    // "Save" and the question on leaving follow.
    document.dispatchEvent(new CustomEvent('sectile-work'));
  });
  // An answer came or sections went. While editing that is one more step, which the list of
  // sections kept takes back itself (sections.js); else nothing before it can be counted back.
  viewer.addEventListener('sectionsanswer', ({ detail }) => {
    if (!detail.undone && edit.active) before.push(null);
    else if (detail.undone && before.at(-1) === null) before.pop();
    else before.length = 0;
  });
  return edit;
}

/**
 * Lets the reader type what a PDF is called, in the place of the name on its card: Enter keeps,
 * Escape leaves. `redraw` draws the list anew.
 */
export function renameCard(entry, redraw) {
  const item = $(`#shelves li[data-id="${entry.id}"]`);
  if (!item || item.querySelector('.card-rename')) return;
  const stem = stemOf(entry.name);
  const shown = item.querySelector('.label')?.textContent ?? entry.name;
  const input = element('input', { type: 'text', value: shown, maxlength: '120', 'aria-label': `Name of ${entry.name}`, 'data-testid': 'card-name' });
  const form = element('form', { class: 'rename-form card-rename' }, input, element('button', { type: 'submit', 'data-testid': 'card-name-save' }, 'Rename'));
  const end = () => {
    redraw();
    $(`#shelves li[data-id="${entry.id}"] .card-tool`)?.focus();
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = input.value.replace(/\s+/g, ' ').trim();
    if (title === '' || title === shown) return end();
    const back = { sections: state.sections, work: state.work };
    state.sections = new Map(state.sections).set(stem, { file: entry.name, pages: entry.pages, lines: [], ...state.sections.get(stem), title });
    touch();
    end();
    say(`${entry.name} is called “${title}”.`, () => {
      Object.assign(state, back);
      say('');
      end();
    }, false);
  });
  form.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    end();
  });
  item.append(form);
  input.select();
}

// The list: one card per PDF, by shelf, and the files that were not added.
import { formatSize } from './sectile.js';
import { cardName, problemText } from './collection.js';
import { $, element } from './dom.js';
import { shelves, state } from './state.js';

/** The date a file was last changed, where the names alone do not tell two PDFs apart. */
function dateOf(entry) {
  const name = entry.file.name.toLowerCase();
  const clashes = entry.name !== entry.file.name ||
    state.entries.some((other) => other !== entry && other.file.name.toLowerCase() === name);
  return clashes ? new Date(entry.modified).toLocaleDateString() : null;
}

function fillCard(button, entry, label) {
  const size = formatSize(entry.size);
  const pages = entry.pages === null ? '' : `${entry.pages} ${entry.pages === 1 ? 'page' : 'pages'} · `;
  const cover = element('span', { class: 'cover' });
  if (entry.cover) cover.append(entry.cover);
  const date = dateOf(entry);
  const changed = date === null ? '' : ` · ${date}`;
  button.setAttribute('aria-label', cardName(label, entry.pages, size) + (date === null ? '' : `, ${date}`));
  button.replaceChildren(cover,
    element('span', { class: 'label' }, label),
    element('span', { class: 'meta' }, `${pages}${size}${changed}`));
}

/** A PDF that cannot be read: it says why, and is not a button. */
function problemCard(entry) {
  return element('div', { class: 'card problem', 'data-testid': 'card-problem', 'data-name': entry.name },
    element('span', { class: 'cover', 'aria-hidden': 'true' }, '!'),
    element('p', {}, element('strong', {}, entry.name), ` ${problemText(entry.problem)}`));
}

function cardOf(entry, label) {
  const item = element('li', { 'data-id': String(entry.id) });
  if (entry.problem) item.append(problemCard(entry));
  else {
    const button = element('button', { type: 'button', class: 'card', 'data-testid': 'card', 'data-name': entry.name });
    fillCard(button, entry, label);
    item.append(button);
  }
  item.append(element('button', {
    type: 'button', class: 'remove', 'data-testid': 'remove', 'aria-label': `Remove ${entry.name}`,
  }, 'Remove'));
  return item;
}

/** Draws one card anew, in place. */
export function updateCard(entry) {
  const item = $(`#shelves li[data-id="${entry.id}"]`);
  if (!item) return;
  const label = shelves().flatMap((shelf) => shelf.entries).find((other) => other.entry === entry).label;
  const card = item.querySelector('.card');
  // The same button is filled anew, so that the focus stays on it.
  if (!entry.problem) return fillCard(card, entry, label);
  const focused = card === document.activeElement;
  card.replaceWith(problemCard(entry));
  if (focused) item.querySelector('.remove').focus();
}

export function drawShelves() {
  const all = shelves();
  $('#shelves').replaceChildren(...all.map((shelf) => {
    const section = element('section', { 'data-testid': 'shelf' });
    if (all.length > 1 || shelf.key !== null) section.append(element('h2', {}, shelf.name));
    section.append(element('ul', { class: 'cards' }, ...shelf.entries.map(({ entry, label }) => cardOf(entry, label))));
    return section;
  }));
}

const REFUSALS = { 'not-pdf': 'not a PDF', duplicate: 'already open' };

export function drawRefused() {
  const section = $('#refused');
  section.hidden = state.refused.length === 0;
  section.querySelector('ul').replaceChildren(
    ...state.refused.map(({ name, reason }) => element('li', {}, `${name} (${REFUSALS[reason]})`)));
}

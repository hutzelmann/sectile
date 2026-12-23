// Which view the page shows: nothing yet, the list, or one PDF in the viewer.
import { workerSrc } from './covers.js';
import { $ } from './dom.js';
import { drawRefused, drawShelves } from './list.js';
import { applySections } from './sections.js';
import { canOpen, entryById, state, urlOf } from './state.js';
import { allButton, closeViewer, deckAdd, fillSelect, select } from './viewer.js';

/** Draws the view the state names. */
export function render() {
  // The title stays as index.html has it: a browser keeps titles in its history, so none may name a PDF.
  const { view } = state;
  $('#empty').hidden = view !== 'empty';
  $('#deck-title').hidden = view !== 'deck';
  $('#list').hidden = view !== 'list';
  $('#list-actions').hidden = view !== 'list';
  $('header').hidden = view === 'deck';
  $('footer').hidden = view === 'deck';
  document.body.classList.toggle('deck', view === 'deck');
  if (view === 'deck') {
    fillSelect();
    $('#shelves').replaceChildren();
    $('#deck-title').textContent = entryById(state.open).name;
  } else if (view === 'list') {
    drawRefused();
    drawShelves();
  } else {
    $('#shelves').replaceChildren();
  }
}

export function showList(focusId) {
  closeViewer();
  state.view = 'list';
  render();
  $(`#shelves li[data-id="${focusId}"] button`)?.focus();
}

export function openEntry(id, push) {
  const entry = entryById(id);
  if (!canOpen(entry)) return;
  closeViewer();
  const viewer = document.createElement('sectile-viewer');
  viewer.dataset.entry = String(id);
  viewer.workerSrc = workerSrc;
  viewer.fileName = entry.name;
  // The visitor has the file.
  viewer.noDownload = true;
  // No cacheKey: nothing of the PDF is kept in the browser.
  if (entry.place) viewer.place = entry.place;
  viewer.append(allButton, select, deckAdd);
  viewer.addEventListener('loaded', () => {
    viewer.focus({ preventScroll: true });
    applySections(viewer);
  });
  state.open = id;
  state.view = 'deck';
  viewer.src = urlOf(entry);
  // With the page count known, the sections are there from the first look.
  applySections(viewer);
  render();
  $('main').append(viewer);
  // The state holds a number, never a name.
  if (push) history.pushState({ deck: id }, '');
  else if (history.state?.deck !== undefined) history.replaceState({ deck: id }, '');
}

/** To the list, through the browser's history where the PDF was opened from it. */
export function toList() {
  if (history.state?.deck !== undefined) history.back();
  else showList(state.open);
}

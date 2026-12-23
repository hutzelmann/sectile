// Which view the page shows: nothing yet, the list, or one PDF in the viewer.
import { workerSrc } from './covers.js';
import { $ } from './dom.js';
import { drawRefused, drawShelves } from './list.js';
import { applySections, sectionsOfPart } from './sections.js';
import { blocks, canOpen, entryById, lectureByKey, state, urlOf } from './state.js';
import { allButton, closeViewer, deckAdd, fillSelect, places, select } from './viewer.js';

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
    $('#deck-title').textContent = entryById(state.open)?.name ?? lectureByKey(state.open.slice('lecture:'.length))?.name ?? '';
  } else if (view === 'list') {
    drawRefused();
    drawShelves((key) => openLecture(key, true));
  } else {
    $('#shelves').replaceChildren();
  }
}

export function showList(focusId) {
  closeViewer();
  state.view = 'list';
  render();
  focusCard(focusId);
}

/** The card of an entry, or the button that opens a lecture. */
function focusCard(id) {
  if (typeof id !== 'string') return $(`#shelves li[data-id="${id}"] button`)?.focus();
  const at = blocks().findIndex((block) => `lecture:${block.key}` === id);
  $(`#shelves [data-block="${at}"] [data-testid="lecture-open"]`)?.focus();
}

/** A viewer of the page: nothing of its PDFs is kept in the browser, and the visitor has the files. */
function newViewer(place) {
  const viewer = document.createElement('sectile-viewer');
  viewer.workerSrc = workerSrc;
  viewer.noDownload = true;
  if (place) viewer.place = place;
  viewer.append(allButton, select, deckAdd);
  return viewer;
}

/** Shows the viewer, a step in the history when `push`; the state there holds numbers and keys of the page only. */
function showViewer(viewer, push, step) {
  state.view = 'deck';
  render();
  $('main').append(viewer);
  if (push) history.pushState(step, '');
  else if (history.state?.deck !== undefined || history.state?.lecture !== undefined) history.replaceState(step, '');
}

export function openLecture(key, push) {
  const lecture = lectureByKey(key);
  if (!lecture) return;
  closeViewer();
  const viewer = newViewer(places.get(key));
  viewer.dataset.lecture = key;
  viewer.deckTitle = lecture.name;
  const titles = new Map(lecture.lecture.sources.map((source) => [source.name, source]));
  const why = [];
  viewer.sources = lecture.entries.filter(({ entry }) => canOpen(entry)).map(({ entry }) => {
    const { key: own, title } = titles.get(entry.name);
    const found = sectionsOfPart(entry);
    if (found?.why) why.push(`${entry.name}: ${found.why}`);
    return { url: urlOf(entry), name: entry.name, key: own, title, outline: found?.items ?? null };
  });
  viewer.addEventListener('loaded', () => {
    viewer.focus({ preventScroll: true });
    if (why.length > 0) viewer.notify(why.join(' '));
  });
  state.open = `lecture:${key}`;
  showViewer(viewer, push, { lecture: key });
}

export function openEntry(id, push) {
  const entry = entryById(id);
  if (!canOpen(entry)) return;
  closeViewer();
  const viewer = newViewer(entry.place);
  viewer.dataset.entry = String(id);
  viewer.fileName = entry.name;
  viewer.addEventListener('loaded', () => {
    viewer.focus({ preventScroll: true });
    applySections(viewer);
  });
  state.open = id;
  viewer.src = urlOf(entry);
  // With the page count known, the sections are there from the first look.
  applySections(viewer);
  // The state holds a number, never a name.
  showViewer(viewer, push, { deck: id });
}

/** To the list, through the browser's history where the PDF was opened from it. */
export function toList() {
  if (history.state?.deck !== undefined || history.state?.lecture !== undefined) history.back();
  else showList(state.open);
}

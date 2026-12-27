// Which view the page shows: nothing yet, the list, or one PDF in the viewer.
import { stowAsk } from './ask.js';
import { workerSrc } from './covers.js';
import { editIn } from './byhand.js';
import { $ } from './dom.js';
import { freeGone, keepable, keptFor, keptOverview, wake, withoutRemoved } from './kept.js';
import { drawRefused, drawShelves } from './list.js';
import { drawSave } from './save.js';
import { answerInViewer, applySections, sectionsOfPart, tagsOfPart } from './sections.js';
import { placeAmong } from './collection.js';
import { blocks, canOpen, entryById, keepHooks, lectureByKey, state, urlOf } from './state.js';
import { hush } from './status.js';
import { drawTab } from './tab.js';
import { allButton, closeViewer, deckAdd, fillWhere, placeOf, where } from './viewer.js';

/** Where the viewer's dialog and notes send the reader to keep what was added. */
const SAVES = '“Save” in the list of your PDFs keeps them as a file.';

/** Draws the view the state names. */
export function render() {
  // The title of the tab says what is open (tab.js): a browser keeps titles in its history, so the
  // names stay there. The address and the state of the history still name nothing.
  const { view } = state;
  freeGone();
  $('#empty').hidden = view !== 'empty';
  $('#deck-title').hidden = view !== 'deck';
  $('#list').hidden = view !== 'list';
  $('header').hidden = view === 'deck';
  $('footer').hidden = view === 'deck';
  document.body.classList.toggle('deck', view === 'deck');
  if (view === 'deck') {
    stowAsk();
    // What was said about the list is not said over the pages.
    hush();
    $('#shelves').replaceChildren();
    $('#deck-title').textContent = entryById(state.open)?.name ?? lectureByKey(state.open.slice('lecture:'.length))?.name ?? '';
  } else if (view === 'list') {
    drawRefused();
    drawShelves((key) => openLecture(key, true));
  } else {
    $('#shelves').replaceChildren();
  }
  // The question on leaving follows what is not saved, in every view.
  drawSave();
  // Of a PDF the title is written once its step is in the history: the step left keeps its own.
  if (view !== 'deck') drawTab();
  keepHooks.changed();
}

// Work was changed while a PDF is shown: "Save" and the question on leaving follow.
document.addEventListener('sectile-work', () => drawSave());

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

/**
 * A lecture is named after its files, so the history gets a number for it: no file name is in
 * the history.
 */
const lectureKeys = [];
function lectureNumber(key) {
  const at = lectureKeys.indexOf(key);
  return at >= 0 ? at : lectureKeys.push(key) - 1;
}

/** The step of the history that the view shown now is. */
const shownStep = () => (typeof state.open === 'number'
  ? { deck: state.open } : { lecture: lectureNumber(state.open.slice('lecture:'.length)) });

/**
 * The large view is a step in the history of this page, so that Back closes it and leaves the
 * reader where they were. The viewer itself never touches the history.
 */
function largeView(open) {
  if (open) history.pushState({ ...shownStep(), large: true }, '');
  // Closed by its button or a key: the step goes.
  else if (history.state?.large) history.back();
}

window.addEventListener('popstate', (event) => {
  const step = event.state;
  // Forward to a large view that is closed: there is nothing to show again.
  if (step?.large) {
    if (!viewerShown()?.dataset.large) history.back();
    return;
  }
  const same = step && viewerShown() && state.view === 'deck' && JSON.stringify(step) === JSON.stringify(shownStep());
  if (same) {
    viewerShown().close();
    return;
  }
  const lecture = lectureKeys[step?.lecture];
  if (lecture !== undefined && lectureByKey(lecture)) openLecture(lecture, false);
  else if (canOpen(entryById(step?.deck))) openEntry(step.deck, false);
  else if (state.entries.length > 0) showList(state.open);
});

const viewerShown = () => $('main sectile-viewer:not([hidden])');

/** The viewer takes the focus once its PDF is read, unless the reader is in the list of what there is by then. */
function focusViewer(viewer) {
  if (!where.contains(document.activeElement)) viewer.focus({ preventScroll: true });
}

/** A viewer of the page: nothing of its PDFs is kept in the browser, and the visitor has the files. */
function newViewer(place) {
  const viewer = document.createElement('sectile-viewer');
  viewer.workerSrc = workerSrc;
  viewer.noDownload = true;
  // The one "Save" of the list keeps what is added here.
  viewer.hostSaves = SAVES;
  // "Edit" in the toolbar leads to sections that were added: the viewer keeps its quiet "Sections" button back.
  viewer.hostSections = true;
  if (place) viewer.place = place;
  viewer.addEventListener('largeview', (event) => {
    viewer.dataset.large = event.detail.open ? 'open' : '';
    largeView(event.detail.open);
  });
  viewer.addEventListener('sectionsanswer', (event) => {
    answerInViewer(viewer, event.detail);
    // An answer may call the PDFs and their group otherwise: the overview shown says so at once, not only when it is opened again.
    setTimeout(() => renamed(viewer));
  });
  // The tab is called by the page shown enlarged or presented, and by the overview again once it is closed.
  viewer.addEventListener('pagechange', (event) => drawTab(event.detail));
  viewer.addEventListener('loaded', () => drawTab(viewer.current));
  viewer.append(allButton, where, deckAdd);
  keepable(viewer, editIn(viewer));
  return viewer;
}

/** Shows the viewer, a step in the history when `push`; the state there holds numbers and keys of the page only. */
function showViewer(viewer, push, step) {
  state.view = 'deck';
  render();
  // A viewer that was kept is in the page: it is shown as it was left, and has the focus again.
  if (viewer.isConnected) {
    wake(viewer, allButton, where, deckAdd);
    focusViewer(viewer);
  } else $('main').append(viewer);
  fillWhere();
  if (push) history.pushState(step, '');
  else if (history.state?.deck !== undefined || history.state?.lecture !== undefined) history.replaceState(step, '');
  drawTab();
  keepHooks.changed();
}

/** The overview shown takes what its PDFs and their group are called now, where they are still one group in the same order. */
function renamed(viewer) {
  if (state.view !== 'deck' || viewer.hidden || !viewer.dataset.lecture || !Array.isArray(viewer.sources)) return;
  const names = viewer.sources.map((source) => source.name).join('\n');
  const now = blocks().find((block) => block.kind === 'lecture' && block.combined
    && block.entries.filter(({ entry }) => canOpen(entry)).map(({ entry }) => entry.name).join('\n') === names);
  if (!now) return;
  const titles = new Map(now.lecture.sources.map((source) => [source.name, source.title]));
  if (viewer.deckTitle === now.name && viewer.sources.every((source) => titles.get(source.name) === source.title)) return;
  openLecture(now.key, false);
}

export function openLecture(key, push) {
  const lecture = lectureByKey(key);
  if (!lecture) return;
  closeViewer();
  const titles = new Map(lecture.lecture.sources.map((source) => [source.name, source]));
  const why = [];
  const sources = lecture.entries.filter(({ entry }) => canOpen(entry)).map(({ entry }) => {
    const { key: own, title } = titles.get(entry.name);
    const found = sectionsOfPart(entry);
    if (found?.why) why.push(`${entry.name}: ${found.why}`);
    const tags = tagsOfPart(entry);
    return { url: urlOf(entry), name: entry.name, key: own, title, outline: found?.items ?? null, pageTags: tags.length > 0 ? tags : null };
  });
  // Kept, it holds the same PDFs in the same order: what they are called now it takes in place.
  let viewer = keptOverview(sources);
  if (!viewer) {
    // Where the reader was: the same page of the same PDF, also where the PDFs stand in another order since.
    viewer = newViewer(placeAmong(placeOf(key, sources.map((source) => source.name)), sources.map((source) => [source.name, source.key])));
    viewer.addEventListener('loaded', () => {
      focusViewer(viewer);
      if (viewer.dataset.why) viewer.notify(viewer.dataset.why);
    });
  }
  viewer.dataset.lecture = key;
  viewer.dataset.why = why.join(' ');
  viewer.deckTitle = lecture.name;
  viewer.sources = sources;
  state.open = `lecture:${key}`;
  showViewer(viewer, push, { lecture: lectureNumber(key) });
}

export function openEntry(id, push) {
  const entry = entryById(id);
  if (!canOpen(entry)) return;
  closeViewer();
  let viewer = keptFor(id);
  if (viewer) withoutRemoved(viewer, entry);
  else {
    viewer = newViewer(entry.place);
    viewer.dataset.entry = String(id);
    viewer.fileName = entry.name;
    viewer.addEventListener('loaded', () => {
      focusViewer(viewer);
      applySections(viewer);
    });
    viewer.src = urlOf(entry);
  }
  state.open = id;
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

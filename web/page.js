// The web page: shows the PDFs the visitor gives it, without sending them anywhere. It uses the
// viewer through its public interface only, and keeps nothing: what it knows of the PDFs is in
// memory and ends with the page.
import { LECTURE_KINDS, formatSize, probeCover, sectionsPrompt, shelve } from './sectile.js';
import {
  HASH_LIMIT, cardName, choiceTexts, intake, intakeNote, keepSections, looksLikePdf, looksLikeSections, problemText, sectionsFor,
  sectionsNote, stemOf,
} from './collection.js';

/** @typedef {{ id: number, file: File, name: string, size: number, modified: number,
 *   key: string | null, url: string | null, pages: number | null,
 *   cover: HTMLCanvasElement | null, probed: boolean, done: Promise<void>, settle: () => void,
 *   problem: null | 'password' | 'damaged' | 'unreadable', place: object | null }} Entry */
const state = { entries: [], open: null, view: 'empty', refused: [], removed: null, sections: new Map() };

const COVER_WIDTH = 200;
const NOTE_MS = 8000;

const $ = (selector) => document.querySelector(selector);
const byTest = (id) => $(`[data-testid="${id}"]`);
const element = (tag, attributes = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
};

const main = $('main');
const picker = byTest('picker');
const status = byTest('status');

const urlOf = (entry) => (entry.url ??= URL.createObjectURL(entry.file));

// ---------------------------------------------------------------- files in

/** SHA-256 of the file's bytes, to recognise the same file; null when it is not told. */
async function hashOf(file) {
  if (file.size > HASH_LIMIT || !window.crypto?.subtle) return null;
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function examine(file, fromFolder) {
  let pdf = true;
  let key = null;
  let sections = false;
  try {
    const head = new Uint8Array(await file.slice(0, 2048).arrayBuffer());
    pdf = looksLikePdf(head);
    if (pdf) key = await hashOf(file);
    else sections = looksLikeSections(head);
  } catch {
    // A file that cannot be read gets its card, which says so.
  }
  return { name: file.name, size: file.size, key, pdf, fromFolder, sections };
}

let lastId = 0;
function entryOf(file, name, key) {
  let settle;
  const done = new Promise((resolve) => { settle = resolve; });
  return {
    id: ++lastId, file, name, key, size: file.size, modified: file.lastModified,
    url: null, pages: null, cover: null, probed: false, done, settle, problem: null, place: null,
  };
}

/** One call after the other: each must know the files of the ones before it. */
let adding = Promise.resolve();

/** The only way in, for the picker, a drop and a paste. */
function addFiles(files, fromFolder) {
  return add(files.map((file) => ({ file, fromFolder })));
}

function add(given) {
  adding = adding.then(async () => {
    dropRemoved();
    const candidates = [];
    for (const { file, fromFolder } of given) candidates.push(await examine(file, fromFolder));
    const { accepted, refused, ignored, sections } = intake(state.entries, candidates);
    const entries = accepted.map(({ index, name }) => entryOf(given[index].file, name, candidates[index].key));
    state.entries.push(...entries);
    state.refused.push(...refused);
    const about = await takeSections(sections.map((candidate) => given[candidates.indexOf(candidate)].file));
    say([intakeNote(entries.length, refused, ignored), about].filter(Boolean).join(' '));
    void probeNext();
    await show(entries);
  }).catch((error) => console.error(error));
  return adding;
}

/** Where the page goes after files were added. */
async function show(added) {
  if (added.length === 0) {
    // Nothing taken, such as the same file again: only the list of files not added grows.
    if (state.view === 'list') drawRefused();
    return;
  }
  if (state.view === 'empty') {
    if (state.entries.length === 1) {
      await added[0].done;
      // A step in the history here too: Back leads to the list, not away from the page.
      if (canOpen(added[0])) return openEntry(added[0].id, true);
    }
    showList(added[0].id);
  } else if (state.view === 'list') {
    showList(added[0].id);
  } else {
    fillSelect();
  }
}

// ---------------------------------------------------------------- sections files

/** Keeps the blocks of the sections files given; returns what is said of them. */
async function takeSections(files) {
  const named = [];
  const problems = [];
  let added = false;
  for (const file of files) {
    const taken = keepSections(state.sections, await file.text().catch(() => ''));
    state.sections = taken.kept;
    named.push(...taken.named);
    if (taken.problem) problems.push(taken.problem);
    else added = true;
  }
  if (!added) return problems.join(' ');
  applySections();
  const present = state.entries.map((entry) => entry.name);
  return [...problems, sectionsNote(named, present) || 'Sections added.'].join(' ');
}

/** Gives the viewer the sections kept for its PDF, once their page count is known. */
function applySections(viewer = viewerElement()) {
  const entry = viewer && entryById(Number(viewer.dataset.entry));
  const pages = viewer?.model?.numPages ?? entry?.pages;
  if (!entry || !pages) return;
  const found = sectionsFor(state.sections, { name: entry.name, pages, alone: state.entries.length === 1 });
  // The same sections are given once: what the reader removed stays removed.
  const signature = JSON.stringify(found);
  if (found === null || viewer.dataset.sections === signature) return;
  viewer.dataset.sections = signature;
  if (found.items) viewer.outline = found.items;
  else viewer.notify(found.why);
}

/** The PDFs a prompt is asked for: those read so far that no sections file was added for. */
function unsectioned() {
  return shelves().flatMap((shelf) => shelf.entries).map(({ entry }) => entry)
    .filter((entry) => entry.pages !== null && !state.sections.has(stemOf(entry.name)));
}

/** Copies one prompt for all of them: their names and page counts, and no text of them. */
async function copyPrompt() {
  const pdfs = unsectioned().map(({ name, pages }) => ({ name, facts: { pages } }));
  if (pdfs.length === 0) return say('There is no PDF to ask sections for.');
  try {
    await navigator.clipboard.writeText(sectionsPrompt(pdfs));
  } catch {
    return say('The browser did not allow the prompt to be copied.');
  }
  const what = pdfs.length === 1 ? '1 PDF copied. It holds its file name' : `${pdfs.length} PDFs copied. It holds their file names`;
  say(`Prompt for ${what} and no text of the slides.`);
}

// ---------------------------------------------------------------- the PDF.js worker

// A worker loaded from a network address takes its policy from its own response headers, and a
// static host sends none. One started from a `blob:` address inherits the page's policy, so that
// what reads the PDFs cannot reach another host either. The script only imports the real one.
const workerSrc = URL.createObjectURL(new Blob(
  [`import ${JSON.stringify(new URL('pdf.worker.js', document.baseURI).href)};`], { type: 'text/javascript' }));

let workerSet = null;
/**
 * `probeCover` takes no worker address: it uses the one already set for the page, and the only
 * public way to set it is a viewer's `worker-src`, taken up as the viewer begins to load. So
 * one viewer that is never seen begins to load nothing, once, before the first cover.
 */
function setWorker() {
  workerSet ??= (async () => {
    const viewer = document.createElement('sectile-viewer');
    viewer.hidden = true;
    viewer.workerSrc = workerSrc;
    const nothing = URL.createObjectURL(new Blob([]));
    viewer.src = nothing;
    document.body.append(viewer);
    await viewer.updateComplete;
    viewer.remove();
    URL.revokeObjectURL(nothing);
  })();
  return workerSet;
}

// ---------------------------------------------------------------- covers

/** The entries in the order the list shows them, by shelf. */
function shelves() {
  const byName = new Map(state.entries.map((entry) => [entry.name, entry]));
  return shelve(state.entries.map(({ name }) => ({ name })), LECTURE_KINDS).map((shelf) => ({
    ...shelf, entries: shelf.entries.map(({ name, label }) => ({ entry: byName.get(name), label })),
  }));
}

let probing = false;
/** Reads the first pages for the cards, one PDF after the other. */
async function probeNext() {
  if (probing) return;
  probing = true;
  await setWorker();
  for (;;) {
    const entry = shelves().flatMap((shelf) => shelf.entries).find((item) => !item.entry.probed)?.entry;
    if (!entry) break;
    const { cover, problem } = await probeCover(urlOf(entry), COVER_WIDTH);
    entry.cover = cover?.canvas ?? null;
    entry.pages = cover?.pages ?? null;
    entry.problem = problem;
    entry.probed = true;
    entry.settle();
    if (state.view === 'deck') fillSelect();
    else updateCard(entry);
  }
  probing = false;
}

// ---------------------------------------------------------------- one PDF in the viewer

const ALL_PDFS = '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>';
const PLUS = '<path d="M12 5v14M5 12h14"/>';

function toolButton(testId, label, icon) {
  const button = element('button', { type: 'button', slot: 'toolbar-start', 'data-testid': testId, 'aria-label': label, title: label });
  button.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    `stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>`;
  return button;
}

/** The page's controls in the viewer's toolbar; they move to the viewer of the PDF shown. */
const allButton = toolButton('all-pdfs', 'All PDFs', ALL_PDFS);
const select = element('select', { slot: 'toolbar-start', 'data-testid': 'deck-select', 'aria-label': 'PDF' });
const deckAdd = toolButton('deck-add', 'Add PDFs', PLUS);

const entryById = (id) => state.entries.find((entry) => entry.id === id);
const canOpen = (entry) => entry !== undefined && entry.problem === null;
const viewerElement = () => main.querySelector('sectile-viewer');

/** The readable PDFs by shelf, each called by what tells it apart, the open one chosen. */
function fillSelect() {
  const groups = shelves().map((shelf) => ({ name: shelf.name, entries: shelf.entries.filter(({ entry }) => canOpen(entry)) }))
    .filter((group) => group.entries.length > 0);
  const texts = choiceTexts(groups.flatMap((group) =>
    group.entries.map(({ entry, label }) => ({ name: entry.name, label, shelf: group.name }))));
  let next = 0;
  select.replaceChildren(...groups.map((group) => element('optgroup', { label: group.name },
    ...group.entries.map(({ entry }) => element('option', { value: String(entry.id), 'data-name': entry.name }, texts[next++])))));
  select.value = String(state.open);
  // The whole name, for a pointer that rests on it.
  select.title = entryById(state.open)?.name ?? '';
  select.hidden = state.entries.length < 2;
}

/** Takes the viewer away, keeping the place in its PDF. */
function closeViewer() {
  const viewer = viewerElement();
  if (!viewer) return;
  const entry = entryById(Number(viewer.dataset.entry));
  if (entry) entry.place = viewer.place ?? entry.place;
  // Removed, not hidden: its document, previews and worker task are freed.
  viewer.remove();
}

function openEntry(id, push) {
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
  main.append(viewer);
  // The state holds a number, never a name.
  if (push) history.pushState({ deck: id }, '');
  else if (history.state?.deck !== undefined) history.replaceState({ deck: id }, '');
}

/** To the list, through the browser's history where the PDF was opened from it. */
function toList() {
  if (history.state?.deck !== undefined) history.back();
  else showList(state.open);
}

// ---------------------------------------------------------------- views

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
function updateCard(entry) {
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

function drawShelves() {
  const all = shelves();
  $('#shelves').replaceChildren(...all.map((shelf) => {
    const section = element('section', { 'data-testid': 'shelf' });
    if (all.length > 1 || shelf.key !== null) section.append(element('h2', {}, shelf.name));
    section.append(element('ul', { class: 'cards' }, ...shelf.entries.map(({ entry, label }) => cardOf(entry, label))));
    return section;
  }));
}

const REFUSALS = { 'not-pdf': 'not a PDF', duplicate: 'already open' };

function drawRefused() {
  const section = $('#refused');
  section.hidden = state.refused.length === 0;
  section.querySelector('ul').replaceChildren(
    ...state.refused.map(({ name, reason }) => element('li', {}, `${name} (${REFUSALS[reason]})`)));
}

/** Draws the view the state names. */
function render() {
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

function showList(focusId) {
  closeViewer();
  state.view = 'list';
  render();
  $(`#shelves li[data-id="${focusId}"] button`)?.focus();
}

// ---------------------------------------------------------------- removing

/** What was removed can no longer be taken back: its addresses are given up. */
function dropRemoved() {
  for (const { entry } of state.removed ?? []) if (entry.url) URL.revokeObjectURL(entry.url);
  state.removed = null;
}

/** Removes at once; the status line offers to undo it until the collection changes again. */
function removeEntries(ids) {
  dropRemoved();
  // The card after the first one removed, as the list shows them.
  const shown = shelves().flatMap((shelf) => shelf.entries).map(({ entry }) => entry.id);
  const next = shown.slice(shown.findIndex((id) => ids.includes(id))).find((id) => !ids.includes(id));
  const removed = state.entries.map((entry, index) => ({ entry, index })).filter(({ entry }) => ids.includes(entry.id));
  if (removed.length === 0) return;
  state.entries = state.entries.filter((entry) => !ids.includes(entry.id));
  state.removed = removed;
  // With the last PDF the sections go too; taking that back brings them back.
  state.removedSections = state.entries.length === 0 ? state.sections : null;
  if (state.removedSections) state.sections = new Map();
  say(removed.length === 1 ? `Removed ${removed[0].entry.name}.` : `Removed ${removed.length} PDFs.`, undoRemove);
  if (state.entries.length === 0) {
    state.view = 'empty';
    render();
    byTest('choose').focus();
  } else {
    showList(next);
    if (next === undefined) byTest('add').focus();
  }
}

function undoRemove() {
  const removed = state.removed;
  if (!removed) return;
  state.removed = null;
  if (state.removedSections) state.sections = state.removedSections;
  for (const { entry, index } of removed) state.entries.splice(index, 0, entry);
  say('');
  showList(removed[0].entry.id);
  void probeNext();
}

// ---------------------------------------------------------------- the status line

let noteTimer = 0;

/**
 * Writes the one status line, which shows it for a while, or as long as the pointer or the
 * focus is on it. With `undo` it offers to take back what it says, and stays until the
 * collection changes again.
 */
function say(text, undo) {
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

// ---------------------------------------------------------------- drop and paste

const veil = byTest('veil');
/** Elements the drag has entered and not left; the veil shows while there are any. */
let inside = 0;

const carriesFiles = (event) => event.dataTransfer?.types.includes('Files') === true;

function showVeil(count) {
  inside = Math.max(0, count);
  veil.hidden = inside === 0;
}

/** Every file below a dropped folder. */
async function filesBelow(folder) {
  const reader = folder.createReader();
  const files = [];
  for (;;) {
    // A folder is listed in parts, up to an empty one.
    const entries = await new Promise((resolve) => reader.readEntries(resolve, () => resolve([])));
    if (entries.length === 0) return files;
    for (const entry of entries) {
      if (entry.isDirectory) files.push(...await filesBelow(entry));
      else {
        const file = await new Promise((resolve) => entry.file(resolve, () => resolve(null)));
        if (file) files.push(file);
      }
    }
  }
}

function drop(data) {
  // All of this before the first await: the items are gone after the event.
  const files = [];
  const folders = [];
  for (const item of data.items) {
    if (item.kind !== 'file') continue;
    const entry = item.webkitGetAsEntry?.();
    if (entry?.isDirectory) folders.push(entry);
    else {
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }
  const given = files.map((file) => ({ file, fromFolder: false }));
  if (folders.length === 0) return given.length > 0 ? add(given) : undefined;
  return Promise.all(folders.map(filesBelow)).then((found) =>
    add([...given, ...found.flat().map((file) => ({ file, fromFolder: true }))]));
}

window.addEventListener('dragenter', (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  showVeil(inside + 1);
});
// A drag of files is always taken, so that a drop that misses never makes the browser leave the
// page and lose the PDFs.
window.addEventListener('dragover', (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
});
window.addEventListener('dragleave', (event) => {
  if (!carriesFiles(event)) return;
  showVeil(event.relatedTarget ? inside - 1 : 0);
});
window.addEventListener('drop', (event) => {
  showVeil(0);
  if (!carriesFiles(event)) return;
  event.preventDefault();
  void drop(event.dataTransfer);
});
window.addEventListener('paste', (event) => {
  const data = event.clipboardData;
  if (!data || data.files.length === 0) return;
  // Text copied with a picture of it, pasted into a text box, is meant as text.
  const target = event.composedPath()[0];
  if (target instanceof HTMLInputElement && data.types.includes('text/plain')) return;
  event.preventDefault();
  void addFiles([...data.files], false);
});

// ---------------------------------------------------------------- events

// A state left by the page before a reload names nothing that is still there.
history.replaceState(null, '');
window.addEventListener('popstate', (event) => {
  const id = event.state?.deck;
  if (canOpen(entryById(id))) openEntry(id, false);
  else if (state.entries.length > 0) showList(state.open);
});
$('#shelves').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  const id = Number(button?.closest('li')?.dataset.id);
  if (button?.matches('.card')) openEntry(id, true);
  else if (button?.matches('.remove')) removeEntries([id]);
});
byTest('sections-prompt').addEventListener('click', () => void copyPrompt());
byTest('remove-all').addEventListener('click', () => removeEntries(state.entries.map((entry) => entry.id)));
byTest('refused-dismiss').addEventListener('click', () => {
  state.refused = [];
  drawRefused();
  byTest('add').focus();
});
allButton.addEventListener('click', toList);
deckAdd.addEventListener('click', () => picker.click());
select.addEventListener('change', () => openEntry(Number(select.value), false));

byTest('choose').addEventListener('click', () => picker.click());
byTest('add').addEventListener('click', () => picker.click());
picker.addEventListener('change', () => {
  const files = [...picker.files];
  // Cleared, so that the same file can be chosen again.
  picker.value = '';
  void addFiles(files, false);
});

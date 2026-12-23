// Files into the collection, and out of it again.
import { HASH_LIMIT, intake, intakeNote, looksLikePdf, looksLikeSections } from './collection.js';
import { probeNext } from './covers.js';
import { byTest } from './dom.js';
import { drawRefused, drawShelves, updateCard } from './list.js';
import { takeSections } from './sections.js';
import { blocks, canOpen, state } from './state.js';
import { say } from './status.js';
import { openEntry, openLecture, render, showList } from './views.js';
import { fillSelect } from './viewer.js';

/** A first page was read: the card or the choice it belongs to is drawn anew. */
function probed(entry) {
  if (state.view === 'deck') return fillSelect();
  updateCard(entry);
  // With the last first page known, lectures can be told: the list is drawn anew, the focus kept.
  if (state.view !== 'list' || state.entries.some((other) => !other.probed)) return;
  if (!blocks().some((block) => block.kind === 'lecture' || block.canCombine)) return;
  const focused = document.activeElement?.closest('#shelves li')?.dataset.id;
  drawShelves();
  // Where the reader is scrolled to stays: this only gives the focus back.
  if (focused) document.querySelector(`#shelves li[data-id="${focused}"] button`)?.focus({ preventScroll: true });
}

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
    url: null, pages: null, cover: null, heading: null, probed: false, done, settle, problem: null, place: null,
  };
}

/** One call after the other: each must know the files of the ones before it. */
let adding = Promise.resolve();

/** The only way in, for the picker, a drop and a paste. */
export function addFiles(files, fromFolder) {
  return add(files.map((file) => ({ file, fromFolder })));
}

export function add(given) {
  adding = adding.then(async () => {
    dropRemoved();
    const candidates = [];
    for (const { file, fromFolder } of given) candidates.push(await examine(file, fromFolder));
    const { accepted, refused, ignored, sections } = intake(state.entries, candidates);
    const entries = accepted.map(({ index, name }) => entryOf(given[index].file, name, candidates[index].key));
    state.entries.push(...entries);
    state.refused.push(...refused);
    const about = await takeSections(sections.map((candidate) => given[candidates.indexOf(candidate)].file));
    const note = [intakeNote(entries.length, refused, ignored), about].filter(Boolean).join(' ');
    say(note);
    void recount(entries, { refused, ignored, about, note });
    void probeNext(probed);
    // Not waited for: the files added next must not hang on a first page that is being read.
    void show(entries).then(() => { if (sections.length > 0) showSections(); }).catch((error) => console.error(error));
  }).catch((error) => console.error(error));
  return adding;
}

/**
 * A protected or damaged file is only known as such once its first page is read: then it is no
 * longer counted as added, unless something else has been said since.
 */
async function recount(entries, { refused, ignored, about, note }) {
  await Promise.all(entries.map((entry) => entry.done));
  const unopened = entries.filter((entry) => entry.problem !== null).length;
  const said = byTest('status').textContent;
  if (unopened === 0 || (said !== '' && said !== note)) return;
  say([intakeNote(entries.length - unopened, refused, ignored, unopened), about].filter(Boolean).join(' '));
}

/** Sections came: they may make or fill a lecture, in the list or in the one shown. */
function showSections() {
  if (state.view === 'list') drawShelves();
  else if (state.view === 'deck' && String(state.open).startsWith('lecture:')) openLecture(state.open.slice('lecture:'.length), false);
}

/** Files that are one lecture and nothing else open as it, as one PDF opens at once. */
async function openWhole(added) {
  if (added.length < 2) return;
  await Promise.all(added.map((entry) => entry.done));
  const [block, ...others] = blocks();
  if (state.view !== 'list' || others.length > 0 || block?.kind !== 'lecture') return;
  if (block.combined && block.entries.length === state.entries.length) openLecture(block.key, true);
}

/** The list after adding: the focus on the first file added, the page at its top. */
function listFromTop(id) {
  showList(id);
  window.scrollTo(0, 0);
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
      // Meanwhile it may have been removed, or more may have come.
      if (state.view !== 'empty' || !state.entries.includes(added[0])) return;
      // A step in the history here too: Back leads to the list, not away from the page.
      if (canOpen(added[0])) return openEntry(added[0].id, true);
    }
    listFromTop(added[0].id);
    await openWhole(added);
  } else if (state.view === 'list') {
    listFromTop(added[0].id);
  } else {
    fillSelect();
  }
}

// ---------------------------------------------------------------- removing

/** What was removed can no longer be taken back: its addresses are given up. */
function dropRemoved() {
  for (const { entry } of state.removed ?? []) if (entry.url) URL.revokeObjectURL(entry.url);
  state.removed = null;
}

/** Removes at once; the status line offers to undo it until the collection changes again. */
export function removeEntries(ids) {
  dropRemoved();
  // The card after the first one removed, as the list shows them.
  const shown = blocks().flatMap((block) => block.entries).map(({ entry }) => entry.id);
  const next = shown.slice(shown.findIndex((id) => ids.includes(id))).find((id) => !ids.includes(id));
  const removed = state.entries.map((entry, index) => ({ entry, index })).filter(({ entry }) => ids.includes(entry.id));
  if (removed.length === 0) return;
  // Nobody reads the first page of what is gone: whoever waits for it goes on.
  for (const { entry } of removed) entry.settle();
  state.entries = state.entries.filter((entry) => !ids.includes(entry.id));
  state.removed = removed;
  // With the last PDF the sections go too; taking that back brings them back.
  state.removedSections = state.entries.length === 0 ? { sections: state.sections, lectureFile: state.lectureFile } : null;
  if (state.removedSections) Object.assign(state, { sections: new Map(), lectureFile: null });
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
  if (state.removedSections) Object.assign(state, state.removedSections);
  for (const { entry, index } of removed) state.entries.splice(index, 0, entry);
  say('');
  showList(removed[0].entry.id);
  void probeNext(probed);
}

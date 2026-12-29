// Files into the collection, and out of it again.
import { place } from './arrange.js';
import { HASH_LIMIT, intake, intakeNote, looksLikePdf, looksLikeSections, stemOf } from './collection.js';
import { probeNext } from './covers.js';
import { byTest } from './dom.js';
import { drawReady, drawRefused, drawShelves, drawWhenFree, listHeld, updateCard } from './list.js';
import { takeSections } from './sections.js';
import { blocks, keepHooks, state, touch } from './state.js';
import { resting, say } from './status.js';
import { openLecture, render, showList } from './views.js';
import { fillWhere } from './viewer.js';

/** A first page was read: the card or the choice it belongs to is drawn anew; not a list of choices the reader has open. */
function probed(entry) {
  if (state.view === 'deck') return fillWhere(true);
  updateCard(entry);
  drawReady();
  // What can be gained shows once the PDFs are read, also where nothing is drawn anew.
  if (state.view === 'list') drawShelves.after?.();
  // With the last first page known, lectures can be told: the list is drawn anew, the focus kept.
  if (state.view !== 'list' || state.entries.some((other) => !other.probed)) return;
  if (!blocks().some((block) => block.kind === 'lecture' || block.suggests)) return;
  // Where the reader is scrolled to stays, and so does the focus; a menu or a name field open there is not drawn over.
  drawWhenFree();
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

/** Sections that were kept for a PDF not given then: now it is here, and that is said, since little else shows it. */
function waitedFor(entries) {
  const waited = entries.filter(({ name }) => (state.sections.get(stemOf(name))?.lines.length ?? 0) > 0).map(({ name }) => name);
  if (waited.length === 0) return '';
  return waited.length === 1 ? `The sections kept for ${waited[0]} are added to it.` : `The sections kept for ${waited.length} PDFs are added to them.`;
}

/** Puts the PDFs just added into the group they were dropped on, where it is still there, and says so. */
function intoGroup(entries, into) {
  const group = entries.length > 0 && blocks(true).find((block) => block.kind === 'lecture' && block.key === into);
  if (!group) return '';
  entries.reduce((key, entry) => place(entry.id, key), into);
  // A group that holds other PDFs than before is work that only a saved file keeps.
  touch();
  return `${entries.length === 1 ? 'It is' : 'They are'} in “${group.name}”.`;
}

/** Says what came of the files given, and returns the sentence. */
function tellAdded(entries, { refused, ignored, about }) {
  const note = [intakeNote(entries.length, refused, ignored, 0, state.view === 'deck'), about].filter(Boolean).join(' ');
  // In the list the PDFs themselves and the line above them show what came: the note is for
  // what they do not show (nothing added, a file refused or ignored, sections), and for the viewer.
  const shown = state.view !== 'deck' && entries.length > 0 && refused.length === 0 && ignored === 0 && !about;
  // Sections that wait for a PDF not given yet: nothing else on the page remembers them, so the note stays until it is closed.
  if (!shown && /not here yet/.test(about)) say(note, null, true, () => byTest('add').focus());
  else say(shown ? '' : note);
  return note;
}

/** `into`: the key of a group the files were dropped on; the PDFs among them go into it. */
export function add(given, into = null) {
  adding = adding.then(async () => {
    const candidates = [];
    for (const { file, fromFolder } of given) candidates.push(await examine(file, fromFolder));
    const { accepted, refused, ignored, sections } = intake(state.entries, candidates);
    const entries = accepted.map(({ index, name }) => entryOf(given[index].file, name, candidates[index].key));
    state.entries.push(...entries);
    state.refused.push(...refused);
    const about = [intoGroup(entries, into), waitedFor(entries), await takeSections(sections.map((candidate) => given[candidates.indexOf(candidate)].file))].filter(Boolean).join(' ');
    const told = { refused, ignored, about };
    const note = tellAdded(entries, told);
    void recount(entries, { ...told, note });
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
  // In the list the line above the PDFs and the card itself say which file cannot be opened: the note does not say it a third time.
  const inList = state.view === 'list';
  say([intakeNote(entries.length - unopened, refused, ignored, inList ? 0 : unopened, state.view === 'deck'), about].filter(Boolean).join(' '));
}

/**
 * PDFs that were kept on this device come back: under their names, with the work on them as its
 * sections file, and without a word about either. `items`: `{ file, name, key, stored }`.
 */
export function addKept(items, text) {
  adding = adding.then(async () => {
    const entries = items.map(({ file, name, key, stored }) => Object.assign(entryOf(file, name, key), { stored }));
    state.entries.push(...entries);
    if (text) await takeSections([new File([text], 'kept.sections.txt', { type: 'text/plain' })]);
    void probeNext(probed);
    listFromTop(entries[0]?.id);
    void toPrimary(entries);
    return entries;
  });
  const added = adding;
  adding = adding.catch((error) => console.error(error));
  return added;
}

/** Sections came: they may make or fill a lecture, in the list or in the one shown. */
function showSections() {
  if (state.view === 'list') {
    // Drawn anew, the list has new buttons: the focus that was on one of the old goes to what opens the result.
    drawWhenFree(() => {
      const held = document.activeElement?.closest('#shelves') ? document.activeElement : null;
      drawShelves();
      if (held && !held.isConnected) primaryButton()?.focus({ preventScroll: true });
    });
  } else if (state.view === 'deck' && String(state.open).startsWith('lecture:')) openLecture(state.open.slice('lecture:'.length), false);
}

/** The list after adding: the focus on the first file added, the page at its top. */
function listFromTop(id) {
  showList(id);
  window.scrollTo(0, 0);
}

/** What the result of adding leads on to: the one PDF or the first group, to open; else what the list suggests to group. */
const primaryButton = () => [byTest('open-only'), byTest('lecture-open'), byTest('group-these')].find((button) => button && !button.hidden);

/**
 * Adding never opens a PDF: the visitor sees in the list what came of it. Once all first pages
 * are read, the focus goes to what opens the result, so that Enter does it; not where the
 * visitor has gone elsewhere meanwhile.
 */
async function toPrimary(added) {
  const first = document.activeElement;
  await Promise.all(state.entries.map((entry) => entry.done));
  if (state.view !== 'list' || !state.entries.includes(added[0])) return;
  const now = document.activeElement;
  const moved = now !== first && now !== document.body && now?.closest('li')?.dataset.id !== String(added[0].id);
  // Nor out of a menu or a name field the visitor has opened meanwhile: it would close.
  if (moved || listHeld()) return;
  primaryButton()?.focus({ preventScroll: true });
}

/** Where the page goes after files were added. */
async function show(added) {
  if (added.length === 0) {
    // Nothing taken, such as the same file again: only the list of files not added grows.
    if (state.view === 'list') drawRefused();
    return;
  }
  if (state.view === 'deck') return fillWhere(true);
  const first = state.view === 'empty';
  listFromTop(added[0].id);
  // Added to a list, the focus stays on what came.
  if (first) await toPrimary(added);
}

// ---------------------------------------------------------------- removing

/** The cross hid the note about the removals. They stay: Ctrl+Z takes them back, and the next removal offers them all again. */
let hidden = false;

/** Says the removal that "Undo" takes back next, and how many there are: whenever the line has nothing else to say. */
resting.say = () => {
  const last = state.removed.at(-1)?.removed;
  if (!last || hidden) return;
  // Where the list is kept on this device, what leaves the list leaves the device too: said.
  const also = keepHooks.also(last.length);
  const more = state.removed.length > 1 ? ` ${state.removed.length} removals can be undone.` : '';
  say(`Removed ${last.length === 1 ? last[0].label : `${last.length} PDFs`}${also}.${more}`, undoRemove, true, () => { hidden = true; });
};
resting.undo = undoRemove;

/** Removes at once; the status line offers to undo it, one removal after the other. */
export function removeEntries(ids) {
  // The card after the first one removed, as the list shows them.
  const cards = blocks().flatMap((block) => block.entries);
  const shown = cards.map(({ entry }) => entry.id);
  const next = shown.slice(shown.findIndex((id) => ids.includes(id))).find((id) => !ids.includes(id));
  // One PDF is called what its card says.
  const removed = state.entries.map((entry, index) => ({ entry, index, label: cards.find((card) => card.entry === entry)?.label ?? entry.name })).filter(({ entry }) => ids.includes(entry.id));
  if (removed.length === 0) return;
  // Nobody reads the first page of what is gone: whoever waits for it goes on.
  for (const { entry } of removed) entry.settle();
  state.entries = state.entries.filter((entry) => !ids.includes(entry.id));
  // With the last PDF the sections go too; taking that back brings them back.
  const sections = state.entries.length === 0 ? { sections: state.sections, lectureFile: state.lectureFile, work: state.work, saved: state.saved } : null;
  state.removed.push({ removed, sections });
  // Nothing is left to save or to lose.
  if (sections) Object.assign(state, { sections: new Map(), lectureFile: null, work: 0, saved: 0 });
  hidden = false;
  say('');
  if (state.entries.length === 0) {
    state.view = 'empty';
    render();
    byTest('choose').focus();
  } else {
    showList(next);
    if (next === undefined) byTest('add').focus();
  }
}

/** Brings back what was removed last, at its place, beside all that was done since. */
function undoRemove() {
  const { removed, sections } = state.removed.pop() ?? {};
  if (!removed) return;
  if (sections) {
    Object.assign(state, { sections: new Map([...sections.sections, ...state.sections]), lectureFile: state.lectureFile ?? sections.lectureFile });
    if (state.work === 0) Object.assign(state, { work: sections.work, saved: sections.saved });
    else if (sections.work !== 0) touch();
  }
  for (const { entry, index } of removed) state.entries.splice(index, 0, entry);
  hidden = false;
  say('');
  showList(removed[0].entry.id);
  void probeNext(probed);
}

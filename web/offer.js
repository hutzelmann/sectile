// The start page offers what an earlier visit kept on this device: by name, with its count and
// size. It offers and opens nothing by itself; "Open" shows the list as it was left, and what
// was open there at its place; "Remove" takes everything kept away, and asks first, since that
// cannot be taken back. Looking at what is kept creates nothing in the browser.
import { formatSize } from './sectile.js';
import { gatherAll } from './arrange.js';
import { addKept } from './collect.js';
import { placeIn } from './collection.js';
import { byTest } from './dom.js';
import { drawWhenFree } from './list.js';
import { changed, dropLock, keep, lockedElsewhere, opened, settled, takeLock } from './keeping.js';
import { blocks, state, touch } from './state.js';
import { say } from './status.js';
import { NAME, clear, look, readPdfs, supported } from './store.js';
import { places } from './viewer.js';
import { openEntry, openLecture } from './views.js';

const section = byTest('kept');
const actions = byTest('kept-actions');
const ask = byTest('kept-ask');
const openButton = byTest('kept-open');
const WARNING = 'Anyone who uses this browser can open them.';
const pdfs = (count) => (count === 1 ? '1 PDF' : `${count} PDFs`);

let waiting = false;
/** Another tab's list is the kept one: once that tab is closed, the offer is drawn anew. */
function whenFree() {
  if (waiting) return;
  waiting = true;
  // A shared lock is given once the other tab lets go of its own, also when it crashes.
  void navigator.locks.request(NAME, { mode: 'shared' }, () => {}).catch(() => {}).then(() => {
    waiting = false;
    void drawKept();
  });
}

function fill(record, elsewhere) {
  ask.hidden = true;
  actions.hidden = elsewhere;
  openButton.hidden = Boolean(record.unreadable);
  if (record.unreadable) {
    byTest('kept-name').textContent = 'Kept by another version of this page';
    byTest('kept-facts').textContent = 'It cannot be opened here.';
    return;
  }
  byTest('kept-name').textContent = record.label ?? pdfs(record.count);
  const facts = [...(record.label && record.count > 1 ? [pdfs(record.count)] : []), formatSize(record.bytes)];
  byTest('kept-facts').textContent = `${facts.join(' · ')} · ${elsewhere ? 'Open in another tab.' : WARNING}`;
}

let looks = 0;
/** Draws the offer for what is kept now; nothing where nothing is, or where the page shows PDFs. */
async function drawKept() {
  const mine = ++looks;
  if (state.view !== 'empty' || !supported()) {
    section.hidden = true;
    return;
  }
  // A removal under way is over first.
  await settled();
  const record = await look();
  const elsewhere = record !== null && await lockedElsewhere();
  if (mine !== looks || state.view !== 'empty') return;
  keep.other = record;
  section.hidden = record === null;
  if (record === null) return;
  fill(record, elsewhere);
  if (elsewhere) whenFree();
}

/** The block of the list that holds exactly these PDFs as one group. */
function groupOf(names) {
  const key = (list) => JSON.stringify([...list].sort((a, b) => (a < b ? -1 : 1)));
  return blocks().find((block) => block.kind === 'lecture' && key(block.entries.map(({ entry }) => entry.name)) === key(names));
}

/** Where the reader was, once the PDFs are read: in each PDF, and in each group that is still one. */
function placeAll(record, entries) {
  for (const kept of record.places ?? []) {
    const entry = entries.find((one) => one.name === kept.pdf);
    if (entry) entry.place = placeIn(kept.place, kept.pages ?? entry.pages, entry.pages);
    const group = Array.isArray(kept.group) ? groupOf(kept.group) : null;
    // Told by the PDFs it was taken among: the overview finds the same page where their order changed since.
    if (group) places.set(group.key, { place: kept.place, parts: kept.parts });
  }
}

/** Opens what was open when the list was kept last, unless the reader has begun something else. */
function reopen(record, entries, busy) {
  if (!record.open || busy() || state.view !== 'list') return;
  const entry = entries.find((one) => one.name === record.open.pdf);
  const group = Array.isArray(record.open.group) ? groupOf(record.open.group) : null;
  if (entry?.problem === null) openEntry(entry.id, true);
  else if (group) openLecture(group.key, true);
}

/** True once the reader pressed or typed something after this moment. */
function acted() {
  let did = false;
  const mark = () => { did = true; };
  for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, mark, { capture: true, once: true });
  return () => did;
}

async function openKept() {
  if (!(await takeLock())) return drawKept();
  const record = await look();
  const bytes = record && !record.unreadable ? await readPdfs(record).catch(() => new Map()) : new Map();
  const here = (record?.pdfs ?? []).filter(({ key }) => bytes.has(key));
  if (here.length === 0) {
    // The record is there and its PDFs are not: the browser took them. Nothing is offered that cannot be opened.
    dropLock();
    if (record && !record.unreadable) {
      await clear();
      say('What was kept is no longer there: the browser removed it.');
    }
    return drawKept();
  }
  const busy = acted();
  // Without it the list opens all the same, and its first write takes longer.
  await opened(record).catch(() => {});
  Object.assign(keep, { on: true, rev: record.rev, written: null, pending: false, failure: null, refusal: null, other: null, replace: false });
  const entries = await addKept(here.map(({ key, name, modified, hash }) => ({
    file: new File([bytes.get(key)], name, { type: 'application/pdf', lastModified: modified }), name, key: hash ?? null, stored: key,
  })), record.sections);
  // The work that was in no file is in none now: the dot on "Save" is there again.
  if (record.sections !== null && record.unsaved) touch();
  const gone = record.pdfs.length - here.length;
  if (gone > 0) say(`${gone === 1 ? '1 kept PDF is' : `${gone} kept PDFs are`} no longer there: the browser removed ${gone === 1 ? 'it' : 'them'}.`);
  changed();
  await Promise.all(entries.map((entry) => entry.done));
  asBefore(record, entries);
  placeAll(record, entries);
  reopen(record, entries, busy);
}

/** Kept before groups were the reader's to make, and with no work to write down: the group its names made then is one now. */
function asBefore(record, entries) {
  if (record.sections !== null || entries.length < 2) return;
  gatherAll();
  drawWhenFree();
}

function askRemove() {
  const record = keep.other;
  if (!record) return;
  byTest('kept-ask-text').textContent = record.unreadable ? 'Remove it from this device? This cannot be undone.'
    : `Remove ${pdfs(record.count)} from this device?${record.sections !== null && record.unsaved ? ' Names, groups and sections that are not saved as a file go with them.' : ''} Your files stay untouched. This cannot be undone.`;
  actions.hidden = true;
  ask.hidden = false;
  byTest('kept-remove-no').focus();
}

async function remove() {
  // Opened in another tab meanwhile: it is that tab's list.
  if (!(await lockedElsewhere())) {
    await clear();
    say('Removed from this device.');
  }
  await drawKept();
  byTest('choose').focus();
}

if (supported()) {
  keep.offer = () => void drawKept();
  openButton.addEventListener('click', () => void openKept());
  byTest('kept-remove').addEventListener('click', askRemove);
  byTest('kept-remove-yes').addEventListener('click', () => void remove());
  byTest('kept-remove-no').addEventListener('click', () => {
    ask.hidden = true;
    actions.hidden = false;
    byTest('kept-remove').focus();
  });
  ask.addEventListener('keydown', (event) => { if (event.key === 'Escape') byTest('kept-remove-no').click(); });
  // Back in this tab: another one may have kept or removed something meanwhile.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.view === 'empty') void drawKept(); });
  void drawKept();
}

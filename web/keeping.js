// "Keep on this device": a switch in the list, off unless the reader switches it on. On, the
// PDFs, the work on them (as the sections file "Save" would write) and the place where one was
// are kept in this browser (store.js), and every later change with them. Off, nothing is written
// and nothing is left. What the page says of it is what is in the store: "Kept" only once
// the last change is written. At the switch stands only what needs an action or a warning; how
// much is kept, and who can open it, stands in the footer. The start page offers what an earlier visit kept (offer.js).
import { formatSize } from './sectile.js';
import { byTest } from './dom.js';
import { drawSave, unsaved, workText } from './save.js';
import { blocks, entryById, keepHooks, state } from './state.js';
import { say } from './status.js';
import { KeepError, NAME, clear, connect, look, supported, write, writeLast } from './store.js';
import { partsOf, placeOf } from './viewer.js';

/** A change waits this long for the next one before it is written, in ms. */
const WAIT = 120;
/** While a PDF is shown, the place in it is looked at this often, in ms. */
const PLACE_MS = 1000;

const box = byTest('keep');
const note = byTest('keep-note');
const line = byTest('keep-line');
const toggle = byTest('keep-switch');
const retry = byTest('keep-retry');
const ask = byTest('keep-ask');

/**
 * `on`: this list is the kept one. `rev`: the revision of the record this tab wrote or read
 * last. `written`: the list as it was written, to tell whether anything changed. `pending`: a
 * change is not written yet. `failure`: why the last write failed. `refusal`: what is said after
 * switching on failed. `other`: a record that is kept and is not this list. `replace`: the
 * reader said that this list replaces it. `emptied`: the PDFs of a kept list that was emptied,
 * for as long as "Undo" can bring them back. `failed`: the list that could not be written.
 * `list`: its PDFs when it was last looked at. `offer`: draws the offer of the start page.
 */
export const keep = { on: false, rev: null, written: null, pending: false, failure: null, failed: null, refusal: null, other: null, replace: false, emptied: null, list: [], offer: null };

const pdfs = (count) => (count === 1 ? '1 PDF' : `${count} PDFs`);
/** What a record keeps, in words: its name where it has one, and how much it is. */
const whatOf = (record) => (record.unreadable ? 'what another version of this page kept'
  : record.label && record.count > 1 ? `“${record.label}”, ${pdfs(record.count)}` : record.label ? `“${record.label}”` : pdfs(record.count));

// ---------------------------------------------------------------- the lock between tabs

let release = null;
/** This tab's list becomes the kept one: false where another tab's is. */
export function takeLock() {
  if (release) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks.request(NAME, { ifAvailable: true }, (lock) => {
      if (!lock) return resolve(false);
      resolve(true);
      return new Promise((free) => { release = free; });
    }).catch(() => resolve(false));
  });
}
export function dropLock() {
  release?.();
  release = null;
}
/** Whether another tab's list is the kept one. */
export const lockedElsewhere = async () => !release && (await navigator.locks.query()).held.some((lock) => lock.name === NAME);

// ---------------------------------------------------------------- what is written

const shown = () => document.querySelector('main sectile-viewer:not([hidden])');
const groups = () => blocks().filter((block) => block.kind === 'lecture');
const namesOf = (block) => block.entries.map(({ entry }) => entry.name);

/**
 * What the list is called on the start page: its one PDF; its groups by name, with how many
 * PDFs stand beside them, so that a name the reader gave is there to be known by; else null,
 * and it is called by its count.
 */
function called() {
  if (state.entries.length === 1) return state.entries[0].name;
  const named = blocks().filter((block) => block.kind === 'lecture' && !/^\d+ PDFs?$/.test(block.name));
  if (named.length === 0) return null;
  const beside = state.entries.length - named.slice(0, 2).reduce((sum, block) => sum + block.entries.length, 0);
  const names = named.slice(0, 2).map((block) => block.name).join(', ');
  return beside === 0 ? names : `${names} and ${beside === 1 ? '1 more PDF' : `${beside} more PDFs`}`;
}

/** What is open: a PDF by its name, a group by the names of its PDFs. Never by a number of this visit. */
function openNow() {
  if (state.view !== 'deck') return null;
  const entry = entryById(state.open);
  if (entry) return { pdf: entry.name };
  const viewer = shown();
  return viewer?.dataset.lecture ? { group: partsOf(viewer).map(([name]) => name) } : null;
}

/** Where the reader was in each PDF and overview; of the one shown, where they are now. */
function placesNow() {
  const viewer = shown();
  const live = viewer?.place ?? null;
  const single = state.entries.flatMap((entry) => {
    const place = (live && viewer.dataset.entry === String(entry.id) ? live : null) ?? entry.place;
    return place ? [{ pdf: entry.name, pages: entry.pages, place }] : [];
  });
  const several = groups().flatMap((block) => {
    const kept = live && viewer.dataset.lecture === block.key ? { place: live, parts: partsOf(viewer) } : placeOf(block.key, namesOf(block));
    return kept?.place ? [{ group: namesOf(block), parts: kept.parts, place: kept.place }] : [];
  });
  return [...single, ...several];
}

/** The record of the list as it stands, for PDFs under these keys. */
const recordOf = (list, keys) => ({
  label: called(), count: list.length, bytes: list.reduce((sum, entry) => sum + entry.size, 0),
  pdfs: list.map((entry, at) => ({ key: keys[at], name: entry.name, size: entry.size, modified: entry.modified, hash: entry.key })),
  sections: workText(), unsaved: unsaved(), open: openNow(), places: placesNow(),
});
/** The list as one text: two that are equal need no second write. */
const signature = () => JSON.stringify(recordOf(state.entries, state.entries.map((entry) => entry.id)));

// ---------------------------------------------------------------- what is said of it

const BEHIND = {
  full: 'Your last changes are not kept: no room in this browser.',
  elsewhere: 'Your last changes are not kept: another tab keeps its PDFs here.',
  refused: 'Your last changes are not kept: the browser refused.',
};
const NOT_KEPT = {
  full: (bytes) => `Not kept: no room in this browser for ${formatSize(bytes)}.`,
  elsewhere: () => 'Not kept: another tab keeps its PDFs on this device.',
  refused: () => 'Not kept: this browser does not allow it here.',
};
/** At the switch: what needs an action or a warning; nothing where there is none. */
function warning(how) {
  if (how === 'failed') return keep.refusal;
  // Something else is kept: said before the switch is touched, so that it is plain which list is the kept one.
  if (how === 'off') return keep.other ? `Kept so far: ${whatOf(keep.other)}. Not these PDFs.` : '';
  if (how === 'behind') return BEHIND[keep.failure] ?? BEHIND.refused;
  return '';
}

/** In the footer, while the list is kept: how much, and who can open it. */
function notice(how) {
  if (!keep.on) return '';
  if (how === 'writing') return 'Keeping…';
  // How much of the list as it stands is kept is not known then.
  if (how === 'behind') return 'Anyone who uses this browser can open what is kept on this device.';
  const bytes = state.entries.reduce((sum, entry) => sum + entry.size, 0);
  // Nothing of a file: the PDFs are kept, and the dot on "Save" says whether the work is saved.
  return `Kept on this device: ${pdfs(state.entries.length)}, ${formatSize(bytes)}. Anyone who uses this browser can open them.`;
}

/** Written only when it changes: it is announced. */
const put = (element, text) => { if (element.textContent !== text) element.textContent = text; };

/** Draws the switch and what is said of it, and "Save" with them: its question on leaving follows what is kept. */
function draw() {
  box.hidden = !supported();
  const how = !keep.on ? (keep.refusal ? 'failed' : 'off') : keep.failure ? 'behind' : keep.pending ? 'writing' : 'on';
  box.dataset.state = how;
  toggle.setAttribute('aria-checked', String(keep.on));
  retry.hidden = how !== 'behind';
  // Said where it is pressed: in a kept list it takes the PDFs from the device too.
  byTest('remove-all').title = keep.on ? 'Removes all PDFs from the list and from this device. “Undo” brings them back.' : '';
  put(note, warning(how));
  put(line, notice(how));
  // Described by what is said of it now; where nothing is, by its title.
  const said = note.textContent ? note : keep.on ? line : null;
  if (said) toggle.setAttribute('aria-describedby', said.id);
  else toggle.removeAttribute('aria-describedby');
  drawSave();
}

// ---------------------------------------------------------------- writing

/** One write or removal after the other. */
let queue = Promise.resolve();
/** Resolves when nothing is being written or removed. */
export const settled = () => queue;
const then = (run) => {
  queue = queue.then(run).catch((error) => console.error(error));
  return queue;
};
let timer = 0;

/** True while a write that reads the store or the PDFs first is under way: nothing else is written into it. */
let writing = false;
async function writeNow() {
  if (keep.on) await writeList();
}

/** The highest revision handed to the store, written or not. */
let sent = 0;
/** The keys of the bytes in the store, as far as this tab wrote them. */
let inStore = new Set();
/** The record that is on its way alone: the list it is of, and the promise of {@link recordAlone}. */
let onWay = null;

/**
 * A kept list was opened: the bytes of its PDFs are in the store, so that every change from the
 * first on writes the record alone, also one in the moment before the tab closes.
 */
export async function opened({ pdfs }) {
  inStore = new Set(pdfs.map(({ key }) => key));
  await connect();
}

/**
 * The record alone, where no PDF was added (a name, a group, the sections, the place, a PDF
 * removed, whose bytes go with it) and the bytes of every PDF are in the store: put before
 * anything is awaited, and finished by the browser without this page, so that a tab closed in
 * that moment has it. Null where it cannot be done so; else the promise tells whether it was written.
 */
function recordAlone() {
  const list = [...state.entries];
  if (writing || keep.failure || keep.rev === null || keep.replace || !list.every((entry) => entry.probed && entry.stored !== undefined)) return null;
  const now = signature();
  if (onWay?.now === now) return onWay.written;
  const rev = Math.max(keep.rev, sent) + 1;
  const keys = list.map((entry) => entry.stored);
  const put = writeLast(recordOf(list, keys), rev, [...inStore].filter((key) => !keys.includes(key)));
  if (!put) return null;
  sent = rev;
  inStore = new Set(keys);
  const written = put.then((ok) => {
    if (onWay?.written === written) onWay = null;
    // Not of a list that was switched off or emptied meanwhile, and not over a later one.
    if (ok && keep.on && keep.rev !== null && rev > keep.rev) Object.assign(keep, { rev, written: now });
    return ok;
  });
  onWay = { now, written };
  return written;
}

/**
 * The tab is hidden or closed with a change pending: where only the record changed, it is
 * written at once, without waiting for anything; else as usual, as far as the browser lets it.
 */
function lastMoment() {
  if (!keep.on) return;
  changed();
  if (!keep.pending) return;
  const written = recordAlone();
  if (!written) return void flush();
  clearTimeout(timer);
  // The tab may only have been hidden: then the page says what came of it.
  void then(async () => {
    await written;
    keep.pending = signature() !== keep.written;
    if (keep.pending) timer = setTimeout(flush, WAIT);
  }).then(draw);
}

async function writeList() {
  // The sections of a PDF are told by its page count: nothing is written of a list half read.
  await Promise.all(state.entries.map((entry) => entry.done));
  if (!keep.on || state.entries.length === 0) return;
  const list = [...state.entries];
  const now = signature();
  if (now === keep.written) {
    Object.assign(keep, { pending: false, failure: null });
    return;
  }
  // Without the bytes where they are there; with them, or where that failed, the store is read first.
  if (!(await recordAlone())) await writeWhole(list, now);
  // What changed while it was written is written next.
  keep.pending = keep.failure === null && signature() !== keep.written;
  if (keep.pending) timer = setTimeout(flush, WAIT);
}

/** The PDFs that are not in the store, and the record with them. */
async function writeWhole(list, now) {
  writing = true;
  try {
    const expect = keep.replace ? 'any' : keep.rev;
    const { rev, keys } = await write({ files: list.map(({ file, stored }) => ({ file, stored })), make: (stored) => recordOf(list, stored), expect });
    // Not of a PDF removed meanwhile: its key may be another's by the time "Undo" brings it back.
    list.forEach((entry, at) => { if (state.entries.includes(entry)) entry.stored = keys[at]; });
    Object.assign(keep, { rev, written: now, failure: null, replace: false });
    inStore = new Set(keys);
  } catch (error) {
    Object.assign(keep, { failure: error instanceof KeepError ? error.why : 'refused', failed: now });
  } finally {
    writing = false;
  }
}

/** Writes what is pending now. */
function flush() {
  clearTimeout(timer);
  return then(writeNow).then(draw);
}

/** A kept list was emptied: nothing of it stays in the store. "Undo" brings the PDFs back, and they are kept again. */
function emptied() {
  clearTimeout(timer);
  Object.assign(keep, { on: false, pending: false, failure: null, emptied: new Set(keep.list) });
  void then(clear);
}

/** PDFs are in the list again after it was emptied: those taken back are kept again; others are a new list. */
function filled() {
  const back = state.entries.some((entry) => keep.emptied.has(entry));
  keep.emptied = null;
  if (!back) return dropLock();
  Object.assign(keep, { on: true, rev: null, written: null });
}

let ticker = 0;
/** The place in the PDF shown is looked at now and then, and written when it changed: only while the list is kept. */
function tick() {
  if (keep.on === (ticker !== 0)) return;
  if (keep.on) ticker = setInterval(() => { if (state.view === 'deck' && !document.hidden) changed(); }, PLACE_MS);
  else ticker = clearInterval(ticker) ?? 0;
}

/** The list, the work or the view changed: where the list is kept, the change is written soon. */
export function changed() {
  // The start page offers what is kept.
  if (state.view === 'empty') keep.offer?.();
  if (keep.emptied && state.entries.length > 0) filled();
  // What left the kept list is not in the store, where its key goes to the next PDF: brought back, it is written anew.
  if (keep.on) for (const entry of keep.list) if (!state.entries.includes(entry)) delete entry.stored;
  if (keep.on && state.entries.length === 0) emptied();
  tick();
  if (!keep.on) return draw();
  keep.list = [...state.entries];
  const now = signature();
  // Nothing new; or the very list that could not be written, which "Try again" writes.
  if (now === (keep.failure ? keep.failed : keep.written) && !keep.pending) return draw();
  keep.pending = true;
  clearTimeout(timer);
  timer = setTimeout(flush, WAIT);
  draw();
}

// ---------------------------------------------------------------- the switch

/** Forgets what was written under which key: the store is empty, or another list's. */
const unstored = () => { for (const entry of state.entries) delete entry.stored; };

async function switchOn(replace) {
  if (!(await takeLock())) {
    keep.refusal = NOT_KEPT.elsewhere();
    return draw();
  }
  // The browser is asked to hold on to it. Firefox asks the reader, who may answer late or
  // never: nothing waits for the answer, and what is kept is kept either way.
  try {
    navigator.storage?.persist?.()?.catch(() => {});
  } catch {
    // No such question in this browser.
  }
  unstored();
  Object.assign(keep, { on: true, rev: null, written: null, pending: true, failure: null, refusal: null, replace });
  keep.list = [...state.entries];
  tick();
  draw();
  await flush();
  // The first write failed: nothing is kept of this list, and the switch says so.
  if (keep.failure && keep.rev === null) {
    const bytes = state.entries.reduce((sum, entry) => sum + entry.size, 0);
    Object.assign(keep, { on: false, pending: false, refusal: (NOT_KEPT[keep.failure] ?? NOT_KEPT.refused)(bytes), failure: null, replace: false });
    dropLock();
    keep.other = await look();
  } else keep.other = null;
  tick();
  draw();
}

async function switchOff() {
  clearTimeout(timer);
  Object.assign(keep, { on: false, pending: false, failure: null, refusal: null, other: null });
  tick();
  draw();
  await then(clear);
  unstored();
  dropLock();
  say('No longer kept on this device.');
}

function closeAsk(focus) {
  ask.hidden = true;
  if (focus) toggle.focus();
}

/** Something else is kept: the question names both, and both answers are as easy. */
function askReplace() {
  const one = state.entries.length === 1;
  byTest('keep-replace').textContent = one ? 'Keep this' : 'Keep these';
  byTest('keep-ask-text').textContent = `Keep ${one ? 'this PDF' : `these ${pdfs(state.entries.length)}`} instead of ${whatOf(keep.other)}? `
    + (keep.other.unreadable ? 'That is removed from this device.' : keep.other.count === 1 ? 'That one is removed from this device.' : 'Those are removed from this device.');
  ask.hidden = false;
  byTest('keep-cancel').focus();
}

let busy = false;
/** One thing at a time: a second press while the first is at work does nothing. */
async function once(run) {
  if (busy) return;
  busy = true;
  try {
    await run();
  } finally {
    busy = false;
  }
}

if (supported()) {
  toggle.addEventListener('click', () => once(async () => {
    if (keep.on) return switchOff();
    if (!ask.hidden) return closeAsk(false);
    keep.refusal = null;
    keep.other = await look();
    draw();
    return keep.other ? askReplace() : switchOn(false);
  }));
  byTest('keep-replace').addEventListener('click', () => once(() => {
    closeAsk(true);
    return switchOn(true);
  }));
  byTest('keep-cancel').addEventListener('click', () => closeAsk(true));
  ask.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    closeAsk(true);
  });
  retry.addEventListener('click', () => {
    keep.pending = true;
    draw();
    void flush();
  });

  Object.assign(keepHooks, {
    changed,
    also: (count) => (keep.on ? `, also from this device. Your ${count === 1 ? 'file stays' : 'files stay'} untouched` : ''),
    safe: () => keep.on && !keep.pending && !keep.failure,
    behind: () => keep.on && keep.failure !== null,
  });
  document.addEventListener('sectile-work', changed);
  document.addEventListener('visibilitychange', () => { if (document.hidden) lastMoment(); });
  window.addEventListener('pagehide', lastMoment);
}
draw();

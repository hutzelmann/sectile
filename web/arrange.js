// The arrangement the visitor made of the PDFs: their order in a group, which group a PDF is
// in, what a group is called. In memory only; the latest thing the visitor did wins over what
// a sections file says.
import { nameKey } from './sectile.js';
import { memberTitle, stemOf } from './collection.js';
import { blocks, entryById, state } from './state.js';

let made = 0;

/** What each PDF was called in a group it was in, by its id: it is called so again when it comes back. */
const called = new Map();

/** The words of a name that something follows, each with the separator after it. */
const wordsOf = (name) => name.match(/[^\s_.-]*[\s_.-]/g) ?? [];

/**
 * What a PDF is called in a group it is moved into: what it was called in a group before, else
 * its file name without what it shares with the names beside it and without a number in front.
 */
function titleAmong(id, names) {
  const name = memberTitle(entryById(id).name);
  if (called.has(id)) return called.get(id);
  // Compared word by word: one letter may be one character in one name and two in another.
  const own = wordsOf(name);
  const shared = Math.min(own.length, ...names.map(memberTitle).map((other) => {
    const theirs = wordsOf(other).map(nameKey);
    let at = 0;
    while (at < own.length && nameKey(own[at]) === theirs[at]) at++;
    return at;
  }));
  // Up to the start of the word in which the names part.
  const cut = own.slice(0, shared).join('').length;
  const rest = name.slice(cut).replace(/^[\s_.-]*\d+[\s_.-]*/, '').replace(/[_-]+/g, ' ').trim();
  return names.length > 0 && cut > 0 && rest ? rest : name;
}

/** Every block of the list, also a group that holds no PDF yet. */
const all = () => blocks(true);
const blockOf = (id) => all().find((block) => block.entries.some(({ entry }) => entry.id === id));
const grouped = (block) => block?.kind === 'lecture';
const groupOf = (key) => all().find((block) => grouped(block) && block.key === key);
const fresh = (title, members) => state.pinned[state.pinned.push({ key: `own:${++made}`, title, typed: false, members }) - 1];

/** What a sections file said of this group holds no longer: by that file its PDFs are in none. */
function unsay({ by, sources }) {
  const file = state.lectureFile;
  if (by !== 'sections' || !file) return;
  const names = new Set(sources.map(({ name }) => stemOf(name)));
  state.lectureFile = { ...file, files: file.files.map((block) => (block.file !== null && names.has(stemOf(block.file)) ? { ...block, group: '' } : block)) };
}

/** The block as a group of the visitor's: made now, from what the block holds, or brought up to it. */
function pin(block) {
  const members = block.entries.map(({ entry }, i) => ({ id: entry.id, title: block.lecture.sources[i].title }));
  // Also where it had no title there: then its card says what the PDF says itself, as before.
  for (const { id, title } of members) called.set(id, title);
  let group = state.pinned.find((one) => one.key === block.key);
  if (!group) {
    // What a sections file called it stays its name; from now on the visitor says what is in it.
    group = Object.assign(fresh(block.lecture.title, members), { said: block.lecture.by === 'sections' });
    unsay(block.lecture);
  }
  group.members = members;
  return group;
}

/** Takes a PDF out of its group. The group stays with its name, also without a PDF: the way back. */
export function leave(id) {
  const block = blockOf(id);
  if (!grouped(block)) return;
  const group = pin(block);
  group.members = group.members.filter((member) => member.id !== id);
}

/** Moves a PDF by one place within its group. */
export function shift(id, by) {
  const block = blockOf(id);
  if (!grouped(block)) return;
  const { members } = pin(block);
  const from = members.findIndex((member) => member.id === id);
  const to = from + by;
  if (to < 0 || to >= members.length) return;
  members.splice(to, 0, ...members.splice(from, 1));
}

/** Puts a PDF into the group of this key, before the PDF `before` or at its end. Returns the key the group has then. */
export function place(id, key, before = null) {
  const target = groupOf(key);
  if (!target || id === before) return key;
  // The group moved into is the visitor's from now on; found first, as leaving renames the one left.
  const group = pin(target);
  if (group.members.some((member) => member.id === id)) group.members = group.members.filter((member) => member.id !== id);
  else leave(id);
  const at = before === null ? -1 : group.members.findIndex((member) => member.id === before);
  const beside = group.members.map((member) => entryById(member.id)?.name).filter(Boolean);
  group.members.splice(at < 0 ? group.members.length : at, 0, { id, title: titleAmong(id, beside) });
  return group.key;
}

/** Begins a group: with this PDF, to move others into, or with none. Returns its key. */
export function begin(id = null) {
  if (id !== null) leave(id);
  return fresh(null, id === null ? [] : [{ id, title: memberTitle(entryById(id).name) }]).key;
}

/**
 * Takes what a block suggests: its PDFs become the group they would be, in that order and
 * under those titles and numbers, or join the group they continue. Returns the key of the group.
 */
export function gather(block) {
  const { title, sources, joins } = block.suggests;
  const ids = new Map(block.entries.map(({ entry }) => [entry.name, entry.id]));
  if (joins) return sources.reduce((key, { name }) => place(ids.get(name), key), joins);
  return fresh(title, sources.map(({ name, key, title: called }) => ({ id: ids.get(name), key, title: called }))).key;
}

/** A list kept before groups were the reader's to make names none: what the names made a group then is one now. */
export function gatherAll() {
  for (let block; (block = blocks().find((one) => one.key?.startsWith('suggested:')));) gather(block);
}

/** Dissolves a group: its PDFs stand among the others. One that holds none is removed. */
export function ungroup(key) {
  const block = groupOf(key);
  if (!block) return false;
  const group = pin(block);
  state.pinned = state.pinned.filter((one) => one !== group);
  return true;
}

/** Calls a group what the visitor typed; nothing typed gives it back what it was called. */
export function rename(key, title) {
  const block = groupOf(key);
  if (!block) return null;
  const group = pin(block);
  const typed = title.replace(/\s+/g, ' ').trim();
  if (typed) Object.assign(group, { title: typed, typed: true });
  return group.key;
}

/**
 * A sections file that names several PDFs came after: for those PDFs it is the latest word. A
 * group the visitor gave a name stays as they arranged and called it.
 */
export function yieldTo(names) {
  const said = new Set(names.map(stemOf));
  const named = (id) => said.has(stemOf(entryById(id)?.name ?? ''));
  state.pinned = state.pinned.filter((group) => group.typed || !group.members.some(({ id }) => named(id)));
}

/** The arrangement as it stands, and which state of the reader's work it is; calling what is returned brings both back. */
export function snapshot() {
  const copy = ({ pinned, lectureFile, work }) => ({
    pinned: pinned.map((group) => ({ ...group, members: group.members.map((member) => ({ ...member })) })), lectureFile, work,
  });
  const before = copy(state);
  // Copied again: what is done after it must not change what is brought back a second time.
  return () => Object.assign(state, copy(before));
}

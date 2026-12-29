// Everything the list knows beyond the PDFs themselves, as one sections file: what the PDFs and
// their groups are called, which belong together, what they are, and the sections added. The
// page keeps nothing; this file, added again with the PDFs, brings it all back.
import { formatSections } from './sectile.js';
import { COUNTED, sectionsFor, stemOf, tagsFor } from './collection.js';
import { byTest } from './dom.js';
import { say } from './status.js';
import { blocks, canOpen, keepHooks, state } from './state.js';
import { allButton } from './viewer.js';

/** Whether there is anything a file would keep: sections, names or groups the PDFs do not hold. */
const known = () => state.sections.size > 0 || state.pinned.some((group) => group.members.length > 0) || state.work !== 0;

/** Whether the reader did something that only a file keeps, and has not saved it since. */
export const unsaved = () => state.entries.length > 0 && state.work !== state.saved;

/** Where the work stands: nothing a file would keep, not saved, or saved. */
const workState = () => (unsaved() ? 'unsaved' : known() ? 'saved' : 'none');

const button = byTest('save-all');
const USE = 'Add that file next time together with the PDFs.';
const WHAT = {
  none: 'Nothing to save yet. Names, groups, order, sections and tags you add here can be saved as one file.',
  unsaved: `Not saved yet. Saves names, groups, order, added sections and tags as one file. ${USE}`,
  saved: `Saves names, groups, order, added sections and tags as one file. ${USE}`,
};

/** The browser asks before the page is left or reloaded: only while there is work not saved. */
function ask(event) {
  event.preventDefault();
  // For browsers that ask only when this is set.
  event.returnValue = true;
}

/**
 * "Save" says where the work stands: nothing to save, not saved (a dot, and the words in its
 * name), or saved. The question on leaving is there exactly as long as the dot.
 */
export function drawSave() {
  const what = workState();
  button.dataset.state = what;
  // Kept in the browser is not saved: the dot stays, and the words say both.
  const kept = keepHooks.safe();
  const meanwhile = kept && what === 'unsaved';
  button.title = meanwhile ? `Kept on this device, and in no file yet. ${WHAT.saved}` : WHAT[what];
  button.setAttribute('aria-disabled', String(what === 'none'));
  // The name begins with the word shown, and says what the dot says.
  if (what === 'unsaved') button.setAttribute('aria-label', 'Save: not saved yet');
  else button.removeAttribute('aria-label');
  // While a PDF is shown, the way to the list carries the same dot: "Save" is there.
  allButton.dataset.state = what;
  allButton.title = meanwhile ? 'All PDFs: your changes are kept on this device and in no file yet, “Save” is there'
    : what === 'unsaved' ? 'All PDFs: your changes are not saved yet, “Save” is there' : 'All PDFs';
  allButton.setAttribute('aria-label', what === 'unsaved' ? 'All PDFs: not saved yet' : 'All PDFs');
  // Leaving loses nothing while everything is kept on this device; it does where a change could not be kept.
  if ((what === 'unsaved' && !kept) || keepHooks.behind()) window.addEventListener('beforeunload', ask);
  else window.removeEventListener('beforeunload', ask);
}

/** What each group is written as: its name, or "Group 2" where it has none or shares it. */
function groupNames(groups) {
  const names = new Map();
  groups.forEach((block, at) => {
    const taken = [...names.values()];
    const name = COUNTED.test(block.name) ? `Group ${at + 1}` : block.name;
    names.set(block, taken.includes(name) ? `${name} (${at + 1})` : name);
  });
  return names;
}

/** The sections file of the list as it stands: `title` of the whole where all PDFs are one group, and its `text`. */
function everything() {
  const all = blocks();
  const groups = all.filter((block) => block.kind === 'lecture');
  const listed = all.flatMap((block) => block.entries.map((item, at) => ({ block, entry: item.entry, source: block.kind === 'lecture' ? block.lecture.sources[at] : null })))
    .filter(({ entry }) => canOpen(entry) && entry.pages);
  const one = groups.length === 1 && listed.every(({ block }) => block === groups[0]);
  const names = groupNames(groups);
  const files = listed.map(({ block, entry, source }) => {
    const kept = state.sections.get(stemOf(entry.name));
    return {
      file: entry.name, pages: entry.pages, title: kept?.title ?? source?.title ?? null, kind: kept?.kind ?? null,
      // One group of all is the whole; else each PDF says where it belongs, or that it stands alone.
      ...(one || listed.length < 2 ? {} : { group: names.get(block) ?? '' }),
      tags: tagsFor(state.sections, { name: entry.name, pages: entry.pages, alone: false }),
      items: sectionsFor(state.sections, { name: entry.name, pages: entry.pages, alone: false })?.items ?? [],
    };
  });
  const title = one && !COUNTED.test(groups[0].name) ? groups[0].name : null;
  return { title, text: formatSections({ title, files }) };
}

/**
 * What "Keep on this device" keeps of the work: the list as "Save" would write it. Of two PDFs or
 * more always, so that it says which are a group and which are not; null only where there is nothing to say.
 */
export const workText = () => (known() || state.entries.length > 1 ? everything().text : null);

function save() {
  if (button.dataset.state === 'none') return say(WHAT.none);
  const { title, text } = everything();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  link.download = `${(title ?? 'sectile').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'sectile'}.sections.txt`;
  link.click();
  state.saved = state.work;
  drawSave();
  // Where the list is kept on this device, that the work is in a file now is kept too.
  keepHooks.changed();
  // The one place that says how the work comes back: it stays until it is closed.
  say(`Saved as “${link.download}”. Add it next time together with the PDFs.`, null, true, () => button.focus());
  // The download may still be reading the address.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

button.addEventListener('click', save);

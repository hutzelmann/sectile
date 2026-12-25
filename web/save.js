// Everything the list knows beyond the PDFs themselves, as one sections file: what the PDFs and
// their groups are called, which belong together, what they are, and the sections added. The
// page keeps nothing; this file, added again with the PDFs, brings it all back.
import { formatSections } from './sectile.js';
import { sectionsFor, stemOf } from './collection.js';
import { byTest } from './dom.js';
import { say } from './status.js';
import { blocks, canOpen, state } from './state.js';

/** A group called by its count has no name to write down. */
const NEUTRAL = /^\d+ PDFs?$/;

/** Whether there is anything a reload would forget. */
export const known = () => state.sections.size > 0 || state.pinned.length > 0;

/** What each group is written as: its name, or "Group 2" where it has none or shares it. */
function groupNames(groups) {
  const names = new Map();
  groups.forEach((block, at) => {
    const taken = [...names.values()];
    const name = NEUTRAL.test(block.name) ? `Group ${at + 1}` : block.name;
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
      items: sectionsFor(state.sections, { name: entry.name, pages: entry.pages, alone: false })?.items ?? [],
    };
  });
  const title = one && !NEUTRAL.test(groups[0].name) ? groups[0].name : null;
  return { title, text: formatSections({ title, files }) };
}

function save() {
  const { title, text } = everything();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  link.download = `${(title ?? 'sectile').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'sectile'}.sections.txt`;
  link.click();
  say(`Saved as “${link.download}”. Add it next time together with the PDFs.`);
  // The download may still be reading the address.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

for (const id of ['save-all', 'proposal-save']) byTest(id).addEventListener('click', save);

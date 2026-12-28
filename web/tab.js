// The title of the tab: what is open, so that tabs, and the entries of the browser's history,
// can be told apart. It names PDFs and pages; the address and the state of the history name none.
import { calledBy } from './sectile.js';
import { stemOf } from './collection.js';
import { pagesShown } from './headings.js';
import { blocks, entryById, lectureByKey, state } from './state.js';

const PLAIN = 'sectile';
/** A part of a title is at most this long: what differs comes first and stays readable in a narrow tab. */
const LONGEST = 48;

/** A long part cut at a word, with an ellipsis. */
function cut(text, longest = LONGEST) {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= longest) return line;
  const head = line.slice(0, longest - 1);
  const at = head.lastIndexOf(' ');
  return `${(at > longest / 2 ? head.slice(0, at) : head).replace(/[\s,;:.–-]+$/, '')}…`;
}

const titled = (...parts) => [...parts.filter(Boolean).map((part) => cut(part)), PLAIN].join(' - ');
const count = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;

/** The list: its one group by name, else how much there is. */
function ofList() {
  const all = blocks();
  const groups = all.filter((block) => block.kind === 'lecture');
  const pdfs = all.reduce((sum, block) => sum + block.entries.length, 0);
  if (pdfs === 0) return PLAIN;
  if (groups.length === 1 && groups[0].entries.length === pdfs) return titled(groups[0].name);
  return titled(groups.length > 0 ? `${count(groups.length, 'group')}, ${count(pdfs, 'PDF')}` : count(pdfs, 'PDF'));
}

/** What is open, by name, and how large it is. */
function opened() {
  if (typeof state.open !== 'number') {
    const group = lectureByKey(String(state.open).slice('lecture:'.length));
    return group ? { name: group.name, size: count(group.entries.length, 'PDF') } : null;
  }
  const entry = entryById(state.open);
  if (!entry) return null;
  const block = blocks().find((one) => one.entries.some((item) => item.entry === entry));
  const at = block.entries.findIndex((item) => item.entry === entry);
  const { label, read } = block.entries[at];
  // What a sections file calls it, what it is called in its group, the title read from it, else its file name.
  const name = state.sections.get(stemOf(entry.name))?.title ?? (block.kind === 'lecture' ? block.lecture.sources[at].title : null)
    ?? (read ? label : entry.name.replace(/\.pdf$/i, ''));
  return { name, size: entry.pages ? count(pagesShown(entry), 'page') : null };
}

/** The page shown enlarged or presented: its number as on its card, and its title where it has one. */
const ofPage = ({ number, title, readTitle }) => {
  const called = calledBy(title, readTitle);
  return called ? `${number} ${called}` : `Page ${number}`;
};

/**
 * Writes the title for what the page shows now; `page` is the detail of the viewer's
 * `pagechange`, or null where no page is shown enlarged.
 */
export function drawTab(page = null) {
  const open = state.view === 'deck' ? opened() : null;
  const title = state.view === 'list' ? ofList()
    : !open ? PLAIN
      : page ? titled(ofPage(page), open.name) : titled(open.name, open.size);
  // Written only when it changes: the steps of one slide are one title.
  if (document.title !== title) document.title = title;
}

// A tab that is closed or left leaves the plain name; one that comes back says again what it shows.
window.addEventListener('pagehide', () => { document.title = PLAIN; });
window.addEventListener('pageshow', (event) => {
  if (event.persisted) drawTab(document.querySelector('main sectile-viewer:not([hidden])')?.current ?? null);
});

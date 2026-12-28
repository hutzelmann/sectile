// Sections for the PDFs of the list through an AI assistant: the offer above the PDFs, the
// dialog with the steps, what an answer brought with the way to take it back, and the way to
// change or remove sections that were added.
import { answerSummary, readAnswer, sectionsPrompt } from './sectile.js';
import { snapshot } from './arrange.js';
import { keepSections, stemOf } from './collection.js';
import { $, byTest } from './dom.js';
import { ownSections } from './headings.js';
import { drawShelves } from './list.js';
import { keepText } from './sections.js';
import { drawSave } from './save.js';
import { blocks, canOpen, state, touch } from './state.js';
import { hush, say, toNote } from './status.js';

const dialog = $('#ask');
const ask = dialog.querySelector('sectile-ask');
const also = $('#ask-also');

/** Whether sections were added for a PDF: they are not in it, and can be changed or removed. */
export const hasAdded = (entry) => (state.sections.get(stemOf(entry.name))?.lines.length ?? 0) > 0;

/** The PDFs that have no sections: none of their own, and none added. */
const lacking = () => state.entries.filter((entry) => entry.probed && canOpen(entry) && entry.pages
  && !ownSections(entry) && !hasAdded(entry));

/** One PDF by the name it has in the list, several by their number: "“Tides”" or "the 2 PDFs without them". */
function whichOf(entries, which) {
  if (entries.length !== 1) return `the ${entries.length} PDFs ${which}`;
  const [{ name }] = entries;
  return `“${state.sections.get(stemOf(name))?.title ?? name}”`;
}

/** The ids of the PDFs whose added sections the dialog changes; null where it adds sections. */
let changing = null;

/**
 * The line above the PDFs: the offer where something can be gained, saying where the visitor
 * is in it; where sections were added, the quiet way to change them.
 */
export function drawOffer() {
  const gain = lacking().length > 0 || (state.asked && !changing);
  const have = state.entries.filter((entry) => canOpen(entry) && hasAdded(entry));
  const button = byTest('ask-open');
  $('#gain').hidden = !gain && have.length === 0;
  $('#gain p').hidden = !gain;
  button.classList.toggle('quiet', !gain);
  // Where some PDFs lack sections and others had theirs added, each of the two buttons says which PDFs it is for.
  const mixed = gain && have.length > 0 && !state.asked;
  button.textContent = state.asked ? 'Paste the answer' : mixed ? `Add sections for ${whichOf(lacking(), 'without them')}` : gain ? 'Add sections with an AI assistant' : 'Change sections';
  button.onclick = () => open(state.asked ? changing : gain ? null : have.map((entry) => entry.id));
  // Some PDFs lack sections and others had theirs added: the way to change those stays beside the offer.
  const change = byTest('ask-change');
  change.hidden = !mixed;
  change.textContent = `Change sections of ${whichOf(have, 'that have them')}`;
  change.onclick = () => open(have.map((entry) => entry.id));
  drawSave();
}

/** Out of the page while a PDF is shown: the viewer has the same steps for it. What was pasted stays. */
export function stowAsk() {
  ask.remove();
}

/**
 * The PDFs the prompt speaks of: those without sections, and beside them the others, of which
 * only what they are called, what they are and where they belong is asked.
 */
function askedPdfs() {
  const lack = new Set(lacking());
  // One that has its sections and was named by an answer before has nothing left to ask.
  const all = state.entries.filter((entry) => entry.probed && canOpen(entry) && entry.pages && (lack.has(entry) || !state.sections.has(stemOf(entry.name))));
  return all.map(({ name, pages }, at) => ({ name, pages, ...(lack.has(all[at]) ? {} : { sectioned: true }) }));
}

const counted = (count) => (count === 1 ? '1 PDF' : `${count} PDFs`);

/** What an answer brought, in one short sentence; `groups`: how many groups it made. */
function saidOf({ fits, named }, groups) {
  if (changing) return `Sections of ${counted(fits.length)} replaced.`;
  const parts = [...(fits.length > 0 ? [`sections for ${counted(fits.length)}`] : []), ...(named.pdfs.length > 0 ? [`titles for ${counted(named.pdfs.length)}`] : []),
    ...(groups > 0 ? [groups === 1 ? '1 group' : `${groups} groups`] : [])];
  return `Added ${parts.join(', ')}.`;
}

/** What the dialog says first: what is gained, and for which PDFs where not all of the list are asked about. */
function leadOf(pdfs) {
  const GAIN = 'chapters, a table of contents, and sections you can collapse.';
  const lack = pdfs.filter((pdf) => !pdf.sectioned);
  const all = state.entries.filter((entry) => canOpen(entry)).length;
  if (lack.length === all || lack.length === 0) return `Your PDFs get ${GAIN}`;
  return lack.length === 1 ? `${lack[0].name} has no sections yet: it gets ${GAIN}` : `${lack.length} of your ${all} PDFs have no sections yet: they get ${GAIN}`;
}

/** The dialog for these PDFs: `ids` of those whose added sections are changed, or null to add sections. */
function open(ids = null) {
  // A note about what was added has been read by now, and would lie over the steps.
  hush();
  if (!ask.isConnected) dialog.insertBefore(ask, also);
  // A prompt that was copied stays the one the answer is for.
  if (!state.asked || String(ids) !== String(changing)) prepare(ids);
  drawAlso();
  dialog.showModal();
  void ask.focusStep();
}

/** Writes the prompt and the words of the dialog for what it is opened for. */
function prepare(ids) {
  changing = ids;
  state.asked = false;
  ask.text = '';
  ask.copied = false;
  // Sections that were added are asked for again; else of a PDF that has its own only the header lines.
  const pdfs = ids ? state.entries.filter((entry) => ids.includes(entry.id)).map(({ name, pages }) => ({ name, pages, added: true })) : askedPdfs();
  ask.pdfs = pdfs;
  $('#ask-title').textContent = `${ids ? 'Change' : 'Add'} sections with an assistant`;
  $('#ask-lead').hidden = Boolean(ids);
  $('#ask-lead').textContent = leadOf(pdfs);
  $('#ask-change').hidden = !ids;
  $('#ask-several').hidden = Boolean(ids) || pdfs.length < 2;
  if (ids) {
    const one = pdfs.length === 1;
    $('#ask-change p').textContent = `${one ? pdfs[0].name : `${pdfs.length} PDFs`}: the sections were added here. A new answer replaces ${one ? 'them' : 'those of the PDFs it names'}: what you changed in them by hand is lost.`;
    byTest('ask-remove').textContent = one ? 'Remove sections' : `Remove the sections of all ${pdfs.length}`;
  }
  // Known to belong together only where the list shows all of them as one group.
  const names = new Set(pdfs.map(({ name }) => name));
  const one = blocks().some((block) => block.kind === 'lecture' && block.entries.filter(({ entry }) => names.has(entry.name)).length === names.size);
  ask.prompt = sectionsPrompt(pdfs.map(({ name, pages, sectioned }) => ({ name, facts: { pages }, sectioned })), { has: 'pdfs', related: one ? 'one' : 'open' });
  drawOffer();
}

/** Changes or removes the sections added for the PDFs of these ids: the menu of a card leads here. */
export const changeSections = (ids) => open(ids);

/** The list as it stands; calling what is returned brings it back. */
function snap() {
  const arranged = snapshot();
  const kept = { sections: state.sections, lectureFile: state.lectureFile };
  return () => { arranged(); Object.assign(state, kept); };
}

const toPrimary = () => (byTest('open-only').hidden ? byTest('lecture-open') ?? byTest('add') : byTest('open-only')).focus();

/**
 * Says in the status line what was done, between the list as it was (`back`) and as it is
 * (`forth`). The line stays until it is closed or something else is done, with "Undo", and
 * after that "Redo".
 */
function tell(said, back, forth) {
  // The line stands at the lower edge of the window: the focus on its buttons must not scroll the list.
  const show = (words, label, to) => {
    drawShelves();
    say(words, { label, testId: label.toLowerCase(), run: to }, true, toPrimary);
  };
  const undo = () => { back(); show('Undone.', 'Redo', redo); byTest('redo').focus({ preventScroll: true }); };
  const redo = () => { forth(); show(said, 'Undo', undo); byTest('undo').focus({ preventScroll: true }); };
  show(said, 'Undo', undo);
  // The line is read, and the next Tab is on "Undo".
  toNote();
}

/** A new answer for PDFs that have added sections: it replaces these, and changes nothing else of the list. */
function replace(text, fits) {
  const taken = keepSections(new Map(), text);
  if (taken.problem) return;
  const fitting = new Set(fits.map(({ name }) => stemOf(name)));
  const next = new Map(state.sections);
  for (const [stem, block] of taken.kept) {
    const old = next.get(stem);
    if (old && fitting.has(stem)) next.set(stem, { ...old, pages: block.pages, lines: block.lines, title: block.title ?? old.title, kind: block.kind ?? old.kind });
  }
  state.sections = next;
}

/** A sections file read in the place of the PDFs' bookmarks: taken as a whole, without entries nobody asked for. */
function take(text, before) {
  keepText(text);
  // A PDF that has its sections was asked for its header lines: entries for it are not taken.
  const kept = new Map(state.sections);
  for (const { name, sectioned } of ask.pdfs) {
    const block = kept.get(stemOf(name));
    if (sectioned && block && !before.has(stemOf(name))) kept.set(stemOf(name), { ...block, lines: [] });
  }
  // What the answer says of a PDF it was not asked about is not taken either: its sections stay as they were.
  const asked = new Set(ask.pdfs.map(({ name }) => stemOf(name)));
  for (const [stem, block] of before) if (!asked.has(stem)) kept.set(stem, block);
  state.sections = kept;
}

/** What the PDFs are called and which groups the list has, as it stands. */
const look = () => ({
  titles: state.entries.map((entry) => state.sections.get(stemOf(entry.name))?.title ?? null),
  groups: blocks().filter((block) => block.kind === 'lecture').map((block) => String(block.entries.map(({ entry }) => entry.id))),
});

/** Takes an answer, and returns how many PDFs it names anew and how many groups it makes. */
function use(text, fits) {
  const before = look();
  if (changing) replace(text, fits);
  else take(text, state.sections);
  const after = look();
  return { names: after.titles.filter((title, at) => title !== before.titles[at]).length, groups: after.groups.filter((group) => !before.groups.includes(group)).length };
}

/**
 * Under the steps, before the answer is used: what it changes beside the sections, and only
 * where it does. Found by using it on the list, which is put back at once.
 */
function drawAlso() {
  const read = ask.text.trim() === '' ? null : readAnswer(ask.text, ask.pdfs);
  const parts = [];
  if (read && answerSummary(read, ask.pdfs) !== null) {
    const back = snap();
    const { names, groups } = use(ask.text, read.fits);
    back();
    // Titles alone are what the answer is said to give: no second word of them.
    if (names > 0 && read.fits.length > 0) parts.push(`changes the ${names === 1 ? 'name of 1 PDF' : `names of ${names} PDFs`}`);
    if (groups > 0) parts.push(`makes ${groups === 1 ? 'a group' : `${groups} groups`}`);
  }
  also.hidden = parts.length === 0;
  also.textContent = parts.length === 0 ? '' : `Using this answer also ${parts.join(' and ')}.`;
}
ask.addEventListener('input', drawAlso);

byTest('ask-close').addEventListener('click', () => dialog.close());
ask.addEventListener('copied', (event) => {
  state.asked = event.detail;
  drawOffer();
});
ask.addEventListener('show', (event) => {
  const back = snap();
  const said = saidOf(event.detail, use(event.detail.text, event.detail.fits).groups);
  state.asked = false;
  changing = null;
  // Work of the reader that only a file keeps.
  touch();
  ask.text = '';
  dialog.close();
  tell(said, back, snap());
});
byTest('ask-remove').addEventListener('click', () => {
  const names = new Set(ask.pdfs.map(({ name }) => stemOf(name)));
  const back = snap();
  // What the PDFs are called stays: only their sections go.
  state.sections = new Map([...state.sections].map(([stem, block]) => [stem, names.has(stem) ? { ...block, lines: [] } : block]));
  state.asked = false;
  changing = null;
  touch();
  dialog.close();
  tell(`Sections of ${counted(names.size)} removed.`, back, snap());
});

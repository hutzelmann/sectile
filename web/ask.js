// Sections for the PDFs of the list through an AI assistant: the offer below the PDFs, the
// dialog with the steps, and what an answer brought, to keep or to take back as a whole.
import { buildModel, nameKey, sectionsPrompt } from './sectile.js';
import { stemOf } from './collection.js';
import { $, byTest } from './dom.js';
import { drawShelves } from './list.js';
import { takeSections } from './sections.js';
import { known } from './save.js';
import { blocks, canOpen, state } from './state.js';
import { hush } from './status.js';

const dialog = $('#ask');
const ask = dialog.querySelector('sectile-ask');

const hasHeadings = new WeakMap();
/** Whether a PDF brings sections of its own, as far as its first reading tells. */
function sectioned(entry) {
  if (!entry.heading) return true;
  if (!hasHeadings.has(entry)) hasHeadings.set(entry, buildModel(entry.heading.raw).headings.length > 0);
  return hasHeadings.get(entry);
}

/** The PDFs that have no sections: none of their own, and none added. */
const lacking = () => state.entries.filter((entry) => entry.probed && canOpen(entry) && entry.pages
  && !sectioned(entry) && !state.sections.has(stemOf(entry.name)));

/** The offer below the PDFs: only where something can be gained; it says where the visitor is in it. */
export function drawOffer() {
  $('#gain').hidden = lacking().length === 0 && !state.asked;
  byTest('ask-open').textContent = state.asked ? 'Paste the answer' : 'Get sections with an AI assistant';
  $('#keep').hidden = !known();
  const proposal = $('#proposal');
  proposal.hidden = !state.proposal;
  if (state.proposal) proposal.querySelector('p').textContent = state.proposal.said;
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

/** What an answer brought, in a sentence, and that a reload forgets it. */
function saidOf({ fits, named }) {
  const groups = new Set(named.pdfs.flatMap(({ group }) => (group ? [nameKey(group.replace(/\s+/g, ' ').trim())] : []))).size;
  const parts = [...(fits.length > 0 ? [`sections for ${counted(fits.length)}`] : []), ...(named.pdfs.length > 0 ? [`titles for ${counted(named.pdfs.length)}`] : []),
    ...(groups > 0 ? [groups === 1 ? '1 group' : `${groups} groups`] : [])];
  const see = fits.length === 0 ? '' : ` Open ${fits.length === 1 ? 'it' : 'them'} to see the table of contents.`;
  return `From the assistant: ${parts.join(', ')}.${see} Reloading the page forgets this; “Save as file” keeps it.`;
}

function open() {
  // A note about what was added has been read by now, and would lie over the steps.
  hush();
  if (!ask.isConnected) dialog.insertBefore(ask, byTest('ask-close'));
  // A prompt that was copied stays the one the answer is for.
  if (!state.asked) {
    const pdfs = askedPdfs();
    ask.pdfs = pdfs;
    $('#ask-several').hidden = pdfs.length < 2;
    // Known to belong together only where the list shows all of them as one group.
    const names = new Set(pdfs.map(({ name }) => name));
    const one = blocks().some((block) => block.kind === 'lecture' && block.entries.filter(({ entry }) => names.has(entry.name)).length === names.size);
    ask.prompt = sectionsPrompt(pdfs.map(({ name, pages, sectioned }) => ({ name, facts: { pages }, sectioned })), { has: 'pdfs', related: one ? 'one' : 'open' });
  }
  dialog.showModal();
  void ask.focusStep();
}

byTest('ask-open').addEventListener('click', open);
byTest('ask-close').addEventListener('click', () => dialog.close());
ask.addEventListener('copied', (event) => {
  state.asked = event.detail;
  drawOffer();
});
ask.addEventListener('show', async (event) => {
  const { text } = event.detail;
  const before = { sections: state.sections, lectureFile: state.lectureFile, pinned: state.pinned, alone: new Set(state.alone) };
  await takeSections([new File([text], 'answer.sections.txt', { type: 'text/plain' })]);
  // A PDF that has its sections was asked for its header lines: entries for it are not taken.
  const kept = new Map(state.sections);
  for (const { name, sectioned } of ask.pdfs) {
    const block = kept.get(stemOf(name));
    if (sectioned && block && !before.sections.has(stemOf(name))) kept.set(stemOf(name), { ...block, lines: [] });
  }
  state.sections = kept;
  state.asked = false;
  state.proposal = { before, said: saidOf(event.detail) };
  ask.text = '';
  dialog.close();
  drawShelves();
  byTest('proposal-keep').focus();
});
byTest('proposal-keep').addEventListener('click', () => {
  state.proposal = null;
  drawShelves();
  (byTest('open-only').hidden ? byTest('lecture-open') ?? byTest('add') : byTest('open-only')).focus();
});
byTest('proposal-undo').addEventListener('click', () => {
  Object.assign(state, state.proposal.before, { proposal: null });
  drawShelves();
  byTest('ask-open').focus();
});

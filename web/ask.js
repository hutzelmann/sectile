// Sections for the PDFs of the list through an AI assistant: the offer below the PDFs, the
// dialog with the steps, and what an answer brought, to keep or to take back as a whole.
import { buildModel, sectionsPrompt } from './sectile.js';
import { stemOf } from './collection.js';
import { $, byTest } from './dom.js';
import { drawShelves } from './list.js';
import { takeSections } from './sections.js';
import { canOpen, state } from './state.js';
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
  const proposal = $('#proposal');
  proposal.hidden = !state.proposal;
  if (state.proposal) proposal.querySelector('p').textContent = state.proposal.said;
}

/** Out of the page while a PDF is shown: the viewer has the same steps for it. What was pasted stays. */
export function stowAsk() {
  ask.remove();
}

function open() {
  // A note about what was added has been read by now, and would lie over the steps.
  hush();
  if (!ask.isConnected) dialog.insertBefore(ask, byTest('ask-close'));
  // A prompt that was copied stays the one the answer is for.
  if (!state.asked) {
    const pdfs = lacking().map(({ name, pages }) => ({ name, pages }));
    ask.pdfs = pdfs;
    ask.prompt = sectionsPrompt(pdfs.map(({ name, pages }) => ({ name, facts: { pages } })));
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
  const { text, fits } = event.detail;
  const before = { sections: state.sections, lectureFile: state.lectureFile };
  await takeSections([new File([text], 'answer.sections.txt', { type: 'text/plain' })]);
  state.asked = false;
  state.proposal = { before, said: `From the assistant: sections for ${fits.length === 1 ? '1 PDF' : `${fits.length} PDFs`}. Open ${fits.length === 1 ? 'it' : 'them'} to see the table of contents.` };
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

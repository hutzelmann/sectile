// Sections files added with the PDFs, and the prompt that asks for them.
import { sectionsPrompt } from './sectile.js';
import { keepSections, sectionsFor, sectionsNote, stemOf } from './collection.js';
import { $ } from './dom.js';
import { blocks, entryById, state } from './state.js';
import { say } from './status.js';

const viewerElement = () => $('main sectile-viewer');

/** Keeps the blocks of the sections files given; returns what is said of them. */
export async function takeSections(files) {
  const named = [];
  const problems = [];
  let added = false;
  for (const file of files) {
    const taken = keepSections(state.sections, await file.text().catch(() => ''));
    state.sections = taken.kept;
    if (taken.lecture) state.lectureFile = taken.lecture;
    named.push(...taken.named);
    if (taken.problem) problems.push(taken.problem);
    else added = true;
  }
  if (!added) return problems.join(' ');
  applySections();
  const present = state.entries.map((entry) => entry.name);
  return [...problems, sectionsNote(named, present) || 'Sections added.'].join(' ');
}

/** Gives the viewer the sections kept for its PDF, once their page count is known. */
export function applySections(viewer = viewerElement()) {
  const entry = viewer && entryById(Number(viewer.dataset.entry));
  const pages = viewer?.model?.numPages ?? entry?.pages;
  if (!entry || !pages) return;
  const found = sectionsFor(state.sections, { name: entry.name, pages, alone: state.entries.length === 1 });
  // The same sections are given once: what the reader removed stays removed.
  const signature = JSON.stringify(found);
  if (found === null || viewer.dataset.sections === signature) return;
  viewer.dataset.sections = signature;
  if (found.items) viewer.outline = found.items;
  else viewer.notify(found.why);
}

/** The sections kept for one PDF of a lecture: `items`, or `why` they cannot be shown, or null. */
export const sectionsOfPart = (entry) => (entry.pages ? sectionsFor(state.sections, { name: entry.name, pages: entry.pages, alone: false }) : null);

/** The PDFs a prompt is asked for: those read so far that no sections file was added for. */
function unsectioned() {
  return blocks().flatMap((block) => block.entries).map(({ entry }) => entry)
    .filter((entry) => entry.pages !== null && !state.sections.has(stemOf(entry.name)));
}

/** Copies one prompt for all of them: their names and page counts, and no text of them. */
export async function copyPrompt() {
  const pdfs = unsectioned().map(({ name, pages }) => ({ name, facts: { pages } }));
  if (pdfs.length === 0) return say('There is no PDF to ask sections for.');
  try {
    await navigator.clipboard.writeText(sectionsPrompt(pdfs));
  } catch {
    return say('The browser did not allow the prompt to be copied.');
  }
  const what = pdfs.length === 1 ? '1 PDF copied. It holds its file name' : `${pdfs.length} PDFs copied. It holds their file names`;
  say(`Prompt for ${what} and no text of the slides. Give it to your assistant, then paste its answer here, ` +
    'or save it as a text file and add that.');
}

// Sections files added with the PDFs, and the prompt that asks for them.
import { keepSections, sectionsFor, sectionsNote, stemOf, tagsFor } from './collection.js';
import { $ } from './dom.js';
import { entryById, state, touch } from './state.js';
import { say } from './status.js';
import { yieldTo } from './arrange.js';

const viewerElement = () => $('main sectile-viewer:not([hidden])');

/** Keeps the blocks of one sections file, and what it says of groups; returns what was read of it. */
export function keepText(text) {
  const taken = keepSections(state.sections, text);
  state.sections = taken.kept;
  if (taken.lecture) {
    state.lectureFile = taken.lecture;
    // It is the latest word about its PDFs: what the visitor arranged before gives way.
    yieldTo(taken.named);
    // Whether its groups are shown as one or separately, as they were saved.
    for (const [key, apart] of taken.shown ?? []) {
      if (apart) state.apart.add(key);
      else state.apart.delete(key);
    }
  }
  return taken;
}

/** Keeps the blocks of the sections files given; returns what is said of them. */
export async function takeSections(files) {
  const named = [];
  const bare = [];
  const tagged = [];
  const problems = [];
  let added = false;
  for (const file of files) {
    const taken = keepText(await file.text().catch(() => ''));
    named.push(...taken.named);
    bare.push(...(taken.bare ?? []));
    tagged.push(...(taken.tagged ?? []));
    if (taken.problem) problems.push(taken.problem);
    else added = true;
  }
  if (!added) return problems.join(' ');
  applySections();
  const present = state.entries.map((entry) => entry.name);
  return [...problems, sectionsNote(named, present, bare, tagged) || 'Sections added.'].join(' ');
}

/** Gives the viewer the sections kept for its PDF, once their page count is known. */
export function applySections(viewer = viewerElement()) {
  const entry = viewer && entryById(Number(viewer.dataset.entry));
  const pages = viewer?.model?.numPages ?? entry?.pages;
  if (!entry || !pages) return;
  applyTags(viewer, { name: entry.name, pages, alone: state.entries.length === 1 });
  const found = sectionsFor(state.sections, { name: entry.name, pages, alone: state.entries.length === 1 });
  // The same sections are given once: what the reader removed stays removed.
  const signature = JSON.stringify(found);
  if (found === null || viewer.dataset.sections === signature) return;
  viewer.dataset.sections = signature;
  if (found.items) viewer.outline = found.items;
  else viewer.notify(found.why);
}

/** Gives the viewer the tags kept for its PDF; the same tags are given once. */
function applyTags(viewer, pdf) {
  const tags = tagsFor(state.sections, pdf);
  const signature = JSON.stringify(tags);
  if ((viewer.dataset.tags ?? '[]') === signature) return;
  viewer.dataset.tags = signature;
  viewer.pageTags = tags.length > 0 ? tags : null;
}

/** The tags kept for one PDF of a lecture, by position from 0. */
export const tagsOfPart = (entry) => (entry.pages ? tagsFor(state.sections, { name: entry.name, pages: entry.pages, alone: false }) : []);

/** The sections kept for one PDF of a lecture: `items`, or `why` they cannot be shown, or null. */
export const sectionsOfPart = (entry) => (entry.pages ? sectionsFor(state.sections, { name: entry.name, pages: entry.pages, alone: false }) : null);

/**
 * An answer pasted in the viewer: what it holds for other PDFs is kept for them, and a lecture
 * keeps all of it, so that it is there again when the lecture is opened anew. Sections removed
 * there are forgotten here. "Undo" there takes either back here too, the last one first.
 */
const beforeAnswers = new WeakMap();
export function answerInViewer(viewer, { text, names, undone, removed }) {
  if (undone) {
    Object.assign(state, beforeAnswers.get(viewer)?.pop());
    document.dispatchEvent(new CustomEvent('sectile-work'));
    return;
  }
  // Kept for each answer, also one of which nothing is taken here: the viewer takes that back too.
  beforeAnswers.set(viewer, [...beforeAnswers.get(viewer) ?? [], { sections: state.sections, lectureFile: state.lectureFile, work: state.work }]);
  // A note of the list that offers to take something back is about the list as it was before this.
  say('');
  if (removed) {
    const gone = new Set(names.map(stemOf));
    // What the PDFs are called stays: only their sections go.
    state.sections = new Map([...state.sections].map(([stem, block]) => [stem, gone.has(stem) ? { ...block, lines: [] } : block]));
    // Given anew only when they are added anew.
    delete viewer.dataset.sections;
  } else {
    const taken = keepSections(state.sections, text);
    if (taken.problem) return;
    // A new answer replaces the sections of a PDF; what an earlier one called it stays where it gives no name.
    const merged = new Map(taken.kept);
    for (const [stem, block] of merged) {
      const old = state.sections.get(stem);
      // Tags are not what an answer about sections speaks of: they stay.
      if (old && old !== block) merged.set(stem, { ...block, title: block.title ?? old.title, kind: block.kind ?? old.kind, group: block.group ?? old.group, tags: block.tags ?? old.tags });
    }
    state.sections = merged;
    // What the answer calls the whole is what their group is called, as when the list asks.
    if (taken.lecture) state.lectureFile = taken.lecture;
    showOthers(viewer, taken.named);
  }
  // Work of the reader that only a saved file keeps.
  touch();
}

/** The PDF shown has its sections from the dialog; what the answer holds for others is said. */
function showOthers(viewer, named) {
  const entry = entryById(Number(viewer.dataset.entry));
  // They are kept for when it is opened again, and marked as given, so that they are not given a second time here.
  const pages = viewer.model?.numPages ?? entry?.pages;
  if (entry && pages) viewer.dataset.sections = JSON.stringify(sectionsFor(state.sections, { name: entry.name, pages, alone: state.entries.length === 1 }));
  const others = named.filter((name) => !entry || stemOf(name) !== stemOf(entry.name)).length;
  if (entry && others > 0) say(`The answer holds sections for ${others === 1 ? '1 other PDF' : `${others} other PDFs`}: kept for ${others === 1 ? 'it' : 'them'}.`);
}

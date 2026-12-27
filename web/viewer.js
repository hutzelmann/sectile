// The page's controls in the viewer's toolbar, and taking the viewer away.
import { buildModel, countSections } from './sectile.js';
import { choiceTexts, sectionsFor } from './collection.js';
import { $, element } from './dom.js';
import { stow } from './kept.js';
import { blocks, canOpen, entryById, state } from './state.js';

const ALL_PDFS = '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>';
// A page with a plus: adding PDFs is told apart from the plus that zooms in.
const PLUS = '<path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z"/><path d="M12 10.5v6M9 13.5h6"/>';

function toolButton(testId, label, icon, word = false) {
  const button = element('button', { type: 'button', slot: 'toolbar-start', 'data-testid': testId, 'aria-label': label, title: label });
  button.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    `stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>`;
  // The way back says where it leads, where the window is wide enough for words; its dot shows while work is not saved.
  if (word) button.append(element('span', { class: 'tool-word' }, label), element('span', { class: 'dot', 'aria-hidden': 'true' }));
  return button;
}

/** The page's controls in the viewer's toolbar; they move to the viewer of the PDF shown. */
export const allButton = toolButton('all-pdfs', 'All PDFs', ALL_PDFS, true);
export const deckAdd = toolButton('deck-add', 'Add PDFs', PLUS);

const whereName = element('span', { class: 'where-name' });
const whereButton = element('button', { type: 'button', 'data-testid': 'deck-select', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-controls': 'where-panel' }, whereName);
whereButton.insertAdjacentHTML('beforeend', '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>');
const panel = element('div', { class: 'where-panel', id: 'where-panel', 'data-testid': 'deck-tree', hidden: '' });
/**
 * What is open, by name, and behind it everything there is: each group with its PDFs below
 * it, the other PDFs, and at the foot the way to arrange them.
 */
export const where = element('div', { class: 'where', slot: 'toolbar-start' }, whereButton, panel);

/**
 * The place kept for the group of this key that holds the PDFs of these names: a group that
 * was rearranged has another key, and is still the same PDFs.
 */
export function placeOf(key, names) {
  const same = (parts) => parts.length === names.length && parts.every(([name]) => names.includes(name));
  return places.get(key) ?? [...places.values()].find((kept) => same(kept.parts)) ?? null;
}

/** The PDFs an overview shows, as a place in it is told by: [name, key] in order. */
export const partsOf = (viewer) => (Array.isArray(viewer.sources) ? viewer.sources.map((source) => [source.name, source.key]) : []);

const viewerElement = () => $('main sectile-viewer:not([hidden])');

/**
 * Where the reader was in each lecture, by its key: `{ place, parts }`, the place and the PDFs
 * it was taken among ([name, key] in order), since a page of an overview is called by them.
 */
export const places = new Map();

const counted = new WeakMap();
/** How many sections a PDF has: those added for it, else its own, as its first reading tells. */
function sectionsOf(entry) {
  // Of the PDF shown the viewer knows best: sections may have been pasted there.
  const viewer = viewerElement();
  if (viewer?.model && viewer.dataset.entry === String(entry.id)) return viewer.model.headings.length;
  const added = sectionsFor(state.sections, { name: entry.name, pages: entry.pages, alone: false });
  if (added?.items) return countSections(added.items);
  if (!entry.heading) return null;
  if (!counted.has(entry)) counted.set(entry, buildModel(entry.heading.raw).headings.length);
  return counted.get(entry);
}

const quiet = (text) => element('small', {}, text);
const pdfs = (count) => (count === 1 ? '1 PDF' : `${count} PDFs`);

/** What the page does when something is chosen: set by the page. */
const act = { open: () => {}, arrange: () => {} };
export function armWhere(actions) {
  Object.assign(act, actions);
}

function setOpen(open, focus = false) {
  panel.hidden = !open;
  whereButton.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) (panel.querySelector('[aria-current="true"]') ?? panel.querySelector('button'))?.focus();
  else if (focus) whereButton.focus();
}

function choice(value, attributes, ...children) {
  const button = element('button', { type: 'button', 'data-open': value, ...(value === String(state.open) ? { 'aria-current': 'true' } : {}), ...attributes }, ...children);
  button.addEventListener('click', () => {
    setOpen(false);
    if (value !== String(state.open)) act.open(value);
  });
  return button;
}

/** The foot: the way to the list, where the PDFs are arranged. Sections and tags are changed with "Edit" in the toolbar. */
function foot() {
  const arrange = element('button', { type: 'button', 'data-testid': 'tree-arrange' }, 'All PDFs: arrange and save');
  arrange.addEventListener('click', () => { setOpen(false); act.arrange(); });
  return element('div', { class: 'where-foot' }, arrange);
}

/**
 * The readable PDFs by group, each called by what tells it apart; the button says what is open.
 * With `keepOpen`, a list that is open stays as it is: drawn anew under the pointer, the button
 * pressed would be another one when it is let go, and the press lost; the focus in it would be
 * lost too. It is drawn anew whenever it opens.
 */
export function fillWhere(keepOpen = false) {
  const groups = blocks().map((block) => ({ ...block, entries: block.entries.filter(({ entry }) => canOpen(entry)) }))
    .filter((group) => group.entries.length > 0);
  const texts = choiceTexts(groups.flatMap((group) =>
    // A lecture's PDFs are numbered; on a shelf a label that is not the name is the rest of it.
    group.entries.map(({ entry, label }) => ({
      name: entry.name, label, shelf: group.name, tail: group.kind === 'shelf' && group.key !== null && label !== entry.name,
    }))));
  let next = 0;
  let shown = '';
  const itemOf = ({ entry }) => {
    const text = texts[next++];
    if (String(entry.id) === String(state.open)) shown = text;
    const count = sectionsOf(entry);
    return element('li', {}, choice(String(entry.id), { 'data-name': entry.name, title: entry.name },
      element('span', { class: 'where-text' }, text), ...(count === null ? [] : [quiet(count === 0 ? 'no sections' : count === 1 ? '1 section' : `${count} sections`)])));
  };
  const groupOf = (group) => {
    const whole = group.kind === 'lecture' && group.combined;
    if (whole && `lecture:${group.key}` === state.open) shown = group.name;
    // The group itself stands above its PDFs, and opens them as one.
    const head = whole
      ? choice(`lecture:${group.key}`, { class: 'where-whole' }, element('span', { class: 'where-text' }, group.name), quiet(pdfs(group.entries.length)))
      : element('span', { class: 'where-label' }, group.name);
    return element('li', { class: 'where-group', 'data-group': group.name }, head, element('ul', {}, ...group.entries.map(itemOf)));
  };
  const list = element('ul', {}, ...groups.map(groupOf));
  if (panel.hidden || !keepOpen) panel.replaceChildren(list, foot());
  whereName.textContent = shown;
  // The whole name, for a pointer that rests on it.
  whereButton.title = entryById(state.open)?.name ?? shown;
  whereButton.setAttribute('aria-label', `${shown}: choose another PDF`);
  where.hidden = state.entries.length < 2;
}

whereButton.addEventListener('click', () => {
  // Filled anew: what the viewer offers for sections may have changed.
  if (panel.hidden) fillWhere();
  setOpen(panel.hidden);
});
where.addEventListener('keydown', (event) => {
  // The arrow down opens it, as it opens a list of choices.
  if (panel.hidden && event.key === 'ArrowDown' && event.target === whereButton) {
    event.preventDefault();
    whereButton.click();
    return;
  }
  if (panel.hidden) return;
  const items = [...panel.querySelectorAll('button')];
  const at = items.indexOf(document.activeElement);
  const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
  if (event.key === 'Escape') setOpen(false, true);
  else if (to !== undefined && at >= 0) items[(to + items.length) % items.length].focus();
  else return;
  event.preventDefault();
  event.stopPropagation();
});
document.addEventListener('pointerdown', (event) => {
  if (!panel.hidden && !where.contains(event.target)) setOpen(false);
});
where.addEventListener('focusout', (event) => {
  if (!panel.hidden && event.relatedTarget && !where.contains(event.relatedTarget)) setOpen(false);
});

/** Takes the viewer from the screen, keeping the place in its PDF. */
export function closeViewer() {
  const viewer = viewerElement();
  if (!viewer) return;
  const entry = entryById(Number(viewer.dataset.entry));
  if (entry) entry.place = viewer.place ?? entry.place;
  else if (viewer.dataset.lecture && viewer.place) places.set(viewer.dataset.lecture, { place: viewer.place, parts: partsOf(viewer) });
  // Hidden and at rest where it can be kept (kept.js), so that it is shown again at once; else removed.
  stow(viewer);
}

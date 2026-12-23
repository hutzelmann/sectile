// The page's controls in the viewer's toolbar, and taking the viewer away.
import { choiceTexts } from './collection.js';
import { $, element } from './dom.js';
import { blocks, canOpen, entryById, state } from './state.js';

const ALL_PDFS = '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>';
const PLUS = '<path d="M12 5v14M5 12h14"/>';

function toolButton(testId, label, icon) {
  const button = element('button', { type: 'button', slot: 'toolbar-start', 'data-testid': testId, 'aria-label': label, title: label });
  button.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    `stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>`;
  return button;
}

/** The page's controls in the viewer's toolbar; they move to the viewer of the PDF shown. */
export const allButton = toolButton('all-pdfs', 'All PDFs', ALL_PDFS);
export const select = element('select', { slot: 'toolbar-start', 'data-testid': 'deck-select', 'aria-label': 'PDF' });
export const deckAdd = toolButton('deck-add', 'Add PDFs', PLUS);

const viewerElement = () => $('main sectile-viewer');

/** Where the reader was in each lecture, by its key. */
export const places = new Map();

/** The readable PDFs by shelf or lecture, each called by what tells it apart, the open one chosen. */
export function fillSelect() {
  const groups = blocks().map((block) => ({ ...block, entries: block.entries.filter(({ entry }) => canOpen(entry)) }))
    .filter((group) => group.entries.length > 0);
  const texts = choiceTexts(groups.flatMap((group) =>
    // A lecture's PDFs are numbered; on a shelf a label that is not the name is the rest of it.
    group.entries.map(({ entry, label }) => ({
      name: entry.name, label, shelf: group.name, tail: group.kind === 'shelf' && group.key !== null && label !== entry.name,
    }))));
  let next = 0;
  const optionsOf = (group) => [
    // The lecture itself stands before its PDFs.
    ...(group.kind === 'lecture' && group.combined
      ? [element('option', { value: `lecture:${group.key}` }, `${group.name}: all ${group.entries.length} PDFs`)] : []),
    ...group.entries.map(({ entry }) => element('option', { value: String(entry.id), 'data-name': entry.name }, texts[next++])),
  ];
  select.replaceChildren(...groups.map((group) => element('optgroup', { label: group.name }, ...optionsOf(group))));
  select.value = String(state.open);
  // The whole name, for a pointer that rests on it.
  select.title = entryById(state.open)?.name ?? select.selectedOptions[0]?.textContent ?? '';
  select.hidden = state.entries.length < 2;
}

/** Takes the viewer away, keeping the place in its PDF. */
export function closeViewer() {
  const viewer = viewerElement();
  if (!viewer) return;
  const entry = entryById(Number(viewer.dataset.entry));
  if (entry) entry.place = viewer.place ?? entry.place;
  else if (viewer.dataset.lecture) places.set(viewer.dataset.lecture, viewer.place ?? places.get(viewer.dataset.lecture));
  // Removed, not hidden: its document, previews and worker task are freed.
  viewer.remove();
}

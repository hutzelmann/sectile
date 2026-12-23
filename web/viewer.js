// The page's controls in the viewer's toolbar, and taking the viewer away.
import { choiceTexts } from './collection.js';
import { $, element } from './dom.js';
import { canOpen, entryById, shelves, state } from './state.js';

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

/** The readable PDFs by shelf, each called by what tells it apart, the open one chosen. */
export function fillSelect() {
  const groups = shelves().map((shelf) => ({ name: shelf.name, entries: shelf.entries.filter(({ entry }) => canOpen(entry)) }))
    .filter((group) => group.entries.length > 0);
  const texts = choiceTexts(groups.flatMap((group) =>
    group.entries.map(({ entry, label }) => ({ name: entry.name, label, shelf: group.name }))));
  let next = 0;
  select.replaceChildren(...groups.map((group) => element('optgroup', { label: group.name },
    ...group.entries.map(({ entry }) => element('option', { value: String(entry.id), 'data-name': entry.name }, texts[next++])))));
  select.value = String(state.open);
  // The whole name, for a pointer that rests on it.
  select.title = entryById(state.open)?.name ?? '';
  select.hidden = state.entries.length < 2;
}

/** Takes the viewer away, keeping the place in its PDF. */
export function closeViewer() {
  const viewer = viewerElement();
  if (!viewer) return;
  const entry = entryById(Number(viewer.dataset.entry));
  if (entry) entry.place = viewer.place ?? entry.place;
  // Removed, not hidden: its document, previews and worker task are freed.
  viewer.remove();
}

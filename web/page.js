// The web page: shows the PDFs the visitor gives it, without sending them anywhere. It uses the
// viewer through its public interface only, and keeps nothing: what it knows of the PDFs is in
// memory and ends with the page, unless the visitor switches on "Keep on this device" (keeping.js).
import { changeSections, drawOffer, hasAdded } from './ask.js';
import { addFiles, removeEntries } from './collect.js';
import { $, byTest } from './dom.js';
import './drop.js';
import { freeGone } from './kept.js';
import { drawRefused, drawShelves, onlyPdf } from './list.js';
import './offer.js';
import { armMoves } from './move.js';
import { keepHooks, state } from './state.js';
import { drawTab } from './tab.js';
import { openEntry, openLecture, toList } from './views.js';
import { allButton, armWhere, deckAdd } from './viewer.js';

const picker = byTest('picker');

// ---------------------------------------------------------------- events

// A state left by the page before a reload names nothing that is still there.
history.replaceState(null, '');
$('#shelves').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  const id = Number(button?.closest('li')?.dataset.id);
  if (button?.matches('.card')) openEntry(id, true);
  else if (button?.matches('.remove')) removeEntries([id]);
});
// What can be gained is told anew with every drawing of the list.
drawShelves.after = () => {
  drawOffer();
  // A group renamed or newly formed is what the tab is called.
  drawTab();
  // An overview kept of a group that is no longer one is given up.
  freeGone();
  // Where the list is kept on this device, what changed in it is kept.
  keepHooks.changed();
};
armMoves(() => drawShelves(), (id) => removeEntries([id]), { has: hasAdded, change: (entry) => changeSections([entry.id]) });
byTest('remove-all').addEventListener('click', () => removeEntries(state.entries.map((entry) => entry.id)));
byTest('refused-dismiss').addEventListener('click', () => {
  state.refused = [];
  drawRefused();
  byTest('add').focus();
});
allButton.addEventListener('click', toList);
deckAdd.addEventListener('click', () => picker.click());
armWhere({
  open: (value) => (value.startsWith('lecture:') ? openLecture(value.slice('lecture:'.length), false) : openEntry(Number(value), false)),
  arrange: toList,
});

// The whole area chooses, and its button with it.
byTest('drop').addEventListener('click', () => picker.click());
byTest('add').addEventListener('click', () => picker.click());
byTest('open-only').addEventListener('click', () => {
  const only = onlyPdf();
  if (only) openEntry(only.id, true);
});
picker.addEventListener('change', () => {
  const files = [...picker.files];
  // Cleared, so that the same file can be chosen again.
  picker.value = '';
  void addFiles(files, false);
});

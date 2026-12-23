// The web page: shows the PDFs the visitor gives it, without sending them anywhere. It uses the
// viewer through its public interface only, and keeps nothing: what it knows of the PDFs is in
// memory and ends with the page.
import { addFiles, removeEntries } from './collect.js';
import { $, byTest } from './dom.js';
import './drop.js';
import { drawRefused } from './list.js';
import { copyPrompt } from './sections.js';
import { canOpen, entryById, lectureByKey, state } from './state.js';
import { openEntry, openLecture, showList, toList } from './views.js';
import { allButton, deckAdd, select } from './viewer.js';

const picker = byTest('picker');

// ---------------------------------------------------------------- events

// A state left by the page before a reload names nothing that is still there.
history.replaceState(null, '');
window.addEventListener('popstate', (event) => {
  const id = event.state?.deck;
  const lecture = event.state?.lecture;
  if (lecture !== undefined && lectureByKey(lecture)) openLecture(lecture, false);
  else if (canOpen(entryById(id))) openEntry(id, false);
  else if (state.entries.length > 0) showList(state.open);
});
$('#shelves').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  const id = Number(button?.closest('li')?.dataset.id);
  if (button?.matches('.card')) openEntry(id, true);
  else if (button?.matches('.remove')) removeEntries([id]);
});
byTest('sections-prompt').addEventListener('click', () => void copyPrompt());
byTest('remove-all').addEventListener('click', () => removeEntries(state.entries.map((entry) => entry.id)));
byTest('refused-dismiss').addEventListener('click', () => {
  state.refused = [];
  drawRefused();
  byTest('add').focus();
});
allButton.addEventListener('click', toList);
deckAdd.addEventListener('click', () => picker.click());
select.addEventListener('change', () => (select.value.startsWith('lecture:')
  ? openLecture(select.value.slice('lecture:'.length), false) : openEntry(Number(select.value), false)));

byTest('choose').addEventListener('click', () => picker.click());
byTest('add').addEventListener('click', () => picker.click());
picker.addEventListener('change', () => {
  const files = [...picker.files];
  // Cleared, so that the same file can be chosen again.
  picker.value = '';
  void addFiles(files, false);
});

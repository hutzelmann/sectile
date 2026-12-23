// Files dropped onto the page or pasted into it.
import { add, addFiles } from './collect.js';
import { looksLikeSections } from './collection.js';
import { byTest } from './dom.js';

const veil = byTest('veil');
/** Elements the drag has entered and not left; the veil shows while there are any. */
let inside = 0;

const carriesFiles = (event) => event.dataTransfer?.types.includes('Files') === true;

function showVeil(count) {
  inside = Math.max(0, count);
  veil.hidden = inside === 0;
}

/** Every file below a dropped folder. */
async function filesBelow(folder) {
  const reader = folder.createReader();
  const files = [];
  for (;;) {
    // A folder is listed in parts, up to an empty one.
    const entries = await new Promise((resolve) => reader.readEntries(resolve, () => resolve([])));
    if (entries.length === 0) return files;
    for (const entry of entries) {
      if (entry.isDirectory) files.push(...await filesBelow(entry));
      else {
        const file = await new Promise((resolve) => entry.file(resolve, () => resolve(null)));
        if (file) files.push(file);
      }
    }
  }
}

function drop(data) {
  // All of this before the first await: the items are gone after the event.
  const files = [];
  const folders = [];
  for (const item of data.items) {
    if (item.kind !== 'file') continue;
    const entry = item.webkitGetAsEntry?.();
    if (entry?.isDirectory) folders.push(entry);
    else {
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }
  const given = files.map((file) => ({ file, fromFolder: false }));
  if (folders.length === 0) return given.length > 0 ? add(given) : undefined;
  return Promise.all(folders.map(filesBelow)).then((found) =>
    add([...given, ...found.flat().map((file) => ({ file, fromFolder: true }))]));
}

window.addEventListener('dragenter', (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  showVeil(inside + 1);
});
// A drag of files is always taken, so that a drop that misses never makes the browser leave the
// page and lose the PDFs.
window.addEventListener('dragover', (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
});
window.addEventListener('dragleave', (event) => {
  if (!carriesFiles(event)) return;
  showVeil(event.relatedTarget ? inside - 1 : 0);
});
window.addEventListener('drop', (event) => {
  showVeil(0);
  if (!carriesFiles(event)) return;
  event.preventDefault();
  void drop(event.dataTransfer);
});
/** An assistant's answer pasted onto the page, outside a text box, is a sections file. */
function pasteText(event, text) {
  const target = event.composedPath()[0];
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
  if (!looksLikeSections(new TextEncoder().encode(text))) return;
  event.preventDefault();
  void addFiles([new File([text], 'pasted.sections.txt', { type: 'text/plain' })], false);
}

window.addEventListener('paste', (event) => {
  const data = event.clipboardData;
  if (!data) return;
  if (data.files.length === 0) return pasteText(event, data.getData('text/plain'));
  // Text copied with a picture of it, pasted into a text box, is meant as text.
  const target = event.composedPath()[0];
  if (target instanceof HTMLInputElement && data.types.includes('text/plain')) return;
  event.preventDefault();
  void addFiles([...data.files], false);
});

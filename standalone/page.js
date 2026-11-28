// The standalone page: shows deck.pdf from this folder, or the PDF named by ?file=.
import { chooseFile, formatSize, readSpotlight, renderCover } from './sectile.js';

// Set by `sectile watch` in the page it serves. On a static host it is absent and nothing
// below asks the server for anything but the PDF.
const watch = window.__sectileWatch ?? null;
const query = new URLSearchParams(window.location.search);
let param = query.get('file');
// ?follow: always the PDF that was built last.
const following = watch !== null && !watch.file && !param && query.has('follow');
if (following) {
  const { latest } = await import('./watch.js');
  param = await latest(watch);
}

if (watch && !param && !watch.file) {
  // A watched folder and no file chosen: list what is there.
  const { showIndex } = await import('./watch.js');
  showIndex(watch, renderCover, formatSize);
} else {
  const choice = chooseFile(param, watch?.file ?? 'deck.pdf');
  if (!choice.ok) {
    const message = document.createElement('p');
    message.id = 'refused';
    message.setAttribute('role', 'alert');
    message.textContent = choice.reason;
    document.body.append(message);
  } else {
    const viewer = document.createElement('sectile-viewer');
    viewer.deepLinks = true;
    document.title = choice.file;
    // "loaded" comes with the first slides; the headings may follow much later on a slow line.
    viewer.addEventListener('loaded', (event) => {
      // The watch page may have named the tab by shelf and kind; that name stays.
      document.title = viewer.dataset.tab || (event.detail.title ?? choice.file);
      // With focus in the grid the zoom and search keys work without a click first.
      if (document.activeElement === document.body) viewer.focus({ preventScroll: true });
    });
    if (watch) {
      const { follow } = await import('./watch.js');
      await follow(viewer, choice.file, watch, following, readSpotlight);
    } else {
      viewer.src = choice.file;
    }
    document.body.append(viewer);
  }
}

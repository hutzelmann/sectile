// The standalone page: shows deck.pdf from this folder, or the PDF named by ?file=.
import { chooseFile } from './sectile.js';

const choice = chooseFile(new URLSearchParams(window.location.search).get('file'));

if (!choice.ok) {
  const message = document.createElement('p');
  message.id = 'refused';
  message.setAttribute('role', 'alert');
  message.textContent = choice.reason;
  document.body.append(message);
} else {
  const viewer = document.createElement('sectile-viewer');
  viewer.deepLinks = true;
  viewer.src = choice.file;
  document.title = choice.file;
  // "loaded" comes with the first slides; the headings may follow much later on a slow line.
  viewer.addEventListener('loaded', (event) => {
    document.title = event.detail.title ?? choice.file;
    // With focus in the grid the zoom and search keys work without a click first.
    if (document.activeElement === document.body) viewer.focus({ preventScroll: true });
  });
  document.body.append(viewer);
}

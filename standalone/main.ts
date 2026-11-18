import '../src/ui/viewer.js';
import type { ReadyDetail, SectileViewer } from '../src/ui/viewer.js';
import { chooseFile } from '../src/core/fileparam.js';

const choice = chooseFile(new URLSearchParams(window.location.search).get('file'));

if (!choice.ok) {
  const message = document.createElement('p');
  message.id = 'refused';
  message.setAttribute('role', 'alert');
  message.textContent = choice.reason;
  document.body.append(message);
} else {
  const viewer = document.createElement('sectile-viewer') as SectileViewer;
  viewer.deepLinks = true;
  viewer.src = choice.file;
  document.title = choice.file;
  viewer.addEventListener('ready', (event) => {
    document.title = (event as CustomEvent<ReadyDetail>).detail.title ?? choice.file;
  });
  document.body.append(viewer);
}

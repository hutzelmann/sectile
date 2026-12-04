// The standalone page: shows deck.pdf from this folder, or the PDF named by ?file=.
import { chooseFile, formatSize, isPlainPdfName, readSpotlight, renderCover } from './sectile.js';

/**
 * What `sectile pack` wrote into index.html: the PDF shown by default, a cache key per PDF
 * (its SHA-256) and a link back, such as to the course. Absent or broken: nothing of it.
 */
function readPackConfig() {
  try {
    const config = JSON.parse(document.getElementById('sectile-pack')?.textContent ?? 'null');
    return config && typeof config === 'object' ? config : {};
  } catch {
    return {};
  }
}

/** The link back at the start of the toolbar, as an arrow; its text is the tooltip. */
function backLink(back) {
  if (!back || typeof back.href !== 'string' || !/^https?:\/\//i.test(back.href)) return null;
  const label = typeof back.label === 'string' && back.label.trim() ? back.label.trim() : 'Back';
  const link = document.createElement('a');
  link.slot = 'toolbar-start';
  link.href = back.href;
  link.title = label;
  link.setAttribute('aria-label', label);
  link.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg>';
  return link;
}

const pack = readPackConfig();
const packed = document.getElementById('sectile-pack') !== null;
const packedFile = typeof pack.file === 'string' && isPlainPdfName(pack.file) ? pack.file : 'deck.pdf';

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
  const choice = chooseFile(param, watch?.file ?? packedFile);
  if (!choice.ok) {
    const message = document.createElement('p');
    message.id = 'refused';
    message.setAttribute('role', 'alert');
    message.textContent = choice.reason;
    document.body.append(message);
  } else {
    const viewer = document.createElement('sectile-viewer');
    viewer.deepLinks = true;
    // Packed for publishing (Moodle): the contents give the page a heading starts on, as PDF
    // readers do, not the number of its slides, which helps while a deck is worked on.
    if (!watch && packed) viewer.tocNumbers = 'pages';
    const key = pack.keys?.[choice.file];
    if (!watch && typeof key === 'string' && key) viewer.cacheKey = key;
    const back = watch ? null : backLink(pack.back);
    if (back) viewer.append(back);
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

// The first pages for the cards, and the PDF.js worker of the page.
import { probeCover } from './sectile.js';
import { blocks, urlOf } from './state.js';

const COVER_WIDTH = 200;

// A worker loaded from a network address takes its policy from its own response headers, and a
// static host sends none. One started from a `blob:` address inherits the page's policy, so that
// what reads the PDFs cannot reach another host either. The script only imports the real one.
export const workerSrc = URL.createObjectURL(new Blob(
  [`import ${JSON.stringify(new URL('pdf.worker.js', document.baseURI).href)};`], { type: 'text/javascript' }));

let workerSet = null;
/**
 * `probeCover` takes no worker address: it uses the one already set for the page, and the only
 * public way to set it is a viewer's `worker-src`, taken up as the viewer begins to load. So
 * one viewer that is never seen begins to load nothing, once, before the first cover.
 */
function setWorker() {
  workerSet ??= (async () => {
    const viewer = document.createElement('sectile-viewer');
    viewer.hidden = true;
    viewer.workerSrc = workerSrc;
    const nothing = URL.createObjectURL(new Blob([]));
    viewer.src = nothing;
    document.body.append(viewer);
    await viewer.updateComplete;
    viewer.remove();
    URL.revokeObjectURL(nothing);
  })();
  return workerSet;
}

let probing = false;
/** Reads the first pages for the cards, one PDF after the other. */
export async function probeNext(probed) {
  if (probing) return;
  probing = true;
  await setWorker();
  for (;;) {
    const entry = blocks().flatMap((block) => block.entries).find((item) => !item.entry.probed)?.entry;
    if (!entry) break;
    // A read that throws must not leave this and every later card waiting.
    const { cover, problem } = await probeCover(urlOf(entry), COVER_WIDTH, null, { heading: true }).catch((error) => {
      console.error(error);
      return { cover: null, problem: 'damaged' };
    });
    entry.cover = cover?.canvas ?? null;
    entry.pages = cover?.pages ?? null;
    entry.heading = cover?.heading ?? null;
    entry.problem = problem;
    entry.probed = true;
    entry.settle();
    probed(entry);
  }
  probing = false;
}

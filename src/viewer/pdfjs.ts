/* What PDF.js needs to load a PDF: where its worker and its decoder files lie. */
import { GlobalWorkerOptions } from 'pdfjs-dist';
import { resolveAsset } from './util.js';

/** Folder of the running script; the worker and decoder files lie beside it. */
function scriptBase(): string {
  return import.meta.url;
}

/** What PDF.js needs to load the PDF at this absolute address; `workerSrc` where the host names the worker script. */
export function loadParams(url: string, workerSrc: string | null) {
  const base = scriptBase();
  if (workerSrc) GlobalWorkerOptions.workerSrc = workerSrc;
  else if (!GlobalWorkerOptions.workerSrc) GlobalWorkerOptions.workerSrc = resolveAsset(base, 'pdf.worker.js');
  return {
    url,
    wasmUrl: resolveAsset(base, 'wasm/'),
    standardFontDataUrl: resolveAsset(base, 'standard_fonts/'),
    iccUrl: resolveAsset(base, 'iccs/'),
    cMapUrl: resolveAsset(base, 'cmaps/'),
    cMapPacked: true,
    // 64 KiB ranges. Measured through Moodle on a slow line: larger ranges fetch much that
    // the running download delivers anyway and delay the headings.
    rangeChunkSize: 65536,
  };
}

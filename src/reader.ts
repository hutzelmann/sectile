/**
 * Reading a PDF's structure and text through PDF.js without any user interface.
 * Works in a browser and in Node (with `pdfjs-dist/legacy/build/pdf.mjs`).
 */
export * from './core/index.js';
export {
  readRawDocument, readSkeleton, resolveDestination, resolveOutline,
  type OutlineSkeleton, type PdfDocumentLike, type PdfOutlineNode,
} from './pdf/load.js';
export { extractFrameText, extractPage, extractPageText, type PdfTextSource } from './pdf/text.js';
export { extractPageLinks, type PdfLinkSource } from './pdf/links.js';

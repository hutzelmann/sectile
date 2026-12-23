import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

/**
 * The pages of several PDFs as one sequence. Only pages are joined: whatever depends on the
 * PDF (outline, links, named destinations) stays with its document.
 */
export interface Pages {
  readonly numPages: number;
  /** The documents, in order, for what depends on the PDF. */
  readonly docs: readonly PDFDocumentProxy[];
  /** `page` is a deck page from 0. */
  getPage(page: number): Promise<PDFPageProxy>;
  /** The PDF of a deck page and the page within it, from 0. */
  where(page: number): { source: number; page: number };
}

export function joinPages(docs: readonly PDFDocumentProxy[]): Pages {
  const firsts: number[] = [];
  let numPages = 0;
  for (const doc of docs) {
    firsts.push(numPages);
    numPages += doc.numPages;
  }
  const where = (page: number) => {
    let source = docs.length - 1;
    while (source > 0 && firsts[source] > page) source--;
    return { source, page: page - firsts[source] };
  };
  return {
    numPages,
    docs,
    where,
    getPage(page) {
      if (!(page >= 0 && page < numPages)) return Promise.reject(new RangeError(`no page ${page} of ${numPages}`));
      const at = where(page);
      return docs[at.source].getPage(at.page + 1);
    },
  };
}

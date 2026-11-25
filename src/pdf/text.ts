/** The part of a PDF.js document that text extraction needs. */
export interface PdfTextSource {
  getPage(pageNumber: number): Promise<{
    getTextContent(): Promise<{ items: unknown[] }>;
    cleanup?(): unknown;
  }>;
}

/** Text of one page (0-based index), words separated by spaces. */
export async function extractPageText(doc: PdfTextSource, pageIndex: number): Promise<string> {
  const page = await doc.getPage(pageIndex + 1);
  const content = await page.getTextContent();
  const parts: string[] = [];
  for (const item of content.items) {
    const str = (item as { str?: unknown }).str;
    if (typeof str === 'string' && str !== '') parts.push(str);
  }
  return parts.join(' ');
}

/**
 * Text of all steps of a frame. The last step, the fully built slide, comes first and whole,
 * so that phrases on it stay intact; earlier steps add only the words it does not have.
 */
export async function extractFrameText(doc: PdfTextSource, pages: readonly number[]): Promise<string> {
  if (pages.length === 0) return '';
  const last = await extractPageText(doc, pages[pages.length - 1]);
  const texts: string[] = [];
  for (const pageIndex of pages.slice(0, -1)) texts.push(await extractPageText(doc, pageIndex));
  return combineFrameText([...texts, last]);
}

/** The text of a frame from the texts of its pages, in page order: see `extractFrameText`. */
export function combineFrameText(texts: readonly string[]): string {
  if (texts.length === 0) return '';
  const full = texts[texts.length - 1];
  const seen = new Set(full.split(/\s+/));
  const extra: string[] = [];
  for (const text of texts.slice(0, -1)) {
    for (const word of text.split(/\s+/)) {
      if (word !== '' && !seen.has(word)) {
        seen.add(word);
        extra.push(word);
      }
    }
  }
  return extra.length ? `${full} ${extra.join(' ')}` : full;
}

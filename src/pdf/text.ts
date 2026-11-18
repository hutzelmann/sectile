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

/** Text of all steps of a frame, without repeating words that every step shares. */
export async function extractFrameText(doc: PdfTextSource, pages: readonly number[]): Promise<string> {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const pageIndex of pages) {
    for (const word of (await extractPageText(doc, pageIndex)).split(/\s+/)) {
      if (word !== '' && !seen.has(word)) {
        seen.add(word);
        words.push(word);
      }
    }
  }
  return words.join(' ');
}

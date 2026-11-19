import { resolveDestination, type PdfDocumentLike } from './load.js';

/** The part of a PDF.js document that reading links needs. */
export interface PdfLinkSource extends PdfDocumentLike {
  getPage(pageNumber: number): Promise<{ getAnnotations(): Promise<unknown[]>; cleanup?(): unknown }>;
}

/**
 * Pages (0-based) that the links on one page lead to, within the PDF. Web links are left
 * out. `cache` remembers resolved destinations across pages: decks point at the same
 * places again and again (overview slides, reference slides).
 */
export async function extractPageLinks(
  doc: PdfLinkSource,
  pageIndex: number,
  cache: Map<string, number | null> = new Map(),
): Promise<number[]> {
  const page = await doc.getPage(pageIndex + 1);
  const annotations = (await page.getAnnotations()) as { subtype?: string; url?: string; dest?: string | unknown[] | null }[];
  const targets: number[] = [];
  for (const annotation of annotations) {
    if (annotation.subtype !== 'Link' || annotation.url || !annotation.dest) continue;
    const key = typeof annotation.dest === 'string' ? `n:${annotation.dest}` : `e:${JSON.stringify(annotation.dest)}`;
    let target = cache.get(key);
    if (target === undefined) {
      target = await resolveDestination(doc, annotation.dest);
      cache.set(key, target);
    }
    if (target !== null && target >= 0 && target < doc.numPages) targets.push(target);
  }
  return targets;
}

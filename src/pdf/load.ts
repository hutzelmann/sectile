import type { RawDocument, RawOutlineItem } from '../core/model.js';

/** The part of a PDF.js document that reading the structure needs. */
export interface PdfDocumentLike {
  numPages: number;
  getPageLabels(): Promise<string[] | null>;
  getOutline(): Promise<PdfOutlineNode[] | null>;
  getDestination(id: string): Promise<unknown[] | null>;
  getPageIndex(ref: { num: number; gen: number }): Promise<number>;
  getMetadata(): Promise<{ info: unknown }>;
}

export interface PdfOutlineNode {
  title: string;
  dest: string | unknown[] | null;
  items: PdfOutlineNode[];
}

/** Resolves a PDF destination (name or explicit array) to a 0-based page index. */
export async function resolveDestination(
  doc: PdfDocumentLike,
  dest: string | unknown[] | null | undefined,
): Promise<number | null> {
  try {
    const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!Array.isArray(explicit) || explicit.length === 0) return null;
    const target = explicit[0];
    if (typeof target === 'number') return Number.isInteger(target) ? target : null;
    if (target && typeof target === 'object') {
      return await doc.getPageIndex(target as { num: number; gen: number });
    }
    return null;
  } catch {
    return null;
  }
}

/** Reads outline, page labels and title from a PDF.js document. */
export async function readRawDocument(doc: PdfDocumentLike): Promise<RawDocument> {
  const [labels, outline, metadata] = await Promise.all([
    doc.getPageLabels().catch(() => null),
    doc.getOutline().catch(() => null),
    doc.getMetadata().catch(() => null),
  ]);

  const convert = async (nodes: PdfOutlineNode[]): Promise<RawOutlineItem[]> =>
    Promise.all(
      nodes.map(async (node) => ({
        title: (node.title ?? '').trim(),
        page: await resolveDestination(doc, node.dest),
        children: await convert(node.items ?? []),
      })),
    );

  const info = (metadata?.info ?? {}) as { Title?: unknown };
  const title = typeof info.Title === 'string' && info.Title.trim() !== '' ? info.Title.trim() : null;
  return {
    numPages: doc.numPages,
    labels,
    outline: outline ? await convert(outline) : [],
    title,
  };
}

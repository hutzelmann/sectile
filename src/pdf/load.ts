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

/** Outline with titles and nesting; the pages its entries point at are not resolved yet. */
export interface OutlineSkeleton {
  items: RawOutlineItem[];
  /** All entries in document order, each with its unresolved destination. */
  flat: { item: RawOutlineItem; dest: string | unknown[] | null }[];
}

/**
 * Reads what is cheap to get: page labels, title and the outline's titles and nesting.
 * In a large PDF the targets of the bookmarks are spread over the whole file, so they are
 * resolved separately by {@link resolveOutline}.
 */
export async function readSkeleton(doc: PdfDocumentLike): Promise<{ raw: RawDocument; skeleton: OutlineSkeleton }> {
  const [labels, outline, metadata] = await Promise.all([
    doc.getPageLabels().catch(() => null),
    doc.getOutline().catch(() => null),
    doc.getMetadata().catch(() => null),
  ]);
  const flat: OutlineSkeleton['flat'] = [];
  const convert = (nodes: PdfOutlineNode[]): RawOutlineItem[] =>
    nodes.map((node) => {
      const item: RawOutlineItem = { title: (node.title ?? '').trim(), page: null, children: [] };
      flat.push({ item, dest: node.dest ?? null });
      item.children = convert(node.items ?? []);
      return item;
    });
  const items = outline ? convert(outline) : [];
  const info = (metadata?.info ?? {}) as { Title?: unknown; Custom?: unknown };
  const title = typeof info.Title === 'string' && info.Title.trim() !== '' ? info.Title.trim() : null;
  const tagRecord = customEntry(info.Custom, 'SectileTags');
  return { raw: { numPages: doc.numPages, labels, outline: items, title, tagRecord }, skeleton: { items, flat } };
}

/**
 * A custom entry of the document information, when it is a string. PDF.js gives the custom
 * entries as a Map; other loaders may give a plain object.
 */
function customEntry(custom: unknown, key: string): string | null {
  const value = custom instanceof Map ? custom.get(key)
    : custom && typeof custom === 'object' ? (custom as Record<string, unknown>)[key] : undefined;
  return typeof value === 'string' ? value : null;
}

/**
 * Resolves the pages the outline entries point at, in document order, a few at a time.
 * `onProgress` gets the number of leading entries that are resolved; `outlinePrefix` of
 * that many entries is then complete. Stops early when `cancelled` returns true.
 */
export async function resolveOutline(
  doc: PdfDocumentLike,
  skeleton: OutlineSkeleton,
  onProgress?: (resolved: number) => void,
  cancelled?: () => boolean,
  batch = 6,
): Promise<void> {
  const { flat } = skeleton;
  for (let start = 0; start < flat.length; start += batch) {
    if (cancelled?.()) return;
    const slice = flat.slice(start, start + batch);
    const pages = await Promise.all(slice.map((entry) => resolveDestination(doc, entry.dest)));
    slice.forEach((entry, i) => { entry.item.page = pages[i]; });
    onProgress?.(Math.min(flat.length, start + batch));
  }
}

/** Reads outline, page labels and title from a PDF.js document, with all targets resolved. */
export async function readRawDocument(doc: PdfDocumentLike): Promise<RawDocument> {
  const { raw, skeleton } = await readSkeleton(doc);
  await resolveOutline(doc, skeleton);
  return raw;
}

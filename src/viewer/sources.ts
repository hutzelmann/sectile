/*
 * The PDFs the element is given: what `src` or `sources` name, and how several of them are read
 * into one model.
 */
import { buildDeckModel, buildModel, resolveLeafMode, unclearSources, type DocumentModel, type LeafBookmarks, type ModelSettings, type RawDocument, type RawOutlineItem, type SourceRaw } from '../core/model.js';
import { readTitles } from '../core/titles.js';
import { extractPage, type PdfTextSource } from '../pdf/text.js';
import { readSkeleton, resolveOutline, type PdfDocumentLike } from '../pdf/load.js';
import type { Pages } from '../pdf/joined.js';
import { RenderStore } from '../pdf/store.js';
import type { PdfThumbnailOptions } from '../pdf/thumbs.js';
import type { SourceInput } from './details.js';
import { fileNameOf } from './util.js';

/** A PDF to show, with all that is left open filled in. */
export interface Input extends Required<SourceInput> {}

export function inputOf({ url, name, key, title, cacheKey, outline, pageTags }: SourceInput): Input {
  const named = name ?? fileNameOf(url);
  return { url, name: named, key: key ?? named.replace(/\.pdf$/i, ''), title: title ?? null, cacheKey: cacheKey ?? null, outline: outline ?? null, pageTags: pageTags ?? null };
}

/** What makes a list of sources another one: the addresses and keys. Empty without a list. */
export function listed(sources: readonly SourceInput[] | null): string {
  return sources?.length ? JSON.stringify(sources.map(({ url, key }) => [url, key ?? null])) : '';
}

/** Where the one PDF shown is loaded from: the only one of a list, else `src`; null for several. */
export const loadedFrom = (sources: readonly SourceInput[] | null, src: string | null): string | null =>
  (sources?.length ? (sources.length === 1 ? sources[0].url : null) : src);

/** The model of one PDF, under the key and title it is given. */
export function modelOfOne(
  { key, title, pageTags }: Pick<Input, 'key' | 'title' | 'pageTags'>, raw: RawDocument, settings: ModelSettings, deckTitle: string | null,
): DocumentModel {
  return buildDeckModel([{ raw: { ...raw, pageTags }, settings, key, title }], { title: deckTitle });
}

/** How one of several PDFs goes into the model: its outline read, or the one given for it. */
export async function readSource(
  input: Input, doc: PdfDocumentLike,
  { structure, leafBookmarks }: { structure: ModelSettings['structure']; leafBookmarks: LeafBookmarks },
  stale: () => boolean,
): Promise<SourceRaw> {
  const read = await readSkeleton(doc);
  if (!input.outline) await resolveOutline(doc, read.skeleton, () => {}, stale);
  const raw = { ...read.raw, pageTags: input.pageTags, ...(input.outline ? { outline: input.outline } : {}) };
  const frames = buildModel({ ...raw, outline: [] }, { structure }).frames.length;
  return { raw, settings: { structure, leafBookmarks: resolveLeafMode(raw, frames, leafBookmarks) }, key: input.key, title: input.title, name: input.name };
}

/** What is given to one PDF from outside, as properties of the element: its headings and tags. The model is built anew when either changes. */
export const GIVEN = ['outline', 'pageTags'] as const;

/** One of several PDFs with another outline, title and tags: how it goes into the model then. */
export function withOutline(source: SourceRaw, outline: readonly RawOutlineItem[], { title, pageTags }: Pick<Input, 'title' | 'pageTags'>, leafBookmarks: LeafBookmarks): SourceRaw {
  const raw = { ...source.raw, outline, pageTags };
  const { structure } = source.settings ?? {};
  const frames = buildModel({ ...raw, outline: [] }, { structure }).frames.length;
  return { ...source, raw, title, settings: { structure, leafBookmarks: resolveLeafMode(raw, frames, leafBookmarks) } };
}

/** What was read of one of several PDFs; `own`: its own bookmarks, where they were looked up. */
export interface ReadPdf { source: SourceRaw; own: RawOutlineItem[] | null }

/**
 * The PDFs read, as the list calls them now: the same documents under other names, keys, titles,
 * outlines or tags. Null where one is to show its own bookmarks and they were never looked up.
 */
export function retold(read: readonly ReadPdf[], inputs: readonly Input[], leafBookmarks: LeafBookmarks): ReadPdf[] | null {
  const told: ReadPdf[] = [];
  for (const [i, input] of inputs.entries()) {
    const shown = input.outline ?? read[i].own;
    if (!shown) return null;
    told.push({ ...read[i], source: { ...withOutline(read[i].source, shown, input, leafBookmarks), key: input.key, name: input.name } });
  }
  return told;
}

/** Reads the first page's title of the PDFs whose headings do not tell them apart. */
export async function withFirstTitles(sources: SourceRaw[], docs: readonly PdfTextSource[]): Promise<SourceRaw[]> {
  const unclear = unclearSources(sources);
  return Promise.all(sources.map(async (source, i) => {
    if (!unclear[i]) return source;
    // A first page that cannot be read leaves the file name to tell.
    const read = await extractPage(docs[i], 0).then(({ head }) => readTitles([head])[0].title, () => null);
    return { ...source, firstTitle: read };
  }));
}

/** Where previews are kept: each PDF under its own key, by the pages within it. */
export async function keptFor(keys: readonly (string | null)[], pages: Pages): Promise<PdfThumbnailOptions['kept']> {
  const store = keys.some(Boolean) ? await RenderStore.open() : null;
  if (!store) return undefined;
  return {
    store,
    key: (page) => {
      const at = pages.where(page);
      const key = keys[at.source];
      return key ? { key, page: at.page } : null;
    },
  };
}

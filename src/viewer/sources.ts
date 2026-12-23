/*
 * The PDFs the element is given: what `src` or `sources` name, and how several of them are read
 * into one model.
 */
import { buildDeckModel, buildModel, resolveLeafMode, type DocumentModel, type LeafBookmarks, type ModelSettings, type RawDocument, type SourceRaw } from '../core/model.js';
import { readSkeleton, resolveOutline, type PdfDocumentLike } from '../pdf/load.js';
import type { Pages } from '../pdf/joined.js';
import { RenderStore } from '../pdf/store.js';
import type { PdfThumbnailOptions } from '../pdf/thumbs.js';
import type { SourceInput } from './details.js';
import { fileNameOf } from './util.js';

/** A PDF to show, with all that is left open filled in. */
export interface Input extends Required<SourceInput> {}

export function inputOf({ url, name, key, title, cacheKey, outline }: SourceInput): Input {
  const named = name ?? fileNameOf(url);
  return { url, name: named, key: key ?? named.replace(/\.pdf$/i, ''), title: title ?? null, cacheKey: cacheKey ?? null, outline: outline ?? null };
}

/** What makes a list of sources another one: the addresses and keys. Empty without a list. */
export function listed(sources: readonly SourceInput[] | null): string {
  return sources?.length ? JSON.stringify(sources.map(({ url, key }) => [url, key ?? null])) : '';
}

/** The model of one PDF, under the key and title it is given. */
export function modelOfOne(
  { key, title }: Pick<Input, 'key' | 'title'>, raw: RawDocument, settings: ModelSettings, deckTitle: string | null,
): DocumentModel {
  return buildDeckModel([{ raw, settings, key, title }], { title: deckTitle });
}

/** How one of several PDFs goes into the model: its outline read, or the one given for it. */
export async function readSource(
  input: Input, doc: PdfDocumentLike,
  { structure, leafBookmarks }: { structure: ModelSettings['structure']; leafBookmarks: LeafBookmarks },
  stale: () => boolean,
): Promise<SourceRaw> {
  const read = await readSkeleton(doc);
  if (!input.outline) await resolveOutline(doc, read.skeleton, () => {}, stale);
  const raw = input.outline ? { ...read.raw, outline: input.outline } : read.raw;
  const frames = buildModel({ ...raw, outline: [] }, { structure }).frames.length;
  return { raw, settings: { structure, leafBookmarks: resolveLeafMode(raw, frames, leafBookmarks) }, key: input.key, title: input.title };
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

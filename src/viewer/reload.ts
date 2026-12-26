/*
 * A new version of the PDF shown: it is loaded beside the old one and swapped in, and what the
 * reader had set up goes along.
 */
import { getDocument, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist';
import { carryOver } from '../core/carry.js';
import { buildModel, headingPath, resolveLeafMode, type DocumentModel, type Heading, type RawDocument } from '../core/model.js';
import { SearchIndex } from '../core/search.js';
import { readRawDocument, type PdfDocumentLike } from '../pdf/load.js';
import { PdfThumbnailSource } from '../pdf/thumbs.js';
import { keptUnder } from './deck.js';
import type { ReadyDetail } from './details.js';
import type { ViewerParts } from './parts.js';
import type { Pending } from './place.js';

/** Where the slides and headings of one version are found in another; -1 means gone. */
interface Moves {
  /** For each slide of the old version, its index in the new one. */
  target: readonly number[];
  frame(index: number): number;
  frames(indices: Iterable<number>): Set<number>;
  heading(id: number): number;
}

/** Each slide is looked up in the new version (see `carryOver`), headings by their path of titles. */
function movesBetween(old: DocumentModel, model: DocumentModel): Moves {
  const target = carryOver(old.frames, model.frames);
  const frame = (index: number): number => target[index] ?? -1;
  const frames = (indices: Iterable<number>): Set<number> => {
    const moved = new Set<number>();
    for (const index of indices) if (frame(index) >= 0) moved.add(frame(index));
    return moved;
  };
  const pathOf = (heading: Heading): string => headingPath(heading).map((h) => h.title).join('\u0000');
  const headings = new Map<string, number>();
  for (const heading of model.headings) if (!headings.has(pathOf(heading))) headings.set(pathOf(heading), heading.id);
  const heading = (id: number): number => headings.get(pathOf(old.headings[id])) ?? -1;
  return { target, frame, frames, heading };
}

/** The place in the grid, in the new version: the slide at the top, else the nearest one that is still there. */
function placeAfter(anchor: Pending | null, old: DocumentModel, move: Moves): Pending | null {
  if (!anchor) return null;
  if (anchor.kind === 'frame') {
    let id = move.frame(anchor.id);
    for (let i = anchor.id - 1; id < 0 && i >= 0; i--) id = move.frame(i);
    for (let i = anchor.id + 1; id < 0 && i < old.frames.length; i++) id = move.frame(i);
    return id >= 0 ? { ...anchor, id } : null;
  }
  // A heading, or the pile of its own slides.
  const id = move.heading(anchor.id);
  if (id >= 0) return { ...anchor, id };
  const frame = move.frame(old.headings[anchor.id].frameIndex);
  return frame >= 0 ? { kind: 'frame', id: frame, align: 'anchor', fraction: 0, offset: anchor.offset } : null;
}

/** Where a place at a heading is in another model of the same slides. */
function atHeading(old: DocumentModel, model: DocumentModel, anchor: Exclude<Pending, { kind: 'frame' }>): Pending {
  const { frameIndex } = old.headings[anchor.id];
  const at = (each: DocumentModel) => each.headings.filter((heading) => heading.frameIndex === frameIndex);
  const [before, after] = [at(old), at(model)];
  // As many headings before that slide as there were: the same one by its turn. Else by its name.
  const same = before.length === after.length ? after[before.indexOf(old.headings[anchor.id])]
    : after.find((heading) => heading.title === old.headings[anchor.id].title);
  if (same && anchor.kind === 'heading') return { ...anchor, id: same.id };
  return { kind: 'frame', id: frameIndex, align: 'anchor', fraction: 0, offset: anchor.offset };
}

/**
 * Where the headings of a model are in another model of the same slides: the same one by its
 * turn among the headings before its slide; -1 where there is none.
 */
function sameHeadings(old: DocumentModel, model: DocumentModel): (id: number) => number {
  const turns = (each: DocumentModel) => {
    const seen = new Map<number, number>();
    return each.headings.map((heading) => {
      const turn = seen.get(heading.frameIndex) ?? 0;
      seen.set(heading.frameIndex, turn + 1);
      return `${heading.frameIndex}:${turn}`;
    });
  };
  const now = new Map(turns(model).map((turn, i) => [turn, model.headings[i].id]));
  const moved = new Map(turns(old).map((turn, i) => [old.headings[i].id, now.get(turn) ?? -1]));
  return (id) => moved.get(id) ?? -1;
}

export class Reload {
  readonly #parts: ViewerParts;
  /** Counts the reloads: only the latest one swaps in. */
  #id = 0;

  /** The version being read, as it is with its own bookmarks. */
  #own: RawDocument | null = null;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
  }

  /** A reload on its way is not wanted any more. */
  cancel(): void {
    this.#id++;
  }

  /**
   * Loads the PDF anew beside the one shown and swaps it in when its slides and headings
   * are known. Until then, and if it fails, the old version stays. Previews are not waited
   * for: the old ones of the slides found again stand in (see `Previews.carry`).
   */
  async run(): Promise<boolean> {
    const { host, document, panels } = this.#parts;
    const swapId = ++this.#id;
    const loadId = document.loadId;
    const live = () => swapId === this.#id && loadId === document.loadId && host.isConnected;
    const url = document.url!;
    let task: PDFDocumentLoadingTask | null = null;
    let thumbs: PdfThumbnailSource | null = null;
    try {
      task = getDocument(document.params(url));
      // The length as the server reports it, or, without one, once the whole file is there.
      let bytes: number | null = null;
      let adopted = false;
      task.onProgress = ({ total }: { loaded: number; total: number }) => {
        if (!(total > 0)) return;
        bytes = total;
        if (adopted && live()) document.state.bytes = total;
      };
      const doc = await task.promise;
      const model = await this.#modelOf(doc);
      thumbs = await PdfThumbnailSource.create(doc, { enhance: !host.plainPreviews, kept: await keptUnder(host.cacheKey) });
      // No wait for previews: those of the slides found again stand in until checked.
      if (!live()) throw new Error('Another load took over.');
      this.#adopt(task, doc, thumbs, model, url);
      document.state.bytes = bytes;
      adopted = true;
      return true;
    } catch {
      thumbs?.destroy();
      if (task) void task.destroy().catch(() => {});
      // A build may still be writing the file; the next notice brings another try.
      if (live()) panels.say('The new version could not be read. The last one stays.');
      return false;
    }
  }

  async #modelOf(doc: PDFDocumentProxy): Promise<DocumentModel> {
    const { host: { structure, leafBookmarks }, document } = this.#parts;
    const own = await readRawDocument(doc as unknown as PdfDocumentLike);
    this.#own = own;
    const outline = this.#parts.missing.outlineFor(own.numPages);
    const raw = outline ? { ...own, outline } : own;
    if (raw.numPages === 0) throw new Error('The PDF has no pages.');
    // A file cut off while it was written may still open; its last page is then missing.
    await doc.getPage(raw.numPages);
    const frameCount = buildModel({ ...raw, outline: [] }, { structure }).frames.length;
    return document.build(raw, { leafBookmarks: resolveLeafMode(raw, frameCount, leafBookmarks), structure });
  }

  /** Puts a new version of the PDF in the place of the one shown. */
  #adopt(task: PDFDocumentLoadingTask, doc: PDFDocumentProxy, thumbs: PdfThumbnailSource, model: DocumentModel, url: string): void {
    const { document, scroll, folds, text, previews, view, search } = this.#parts;
    const old = document.model!;
    const move = movesBetween(old, model);
    const pending = placeAfter(scroll.anchorAt(0), old, move);
    const foldAgain = folds.carry(move.heading, move.frames);
    // Text and links of the slides that stay, so that search and relations do not flicker
    // while the new version is read.
    const index = new SearchIndex(model);
    const texts = text.carried(move.frame, index);
    // The previews of the slides found again stand in until checked.
    previews.carry(old, model, move.target, thumbs);
    const id = document.replace(task, doc, thumbs, url);
    document.takeRaw(this.#own!);
    scroll.show(pending);
    scroll.unfollow();
    view.adopt(model);
    folds.adopt(model);
    previews.forgetCovers();
    search.use(index);
    text.adopt(texts);
    this.#carry(old, model, move, foldAgain);
    void text.read(id, document.pages!, model);
  }

  /** The same pages under another outline: the model changes in place, the headings are new, and what was folded stays so. */
  remodel(model: DocumentModel): void {
    const { document, scroll, folds, text, view, search, previews, navigate } = this.#parts;
    const old = document.model!;
    // The slides are the same ones; what stood at a heading stays there where the heading still
    // stands before the same slide, else at its first slide.
    const anchor = scroll.anchorAt(0);
    const pending: Pending | null = anchor && anchor.kind !== 'frame' ? atHeading(old, model, anchor) : anchor;
    const index = new SearchIndex(model);
    text.carried((frame) => frame, index);
    scroll.show(pending);
    scroll.unfollow();
    navigate.unmark();
    // What was folded stays folded: a name or a level that changed is no reason to open everything.
    const foldAgain = folds.carry(sameHeadings(old, model), (frames) => new Set(frames));
    view.adopt(model);
    folds.adopt(model);
    foldAgain();
    previews.forgetCovers();
    search.use(index);
    search.requery();
    search.state.progress = index.progress;
    view.drop();
    document.setModel(model);
  }

  /** Carries over what the reader set up, shows the new version and says so. */
  #carry(old: DocumentModel, model: DocumentModel, move: Moves, foldAgain: () => void): void {
    const { host, document, selection, navigate, opening, search, tags, view } = this.#parts;
    const announceSelection = selection.adopt(move.frame);
    foldAgain();
    navigate.carry(move.frame, move.heading);
    const placeAddress = opening.adopt(old, model, move.frame);
    search.requery();
    tags.adopt(model);
    document.state.structure = 1;
    search.state.progress = search.index!.progress;
    view.drop();
    document.setModel(model);

    const detail: ReadyDetail = { title: model.title, frames: model.frames.length, pages: model.numPages, model };
    host.dispatchEvent(new CustomEvent<ReadyDetail>('loaded', { detail, bubbles: true, composed: true }));
    host.dispatchEvent(new CustomEvent<ReadyDetail>('ready', { detail, bubbles: true, composed: true }));
    announceSelection();
    placeAddress();
  }
}

import MiniSearch from 'minisearch';
import { headingPath, type DocumentModel, type Heading } from './model.js';

interface FrameDoc {
  id: number;
  title: string;
  path: string;
  text: string;
}

/**
 * Typo-tolerant search over frames. Frame titles and the titles of the headings above a
 * frame are searchable from the start; slide text is added frame by frame as it is read.
 */
export class SearchIndex {
  #index: MiniSearch<FrameDoc>;
  #docs: FrameDoc[];
  #withText = 0;
  #hasText: boolean[];

  constructor(readonly model: DocumentModel) {
    this.#index = new MiniSearch<FrameDoc>({
      fields: ['title', 'path', 'text'],
      idField: 'id',
      searchOptions: {
        prefix: true,
        // No typos in very short words, one in medium ones, two in long ones.
        fuzzy: (term) => (term.length <= 3 ? 0 : term.length <= 7 ? 1 : 2),
        combineWith: 'AND',
      },
    });
    // Headings that point at a frame count for it too, also when a later heading on the
    // same page is the one the frame is listed under.
    const pointing = new Map<number, string[]>();
    for (const heading of model.headings) {
      const list = pointing.get(heading.frameIndex) ?? [];
      list.push(heading.title);
      pointing.set(heading.frameIndex, list);
    }
    this.#docs = model.frames.map((frame) => ({
      id: frame.index,
      title: `${frame.title ?? ''} ${frame.label}`,
      path: [...headingPath(frame.heading).map((h) => h.title), ...(pointing.get(frame.index) ?? [])].join(' '),
      text: '',
    }));
    this.#hasText = model.frames.map(() => false);
    this.#index.addAll(this.#docs);
  }

  /** Sets the slide text of a frame: the text of all its steps together. */
  setFrameText(frameIndex: number, text: string): void {
    const doc = this.#docs[frameIndex];
    if (!doc) return;
    const next = { ...doc, text };
    // remove() takes the document out at once. replace() and discard() only mark it and
    // clean up later in the background, which fails when further changes arrive meanwhile.
    this.#index.remove(doc);
    this.#index.add(next);
    this.#docs[frameIndex] = next;
    if (!this.#hasText[frameIndex]) {
      this.#hasText[frameIndex] = true;
      this.#withText++;
    }
  }

  hasText(frameIndex: number): boolean {
    return this.#hasText[frameIndex] === true;
  }

  /** Share of frames whose slide text has been read, 0..1. */
  get progress(): number {
    return this.#docs.length === 0 ? 1 : this.#withText / this.#docs.length;
  }

  /** Indices of matching frames, or null when the query is empty (no filter). */
  query(query: string): Set<number> | null {
    const trimmed = query.trim();
    if (trimmed === '') return null;
    return new Set(this.#index.search(trimmed).map((hit) => hit.id as number));
  }
}

/** A heading is shown under a filter when a frame below it, or the frame it points at, is shown. */
export function visibleHeadings(model: DocumentModel, matches: Set<number> | null): Set<number> | null {
  if (matches === null) return null;
  const visible = new Set<number>();
  const mark = (heading: Heading | null) => {
    for (let h = heading; h && !visible.has(h.id); h = h.parent) visible.add(h.id);
  };
  for (const index of matches) mark(model.frames[index].heading);
  for (const heading of model.headings) {
    if (heading.frames.length === 0 && matches.has(heading.frameIndex)) mark(heading);
  }
  return visible;
}

import MiniSearch from 'minisearch';
import { headingPath, type DocumentModel, type Heading } from './model.js';
import { isEmptyQuery, parseQuery, type Term } from './query.js';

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
        fuzzy: typos,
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

  /**
   * Indices of matching frames, or null when the query is empty (no filter).
   * For the syntax see `query.ts`: words, `OR` or `|`, `-word`, `"a phrase"`.
   */
  query(query: string): Set<number> | null {
    const parsed = parseQuery(query);
    if (isEmptyQuery(parsed)) return null;
    let result: Set<number> | null = null;
    for (const group of parsed.groups) {
      const any = new Set<number>();
      for (const term of group) for (const id of this.#find(term, true)) any.add(id);
      if (result === null) {
        result = any;
      } else {
        for (const id of result) if (!any.has(id)) result.delete(id);
      }
      if (result.size === 0) return result;
    }
    // Only exclusions: start from every frame.
    result ??= new Set(this.#docs.map((doc) => doc.id));
    for (const term of parsed.excluded) {
      // Leaving out is strict: a typo-tolerant match would drop slides that merely look alike.
      for (const id of this.#find(term, false)) result.delete(id);
    }
    return result;
  }

  /** Frames that contain one term. */
  #find(term: Term, tolerant: boolean): number[] {
    const options = tolerant ? undefined : { fuzzy: 0 as const };
    const hits = this.#index.search(term.text, term.phrase ? { prefix: false, fuzzy: 0 } : options)
      .map((hit) => hit.id as number);
    if (!term.phrase) return hits;
    // The index knows that all words occur; the phrase also needs them side by side.
    const wanted = normalize(term.text);
    return hits.filter((id) => {
      const doc = this.#docs[id];
      return [doc.title, doc.path, doc.text].some((field) => normalize(field).includes(wanted));
    });
  }
}

/** No typos in very short words, one in medium ones, two in long ones. */
function typos(term: string): number {
  return term.length <= 3 ? 0 : term.length <= 7 ? 1 : 2;
}

/** Lower case with every run of characters that are not letters or digits as one space. */
function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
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

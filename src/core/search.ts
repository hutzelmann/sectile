import MiniSearch from 'minisearch';
import { headingPath, type DocumentModel, type Heading } from './model.js';
import { isEmptyQuery, parseQuery, type ParsedQuery, type Term } from './query.js';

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
  /** Frames by page label, for queries that name a page. */
  #byLabel = new Map<string, number[]>();
  /** Frames by tag key, in the order of the deck's tags. Empty for a deck without tags. */
  #byTag = new Map<string, number[]>();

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
    for (const frame of model.frames) {
      const list = this.#byLabel.get(frame.label);
      if (list) list.push(frame.index);
      else this.#byLabel.set(frame.label, [frame.index]);
    }
    for (const tag of model.tags) this.#byTag.set(tag.key, []);
    for (const frame of model.frames) for (const key of frame.tags) this.#byTag.get(key)?.push(frame.index);
    this.#index.addAll(this.#docs);
  }

  /** True when the deck has tags, so that `#key` is a tag term. */
  get hasTags(): boolean {
    return this.#byTag.size > 0;
  }

  /** Reads a query with the syntax of this deck. */
  parse(query: string): ParsedQuery {
    return parseQuery(query, { tags: this.hasTags });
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

  /** Sets the title of a frame that has none of its own, such as one read from the slide. */
  setFrameTitle(frameIndex: number, title: string | null): void {
    const doc = this.#docs[frameIndex];
    if (!doc) return;
    const next = { ...doc, title: `${title ?? ''} ${this.model.frames[frameIndex].label}` };
    if (next.title === doc.title) return;
    this.#index.remove(doc);
    this.#index.add(next);
    this.#docs[frameIndex] = next;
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
    return this.#evaluate(this.parse(query), new Map());
  }

  /**
   * For each tag of the deck, the number of frames the query would match with that tag
   * required and none of its other terms on that tag: what a click on its chip would give,
   * and with an empty query the number of frames that carry the tag. A tag the query requires
   * already, also as one of several joined by OR, counts the matches that carry it.
   */
  tagCounts(query: string): Map<string, number> {
    const parsed = this.parse(query);
    const cache = new Map<string, number[]>();
    const counts = new Map<string, number>();
    const matches = this.#evaluate(parsed, cache);
    for (const [key, frames] of this.#byTag) {
      const on = (term: Term) => term.tag === true && term.text.toLowerCase() === key;
      if (matches && parsed.groups.some((group) => group.some(on))) {
        // Required already, also as one of several: the matches that carry it.
        counts.set(key, frames.filter((id) => matches.has(id)).length);
        continue;
      }
      const groups = parsed.groups.map((group) => group.filter((term) => !on(term))).filter((group) => group.length > 0);
      const excluded = parsed.excluded.filter((term) => !on(term));
      const tag: Term = { text: key, phrase: false, tag: true };
      counts.set(key, this.#evaluate({ groups: [...groups, [tag]], excluded }, cache)?.size ?? 0);
    }
    return counts;
  }

  /** Matching frames of a parsed query; `cache` keeps the frames of terms already looked up. */
  #evaluate(parsed: ParsedQuery, cache: Map<string, number[]>): Set<number> | null {
    if (isEmptyQuery(parsed)) return null;
    const find = (term: Term, tolerant: boolean) => {
      const id = `${tolerant ? 1 : 0}${term.tag ? '#' : term.phrase ? '"' : ' '}${term.text}`;
      let hits = cache.get(id);
      if (!hits) cache.set(id, hits = this.#find(term, tolerant));
      return hits;
    };
    let result: Set<number> | null = null;
    for (const group of parsed.groups) {
      const any = new Set<number>();
      for (const term of group) for (const id of find(term, true)) any.add(id);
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
      for (const id of find(term, false)) result.delete(id);
    }
    return result;
  }

  /**
   * A tag term means the frames that carry the tag, exactly when the key is complete; a key
   * typed in part means the frames with a tag that begins with it, as for page labels.
   * Never slide text: tags and text stay apart.
   */
  #findTag(text: string): number[] {
    const key = text.toLowerCase();
    const exact = this.#byTag.get(key);
    if (exact) return exact;
    const begins = new Set<number>();
    for (const [other, frames] of this.#byTag) if (other.startsWith(key)) for (const id of frames) begins.add(id);
    return [...begins];
  }

  /**
   * A word that names a page means that page, exactly: `4:19` is slide 4:19 and neither
   * 4:9 nor a slide that mentions 4:19. Returns null when the word is no page.
   *
   * A word shaped like a page label that matches none completely finds the pages whose label
   * begins with it, so `4:1` on the way to `4:19` shows 4:10 to 4:19; never anything else.
   * A bare number such as `3` may be a page or a word on a slide: that is left to the
   * ordinary search, with the page added.
   */
  #findPage(word: string): number[] | null {
    const exact = this.#byLabel.get(word);
    if (looksLikeLabel(word)) {
      if (exact) return exact;
      const begins: number[] = [];
      for (const [label, frames] of this.#byLabel) if (label.startsWith(word)) begins.push(...frames);
      return begins;
    }
    if (!exact) return null;
    const mentions = this.#index.search(word, { prefix: false, fuzzy: 0 }).map((hit) => hit.id as number);
    return [...new Set([...exact, ...mentions])];
  }

  /** Frames that contain one term. */
  #find(term: Term, tolerant: boolean): number[] {
    if (term.tag) return this.#findTag(term.text);
    if (!term.phrase) {
      const pages = this.#findPage(term.text);
      if (pages) return pages;
    }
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

/**
 * No typos in very short words, one in medium ones, two in long ones. And none in anything
 * with a digit: 2023 is not 2024, and a page number is meant exactly.
 */
function typos(term: string): number {
  if (/\d/.test(term)) return 0;
  return term.length <= 3 ? 0 : term.length <= 7 ? 1 : 2;
}

/** True for a word shaped like a page label such as 4:19, A-3 or 2.1: a digit and a mark between. */
function looksLikeLabel(term: string): boolean {
  return /\d/.test(term) && /[^\p{L}\p{N}]/u.test(term);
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

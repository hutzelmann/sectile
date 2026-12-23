/**
 * Titles read from the slides: the heading line of every page, from the lines of text of all
 * pages with their size and place. Sizes and places are shares of the page height and width.
 */

/** One line of a page: its words, its size, and the place of its top and left edge. */
export interface TextLine { text: string; size: number; top: number; left: number }

export interface PageLines { portrait: boolean; lines: readonly TextLine[] }

export type TitleReason = 'place' | 'size' | 'doubtful' | 'no text' | 'text document';

export interface ReadTitle { title: string | null; why: TitleReason }

// The numbers of the rule were measured on real decks; change one only with a new measurement.

/** A line of the largest size of its page is at least this share of it. */
const SAME_SIZE = 0.93;
/** The next line of one heading stands this far below, in sizes of the line above. */
const PITCH = { least: 0.9, most: 1.6 };
/** Words that stand on this share of the pages, and on this many, are a header or footer. */
const RUNNING = { share: 0.3, pages: 3 };
/** Above this share of the pages even the largest text is a header. */
const EVERYWHERE = 0.6;
/** A heading found by size is this much larger than everything else, and than the deck's usual text. */
const CLEARLY_LARGER = 1.12;
/** The place for headings is shared by this share of the pages, and at least this many. */
const SLOT = { share: 0.15, pages: 3 };
/** A first line at that place: its baseline this near, its size in these bounds. */
const NEAR = { baseline: 0.03, smallest: 0.7, largest: 1.2 };
/** A heading is this short at most. */
const MOST_CHARACTERS = 120;
/** A page with more text than this, as the median, belongs to a text document. */
const DOCUMENT_CHARACTERS = 1500;

const letters = (text: string) => text.match(/\p{L}/gu)?.length ?? 0;
const median = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const byTop = (a: TextLine, b: TextLine) => a.top - b.top;
/** The same words, numbers aside, at about the same height. */
const keyOf = (line: TextLine) => `${line.text.toLowerCase().replace(/\d+/g, '#')}@${Math.round(line.top * 40)}`;
const follows = (above: TextLine, below: TextLine) => {
  const pitch = below.top - above.top;
  return pitch <= above.size * PITCH.most && pitch >= above.size * PITCH.least;
};

function isTextDocument(pages: readonly PageLines[]): boolean {
  const portrait = pages.filter((page) => page.portrait).length;
  const characters = median(pages.map((page) => page.lines.reduce((sum, line) => sum + line.text.length, 0)));
  return portrait * 2 > pages.length || characters > DOCUMENT_CHARACTERS;
}

/**
 * The headers and footers of a deck, as keys of lines. A line that is the largest text on
 * most of its pages is a heading that many slides share, and is none, unless most pages of
 * the deck carry it.
 */
export function runningLines(pages: readonly PageLines[]): Set<string> {
  const seen = new Map<string, { pages: number; largest: number }>();
  for (const page of pages) {
    const max = Math.max(0, ...page.lines.filter((line) => letters(line.text) >= 2).map((line) => line.size));
    for (const [key, line] of new Map(page.lines.map((each) => [keyOf(each), each]))) {
      const entry = seen.get(key) ?? { pages: 0, largest: 0 };
      entry.pages++;
      if (line.size >= max * SAME_SIZE) entry.largest++;
      seen.set(key, entry);
    }
  }
  const need = Math.max(RUNNING.pages, Math.ceil(pages.length * RUNNING.share));
  const running = [...seen].filter(([, entry]) => entry.pages >= need
    && (entry.largest * 2 <= entry.pages || entry.pages > pages.length * EVERYWHERE));
  return new Set(running.map(([key]) => key));
}

interface Largest {
  head: TextLine[];
  size: number;
  top: number;
  /** Every other line that can be a heading. */
  rest: TextLine[];
  /** A heading clearly larger than everything else on the page. */
  clear: boolean;
}

/** The largest lines of a page as one heading: the first and up to two more directly below. */
function largest(lines: readonly TextLine[]): Largest | null {
  if (lines.length === 0) return null;
  const size = Math.max(...lines.map((line) => line.size));
  const big = lines.filter((line) => line.size >= size * SAME_SIZE).sort(byTop);
  const head = [big[0]];
  for (const line of big.slice(1)) {
    if (!follows(head[head.length - 1], line)) break;
    head.push(line);
  }
  const rest = lines.filter((line) => !head.includes(line));
  const next = Math.max(0, ...rest.map((line) => line.size));
  const clear = head.length === big.length && head.length <= 3 && size >= next * CLEARLY_LARGER;
  return { head, size, top: head[0].top, rest, clear };
}

interface Slot { base: number; size: number }

/** The place where this deck has its headings: where most of the clear ones stand. */
function slotOf(picks: readonly (Largest | null)[], pages: number): Slot | null {
  const places = new Map<number, Largest[]>();
  for (const pick of picks) {
    if (!pick?.clear || pick.rest.length === 0) continue;
    const place = Math.round((pick.top + pick.size) * 25);
    places.set(place, [...(places.get(place) ?? []), pick]);
  }
  const most = [...places.values()].sort((a, b) => b.length - a.length)[0];
  if (!most || most.length < Math.max(SLOT.pages, pages * SLOT.share)) return null;
  return { base: median(most.map((pick) => pick.top + pick.size)), size: median(most.map((pick) => pick.size)) };
}

const sameAs = (line: TextLine, first: TextLine) => Math.abs(line.size - first.size) <= first.size * (1 - SAME_SIZE);

/**
 * The heading that begins with the topmost line, when that stands at the deck's place: its
 * lines, `doubtful` where lines of its size are stacked, or null when it stands elsewhere.
 */
function byPlace(lines: readonly TextLine[], slot: Slot | null): TextLine[] | 'doubtful' | null {
  const [first, ...below] = [...lines].sort(byTop);
  if (!slot || !first || Math.abs(first.top + first.size - slot.base) > NEAR.baseline
    || first.size < slot.size * NEAR.smallest || first.size > slot.size * NEAR.largest) return null;
  const head = [first];
  for (const line of below) {
    if (!sameAs(line, first) || !follows(head[head.length - 1], line) || head.length === 4) break;
    head.push(line);
  }
  // A line of the same size that adjoins and does not belong to it, such as a section below
  // its chapter: which of them names the slide is not clear.
  const last = head[head.length - 1];
  const adjoins = below.some((line) => !head.includes(line) && sameAs(line, first)
    && line.top > last.top - 0.001 && line.top - last.top < last.size * PITCH.most);
  return head.length > 3 || adjoins ? 'doubtful' : head;
}

/**
 * The words of a heading, or null where they are none. Characters of the private use area are
 * what a font without a table gives for some signs: they are left out.
 */
function wordsOf(head: readonly TextLine[]): string | null {
  const words = head.map((line) => line.text).join(' ').normalize('NFKC')
    .replace(/[\uE000-\uF8FF]/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.;:!?)])/g, '$1').trim();
  return words.length <= MOST_CHARACTERS && /\p{L}{3}/u.test(words) ? words : null;
}

/**
 * The size most of the deck's other text has: the median, by characters, over the lines that
 * are not the largest of their page. 0 for a deck without such text.
 */
function usualSize(picks: readonly (Largest | null)[]): number {
  const lines = picks.flatMap((pick) => pick?.rest ?? []).sort((a, b) => a.size - b.size);
  let left = lines.reduce((sum, line) => sum + line.text.length, 0) / 2;
  return lines.find((line) => (left -= line.text.length) <= 0)?.size ?? 0;
}

const none = (why: TitleReason): ReadTitle => ({ title: null, why });

function readOne(lines: readonly TextLine[], pick: Largest | null, slot: Slot | null, usual: number): ReadTitle {
  if (!pick) return none('no text');
  // Place before size: large marks of a figure are larger than the heading.
  const placed = byPlace(lines, slot);
  if (placed === 'doubtful') return none('doubtful');
  // By size the largest line must also be large for the deck: else the only line beside a
  // figure, such as its source, would be taken.
  const head = placed ?? (pick.clear && pick.size >= usual * CLEARLY_LARGER ? pick.head : null);
  const title = head && wordsOf(head);
  return title ? { title, why: placed ? 'place' : 'size' } : none('doubtful');
}

/** The heading of every page, or none: in doubt there is none. */
export function readTitles(pages: readonly PageLines[]): ReadTitle[] {
  if (pages.length === 0 || isTextDocument(pages)) return pages.map(() => none('text document'));
  const running = runningLines(pages);
  // What can be a heading: no header or footer, two letters, above the lowest tenth.
  const candidates = pages.map((page) => page.lines
    .filter((line) => !running.has(keyOf(line)) && letters(line.text) >= 2 && line.top < 0.9));
  const picks = candidates.map(largest);
  const slot = slotOf(picks, pages.length);
  const usual = usualSize(picks);
  return candidates.map((lines, i) => readOne(lines, picks[i], slot, usual));
}

/** A bookmark a program wrote because it had no title. */
const PLACEHOLDER = /^((slide|folie|diapositive|diapositiva)( (number|nr\.?|no\.?))?( ?\d+)?|title goes here|no slide title|click to add title|powerpoint[- ](presentation|präsentation))$/i;

/**
 * What a slide is called: its own title, from a bookmark or a sections list, else the one read
 * from it. An own title that is only a placeholder gives way to a read one.
 */
export function calledBy(own: string | null, read: string | null | undefined): string | null {
  return read && (own === null || PLACEHOLDER.test(own.trim())) ? read : own;
}

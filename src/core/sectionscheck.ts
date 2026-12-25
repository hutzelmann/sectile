/**
 * What can be seen to be wrong with an outline: in the model it gives, and in whether its
 * titles stand on their pages.
 */
import { cardWord, framesUnder, type DocumentModel, type RawOutlineItem } from './model.js';
import { nameParts } from './names.js';

/** A chapter with a greater share of the slides holds nearly all of them. */
const NEARLY_ALL = 0.8;
/** More chapters than this share of the slides are a chapter per slide. */
const TOO_MANY_CHAPTERS = 1 / 3;
/** A greater share of slides that are not on the list is said. */
const MISSING = 1 / 5;
/** Listed this densely up to a slide, a list that stops there was cut off. */
const DENSE = 0.8;
/** Headings without slides that are named; the rest are counted. */
const NAMED_EMPTY = 3;

export interface Judgement {
  /** "4 chapters, 4 sections; they name 32 of 36 pages." */
  summary: string;
  warnings: string[];
}

const many = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function chapterWarnings(model: DocumentModel): string[] {
  const { chapters, frames } = model;
  const word = cardWord(model);
  const warnings: string[] = [];
  if (chapters.some((chapter) => framesUnder(chapter).length > frames.length * NEARLY_ALL)) {
    warnings.push(`One chapter holds nearly every ${word}. A level may be missing or one too many.`);
  }
  if (chapters.length > frames.length * TOO_MANY_CHAPTERS) {
    warnings.push(`There are ${many(chapters.length, 'chapter')} for ${many(frames.length, word)}.`);
  }
  return warnings;
}

function emptyHeadings({ headings }: DocumentModel): string[] {
  const empty = headings.filter((heading) => framesUnder(heading).length === 0);
  const named = empty.slice(0, NAMED_EMPTY).map((heading) => `'${heading.title}' has no pages.`);
  return empty.length > NAMED_EMPTY ? [...named, `and ${empty.length - NAMED_EMPTY} more`] : named;
}

/** The slides an entry or a heading of the outline points at. */
function listed(items: readonly RawOutlineItem[], frameOfPage: readonly number[], into = new Set<number>()): Set<number> {
  for (const item of items) {
    const frame = item.page === null ? undefined : frameOfPage[item.page];
    if (frame !== undefined) into.add(frame);
    listed(item.children, frameOfPage, into);
  }
  return into;
}

/** Whether some entry is a page number alone, which only a list of the slides has. */
const hasBare = (items: readonly RawOutlineItem[]): boolean =>
  items.some((item) => (item.children.length === 0 ? item.title.trim() === '' : hasBare(item.children)));

/**
 * A list that names nearly every slide up to one and nothing after it was cut off on the way:
 * a list of headings has gaps, and one that leaves slides out leaves them out throughout.
 */
function cutOff(slides: number, frameOfPage: readonly number[], on: ReadonlySet<number>): string | null {
  const last = Math.max(-1, ...on);
  const rest = slides - 1 - last;
  if (rest <= slides * MISSING || rest < 2 || on.size < (last + 1) * DENSE) return null;
  const page = frameOfPage.lastIndexOf(last) + 1;
  return `${many(frameOfPage.length - page, 'page')} after page ${page} are not listed. The answer looks cut off.`;
}

/**
 * Slides left out of a list of the slides. Where the lines with nothing below them are
 * headings, the list holds headings only, which is fine unless it also has bare numbers.
 */
function listWarnings({ frames, frameOfPage, headings, leafBookmarks }: DocumentModel, outline: readonly RawOutlineItem[]): string[] {
  const cut = cutOff(frames.length, frameOfPage, listed(outline, frameOfPage));
  if (cut) return [cut];
  if (leafBookmarks === 'heading') {
    if (!hasBare(outline) || !headings.some((heading) => heading.children.length > 0)) return [];
    return ['Too few pages are on the list, so every line with a title became a heading. Ask for a line for every page, or for headings only.'];
  }
  const missing = frames.length - listed(outline, frameOfPage).size;
  if (missing <= frames.length * MISSING) return [];
  return [`${many(missing, cardWord({ frames }))} ${missing === 1 ? 'is' : 'are'} missing from the list.`];
}

/** What looks wrong in the model an outline gave. */
export function judgeOutline(model: DocumentModel, outline: readonly RawOutlineItem[]): Judgement {
  const { frames, headings, chapters } = model;
  const sections = headings.filter((heading) => heading.rank === 2).length;
  const titled = frames.filter((frame) => frame.title !== null).length;
  const warnings = [...chapterWarnings(model), ...emptyHeadings(model), ...listWarnings(model, outline)];
  // The titles these sections give: fewer than those the pages show themselves.
  const summary = `${many(chapters.length, 'chapter')}, ${many(sections, 'section')}; they name ${titled} of ${many(frames.length, cardWord(model))}.`;
  return { summary, warnings };
}

/** Below this share of titles on their pages a shift of all numbers is looked for. */
const FITS_POORLY = 0.75;
/** The share a shift must reach to be offered. */
const FITS_WELL = 0.85;
/** The shifts tried, the likelier first. */
const SHIFTS = [1, -1, 2, -2, 3, -3];

export interface TitleFit {
  /** How many titles could be looked for, and the share of them that stands on its page; null without any. */
  asked: number;
  share: number | null;
  /** The pages, from 1, of the titles that do not stand on them. */
  off: number[];
  /** A shift of all page numbers that fits clearly better, when few titles fit. */
  better: { shift: number; share: number } | null;
}

/** Letters and digits, two characters or more, without case and accents. */
const words = (text: string): string[] =>
  text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]{2,}/gu) ?? [];

/** Whether more than half the words of a title stand on a page; null where that cannot be asked. */
function onPage(title: readonly string[], page: ReadonlySet<string> | undefined): boolean | null {
  if (title.length === 0 || !page || page.size === 0) return null;
  return title.filter((word) => page.has(word)).length * 2 > title.length;
}

/**
 * The titles of slides as printed: the entries with nothing below them, without the words added
 * to tell them apart. A heading is worded freely and is not looked for.
 */
function slideTitles(items: readonly RawOutlineItem[]): { words: string[]; page: number }[] {
  return items.flatMap((item) => {
    if (item.children.length > 0) return slideTitles(item.children);
    return item.page === null ? [] : [{ words: words(nameParts(item.title).printed), page: item.page }];
  });
}

/**
 * How well the titles of an outline stand on their pages. `pageTexts` holds the text of each
 * page; a page without text does not count.
 */
export function titleFit(items: readonly RawOutlineItem[], pageTexts: readonly string[]): TitleFit {
  const titles = slideTitles(items);
  const pages = pageTexts.map((text) => new Set(words(text)));
  const shifted = (shift: number) => {
    const found = titles.map((title) => ({ page: title.page, hit: onPage(title.words, pages[title.page + shift]) }))
      .filter(({ hit }) => hit !== null);
    const off = found.filter(({ hit }) => !hit).map(({ page }) => page + 1);
    return { asked: found.length, share: found.length === 0 ? null : (found.length - off.length) / found.length, off };
  };
  const here = shifted(0);
  let better: TitleFit['better'] = null;
  if (here.share !== null && here.share < FITS_POORLY) {
    for (const shift of SHIFTS) {
      const { asked, share } = shifted(shift);
      // A shift that moves most titles off the PDF says nothing.
      if (share !== null && share >= FITS_WELL && asked * 2 >= here.asked && share > (better?.share ?? 0)) better = { shift, share };
    }
  }
  return { ...here, better };
}

/** The outline with every page number moved by `by`. */
export function shiftPages(items: readonly RawOutlineItem[], by: number): RawOutlineItem[] {
  return items.map((item) => ({
    ...item, page: item.page === null ? null : item.page + by, children: shiftPages(item.children, by),
  }));
}

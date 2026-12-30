/**
 * Tags that are not in a PDF: the reader adds them to pages, or an assistant proposes them. A
 * tag is a name and the pages that carry it, by their position in the PDF, so that a PDF
 * without page labels and without headings can have tags too. In a sections file each tag is
 * one line in the block of its PDF:
 *
 *   tag example: 4, 9-11, 23
 *
 * A tag of the same key as one the PDF brings itself is that tag, on more pages. What the PDF
 * says is never taken away: these tags only add.
 */
import type { Tag } from './tags.js';

export interface PageTag {
  /** As shown: the label of the tag. Its key is {@link tagKey} of it. */
  name: string;
  /** Positions of the pages in the PDF, from 0, rising, each once. */
  pages: number[];
}

/** The longest name a tag may have. */
export const TAG_NAME_MAX = 40;

/**
 * A name as it is kept: on one line, without a `#` before it, without colons and quotes (a
 * colon ends the name in a sections file, a quote ends a word of a search), at most
 * {@link TAG_NAME_MAX} characters. '' when nothing is left.
 */
export function tagName(typed: string): string {
  const name = typed.replace(/[:"]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^#+\s*/, '');
  return name.slice(0, TAG_NAME_MAX).trim();
}

/** The key of a name, as in `#key`: lower case, a hyphen for every space. */
export function tagKey(name: string): string {
  return tagName(name).toLowerCase().replaceAll(' ', '-');
}

const sorted = (pages: Iterable<number>) => [...new Set(pages)].sort((a, b) => a - b);

/** Page positions as the text of a sections file: from 1, runs of three or more as a range. */
export function formatPages(pages: readonly number[]): string {
  const parts: string[] = [];
  const all = sorted(pages);
  for (let i = 0; i < all.length; i++) {
    let last = i;
    while (last + 1 < all.length && all[last + 1] === all[last] + 1) last++;
    if (last - i >= 2) {
      parts.push(`${all[i] + 1}-${all[last] + 1}`);
      i = last;
    } else {
      parts.push(String(all[i] + 1));
    }
  }
  return parts.join(', ');
}

/** A range is never longer than this: a slip such as "1-100000" tags nothing. */
const RANGE_MAX = 10_000;

/**
 * Reads page numbers and ranges as written (from 1) into positions from 0. Numbers are
 * separated by commas, semicolons or spaces; a range is written with a hyphen or a dash, in
 * either direction. Null where something else stands there.
 */
export function parsePages(text: string): number[] | null {
  const pages: number[] = [];
  const joined = text.split(/[-–—]/).map((piece) => piece.trim()).join('-');
  for (const part of joined.split(/[\s,;]+/)) {
    if (part === '') continue;
    const range = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!range) return null;
    const from = Number(range[1]);
    const to = Number(range[2] ?? range[1]);
    if (Math.abs(to - from) > RANGE_MAX) return null;
    for (let page = Math.min(from, to); page <= Math.max(from, to); page++) pages.push(page - 1);
  }
  return sorted(pages);
}

/** A line of a sections file that gives a tag, as written: page numbers from 1. */
export interface TagLine {
  /** The line of the text, from 1. */
  line: number;
  name: string;
  /** As written: from 1. */
  pages: number[];
}

/**
 * Reads what follows `tag` on a line: the name, a colon, the pages. The name ends at the last
 * colon. Null where the line gives no name or no page numbers; a tag without pages has a name
 * and an empty list.
 */
export function parseTagLine(rest: string, line: number): TagLine | null {
  const colon = rest.lastIndexOf(':');
  if (colon < 0) return null;
  const name = tagName(rest.slice(0, colon));
  const pages = parsePages(rest.slice(colon + 1));
  if (name === '' || pages === null) return null;
  return { line, name, pages: pages.map((page) => page + 1) };
}

/** The lines of a block's tags, in the form of the format. */
export function tagLines(tags: readonly PageTag[]): string[] {
  return normalTags(tags).map(({ name, pages }) => `tag ${name}: ${formatPages(pages)}`);
}

/** One tag per key in order of first use, pages rising and each once; tags without a page are left out. */
export function normalTags(tags: readonly PageTag[]): PageTag[] {
  const byKey = new Map<string, PageTag>();
  for (const tag of tags) {
    const name = tagName(tag.name);
    const key = tagKey(name);
    if (key === '') continue;
    const known = byKey.get(key);
    if (known) known.pages = sorted([...known.pages, ...tag.pages]);
    else byKey.set(key, { name, pages: sorted(tag.pages) });
  }
  return [...byKey.values()].filter((tag) => tag.pages.length > 0);
}

export interface TagProblem {
  /** The line of the text; 0 when it is the text as a whole. */
  line: number;
  message: string;
}

/**
 * The tags of a block for a PDF of `pages` pages, and what does not fit. A page the PDF does
 * not have is a problem and tags nothing; the other pages of the line are kept.
 */
export function tagsOfLines(lines: readonly TagLine[], pages: number): { tags: PageTag[]; problems: TagProblem[] } {
  const problems: TagProblem[] = [];
  const tags = lines.map(({ line, name, pages: written }) => {
    const beyond = written.filter((page) => page < 1 || page > pages);
    if (beyond.length > 0) {
      problems.push({ line, message: `Line ${line}: the tag “${name}” names page ${beyond[0]}, but the PDF has ${pages} ${pages === 1 ? 'page' : 'pages'}.` });
    }
    return { name, pages: written.filter((page) => page >= 1 && page <= pages).map((page) => page - 1) };
  });
  return { tags: normalTags(tags), problems };
}

/** Why a name cannot be a tag, or null. `taken` are the keys that another tag has. */
export function nameProblem(typed: string, taken: readonly string[] = []): string | null {
  const key = tagKey(typed);
  if (key === '') return 'A tag needs a name.';
  if (taken.includes(key)) return `There is a tag “${tagName(typed)}” already.`;
  return null;
}

/** Adds pages to a tag, which is made where there is none of its key. An existing tag keeps its name. */
export function addTag(tags: readonly PageTag[], name: string, pages: Iterable<number>): PageTag[] {
  return normalTags([...tags, { name, pages: [...pages] }]);
}

/** Takes pages away from the tag of a key. A tag without a page is gone. */
export function removeTag(tags: readonly PageTag[], key: string, pages: Iterable<number>): PageTag[] {
  const gone = new Set(pages);
  return normalTags(tags.map((tag) => (tagKey(tag.name) === key ? { ...tag, pages: tag.pages.filter((page) => !gone.has(page)) } : tag)));
}

/** Takes a tag away from all pages. */
export function dropTag(tags: readonly PageTag[], key: string): PageTag[] {
  return normalTags(tags.filter((tag) => tagKey(tag.name) !== key));
}

/**
 * Gives the tag of a key another name, in its place. Where a tag of the new name exists, the
 * two become one, in the place of the first of them. An empty name changes nothing.
 */
export function renameTag(tags: readonly PageTag[], key: string, name: string): PageTag[] {
  const next = tagName(name);
  if (next === '') return normalTags(tags);
  const to = tagKey(next);
  // The tag that is renamed gives the name; one that had the key already keeps its place.
  const named = tags.map((tag) => (tagKey(tag.name) === key || tagKey(tag.name) === to ? { ...tag, name: next } : tag));
  return normalTags(named);
}

/** Adds the tags of `more` to `tags`: pages are added, none is taken away, names in use stay. */
export function mergeTags(tags: readonly PageTag[], more: readonly PageTag[]): PageTag[] {
  return normalTags([...tags, ...more]);
}

/** Whether all, some or none of `pages` carry each tag: what a list of tags says of a selection. */
export function tagStates(tags: readonly PageTag[], pages: Iterable<number>): Map<string, 'all' | 'some' | 'none'> {
  const selected = sorted(pages);
  const states = new Map<string, 'all' | 'some' | 'none'>();
  for (const tag of normalTags(tags)) {
    const carried = new Set(tag.pages);
    const count = selected.filter((page) => carried.has(page)).length;
    states.set(tagKey(tag.name), count === 0 ? 'none' : count === selected.length ? 'all' : 'some');
  }
  return states;
}

/** A tag as the model lists it: the name is its label; no group and no description. */
export const tagOf = (tag: PageTag): Tag => ({ key: tagKey(tag.name), label: tagName(tag.name), axis: null, description: null });

/** What the list of the tag field holds for what was typed. */
export interface TagOffer<T> {
  /** The tags in use that match, the best first. */
  matches: T[];
  /** The name of a new tag to offer after them; null where a tag of that name exists or nothing was typed. */
  add: string | null;
}

/**
 * The tags in use that match what was typed: one whose name is what was typed first, then those
 * that begin with it, then those that hold it, each in the order given. Capitals do not count.
 * A new tag is offered last, and not at all where one of its key exists: so Enter, which takes
 * the first entry, never makes "ex" beside "example".
 */
export function offerTags<T extends { key: string; label: string }>(tags: readonly T[], typed: string): TagOffer<T> {
  const name = tagName(typed);
  const key = tagKey(name);
  if (key === '') return { matches: [...tags], add: null };
  const words = name.toLowerCase();
  const rank = (tag: T): number => {
    const label = tag.label.toLowerCase();
    if (tag.key === key) return 0;
    if (tag.key.startsWith(key) || label.startsWith(words)) return 1;
    return tag.key.includes(key) || label.includes(words) ? 2 : 3;
  };
  const matches = [0, 1, 2].flatMap((wanted) => tags.filter((tag) => rank(tag) === wanted));
  return { matches, add: tags.some((tag) => tag.key === key) ? null : name };
}

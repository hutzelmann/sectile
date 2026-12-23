/**
 * The sections file: a text that gives, for one PDF or several, one line per bookmark.
 *
 *   sectile: 1
 *   title: Bread at Home
 *
 *   file: bread-1-ingredients.pdf
 *   pages: 36
 *   title: Networks
 *   1 Flour
 *     2 Types of flour
 *     3
 *
 * Page numbers in the text are the positions of the pages in the PDF, counted from 1. The
 * text is written by an assistant or by hand, so it is read with tolerance and written
 * strictly. A page number alone is a slide without a title; a heading always has one. Key lines of a later version are skipped.
 */
import type { RawOutlineItem } from './model.js';

export interface SectionsLine {
  /** The line of the text, from 1. */
  line: number;
  /** Width of the indentation; a tab counts as two spaces. */
  indent: number;
  /** As written: from 1. */
  page: number;
  /** '' for a slide without a title. */
  title: string;
}

export interface SectionsBlock {
  /** As written after `file:`; null for a text without a header. */
  file: string | null;
  pages: number | null;
  title: string | null;
  lines: SectionsLine[];
}

export interface SectionsFile {
  version: number | null;
  title: string | null;
  files: SectionsBlock[];
}

const KEY = /^(sectile|title|file|pages)[ \t]*:(.*)$/i;
const ENTRY = /^([ \t]*)(?:[-*•][ \t]+)?(\d+)[.:)]?(?:[ \t]+(.*))?$/;
const FENCE = /^[ \t]*```/;

interface Numbered { raw: string; line: number }

/** The lines to read: what stands inside code fences when there are any, else all. */
function linesOf(text: string): Numbered[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/).map((raw, i) => ({ raw, line: i + 1 }));
  if (!lines.some(({ raw }) => FENCE.test(raw))) return lines;
  let inside = false;
  return lines.filter(({ raw }) => {
    if (!FENCE.test(raw)) return inside;
    inside = !inside;
    return false;
  });
}

const count = (value: string): number | null => (/^\d+$/.test(value) ? Number(value) : null);

export function parseSections(text: string): SectionsFile {
  const result: SectionsFile = { version: null, title: null, files: [] };
  let current: SectionsBlock | null = null;
  const block = (): SectionsBlock => {
    if (!current) {
      current = { file: null, pages: null, title: null, lines: [] };
      result.files.push(current);
    }
    return current;
  };
  const key = (name: string, value: string) => {
    if (name === 'sectile') result.version = count(value);
    else if (name === 'pages') block().pages = count(value);
    else if (name === 'title') {
      if (current) current.title = value || null;
      else result.title = value || null;
    } else {
      current = null;
      block().file = value || null;
    }
  };
  for (const { raw, line } of linesOf(text)) {
    const keyed = KEY.exec(raw);
    if (keyed) {
      key(keyed[1].toLowerCase(), keyed[2].trim());
      continue;
    }
    const entry = ENTRY.exec(raw);
    if (!entry) continue;
    const [, indent, page, title = ''] = entry;
    block().lines.push({ line, indent: indent.replaceAll('\t', '  ').length, page: Number(page), title: title.trim() });
  }
  return result;
}

export interface SectionsProblem {
  /** The line of the text the problem is in; 0 when it is the text as a whole. */
  line: number;
  message: string;
}

/** Why a file of this version is not read, or null. */
export function versionProblem({ version }: SectionsFile): SectionsProblem | null {
  if (version === null || version <= 1) return null;
  return { line: 0, message: `This file is of version ${version}. This sectile reads version 1.` };
}

/** The entries as a tree: an entry lies below the nearest one before it that is indented less. */
function treeOf(lines: readonly SectionsLine[]): RawOutlineItem[] {
  const root: RawOutlineItem[] = [];
  const open: { indent: number; item: RawOutlineItem }[] = [];
  for (const { indent, page, title } of lines) {
    while (open.length > 0 && open[open.length - 1].indent >= indent) open.pop();
    const item: RawOutlineItem = { title, page: page - 1, children: [] };
    (open.length > 0 ? open[open.length - 1].item.children : root).push(item);
    open.push({ indent, item });
  }
  return root;
}

/** Pages the PDF does not have, and pages that go back. */
function pageProblems(lines: readonly SectionsLine[], pages: number): SectionsProblem[] {
  const problems: SectionsProblem[] = [];
  let before = 0;
  for (const { line, page } of lines) {
    if (page < 1 || page > pages) {
      problems.push({ line, message: `Line ${line}: page ${page}, but the PDF has ${pages} pages.` });
      continue;
    }
    if (page < before) problems.push({ line, message: `Line ${line}: page ${page} comes after page ${before}. Entries follow the pages.` });
    before = Math.max(before, page);
  }
  return problems;
}

/** Entries with entries below them and no title. */
function untitledHeadings(lines: readonly SectionsLine[]): SectionsProblem[] {
  return lines.filter(({ indent, title }, i) => title === '' && i + 1 < lines.length && lines[i + 1].indent > indent)
    .map(({ line, page }) => ({ line, message: `Line ${line}: page ${page} has entries below it and no title. A heading needs a title.` }));
}

/** The entries of a block as an outline, and what is wrong with them. With a problem nothing of it is to be shown. */
export function outlineOf(block: SectionsBlock, pdf: { pages: number; slides: number }):
  { items: RawOutlineItem[]; problems: SectionsProblem[] } {
  const { lines } = block;
  const items = treeOf(lines);
  const problems = [...pageProblems(lines, pdf.pages), ...untitledHeadings(lines)].sort((a, b) => a.line - b.line);
  if (lines.length === 0) {
    problems.push({ line: 0, message: 'No line of this text is an entry. A line looks like: 12 Title of the slide' });
  } else if (items.length === lines.length && lines.length * 2 >= pdf.slides) {
    problems.push({ line: 0, message: 'This text has no sections: every line is on the same level.' });
  }
  return { items, problems };
}

/** The PDF a block is looked for. `alone`: it is the only PDF there is. */
export interface SectionsPdf { name: string; pages: number; alone?: boolean }

export type BlockChoice =
  /** `renamed`: the name the block was written for, when it is another; `note`: what the reader is told. */
  | { block: SectionsBlock; renamed: string | null; note: string | null }
  | { block: null; why: string };

const stem = (name: string) => name.replace(/\.pdf$/i, '').toLowerCase();

const fits = (block: SectionsBlock, pages: number) => block.pages === null || block.pages === pages;

const otherPages = (made: number, pages: number) => `These sections were made for ${made} pages; this PDF has ${pages}.`;

function taken(block: SectionsBlock, note: string | null = null): BlockChoice {
  return { block, renamed: block.file, note };
}

/** No block has the PDF's name: the only block, or with `guess` the only one with its page count. */
function blockOfAnother(files: readonly SectionsBlock[], pdf: SectionsPdf, strict: boolean): BlockChoice {
  const only = files.length === 1 ? files[0] : null;
  if (only && (!strict || pdf.alone === true) && fits(only, pdf.pages)) return taken(only);
  const same = files.filter((block) => block.pages === pdf.pages);
  if (!strict && !only && same.length === 1) {
    const note = same[0].file === null ? null : `Taken from the sections for ${same[0].file}, which has the same number of pages.`;
    return taken(same[0], note);
  }
  const names = files.flatMap((block) => block.file ?? []);
  // A block without a name can only be told apart by its pages.
  if (names.length === 0 && only && !fits(only, pdf.pages)) return { block: null, why: otherPages(only.pages!, pdf.pages) };
  const named = names.length > 0 ? names.join(', ') : 'another PDF';
  return { block: null, why: `This text has sections for ${named}, none for ${pdf.name}.` };
}

/**
 * The block that belongs to a PDF, or why none does. A block of the PDF's name is used only
 * when its page count is the PDF's. Without one a pasted text (`strict` false) may give its
 * only block, or the only one with as many pages; a file that was added or lies beside a PDF
 * (`strict`) gives its only block to the only PDF there is, and guesses nothing else.
 */
export function blockFor(file: SectionsFile, pdf: SectionsPdf, strict = false): BlockChoice {
  const named = file.files.filter((block) => block.file !== null && stem(block.file) === stem(pdf.name));
  if (named.length === 0) return blockOfAnother(file.files, pdf, strict);
  const block = named.find((candidate) => candidate.pages === pdf.pages) ?? named[0];
  if (fits(block, pdf.pages)) return { block, renamed: null, note: null };
  return { block: null, why: `${otherPages(block.pages!, pdf.pages)} The PDF has changed since.` };
}

export interface SectionsToWrite {
  title?: string | null;
  files: readonly { file: string; pages: number; title?: string | null; items: readonly RawOutlineItem[] }[];
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * The entry lines of an outline; an entry without a page is left out with what is below it. A
 * slide without a title is its page number; what lies below a heading without one moves up a
 * level, as in the model.
 */
function entryLines(items: readonly RawOutlineItem[], depth: number): string[] {
  return items.flatMap((item) => {
    if (item.page === null) return [];
    const title = oneLine(item.title);
    if (!title && item.children.length > 0) return entryLines(item.children, depth);
    return [`${'  '.repeat(depth)}${item.page + 1}${title ? ` ${title}` : ''}`, ...entryLines(item.children, depth + 1)];
  });
}

/** The text of a sections file, in exactly the form of the format. */
export function formatSections({ title, files }: SectionsToWrite): string {
  const head = ['sectile: 1', ...(title ? [`title: ${oneLine(title)}`] : [])];
  const blocks = files.map((block) => [
    `file: ${block.file}`,
    `pages: ${block.pages}`,
    ...(block.title ? [`title: ${oneLine(block.title)}`] : []),
    ...entryLines(block.items, 0),
  ]);
  return `${[head, ...blocks].map((lines) => lines.join('\n')).join('\n\n')}\n`;
}

/**
 * The sections file: a text that gives, for one PDF or several, one line per bookmark.
 *
 *   sectile: 1
 *   title: Bread at Home
 *
 *   file: bread-1-ingredients.pdf
 *   pages: 36
 *   title: Ingredients
 *   group: Bread at Home
 *   kind: lecture
 *   1 Flour
 *     2 Types of flour
 *     3
 *
 * Page numbers in the text are the positions of the pages in the PDF, counted from 1. The
 * text is written by an assistant or by hand, so it is read with tolerance and written
 * strictly. A page number alone is a slide without a title; a heading always has one. `group:`
 * says which PDFs belong together (those with the same words), `kind:` what a PDF is, in the
 * words of whoever wrote it; `group: -` is a PDF that is in no group. `shown: separately` is read
 * and no longer written: the web page wrote it for a group whose PDFs each opened alone. A block
 * may hold header lines alone. Key lines of a later version are skipped.
 * A line `tag example: 4, 9-11` gives pages of the PDF a tag (see `pagetags.ts`).
 * `parts: 1, 40` names the pages at which a heading of the first level wraps chapters, and
 * `parts: -` says that none does: the names are then not asked (see `isPartTitle`). It is
 * written only where the names would say otherwise.
 */
import type { RawOutlineItem } from './model.js';
import { isPartTitle } from './structure.js';
import { nameKey } from './namekey.js';
import { parseTagLine, tagLines, type PageTag, type TagLine } from './pagetags.js';

export interface SectionsLine {
  /** The line of the text, from 1. */
  line: number;
  /** Width of the indentation; a tab counts as two spaces. */
  indent: number;
  /** As written: from 1. */
  page: number;
  /** '' for a slide without a title. */
  title: string;
  /** Whether the entry is a part, where the block has a line `parts:`. */
  part?: boolean;
}

export interface SectionsBlock {
  /** As written after `file:`; null for a text without a header. */
  file: string | null;
  pages: number | null;
  title: string | null;
  /** The PDFs with the same words here belong together; they are the name of what they form. '' stands alone. */
  group?: string | null;
  /** What the PDF is: lecture, exercises, exam, thesis, or any other word. */
  kind?: string | null;
  /** A file written before says that the PDFs of its group are shown separately; the web page then takes them for PDFs in no group. */
  shown?: 'separately';
  lines: SectionsLine[];
  /** The tags the block gives pages of its PDF; left out where it gives none. */
  tags?: TagLine[];
}

export interface SectionsFile {
  version: number | null;
  title: string | null;
  files: SectionsBlock[];
}

const KEY = /^(sectile|title|file|pages|group|kind|shown|parts)[ \t]*:(.*)$/i;
/** `tag example: 4, 9-11`; also read with a colon after `tag`. */
const TAG = /^[ \t]*tag(?:[ \t]*:|[ \t])(.*)$/i;
const ENTRY = /^([ \t]*)(?:[-*•][ \t]+)?(\d+)[.:)]?(?:[ \t]+(?![ \t])(.*))?$/;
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

/** What a block says of its PDF beside its name and pages: its group, what it is, and how a file of before says its group is shown. */
function about(block: SectionsBlock, name: 'group' | 'kind' | 'shown', value: string): void {
  if (name === 'kind') block.kind = value || null;
  else if (name === 'group') block.group = /^[-–—]?$/.test(value) ? '' : value;
  // Any other word is one of a later version: skipped.
  else if (/^separate/i.test(value)) block.shown = 'separately';
}

export function parseSections(text: string): SectionsFile {
  const result: SectionsFile = { version: null, title: null, files: [] };
  let current: SectionsBlock | null = null;
  // What the block says of its parts, and the least indentation so far: an entry on it is of the first level.
  let parts = null as number[] | null;
  let least = Infinity;
  const block = (): SectionsBlock => {
    if (!current) {
      current = { file: null, pages: null, title: null, lines: [] };
      result.files.push(current);
    }
    return current;
  };
  const key = (name: string, value: string) => {
    if (name === 'sectile') result.version = count(value);
    else if (name === 'parts') parts = (value.match(/\d+/g) ?? []).map(Number);
    else if (name === 'pages') block().pages = count(value);
    else if (name === 'title') {
      if (current) current.title = value || null;
      else result.title = value || null;
    } else if (name === 'group' || name === 'kind' || name === 'shown') {
      // Before the first PDF they say nothing of any.
      if (current) about(current, name, value);
    } else {
      current = null;
      parts = null;
      least = Infinity;
      block().file = value || null;
    }
  };
  for (const { raw, line } of linesOf(text)) {
    const keyed = KEY.exec(raw);
    if (keyed) {
      key(keyed[1].toLowerCase(), keyed[2].trim());
      continue;
    }
    const tagged = TAG.exec(raw);
    if (tagged) {
      // A line that names no pages is skipped as any other.
      const tag = parseTagLine(tagged[1], line);
      if (tag) (block().tags ??= []).push(tag);
      continue;
    }
    const entry = ENTRY.exec(raw);
    if (!entry) continue;
    const [, space, page, title = ''] = entry;
    const indent = space.replaceAll('\t', '  ').length;
    least = Math.min(least, indent);
    block().lines.push({ line, indent, page: Number(page), title: title.trim(), ...(parts ? { part: indent === least && parts.includes(Number(page)) } : {}) });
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
  for (const { indent, page, title, part } of lines) {
    while (open.length > 0 && open[open.length - 1].indent >= indent) open.pop();
    const item: RawOutlineItem = { title, page: page - 1, children: [], ...(part === undefined ? {} : { part }) };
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
    problems.push({ line: 0, message: 'No line of this text is an entry. A line looks like: 12 Title of the page' });
  } else if (items.length === lines.length && lines.length * 2 >= pdf.slides && (block.file === null || pdf.pages >= SHORT_PDF || lines.length >= pdf.slides)) {
    // In a short PDF that the block names, as an exam of three tasks on six pages, such a list is refused only when it has a line for every page.
    problems.push({ line: 0, message: 'This text has no headings: every line is on the same level, one for nearly every page. A heading stands on a level of its own, with its pages indented below it.' });
  } else if (items.length === lines.length) {
    // A few entries on one level, as the tasks of an exam: each is a heading over its pages up to the next.
    return { items: items.map((item) => ({ ...item, branch: true })), problems };
  }
  return { items, problems };
}

/** The PDF a block is looked for. `alone`: it is the only PDF there is. */
export interface SectionsPdf { name: string; pages: number; alone?: boolean }

export type BlockChoice =
  /** `renamed`: the name the block was written for, when it is another; `note`: what the reader is told. */
  | { block: SectionsBlock; renamed: string | null; note: string | null; other: string[] }
  | { block: null; why: string };

const stem = (name: string) => nameKey(name.replace(/\.pdf$/i, ''));

const fits = (block: SectionsBlock, pages: number) => block.pages === null || block.pages === pages;

const otherPages = (made: number, pages: number) => `These sections were made for ${made} pages; this PDF has ${pages}.`;

function taken(block: SectionsBlock, pdf: SectionsPdf, note: string | null = null): BlockChoice {
  // Taken though written for another name: said, so that an answer for another PDF is seen as one.
  return { block, renamed: block.file, note, other: block.file ? [`The answer names ${block.file}. It is taken for ${pdf.name}.`] : [] };
}

/** No block has the PDF's name: the only block, or with `guess` the only one with its page count. */
function blockOfAnother(files: readonly SectionsBlock[], pdf: SectionsPdf, strict: boolean): BlockChoice {
  const only = files.length === 1 ? files[0] : null;
  if (only && (!strict || pdf.alone === true) && fits(only, pdf.pages)) return taken(only, pdf);
  const same = files.filter((block) => block.pages === pdf.pages);
  if (!strict && !only && same.length === 1) {
    const note = same[0].file === null ? null : `Taken from the sections for ${same[0].file}, which has the same number of pages.`;
    return taken(same[0], pdf, note);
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
  if (fits(block, pdf.pages)) return { block, renamed: null, note: null, other: [] };
  return { block: null, why: `${otherPages(block.pages!, pdf.pages)} The PDF has changed since.` };
}

/**
 * A PDF an assistant was asked about. `slides` defaults to its pages. `sectioned`: it has its
 * sections, and was asked about for its header lines only. `added`: it shows sections that were
 * given for it; an answer that names it replaces them, and one that does not leaves them.
 */
export interface AskedPdf { name: string; pages: number; slides?: number; sectioned?: boolean; added?: boolean }

/** A PDF of fewer pages than this may have no chapters: an answer may give its header lines alone. */
export const SHORT_PDF = 8;

/** What an assistant's answer gives the PDFs it was asked about, and what of it does not fit. */
export interface Answer {
  fits: { name: string; items: RawOutlineItem[]; note: string | null }[];
  /** For one PDF as the checks say it; for several, each begins with the name of its PDF. */
  problems: string[];
  /** What looks wrong in what fits and does not stop it: an answer that seems cut off. */
  warnings: string[];
  /** What the answer calls the PDFs asked about and the whole, where it says so. */
  named: { title: string | null; pdfs: { name: string; title: string | null; group: string | null; kind: string | null }[] };
}

/**
 * Reads a pasted answer for the PDFs asked about. One PDF may take a block written for another
 * name, as a pasted text does; of several each takes the block of its own name only.
 */
export function readAnswer(text: string, pdfs: readonly AskedPdf[]): Answer {
  const file = parseSections(text);
  const version = versionProblem(file);
  const named: Answer['named'] = { title: file.title, pdfs: [] };
  if (version) return { fits: [], problems: [version.message], warnings: [], named };
  const nothing: SectionsBlock = { file: null, pages: null, title: null, lines: [] };
  // A text without an entry has no block: it is told once what a line looks like.
  if (file.files.length === 0) return { fits: [], problems: outlineOf(nothing, { pages: 1, slides: 1 }).problems.map(({ message }) => message), warnings: [], named };
  const several = pdfs.length > 1;
  // A code block that is opened and not closed: the text ends inside it.
  const open = (text.match(/^[^\S\n\r\u2028\u2029]*```/gm) ?? []).length % 2 === 1;
  const answer: Answer = { fits: [], problems: [], warnings: open ? ['The answer ends inside its code block: it may be cut off.'] : [], named };
  for (const pdf of pdfs) readFor(file, pdf, several, answer);
  if (several) answer.warnings.push(...calledLikeTheWhole(file), ...notAsked(file, pdfs));
  return headed(answer, file);
}

/** Of several PDFs: files the answer names that are none of them. Said, so that an answer for other PDFs is seen as one. */
function notAsked(file: SectionsFile, pdfs: readonly { name: string }[]): string[] {
  const asked = new Set(pdfs.map(({ name }) => stem(name)));
  const others = [...new Set(file.files.flatMap((block) => (block.file !== null && !asked.has(stem(block.file)) ? [block.file] : [])))];
  return others.length === 0 ? [] : [`The answer names ${others.join(', ')}: ${others.length === 1 ? 'that is' : 'these are'} none of the PDFs asked about.`];
}

/** The word a title begins with where a number follows it: "chapter" of "Chapter 2: Soil". */
const numberedBy = (title: string) => /^(\p{L}+)\s*\d/u.exec(nameKey(title))?.[1] ?? null;

/** How many entries from the start of a PDF are looked at for its own name. */
const OWN_NAME_WITHIN = 3;

/**
 * PDFs that bear the title of the whole or of their group although one of their first pages
 * names them as the other PDFs are named: "Chapter 0: Start" beside "Chapter 1: Soil". A PDF
 * that has only the name of the whole is rightly called so and is not reported.
 */
function calledLikeTheWhole(file: SectionsFile): string[] {
  const titled = file.files.filter((block) => block.title);
  return titled.flatMap((block) => {
    const key = nameKey(block.title!);
    const whole = [file.title, block.group].some((name) => name && nameKey(name) === key);
    const others = titled.filter((other) => other !== block && nameKey(other.title!) !== key);
    if (!whole || others.length === 0) return [];
    const top = Math.min(...block.lines.map((line) => line.indent));
    const own = block.lines.slice(0, OWN_NAME_WITHIN).find(({ indent, title }) => {
      const word = numberedBy(title);
      // A page that bears the title of another PDF lists the parts; it does not name this one.
      return indent === top && word !== null && others.some((other) => numberedBy(other.title!) === word) && others.every((other) => nameKey(other.title!) !== nameKey(title));
    });
    if (!own) return [];
    return [`${block.file}: its title is that of the whole, "${block.title}", but page ${own.page} names it "${own.title}", as the other PDFs are named. You can change its line "title:".`];
  });
}

/**
 * Notes what a block calls its PDF. True where that is all it gives and need give: header lines
 * alone name a PDF and say where it belongs, and a short PDF may have no chapters.
 */
function namedBy({ title, group = null, kind = null, lines }: SectionsBlock, name: string, pages: number, answer: Answer): boolean {
  const says = Boolean(title || kind) || group !== null;
  if (says) answer.named.pdfs.push({ name, title, group, kind });
  return lines.length === 0 && (says || pages < SHORT_PDF);
}

/** What the answer gives one PDF: its sections, its names, or what does not fit. */
function readFor(file: SectionsFile, { name, pages, slides = pages, sectioned = false, added = false }: AskedPdf, several: boolean, answer: Answer): void {
  const of = (message: string) => (several ? `${name}: ${message}` : message);
  if (several && !file.files.some((block) => block.file !== null && stem(block.file) === stem(name))) {
    if (!sectioned && !added) answer.problems.push(`${name}: the answer has no sections for it.`);
    return;
  }
  const chosen = blockFor(file, { name, pages });
  if (!chosen.block) {
    // In an answer a wrong page count is the assistant's count, not a change of the PDF.
    const counted = file.files.find((block) => block.file !== null && stem(block.file) === stem(name) && block.pages !== null && block.pages !== pages);
    answer.problems.push(of(counted ? `The answer counts ${counted.pages} pages; this PDF has ${pages}.` : chosen.why));
    return;
  }
  // Entries for a PDF that has its sections are not taken: it was not asked for them. Said, so that they are not looked for.
  if (namedBy(chosen.block, name, pages, answer)) return;
  if (sectioned) {
    answer.warnings.push(`${name} has sections of its own: those of the answer are not taken for it.`);
    return;
  }
  const { items, problems } = outlineOf(chosen.block, { pages, slides });
  if (problems.length > 0) {
    answer.problems.push(...problems.map(({ message }) => of(message)));
    return;
  }
  answer.fits.push({ name, items, note: chosen.note });
  answer.warnings.push(...(chosen.note ? [] : chosen.other).map(of));
  const short = endsEarly(chosen.block, pages);
  if (short) answer.warnings.push(of(short));
}

/** Where something does not fit and the text has no first line of the format, that is said too. */
function headed(answer: Answer, file: SectionsFile): Answer {
  if (answer.problems.length > 0 && file.version === null) answer.problems.push('The text has no line "sectile: 1": the answer may not be in the format asked for.');
  return answer;
}

/** A PDF of this many pages whose last entry lies before this share of them may have a cut-off answer. */
const CUT_OFF_FROM = 10;
const CUT_OFF_SHARE = 0.5;

/** Said of a block whose last entry lies early in a long PDF; null else. */
function endsEarly(block: SectionsBlock, pages: number): string | null {
  const last = Math.max(0, ...block.lines.map((line) => line.page));
  return pages >= CUT_OFF_FROM && last < pages * CUT_OFF_SHARE ? `The last entry is page ${last} of ${pages}. The answer may be cut off.` : null;
}

const isHeading = (item: RawOutlineItem) => item.children.length > 0 || item.branch === true;

/** How many headings an outline holds: its entries that have entries below them. */
export function countSections(items: readonly RawOutlineItem[]): number {
  return items.reduce((sum, item) => sum + (isHeading(item) ? 1 + countSections(item.children) : 0), 0);
}

/** The headings of outlines in words, by their level: "4 chapters, 4 sections". */
export function headingsWords(outlines: readonly (readonly RawOutlineItem[])[]): string {
  const chapters = outlines.reduce((sum, items) => sum + items.filter(isHeading).length, 0);
  const sections = outlines.reduce((sum, items) => sum + countSections(items), 0) - chapters;
  const words = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
  return sections > 0 ? `${words(chapters, 'chapter')}, ${words(sections, 'section')}` : words(chapters, 'chapter');
}

/** What a read answer gives, in a few words; null where nothing of it fits. */
export function answerSummary({ fits, named }: Answer, pdfs: readonly AskedPdf[]): string | null {
  if (fits.length === 0) {
    // Of one PDF alone a title is nothing to add: the viewer shows its sections.
    const count = pdfs.length > 1 ? named.pdfs.length : 0;
    return count === 0 ? null : `Titles for ${count === 1 ? '1 PDF' : `${count} PDFs`}`;
  }
  const counted = headingsWords(fits.map((fit) => fit.items));
  if (pdfs.length === 1) return `${counted} for ${pdfs[0].pages} ${pdfs[0].pages === 1 ? 'page' : 'pages'}`;
  // Those that have their sections were not asked for any.
  const asked = pdfs.filter((pdf) => !pdf.sectioned).length;
  if (asked === 1) return `${counted} for 1 PDF`;
  return `${counted} for ${fits.length === asked ? `all ${asked}` : `${fits.length} of ${asked}`} PDFs${asked < pdfs.length ? ' without sections' : ''}`;
}

/** A sentence to send back to the assistant about an answer that does not fit. */
export function mendSentence(problems: readonly string[]): string {
  const sentences = problems.map((problem) => (/[.!?]$/.test(problem) ? problem : `${problem}.`));
  return `Your answer does not fit yet. ${sentences.join(' ')} Please send the complete answer again, corrected, in the same format.`;
}

export interface SectionsToWrite {
  title?: string | null;
  files: readonly {
    file: string; pages: number; title?: string | null; group?: string | null; kind?: string | null;
    /** Tags added to pages of the PDF, by position from 0. */
    tags?: readonly PageTag[];
    items: readonly RawOutlineItem[];
  }[];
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

/**
 * The line `parts:` of an outline, where it says of a heading otherwise than the names would;
 * none else. `top`: the entries stand at the top or in a part, where a part can stand.
 */
function partsLine(items: readonly RawOutlineItem[]): string[] {
  const otherwise = (list: readonly RawOutlineItem[], top: boolean): boolean => list.filter(isHeading).some((item) => {
    const named = top && isPartTitle(item.title, item.children.filter(isHeading).map((child) => child.title));
    return (top && (item.part ?? named)) !== named || otherwise(item.children, named);
  });
  if (!otherwise(items, true)) return [];
  return [`parts: ${items.flatMap((item) => (item.part && item.page !== null ? [item.page + 1] : [])).join(', ') || '-'}`];
}

/** The text of a sections file, in exactly the form of the format. */
export function formatSections({ title, files }: SectionsToWrite): string {
  const head = ['sectile: 1', ...(title ? [`title: ${oneLine(title)}`] : [])];
  const blocks = files.map((block) => [
    `file: ${block.file}`,
    `pages: ${block.pages}`,
    ...(block.title ? [`title: ${oneLine(block.title)}`] : []),
    ...(typeof block.group === 'string' ? [`group: ${oneLine(block.group) || '-'}`] : []),
    ...(block.kind ? [`kind: ${oneLine(block.kind)}`] : []),
    ...partsLine(block.items),
    ...tagLines(block.tags ?? []),
    ...entryLines(block.items, 0),
  ]);
  return `${[head, ...blocks].map((lines) => lines.join('\n')).join('\n\n')}\n`;
}

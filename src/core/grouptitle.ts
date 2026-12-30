/**
 * What a group of PDFs is called, read from the PDFs themselves: a line their first pages
 * share, the title of an opening PDF, a title in their metadata, or what their file names have
 * in common. A person, an institution, a date or "Chapter 1" is no title.
 */

import { nameKey } from './namekey.js';

/** What is known of a PDF for this: its name, its metadata title, and its first page. */
export interface TitledPdf {
  name: string;
  metaTitle: string | null;
  /** The title read from the first page. */
  firstTitle: string | null;
  /** The lines of the first page, each with its size as a share of the page height. */
  lines: readonly { text: string; size: number }[];
}

export interface GroupTitle {
  title: string;
  /** Where it was found: on the first pages, in the metadata, or in the file names. */
  by: 'pages' | 'metadata' | 'names';
}

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();
/** Two lines are the same where they differ in case, spacing and punctuation only. */
const keyOf = (text: string) => nameKey(text).replace(/[^\p{L}\p{N}]+/gu, '');

const NOT_A_TITLE = [
  // A year, a date, a term.
  /\b(19|20)\d{2}\b/, /\b\d{1,2}\.\s?\d{1,2}\.(\d{2,4})?\b/, /\b(ws|ss|sose|wise|wintersemester|sommersemester|semester|term|spring|fall|autumn)\b/i,
  // A person.
  /\b(prof|dr|ph\.?d|m\.?sc|b\.?sc|dipl|ing)\b\.?/i,
  // An address.
  /@|\bwww\.|https?:/i,
  // An institution.
  /universit|hochschule|institut|lehrstuhl|\bchair\b|department|fakult|faculty|\bschool of\b|college|fachbereich|\bgmbh\b|\binc\b/i,
  // A part of the whole, or a number alone.
  /^(chapter|kapitel|teil|part|lecture|vorlesung|unit|week|woche|session|lektion|lesson|module|modul|übung|uebung|exercise)\s*\d+\b/i, /^\d+([.:)]|\s|$)/, /(^|[\s,;:|–-])(page|seite|slide|folie|p\.|s\.)\s*\d+$/i, /^(page|seite|slide|folie)\s*\d+/i,
  /©|\bcopyright\b|all rights reserved/i,
];

/** Whether a line can be the name of a course, a book or a series. */
export function titleLike(text: string): boolean {
  const line = tidy(text);
  const letters = (line.match(/\p{L}/gu) ?? []).length;
  return letters >= 3 && line.length <= 80 && !NOT_A_TITLE.some((pattern) => pattern.test(line));
}

/**
 * All between quotation marks after a word such as "Lecture": `Vorlesung „X“`. The space around
 * the name is not told apart here: a pattern that does takes time that grows with its square.
 */
const QUOTED = /(?:vorlesung|lecture|course|kurs|modul|module|seminar|class)\s*(?:[:–-]\s*)?[„“"«‚'»](?=([^„“”"«»‚']*)[“”"»«'])/gi;

/** The first name in quotation marks of a line that is neither too short nor too long. */
function quotedName(line: string): string[] {
  for (const [, between] of line.matchAll(QUOTED)) {
    if (between.length >= 3 && between.trim().length <= 80) return [between];
  }
  return [];
}

/** Of the texts given, one per PDF where it has one: the one enough PDFs share, as most of them write it. */
function shared(found: readonly (readonly string[])[], count: number): { text: string; key: string }[] {
  const seen = new Map<string, string[]>();
  for (const texts of found) {
    for (const [key, text] of new Map(texts.map((text) => [keyOf(text), tidy(text)]))) seen.set(key, [...(seen.get(key) ?? []), text]);
  }
  // Two PDFs must agree; of more, two in three.
  const need = Math.max(2, Math.ceil((count * 2) / 3));
  return [...seen].filter(([key, texts]) => key !== '' && texts.length >= need).map(([key, texts]) => {
    const written = new Map<string, number>();
    for (const text of texts) written.set(text, (written.get(text) ?? 0) + 1);
    return { key, text: [...written].sort((a, b) => b[1] - a[1])[0][0] };
  });
}

/** A shared line must be this large beside the largest line of its page: a name below a title is smaller. */
const BESIDE_LARGEST = 0.6;

/** The line the first pages share that is the largest among them. */
function sharedLine(pdfs: readonly TitledPdf[]): string | null {
  const quoted = shared(pdfs.map(({ lines }) => lines.flatMap(({ text }) => quotedName(text))), pdfs.length)
    .filter(({ text }) => titleLike(text));
  if (quoted.length > 0) return quoted[0].text;
  const candidates = shared(pdfs.map(({ lines }) => lines.map(({ text }) => text).filter(titleLike)), pdfs.length);
  const weight = ({ key }: { key: string }) => {
    const shares = pdfs.flatMap(({ lines }) => {
      const line = lines.find(({ text }) => keyOf(text) === key);
      const largest = Math.max(...lines.map(({ size }) => size));
      return line ? [line.size / largest] : [];
    });
    return shares.reduce((sum, share) => sum + share, 0) / shares.length;
  };
  const weighed = candidates.map((candidate) => ({ ...candidate, weight: weight(candidate) }))
    .filter((candidate) => candidate.weight >= BESIDE_LARGEST).sort((a, b) => b.weight - a.weight || b.text.length - a.text.length);
  return weighed[0]?.text ?? null;
}

/** A PDF that opens the group: numbered 0, or called an introduction. */
const OPENING = /(^|[\s_.-])(0+|intro(duction)?|welcome|willkommen|einf(ü|ue)hrung|organisat\w*|overview|(ü|ue)berblick)([\s_.-]|$)/i;

/** The first-page title of an opening PDF, where the other PDFs are not called the same. */
function openingTitle(pdfs: readonly TitledPdf[]): string | null {
  const [first, ...rest] = pdfs;
  const title = first?.firstTitle ? tidy(first.firstTitle) : '';
  if (rest.length === 0 || !OPENING.test(first.name.replace(/\.pdf$/i, '').normalize('NFC')) || !titleLike(title)) return null;
  return rest.some((pdf) => pdf.firstTitle && keyOf(pdf.firstTitle) === keyOf(title)) ? null : title;
}

/** What programs write as a title when nobody gave one. */
const DEFAULT_TITLE = /^(powerpoint[- ]?(presentation|pr(ä|ae)sentation)|(slide|folie) \d+|untitled|unbenannt|microsoft (word|powerpoint) - .*|(presentation|präsentation|document|dokument)\s?\d*)$|\.(pptx?|docx?|odp|odt|key|tex|dvi|md|pdf)$/i;

function metadataTitle(pdfs: readonly TitledPdf[]): string | null {
  const titles = pdfs.map(({ metaTitle }) => tidy(metaTitle ?? ''));
  const [title] = titles;
  if (!title || titles.some((other) => keyOf(other) !== keyOf(title))) return null;
  const stems = pdfs.map(({ name }) => keyOf(name.replace(/\.pdf$/i, '')));
  return DEFAULT_TITLE.test(title) || stems.includes(keyOf(title)) || !titleLike(title) ? null : title;
}

/** A word for a part at the end of what file names share: "Botany Chapter" is "Botany". */
const PART_WORD = /(?:^|(?<![\s_.-])[\s_.-]+)(chapter|kapitel|kap|teil|part|unit|week|woche|vl|lecture|vorlesung|session|lektion|lesson|folien|slides|foliensatz)$/i;

/** What the file names have in common, without a word for a part; null where nothing is left. */
export function titleOfNames(common: string | null): string | null {
  const title = tidy((common ?? '').replace(PART_WORD, ''));
  return (title.match(/\p{L}/gu) ?? []).length >= 2 ? title : null;
}

/**
 * The title of a group of PDFs in their order, or null where nothing says one: then the group
 * is called by its count. `common` is what the file names share.
 */
export function groupTitle(pdfs: readonly TitledPdf[], common: string | null = null): GroupTitle | null {
  if (pdfs.length >= 2) {
    const pages = sharedLine(pdfs) ?? openingTitle(pdfs);
    if (pages) return { title: pages, by: 'pages' };
    const metadata = metadataTitle(pdfs);
    if (metadata) return { title: metadata, by: 'metadata' };
  }
  const names = titleOfNames(common);
  return names ? { title: names, by: 'names' } : null;
}

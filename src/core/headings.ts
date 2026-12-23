/**
 * The words of the headings of the PDFs of a deck: they must differ, as a heading is all that
 * tells one chapter from the next. PDFs often share the title their program gave them.
 */

export interface PdfHeading {
  /** What would head the PDF on its own account. */
  words: string;
  /** The file name, or else the PDF's key. */
  name: string;
  /** The title read from its first page, where it was read. */
  first: string | null;
}

/** Titles that programs give by themselves. */
const BY_DEFAULT = /^((powerpoint[- ](presentation|präsentation)|présentation powerpoint|presentación de powerpoint|presentazione( standard)? di powerpoint|apresentação do powerpoint)|untitled( presentation| document)?|unbenannt|präsentation|presentation|(folie|slide) \d+|no slide title|title goes here|keynote|slides?|microsoft (powerpoint|word) - .*)$/i;

const same = (words: string) => words.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** Which headings do not tell their PDF apart: empty, shared, or a program's default. */
export function unclearHeadings(words: readonly string[]): boolean[] {
  const counts = new Map<string, number>();
  for (const each of words) counts.set(same(each), (counts.get(same(each)) ?? 0) + 1);
  return words.map((each) => counts.get(same(each))! > 1 || BY_DEFAULT.test(each.trim()) || each.trim() === '');
}

const SEPARATORS = /[\s_\-.]+/g;
/** Where a word of a name begins. */
const starts = (text: string) => [0, ...[...text.matchAll(SEPARATORS)].map((match) => match.index + match[0].length)];

function commonStart(texts: readonly string[]): number {
  let length = 0;
  while (length < texts[0].length && texts.every((text) => text[length] === texts[0][length])) length++;
  return length;
}

const reverse = (text: string) => Array.from(text).reverse().join('');

/**
 * What each file name has of its own, with the word it belongs to: of `Course_Chapter1` and
 * `Course_Chapter2`, "Chapter 1" and "Chapter 2".
 */
export function ownParts(names: readonly string[]): string[] {
  const stems = names.map((name) => name.replace(/\.pdf$/i, ''));
  if (stems.length < 2) return stems;
  // What all end with goes, from the start of a word on.
  const end = commonStart(stems.map(reverse));
  const tail = stems[0].slice(stems[0].length - end).search(/[\s_\-.]/);
  const cut = tail < 0 ? 0 : end - tail;
  const kept = stems.map((stem) => (stem.length > cut ? stem.slice(0, stem.length - cut) : stem));
  const shared = commonStart(kept);
  const words = starts(kept[0]).filter((at) => at <= shared);
  let from = words.pop() ?? 0;
  // A number alone says too little: it takes the word before it along.
  while (from > 0 && kept.some((stem) => !/\p{L}{2}/u.test(stem.slice(from)))) from = words.pop() ?? 0;
  return kept.map((stem, i) => stem.slice(from).replace(SEPARATORS, ' ').replace(/(\p{L}{2})(\d)/gu, '$1 $2').trim() || stems[i]);
}

/**
 * The words that head each PDF. Where they do not tell the PDFs apart, the titles of their first
 * pages do, or else what their file names have of their own.
 */
export function headingWords(pdfs: readonly PdfHeading[]): string[] {
  const unclear = unclearHeadings(pdfs.map((pdf) => pdf.words));
  if (!unclear.includes(true)) return pdfs.map((pdf) => pdf.words);
  const read = pdfs.map((pdf, i) => (unclear[i] ? pdf.first ?? '' : pdf.words));
  const still = unclearHeadings(read);
  if (unclear.every((is, i) => !is || !still[i])) return read;
  const own = ownParts(pdfs.map((pdf) => pdf.name));
  return pdfs.map((pdf, i) => (unclear[i] ? own[i] : pdf.words));
}

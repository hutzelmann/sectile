/**
 * Shelves for the list of a watched folder: the PDFs grouped by the prefix of their names,
 * one shelf per course, each PDF named by the rest of its name, its kind. Pure logic; the
 * watch server sends the result, the page draws it.
 */

import { nameKey } from './namekey.js';

/** What is known of a PDF for shelving: its name and, once read, fields of its Info dictionary. */
export interface ShelfInput {
  name: string;
  title?: string | null;
  subject?: string | null;
  keywords?: string | null;
}

export interface ShelfEntry {
  name: string;
  /** The name after the shelf's prefix, without ".pdf"; empty for a PDF named like its shelf. */
  kind: string;
  /** What the card says: the kind in words, or the file name where there is no kind. */
  label: string;
}

export interface Shelf {
  /** The shared prefix; null for the last shelf of PDFs that share nothing. */
  key: string | null;
  /** The heading: a short name from the Keywords, the prefix, or "Other PDFs". */
  name: string;
  title: string | null;
  subject: string | null;
  entries: ShelfEntry[];
}

/** Order of kinds within a shelf unless `--kinds` says otherwise: none, they go alphabetically. */
export const DEFAULT_KINDS: readonly string[] = [];

/** The order the material of a lecture is usually read in; `--kinds lecture`. */
export const LECTURE_KINDS: readonly string[] = ['presentation', 'handout', 'slides', 'notes', 'sheets', 'exercises', 'solutions'];

export const OTHER_SHELF = 'Other PDFs';

const SEPARATOR = /[-_]/;
const isSeparator = (char: string | undefined): boolean => char !== undefined && SEPARATOR.test(char);
/** Composed, so that names which differ only in how a letter is spelled share their shelf. */
const stemOf = (name: string): string => name.replace(/\.pdf$/i, '').normalize('NFC');

/** A comma-separated list of kinds, as `--kinds` takes it, or `lecture` for `LECTURE_KINDS`. */
export function parseKinds(text: string): string[] {
  const kinds = text.split(',').map((kind) => kind.trim().toLowerCase()).filter(Boolean);
  return kinds.length === 1 && kinds[0] === 'lecture' ? [...LECTURE_KINDS] : kinds;
}

/** A kind in words: separators as spaces, the first letter capital. */
export function kindLabel(kind: string): string {
  const words = kind.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What a numbered copy adds to a name, as in "name (2)": such a copy does not continue it. */
const COPY_NUMBER = /^ \(\d+\)$/;

/** Whether `longer` is the whole of `name`, then a space and more. */
const continuesAfterSpace = (longer: string, name: string): boolean =>
  longer.startsWith(`${name} `) && !COPY_NUMBER.test(longer.slice(name.length));

/**
 * The shelf of one PDF. Where one whole name continues another after a space, the shorter name
 * is the shelf and is not cut further; of several such names the shortest. Otherwise: the
 * longest prefix of its name, ending before a separator or the whole name, that another name
 * equals or continues with a separator. Failing that, the name without its last part; null
 * when the name has no separator.
 */
export function shelfOf(stem: string, others: readonly string[]): { key: string; kind: string } | null {
  const [whole] = others.filter((other) => continuesAfterSpace(stem, other)).sort((a, b) => a.length - b.length);
  // A dash after the space, as in "name - more", is no part of the kind.
  if (whole !== undefined) return { key: whole, kind: stem.slice(whole.length).replace(/^[\s_-]+/, '') };
  if (others.some((other) => continuesAfterSpace(other, stem))) return { key: stem, kind: '' };
  const candidates: number[] = [];
  for (let i = 1; i < stem.length; i++) if (isSeparator(stem[i])) candidates.push(i);
  candidates.push(stem.length);
  const shared = (prefix: string) => others.some((other) =>
    other === prefix || (other.startsWith(prefix) && isSeparator(other[prefix.length])));
  for (const end of candidates.reverse()) {
    const prefix = stem.slice(0, end);
    if (shared(prefix)) return { key: prefix, kind: stem.slice(end + 1) };
  }
  const last = Math.max(stem.lastIndexOf('-'), stem.lastIndexOf('_'));
  return last > 0 ? { key: stem.slice(0, last), kind: stem.slice(last + 1) } : null;
}

/** The value most of the PDFs carry; on a tie the first one's. */
function vote(values: (string | null | undefined)[], accept: (value: string) => boolean = () => true): string | null {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const value = raw?.trim();
    if (value && accept(value)) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  let best: string | null = null;
  for (const [value, count] of counts) if (best === null || count > counts.get(best)!) best = value;
  return best;
}

/** Keywords that can name a shelf: one word of a few letters, not a list. */
const isShortName = (value: string): boolean => value.length <= 24 && !/[\s,;]/.test(value);

const compareText = (a: string, b: string): number => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true }) || (a < b ? -1 : a > b ? 1 : 0);

/**
 * Groups PDFs into shelves: ordered by prefix with the PDFs that share nothing last, and
 * within a shelf by `kinds`, the PDF without a kind first, unknown kinds alphabetically after.
 */
export function shelve(files: readonly ShelfInput[], kinds: readonly string[] = DEFAULT_KINDS): Shelf[] {
  const stems = files.map((file) => stemOf(file.name));
  const groups = new Map<string | null, { file: ShelfInput; kind: string }[]>();
  files.forEach((file, i) => {
    const place = shelfOf(stems[i], stems.filter((_, j) => j !== i));
    const key = place?.key ?? null;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push({ file, kind: place?.kind ?? '' });
  });

  const order = kinds.map(nameKey);
  const rank = (kind: string) => {
    if (kind === '') return -1;
    const at = order.indexOf(nameKey(kind));
    return at < 0 ? order.length : at;
  };
  const shelves: Shelf[] = [];
  for (const [key, members] of groups) {
    members.sort((a, b) => rank(a.kind) - rank(b.kind) || compareText(a.kind, b.kind) || compareText(a.file.name, b.file.name));
    const fields = (pick: (file: ShelfInput) => string | null | undefined) => members.map((member) => pick(member.file));
    shelves.push({
      key,
      name: key === null ? OTHER_SHELF : vote(fields((file) => file.keywords), isShortName) ?? key,
      title: key === null ? null : vote(fields((file) => file.title)),
      subject: key === null ? null : vote(fields((file) => file.subject)),
      entries: members.map(({ file, kind }) => ({ name: file.name, kind, label: kind === '' ? file.name : kindLabel(kind) })),
    });
  }
  return shelves.sort((a, b) => (a.key === null ? 1 : b.key === null ? -1 : compareText(a.key, b.key)));
}

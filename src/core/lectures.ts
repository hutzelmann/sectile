/**
 * Which PDFs of a collection are one lecture, such as one PDF per chapter. It sees the name,
 * the page count and the size of the first page of every PDF and nothing else.
 */

import { nameKey } from './namekey.js';
import type { SectionsFile } from './sections.js';

export interface PdfFile {
  name: string;
  pages: number;
  /** Size of the first page. */
  width: number;
  height: number;
}

export interface Lecture {
  /** Tells the lectures of one collection apart. */
  key: string;
  title: string | null;
  by: 'names' | 'sections';
  /** The PDFs in order. `key` tells them apart in slide names, so it is short and lasting. */
  sources: { name: string; key: string; title: string | null }[];
}

export interface Proposal {
  /** The larger first. */
  lectures: Lecture[];
  /** The names of the PDFs that belong to none, in the order given. */
  single: string[];
}

/** A number in a name: what stands before it and the digits. */
interface Found { file: PdfFile; before: string; digits: string }

const stemOf = (name: string) => name.replace(/\.pdf$/i, '');

/** Without separators at both ends and with `_` and `-` as spaces; null when nothing is left. */
const clean = (text: string): string | null =>
  text.replace(/^[\s_\-.]+|(?<![\s_\-.])[\s_\-.]+$/g, '').replace(/[_-]+/g, ' ').trim() || null;

/**
 * The numbers of all names, by what a running number shares: the text before it, or for a
 * number that leads the name its count of digits.
 */
function runsOf(files: readonly PdfFile[]): [string, Found[]][] {
  const runs = new Map<string, Found[]>();
  for (const file of files) {
    for (const match of stemOf(file.name).matchAll(/\d+/g)) {
      const before = file.name.slice(0, match.index);
      const shared = before === '' ? `#${match[0].length}` : nameKey(before);
      const run = runs.get(shared) ?? [];
      runs.set(shared, run);
      run.push({ file, before, digits: match[0] });
    }
  }
  return [...runs];
}

/** A run of at least two PDFs whose numbers all differ: a shared date or year is no running number. */
const counts = (run: readonly Found[]) => run.length >= 2 && new Set(run.map((found) => Number(found.digits))).size === run.length;

function lectureOfRun(shared: string, run: readonly Found[]): Lecture {
  const ordered = [...run].sort((a, b) => Number(a.digits) - Number(b.digits));
  return {
    key: `names:${shared}`,
    title: clean(ordered[0].before),
    by: 'names',
    sources: ordered.map(({ file, before, digits }) => ({
      name: file.name,
      key: String(Number(digits)),
      title: clean(stemOf(file.name).slice(before.length + digits.length)),
    })),
  };
}

/**
 * The PDFs of slides whose names differ in a running number, in the order of the number. Only
 * PDFs wider than high are considered: sheets, exams and reports are portrait.
 */
export function proposeLectures(files: readonly PdfFile[]): Proposal {
  const runs = runsOf(files.filter((file) => file.width > file.height)).filter(([, run]) => counts(run));
  // The largest run first; of equal ones the longer shared text.
  runs.sort(([a, first], [b, second]) => second.length - first.length || b.length - a.length);
  const taken = new Set<PdfFile>();
  const lectures: Lecture[] = [];
  for (const [shared, run] of runs) {
    const free = run.filter((found) => !taken.has(found.file));
    if (free.length < 2) continue;
    for (const { file } of free) taken.add(file);
    lectures.push(lectureOfRun(shared, free));
  }
  return { lectures, single: files.filter((file) => !taken.has(file)).map((file) => file.name) };
}

/** A lecture a sections file names; `missing` counts its PDFs that are not in the collection. */
export interface SectionsLecture extends Lecture {
  by: 'sections';
  missing: number;
  /** A file written before says that its PDFs are shown separately (`shown: separately` in a block of them): the web page then makes no group of them. */
  apart: boolean;
}

/**
 * The PDFs a sections file has blocks for, when at least two of them are among `names`: in the
 * order of the blocks, keyed by their position in the file. A person has said this, so no name
 * or page format is asked for.
 */
export function lectureOfSections(file: SectionsFile, names: readonly string[]): SectionsLecture | null {
  const present = new Map(names.map((name) => [nameKey(stemOf(name)), name]));
  const sources: Lecture['sources'] = [];
  const seen = new Set<string>();
  let missing = 0;
  file.files.forEach((block, i) => {
    if (block.file === null) return;
    const stem = nameKey(stemOf(block.file));
    // A second block of the same PDF adds nothing.
    if (seen.has(stem)) return;
    seen.add(stem);
    const name = present.get(stem);
    if (name === undefined) missing++;
    else sources.push({ name, key: String(i + 1), title: block.title });
  });
  const apart = file.files.some((block) => block.shown === 'separately');
  return sources.length < 2 ? null : { key: 'sections', title: file.title, by: 'sections', sources, missing, apart };
}

const groupKey = (group: string) => nameKey(group.replace(/\s+/g, ' ').trim());

/**
 * The groups a sections file names. Where its blocks say which PDFs belong together
 * (`group:`), each group of at least two PDFs that are here is one, called by those words, and
 * a PDF without the line stands alone. Where no block says so, all its PDFs are one group, as
 * {@link lectureOfSections} has it.
 */
export function lecturesOfSections(file: SectionsFile, names: readonly string[]): SectionsLecture[] {
  const groups = new Map<string, SectionsFile>();
  // One block that says where it belongs: then none is put with the others unasked.
  const said = file.files.some((block) => typeof block.group === 'string');
  for (const block of file.files) {
    if (!block.group) continue;
    const key = groupKey(block.group);
    // Called as its first block writes it.
    const group = groups.get(key) ?? { version: file.version, title: block.group.replace(/\s+/g, ' ').trim(), files: [] };
    groups.set(key, group);
    group.files.push(block);
  }
  if (!said) {
    const one = lectureOfSections(file, names);
    return one ? [one] : [];
  }
  // A PDF is in the first group that names it.
  const taken = new Set<string>();
  return [...groups].flatMap(([key, group]) => {
    const own = { ...group, files: group.files.filter((block) => block.file !== null && !taken.has(nameKey(stemOf(block.file)))) };
    for (const block of own.files) taken.add(nameKey(stemOf(block.file!)));
    const lecture = lectureOfSections(own, names);
    return lecture ? [{ ...lecture, key: `sections:${key}` }] : [];
  });
}

const byName = new Intl.Collator(undefined, { numeric: true });

/** The PDFs of a shelf combined by hand, in the order of their names with numbers as numbers. */
export function shelfLecture(names: readonly string[]): Lecture {
  const ordered = [...names].sort(byName.compare);
  return {
    key: `shelf:${ordered[0] ?? ''}`,
    title: null,
    by: 'names',
    sources: ordered.map((name, i) => ({ name, key: String(i + 1), title: null })),
  };
}

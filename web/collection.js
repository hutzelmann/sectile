// What the web page decides about its collection of PDFs: what a file is, what it is called
// and what is said about it. No DOM.

import {
  LECTURE_KINDS, OTHER_SHELF, blockFor, lecturesOfSections, nameKey, outlineOf, parseSections, proposeLectures, shelfLecture, shelve, tagsOfLines, versionProblem,
} from './sectile.js';

/** Files up to this size are hashed, to recognise the same file; larger ones never are "the same". */
export const HASH_LIMIT = 256 * 1024 * 1024;

const HEADER = '%PDF-';
/** PDF.js accepts leading bytes before the header within this range. */
const HEAD_BYTES = 1024;

export function looksLikePdf(head) {
  const last = Math.min(head.length, HEAD_BYTES) - HEADER.length;
  for (let at = 0; at <= last; at++) {
    let i = 0;
    while (i < HEADER.length && head[at + i] === HEADER.charCodeAt(i)) i++;
    if (i === HEADER.length) return true;
  }
  return false;
}

/** A sections file is smaller than this. */
const SECTIONS_SIZE = 1024 * 1024;
/** The version line of a sections file stands within this many bytes. */
const SECTIONS_HEAD = 2048;

/** Whether a file that begins like this is a sections file: it says which version of one it is. */
export function looksLikeSections(head) {
  return /(^|[\r\n])sectile[ \t]*:[ \t]*\d+[ \t]*([\r\n]|$)/i.test(new TextDecoder().decode(head.subarray(0, SECTIONS_HEAD)));
}

/** The name, or with " (2)", " (3)" … before the extension when it is taken, without case. */
export function uniqueName(name, taken) {
  const used = new Set(Array.from(taken, (other) => nameKey(other)));
  if (!used.has(nameKey(name))) return name;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  for (let n = 2; ; n++) {
    const candidate = `${stem} (${n})${extension}`;
    if (!used.has(nameKey(candidate))) return candidate;
  }
}

/** Which of the files given are taken into the collection, and under which names. */
export function intake(known, candidates) {
  const keys = new Map(known.filter((entry) => entry.key !== null).map((entry) => [entry.key, entry.name]));
  const names = known.map((entry) => entry.name);
  const accepted = [];
  const refused = [];
  const sections = [];
  let ignored = 0;
  candidates.forEach((candidate, index) => {
    const { key, pdf, fromFolder } = candidate;
    if (!pdf && candidate.sections && candidate.size < SECTIONS_SIZE) {
      sections.push(candidate);
    } else if (!pdf) {
      if (fromFolder) ignored++;
      else refused.push({ name: candidate.name, reason: 'not-pdf' });
    } else if (key !== null && keys.has(key)) {
      refused.push({ name: candidate.name, reason: 'duplicate', of: keys.get(key) });
    } else {
      const name = uniqueName(candidate.name, names);
      names.push(name);
      if (key !== null) keys.set(key, name);
      accepted.push({ index, name });
    }
  });
  return { accepted, refused, ignored, sections };
}

const PROBLEMS = {
  password: 'needs a password. sectile cannot open protected PDFs.',
  damaged: 'is damaged or incomplete.',
  unreadable: 'could not be read.',
};

export function problemText(problem) {
  return PROBLEMS[problem];
}

const REASONS = { 'not-pdf': 'not a PDF', duplicate: 'already in the list' };

/** Why a file was not added; a duplicate under another name is named by the one it repeats. */
export const reasonOf = ({ name, reason, of }) => (otherName(name, of) ? `${REASONS[reason]} as ${of}` : REASONS[reason]);

/** Whether `of` reads as another name than `name`: case shows, how a letter is spelled does not. */
const otherName = (name, of) => Boolean(of) && of.normalize('NFC') !== name.normalize('NFC');

/** The sentence about the files just given; `away`: an overview is shown, so it says where they went. */
export function intakeNote(added, refused, ignored, unopened = 0, away = false) {
  const sentences = [];
  if (added > 0) sentences.push(`${added} ${added === 1 ? 'PDF' : 'PDFs'} added${away ? ' to the list: All PDFs' : ''}.`);
  else if (refused.length > 0 || ignored > 0 || unopened > 0) sentences.push('No PDF added.');
  if (unopened > 0) sentences.push(unopened === 1 ? '1 file cannot be opened: see its card.' : `${unopened} files cannot be opened: see their cards.`);
  if (refused.length > 0) {
    sentences.push(`Not added: ${refused.map((one) => `${one.name} (${reasonOf(one)})`).join(', ')}.`);
  }
  if (ignored > 0) {
    sentences.push(ignored === 1 ? '1 other file in the folder was ignored.' : `${ignored} other files in the folder were ignored.`);
  }
  return sentences.join(' ');
}

/**
 * What the list says of reading its PDFs: `read` of `total` have their first page read, of which
 * `unopened` cannot be opened. Nothing is uploaded, so it never says so.
 */
export function readyNote(total, read, unopened) {
  if (total === 0) return '';
  if (read < total) return total === 1 ? 'Reading 1 PDF…' : `Reading ${total} PDFs…`;
  const open = total - unopened;
  if (unopened === 0) return total === 1 ? '1 PDF is ready.' : `All ${total} PDFs are ready.`;
  const cannot = unopened === 1 ? '1 cannot be opened: see its card.' : `${unopened} cannot be opened: see their cards.`;
  return open === 0 ? (total === 1 ? 'This PDF cannot be opened: see its card.' : `None of the ${total} PDFs can be opened: see their cards.`)
    : `${open} of ${total} PDFs ${open === 1 ? 'is' : 'are'} ready. ${cannot}`;
}

const listed = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** The name a sections file and its PDF are matched by: without `.pdf` and case. */
export const stemOf = (name) => nameKey(name.replace(/\.pdf$/i, ''));
const stem = stemOf;

/** The sentences about sections just given: `named` are the PDFs they name, `present` the PDFs here. */
export function sectionsNote(named, present, bare = [], tagged = []) {
  // A block of header lines alone names its PDF, one of tag lines tags it: they bring no sections.
  const only = new Set([...bare, ...tagged].map(stem));
  named = named.filter((name) => !only.has(stem(name)));
  const here = new Set(present.map(stem));
  const missing = named.filter((name) => !here.has(stem(name)));
  const found = named.length - missing.length;
  const sentences = [];
  if (found > 0) sentences.push(`Sections for ${found} ${found === 1 ? 'PDF' : 'PDFs'} added.`);
  if (missing.length > 0) {
    const they = missing.length === 1 ? 'that PDF is' : 'those PDFs are';
    sentences.push(`Sections for ${listed(missing)} added; ${they} not here yet.`);
  }
  if (bare.length > 0) sentences.push(`Names for ${bare.length === 1 ? '1 PDF' : `${bare.length} PDFs`} added.`);
  if (tagged.length > 0) sentences.push(`Tags for ${tagged.length === 1 ? '1 PDF' : `${tagged.length} PDFs`} added.`);
  return sentences.join(' ');
}

/** The accessible name of a card. */
export function cardName(label, pages, size) {
  const count = pages === null ? [] : [`${pages} ${pages === 1 ? 'page' : 'pages'}`];
  return [label, ...count, size].join(', ');
}

/** A common beginning this long would fill a narrow control before the names part. */
const HIDES = 10;

function commonStart(a, b) {
  let at = 0;
  while (at < a.length && a[at] === b[at]) at++;
  return at;
}

const repeats = (list, i) => list.indexOf(list[i]) !== list.lastIndexOf(list[i]);

/**
 * What the toolbar's list calls each PDF, under its shelf's heading; the closed list shows this
 * alone. The label of its card, without a long beginning it has in common with others; with the
 * shelf behind it where it is the rest of a name (`tail`) or two would read the same, and failing that the file name.
 */
export function choiceTexts(choices) {
  const short = choices.map(({ label }) => {
    const shared = choices.filter((other) => other.label !== label)
      .map((other) => commonStart(label, other.label)).filter((length) => length >= HIDES);
    if (shared.length === 0) return label;
    // Back to the start of the word in which they part.
    const cut = label.slice(0, Math.min(...shared)).search(/[^ _.-]*$/);
    return cut > 0 ? `…${label.slice(cut)}` : label;
  });
  // A tail of a name says too little alone, or the opposite: it goes with what it belongs to.
  const shelved = short.map((text, i) => (choices[i].tail || repeats(short, i) ? `${text} · ${choices[i].shelf}` : text));
  return shelved.map((text, i) => (repeats(shelved, i) ? choices[i].name : text));
}

const landscape = (entry) => entry.problem === null && entry.cover !== null && entry.cover.width > entry.cover.height;

/** The lectures a collection holds: that of a sections file first, then those the names propose. */
function lecturesAmong(entries, sections) {
  const readable = entries.filter((entry) => entry.problem === null);
  const said = sections ? lecturesOfSections(sections, readable.map((entry) => entry.name)) : [];
  const taken = new Set(said.flatMap((lecture) => lecture.sources.map((source) => source.name)));
  // No proposal from half of the collection: the first pages are read one after the other.
  if (readable.some((entry) => entry.cover === null)) return said;
  const files = readable.filter((entry) => !taken.has(entry.name))
    .map(({ name, pages, cover }) => ({ name, pages: pages ?? 0, width: cover.width, height: cover.height }));
  return [...said, ...proposeLectures(files).lectures];
}

function lectureBlock(given, combined, byName, shelf, titles = new Map()) {
  // What a sections file calls a PDF is what it is called in its group.
  const lecture = { ...given, sources: given.sources.map((source) => ({ ...source, title: titles.get(source.name) ?? source.title })) };
  // The order shows the place of a PDF: its number stands before its title only where titles are missing or alike.
  const titled = new Set(lecture.sources.map(({ title }) => title)).size === lecture.sources.length && lecture.sources.every(({ title }) => title);
  const entries = lecture.sources.map(({ name, key, title }) => ({ entry: byName.get(name), label: titled ? title : [key, title].filter(Boolean).join(' ') }));
  return { kind: 'lecture', lecture, combined, shelf, entries };
}

/**
 * A shelf of one PDF would split its name into a heading and a rest that may say the opposite
 * ("without" above, "solution" below): such a file stands with the others, under its whole name.
 */
function wholeAlone(shelves) {
  const alone = (shelf) => shelf.key !== null && shelf.entries.length === 1 && shelf.entries[0].kind !== '';
  const lone = shelves.filter(alone).flatMap((shelf) => shelf.entries).map(({ name }) => ({ name, kind: '', label: name }));
  if (lone.length === 0) return shelves;
  const rest = shelves.find((shelf) => shelf.key === null);
  const entries = [...(rest?.entries ?? []), ...lone].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }));
  return [...shelves.filter((shelf) => shelf.key !== null && !alone(shelf)),
    { ...(rest ?? { key: null, name: OTHER_SHELF, title: null, subject: null }), entries }];
}

/** The blocks of one shelf of PDFs that are in no lecture: a shelf, or a combined one and what stays. */
function shelfBlocks(shelf, byName, joined, lone = new Set(), titles = new Map()) {
  // A PDF a sections file gives a title is called by it, with its file name below.
  const entries = shelf.entries.map(({ name, label }) => ({ entry: byName.get(name), label: titles.get(name) ?? label, ...(titles.has(name) ? { read: true } : {}) }));
  const read = entries.filter(({ entry }) => entry.problem === null && entry.cover !== null);
  // Offered where two are slides, and it takes every PDF that stands under it: `combines` is their number.
  const combines = read.filter(({ entry }) => landscape(entry) && !lone.has(entry.name)).length >= 2 ? read.length : 0;
  if (!combines || !joined.has(shelf.key)) return [{ kind: 'shelf', ...shelf, entries, combines }];
  const others = entries.filter((item) => !read.includes(item));
  return [
    // The heading of the PDFs that share nothing is no name for a group.
    lectureBlock(shelfLecture(read.map(({ entry }) => entry.name)), true, byName, { key: shelf.key, name: shelf.key === null ? null : shelf.name }, titles),
    ...(others.length > 0 ? [{ kind: 'shelf', ...shelf, entries: others, combines: 0 }] : []),
  ];
}

/** A group the visitor made, as a lecture: its PDFs in their order, numbered from 1. */
function ownLecture(group, members) {
  return {
    key: group.key, title: group.title, by: 'own',
    sources: members.map(({ entry, title }, i) => ({ name: entry.name, key: String(i + 1), title })),
  };
}

/** What a PDF is called in a group it was moved into: its file name without the extension. */
export const memberTitle = (name) => name.replace(/\.pdf$/i, '');

/**
 * The groups the visitor made, with the PDFs that are here, and what the names propose for the
 * rest. A PDF the names put beside one of a visitor's group joins that group at its end: more
 * chapters added later keep the arrangement.
 */
function arranged(entries, { sections, pinned, alone }) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const own = pinned.map((group) => ({
    group, members: group.members.filter(({ id }) => byId.has(id)).map(({ id, title }) => ({ entry: byId.get(id), title })),
  })).filter(({ members }) => members.length > 0);
  const groupOf = new Map(own.flatMap((one) => one.members.map(({ entry }) => [entry.name, one])));
  const proposed = [];
  for (const lecture of lecturesAmong(entries.filter((entry) => !alone.has(entry.id)), sections)) {
    const home = lecture.sources.map(({ name }) => groupOf.get(name)).find(Boolean);
    const free = lecture.sources.filter(({ name }) => !groupOf.has(name));
    if (!home) proposed.push(lecture);
    else for (const { name, title } of free) {
      home.members.push({ entry: entries.find((entry) => entry.name === name), title: title ?? memberTitle(name) });
      groupOf.set(name, home);
    }
  }
  return { own, proposed };
}

/**
 * The blocks of the list, in order: lectures, separated or not, above the other shelves; among
 * themselves each stands where the shelf of its PDFs would. `apart` holds the keys of lectures the visitor separated, `joined` the keys
 * of shelves they combined, `pinned` the groups they arranged themselves and `alone` the ids of
 * the PDFs they took out of every group, `titles` what sections files call PDFs, by their names.
 */
export function lecturesOf(entries, { apart = new Set(), joined = new Set(), sections = null, pinned = [], alone = new Set(), titles = new Map() } = {}) {
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  const shelved = (list) => wholeAlone(shelve(list.map(({ name }) => ({ name })), LECTURE_KINDS));
  const place = new Map(shelved(entries).flatMap((shelf, at) => shelf.entries.map(({ name }) => [name, at])));
  const { own, proposed } = arranged(entries, { sections, pinned, alone });
  const taken = new Set([...own.flatMap(({ members }) => members.map(({ entry }) => entry.name)), ...proposed.flatMap((lecture) => lecture.sources.map((source) => source.name))]);
  // What the visitor took out is not offered to be combined again by its shelf.
  const lone = new Set(entries.filter((entry) => alone.has(entry.id)).map((entry) => entry.name));
  const blocks = [
    ...own.map(({ group, members }) => lectureBlock(ownLecture(group, members), !group.apart, byName, null, titles)),
    ...proposed.map((lecture) => lectureBlock(lecture, !apart.has(lecture.key), byName, null, titles)),
    ...shelved(entries.filter((entry) => !taken.has(entry.name))).flatMap((shelf) => shelfBlocks(shelf, byName, joined, lone, titles)),
  ];
  const at = (block) => Math.min(...block.entries.map(({ entry }) => place.get(entry.name)));
  const rank = (block) => (block.kind === 'lecture' ? 0 : 1);
  return blocks.sort((a, b) => rank(a) - rank(b) || at(a) - at(b));
}

/** A group called by the count of its PDFs has no name: none to say twice, none to write down. */
export const COUNTED = /^\d+ PDFs$/;

/** What stands under a lecture's title, or under its place in the list once separated. */
export function lectureNote({ lecture, combined, entries, name }, shown = (entry) => entry.pages) {
  const count = entries.length;
  if (!combined) return `${count} separate PDFs`;
  // `shown` counts a page that builds up in steps once, as the overview does.
  const pages = entries.reduce((sum, { entry }) => sum + (shown(entry) ?? 0), 0);
  // A group without a name is called by its count already: said once.
  const parts = [...(COUNTED.test(name ?? '') ? [] : [count === 1 ? '1 PDF' : `${count} PDFs`]), ...(pages > 0 ? [`${pages} pages`] : [])];
  const missing = lecture.missing ?? 0;
  if (missing > 0) parts.push(missing === 1 ? '1 more PDF is not here' : `${missing} more PDFs are not here`);
  return parts.join(' · ');
}

/**
 * The blocks of a sections file added to those kept, by the name of their PDF; a newer one
 * replaces one of the same name. `named` are the names it speaks of; a file that cannot be
 * read gives `problem` alone.
 */
export function keepSections(kept, text) {
  const file = parseSections(text);
  const problem = versionProblem(file)?.message ?? (file.files.length === 0 ? 'A sections file holds no entry.' : null);
  if (problem) return { kept, named: [], problem };
  const next = new Map(kept);
  for (const block of file.files) next.set(block.file === null ? '' : stem(block.file), block);
  // With entries for two PDFs or more, the file says which are a lecture, and in which order.
  return {
    kept: next, named: file.files.flatMap((block) => block.file ?? []), problem: null, lecture: file.files.length > 1 ? file : null,
    // Which of its groups it says are shown separately, by their keys: so they come back as they were saved.
    shown: lecturesOfSections(file, file.files.flatMap((block) => block.file ?? [])).map(({ key, apart }) => [key, apart]),
    bare: file.files.flatMap((block) => (block.file !== null && block.lines.length === 0 && !block.tags ? [block.file] : [])),
    // Blocks that give tags and no sections: they are no sections to speak of.
    tagged: file.files.flatMap((block) => (block.tags && block.lines.length === 0 ? [block.file ?? ''] : [])),
  };
}

/**
 * The tags the kept blocks add to pages of a PDF, by position from 0; none where they say
 * nothing of it. A tag line that does not fit the PDF is left out.
 */
export function tagsFor(kept, pdf) {
  if (kept.size === 0) return [];
  const { block } = blockFor({ version: 1, title: null, files: [...kept.values()] }, pdf, true);
  return block?.tags ? tagsOfLines(block.tags, pdf.pages).tags : [];
}

/**
 * The sections the kept blocks have for a PDF: `items`, or `why` they cannot be shown, or null
 * where they say nothing of it. `alone`: it is the only PDF there is.
 */
export function sectionsFor(kept, pdf) {
  if (kept.size === 0) return null;
  const chosen = blockFor({ version: 1, title: null, files: [...kept.values()] }, pdf, true);
  // Header lines alone name the PDF; they are no sections.
  if (chosen.block?.lines.length === 0) return null;
  // Blocks that are all for other PDFs are nothing to say about this one.
  if (!chosen.block) return kept.has(stem(pdf.name)) || (kept.size === 1 && pdf.alone) ? { why: chosen.why } : null;
  const { items, problems } = outlineOf(chosen.block, { pages: pdf.pages, slides: pdf.pages });
  return problems.length > 0 ? { why: problems[0].message } : { items };
}

/**
 * A place in a PDF that was kept for it when it had `was` pages, for the PDF as it is now: the
 * same where nothing changed; where pages went, the last page in the place of one that is gone.
 * Null where it cannot be told (labels that are no plain numbers).
 */
export function placeIn(place, was, pages) {
  if (!place || typeof place.slide !== 'string') return null;
  if (was === pages || !pages) return place;
  if (!/^\d+$/.test(place.slide)) return null;
  return Number(place.slide) <= pages ? place : { slide: String(pages), fraction: 0, offset: 0 };
}

/**
 * A place in an overview that was taken while its PDFs were `parts` ([name, key] in order), for
 * the group as it stands `now`. In another order or with other PDFs every page is called
 * otherwise: the same page of the same PDF where that PDF is still there, else null (the start).
 */
export function placeAmong(kept, now) {
  if (!kept?.place || typeof kept.place.slide !== 'string' || !Array.isArray(kept.parts)) return null;
  if (JSON.stringify(kept.parts) === JSON.stringify(now)) return kept.place;
  const { slide } = kept.place;
  // In an overview a page is called by the key of its PDF, a stroke, and its name there.
  const at = kept.parts.length > 1 ? slide.indexOf('/') : -1;
  const part = kept.parts.length > 1 ? kept.parts.find(([, key]) => key === slide.slice(0, Math.max(at, 0))) : kept.parts[0];
  const here = part && now.find(([name]) => name === part[0]);
  if (!here || (kept.parts.length > 1 && at < 0)) return null;
  const rest = slide.slice(at + 1);
  return { ...kept.place, slide: now.length > 1 ? `${here[1]}/${rest}` : rest };
}

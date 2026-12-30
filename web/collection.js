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
    const cut = label.slice(0, Math.min(...shared)).search(/(?<![^ _.-])[^ _.-]*$/);
    return cut > 0 ? `…${label.slice(cut)}` : label;
  });
  // A tail of a name says too little alone, or the opposite: it goes with what it belongs to.
  const shelved = short.map((text, i) => (choices[i].tail || repeats(short, i) ? `${text} · ${choices[i].shelf}` : text));
  return shelved.map((text, i) => (repeats(shelved, i) ? choices[i].name : text));
}

const landscape = (entry) => entry.problem === null && entry.cover !== null && entry.cover.width > entry.cover.height;

/**
 * What a sections file says is a group, and what the names would make one: the PDFs of slides
 * whose names differ in a running number. Those are told once every first page is read.
 */
function lecturesAmong(entries, sections) {
  const readable = entries.filter((entry) => entry.problem === null);
  // A file of before may say that the PDFs of a group are shown separately: they are in no group.
  const said = sections ? lecturesOfSections(sections, readable.map((entry) => entry.name)).filter((lecture) => !lecture.apart) : [];
  if (readable.some((entry) => entry.cover === null)) return { said, named: [] };
  const files = readable.map(({ name, pages, cover }) => ({ name, pages: pages ?? 0, width: cover.width, height: cover.height }));
  // A number of four digits or more is a year or the like, which tells the PDFs apart: it stays in what they are called.
  const dated = (source) => (/^\d{4,}$/.test(source.key) ? { ...source, title: `${source.key} ${source.title ?? ''}`.trim() } : source);
  return { said, named: proposeLectures(files).lectures.map((lecture) => ({ ...lecture, sources: lecture.sources.map(dated) })) };
}

/** A lecture as the cards of a block: each PDF with what it is called there. */
function lectureEntries(given, byName, titles = new Map()) {
  // What a sections file calls a PDF is what it is called in its group.
  const lecture = { ...given, sources: given.sources.map((source) => ({ ...source, title: titles.get(source.name) ?? source.title })) };
  // The order shows the place of a PDF: its number stands before its title only where titles are missing or alike.
  const titled = new Set(lecture.sources.map(({ title }) => title)).size === lecture.sources.length && lecture.sources.every(({ title }) => title);
  const entries = lecture.sources.map(({ name, key, title }) => ({ entry: byName.get(name), label: titled ? title : [key, title].filter(Boolean).join(' ') }));
  return { lecture, entries };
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

/** One shelf of PDFs that are in no group. Where their names share something and two of them are slides, it suggests to group all that can be read: `suggests`. */
function shelfBlock(shelf, byName, titles) {
  // A PDF a sections file gives a title is called by it, with its file name below.
  const entries = shelf.entries.map(({ name, label }) => ({ entry: byName.get(name), label: titles.get(name) ?? label, ...(titles.has(name) ? { read: true } : {}) }));
  const read = entries.filter(({ entry }) => entry.problem === null && entry.cover !== null);
  // The PDFs that share nothing give no reason to group them: "New group" and an assistant are there for those.
  if (shelf.key === null || read.filter(({ entry }) => landscape(entry)).length < 2) return { kind: 'shelf', ...shelf, entries };
  return { kind: 'shelf', ...shelf, entries, suggests: { ...shelfLecture(read.map(({ entry }) => entry.name)), title: shelf.name } };
}

/** A group the visitor made, as a lecture: its PDFs in their order, numbered from 1 unless they came with numbers. */
function ownLecture(group, members) {
  return {
    key: group.key, title: group.title, by: 'own',
    sources: members.map(({ entry, title, key }, i) => ({ name: entry.name, key: key ?? String(i + 1), title })),
  };
}

/** What a PDF is called in a group it was moved into: its file name without the extension. */
export const memberTitle = (name) => name.replace(/\.pdf$/i, '');

/** The words of a name that something follows, each with the separator after it. */
const wordsOf = (name) => name.match(/(?<![^\s_.-])[^\s_.-]*[\s_.-]/g) ?? [];
/** A number that counts the PDFs: short, and no year. */
const RUNNING = /^(\d{1,3})(?=$|[\s_.-])[\s_.-]*/;

/**
 * What a group of PDFs with these file names is called by the names alone, and each PDF in it:
 * `title` is the words all names begin with, null where they share none; `titles` are the rests.
 * A running number before a rest is dropped ("bread-1-ingredients" is "ingredients"), a year or
 * another number that tells the PDFs apart stays ("2025 Winter"), and no number is dropped where
 * two PDFs would then be called alike. Where a rest would be empty or a number alone, each PDF
 * keeps its whole name.
 */
export function namesAmong(names) {
  const whole = names.map(memberTitle);
  const words = whole.map(wordsOf);
  let shared = 0;
  // Compared word by word: one letter may be one character in one name and two in another.
  while (whole.length > 1 && words.every((own) => shared < own.length && nameKey(own[shared]) === nameKey(words[0][shared]))) shared++;
  const start = words[0]?.slice(0, shared).join('') ?? '';
  const clean = (text) => text.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const rests = whole.map((name, at) => name.slice(words[at].slice(0, shared).join('').length));
  const numbers = rests.map((rest) => RUNNING.exec(rest)?.[1] ?? null);
  const short = rests.map((rest) => clean(rest.replace(RUNNING, '')));
  const apart = (titles) => titles.every((title) => title && !/^\d+$/.test(title)) && new Set(titles.map(nameKey)).size === titles.length;
  const running = numbers.every((number) => number !== null) && new Set(numbers.map(Number)).size === numbers.length;
  const full = rests.map(clean);
  const titles = shared === 0 ? whole : running && apart(short) ? short : apart(full) ? full : whole;
  return { title: shared === 0 ? null : clean(start.replace(/(?<![\s_.-])[\s_.-]+$/, '')) || null, titles };
}

/**
 * The groups there are: those the visitor made, with the PDFs that are here, also one that
 * holds none yet; and those a sections file names, of the PDFs that are in none of the
 * visitor's. Nothing else is a group. What the names would make one is suggested, for the PDFs
 * that are in no group: `suggested` holds a lecture each, with `joins` where some of its PDFs
 * are in a group already and the rest would continue it.
 */
function arranged(entries, { sections, pinned }) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const groups = pinned.map((group) => {
    const members = group.members.filter(({ id }) => byId.has(id)).map((member) => ({ ...member, entry: byId.get(member.id) }));
    return ownLecture(group, members);
  });
  const home = new Map(groups.flatMap((lecture) => lecture.sources.map(({ name }) => [name, lecture.key])));
  const { said, named } = lecturesAmong(entries, sections);
  for (const lecture of said) {
    const sources = lecture.sources.filter(({ name }) => !home.has(name));
    if (sources.length < 2) continue;
    groups.push({ ...lecture, sources });
    for (const { name } of sources) home.set(name, lecture.key);
  }
  const suggested = [];
  for (const lecture of named) {
    const sources = lecture.sources.filter(({ name }) => !home.has(name));
    const joins = lecture.sources.map(({ name }) => home.get(name)).find(Boolean);
    if (sources.length >= (joins ? 1 : 2)) suggested.push({ ...lecture, sources, ...(joins ? { joins } : {}) });
  }
  return { groups, suggested };
}

/**
 * The blocks of the list, in order: the groups, then what the names suggest to group, then the
 * other PDFs; among themselves each stands where the shelf of its PDFs would, a group without PDFs last. `pinned` holds the groups
 * the visitor arranged, `sections` the sections file that names groups, `titles` what sections
 * files call PDFs, by their names. A block of PDFs that are in no group may suggest one: its
 * `suggests` is the lecture they would be, to be taken with one press.
 */
export function lecturesOf(entries, { sections = null, pinned = [], titles = new Map() } = {}) {
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  const shelved = (list) => wholeAlone(shelve(list.map(({ name }) => ({ name })), LECTURE_KINDS));
  const place = new Map(shelved(entries).flatMap((shelf, at) => shelf.entries.map(({ name }) => [name, at])));
  const { groups, suggested } = arranged(entries, { sections, pinned });
  const taken = new Set([...groups, ...suggested].flatMap((lecture) => lecture.sources.map((source) => source.name)));
  const blocks = [
    ...groups.map((lecture) => ({ kind: 'lecture', ...lectureEntries(lecture, byName, titles) })),
    // Shown as the group they would be: its PDFs in its order, called as they would be called in it.
    ...suggested.map((given) => {
      const { lecture, entries: cards } = lectureEntries(given, byName, titles);
      return { kind: 'shelf', key: `suggested:${given.key}`, name: given.title ?? OTHER_SHELF, title: null, subject: null, entries: cards, suggests: lecture };
    }),
    ...shelved(entries.filter((entry) => !taken.has(entry.name))).map((shelf) => shelfBlock(shelf, byName, titles)),
  ];
  const at = (block) => Math.min(...block.entries.map(({ entry }) => place.get(entry.name)));
  // What the names suggest to group stands above the PDFs that nothing is suggested for: it is one press from being a group.
  const rank = (block) => (block.kind === 'lecture' ? 0 : block.key?.startsWith('suggested:') ? 1 : 2);
  return blocks.sort((a, b) => rank(a) - rank(b) || at(a) - at(b));
}

/** A group called by the count of its PDFs has no name: none to say twice, none to write down. */
export const COUNTED = /^\d+ PDFs$/;

/** What stands under the name of a group: how many PDFs and pages it holds. */
export function lectureNote({ lecture, entries, name }, shown = (entry) => entry.pages) {
  const count = entries.length;
  // `shown` counts a page that builds up in steps once, as the overview does.
  const pages = entries.reduce((sum, { entry }) => sum + (shown(entry) ?? 0), 0);
  // A group without a name is called by its count already: said once.
  const parts = [...(COUNTED.test(name ?? '') || count === 0 ? [] : [count === 1 ? '1 PDF' : `${count} PDFs`]), ...(pages > 0 ? [`${pages} pages`] : [])];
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

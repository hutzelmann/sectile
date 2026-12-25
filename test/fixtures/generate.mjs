// Generates the fixture PDFs used by the unit and smoke tests.
// Usage: node test/fixtures/generate.mjs [--big]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { article, marp, marpFlat, pptx } from './anypdf.mjs';
import { cjk } from './cjk.mjs';
import { writePdf } from './pdfwriter.mjs';
import { bareDeck, flatDeck, movedDeck, untitledDeck, wrappedDeck } from './sections.mjs';
import { headedDeck, headedDeckOther, headedDeckSecond, titlebarDeck } from './titles.mjs';
import { lectureFiles, sameTitleFiles } from './lecture.mjs';
import { repeatsDeck } from './repeats.mjs';
import { exam, thesis } from './documents.mjs';

const out = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(out, { recursive: true });

const SLIDE = [453.543, 255.118];
const A4 = [595.276, 841.89];
const TINTS = [[0.93, 0.96, 1], [0.95, 1, 0.94], [1, 0.96, 0.9], [0.97, 0.94, 1], [1, 0.94, 0.95]];
const pad = (n) => String(n).padStart(2, '0');

const TOPICS = [
  'Harbour Timetables', 'Lighthouse Log Entries', 'Tide Exam Grading', 'Quality Goals',
  'Definition of Soundings', 'Anchorage Models', 'Seafaring Principles', 'Fair-tide Defaults',
  'Dock Floor Diagrams', 'Anchor Trees', 'SWELL Overview', 'Tidal Boundaries',
  'Seaward Channels', 'Haul Functions', 'Dockside Signatures', 'Keel Exchange',
];

/**
 * A beamer-like deck: front pages, chapters with a title page, sections, frames with
 * overlay steps, one section with subsections. Without `overlays` each frame is one page,
 * as in a handout. Without `groups` that section holds its frames itself, like the others.
 */
export function deck({ chapters, sections, frames, title, overlays = true, groups = true, meta }) {
  const pages = [];
  const outline = [];
  const push = (page) => pages.push(page) - 1;

  push({ label: '1', bg: [0.2, 0.3, 0.5], lines: [{ text: title, size: 30, y: 140 }] });
  const index = push({ label: '2', lines: [{ text: 'Index of Chapters', size: 22 }] });
  outline.push({ title: 'Index of Chapters', page: index });

  for (let c = 0; c < chapters.length; c++) {
    const tint = TINTS[c % TINTS.length];
    let counter = 0;
    const label = () => `${c}:${pad(++counter)}`;
    const chapter = { title: `${c}. ${chapters[c]}`, children: [] };
    chapter.page = push({
      label: label(), bg: tint.map((v) => v * 0.8), name: `chapter-${c}`,
      lines: [{ text: chapter.title, size: 28, y: 140 }],
    });
    outline.push(chapter);

    for (let s = 1; s <= sections; s++) {
      const section = { title: `${s}. ${chapters[c]} part ${s}`, children: [] };
      chapter.children.push(section);
      // The last section of the second chapter holds subsections.
      const withSubsections = groups && c === 1 && s === sections;
      let target = section;

      for (let f = 1; f <= frames; f++) {
        if (withSubsections && f % 2 === 1) {
          target = { title: `Topic ${(f + 1) / 2}`, children: [] };
          section.children.push(target);
        }
        const frameTitle = `${TOPICS[(c * 5 + s * 3 + f) % TOPICS.length]} ${c}.${s}.${f}`;
        const steps = !overlays ? 1 : f === 2 ? 3 : f === 4 ? 2 : 1;
        const frameLabel = label();
        let first;
        for (let step = 1; step <= steps; step++) {
          const lines = [
            { text: frameTitle, size: 20 },
            { text: `Slide ${frameLabel}, step ${step} of ${steps}`, size: 12 },
          ];
          // A word that occurs only on the last step of one frame.
          if (c === 2 && s === 1 && f === 2 && step === 3) lines.push({ text: 'Keelboat tickets expire', size: 12 });
          if (c === 3 && s === 2 && f === 1) lines.push({ text: 'Elmwood keels are compact', size: 12 });
          // A citation by number and the entries of a reference slide: a later version renumbers them.
          if (c === 0 && s === 3 && f === 1) lines.push({ text: 'Reed (1953) [41]', size: 12 });
          if (c === 0 && s === 3 && f === 3) lines.push({ text: '[41] H. G. Reed', size: 12 }, { text: '[42] P. Goodwind', size: 12 });
          const page = { label: frameLabel, bg: tint, lines };
          if (step === 1) page.name = `frame-${c}-${s}-${f}`;
          // Links on the first frame of the first section of chapter 1.
          if (c === 1 && s === 1 && f === 1) {
            lines.push({ text: 'Jump to chapter 3', size: 12, x: 24, y: 60 });
            lines.push({ text: 'Open example.org', size: 12, x: 240, y: 60 });
            page.links = [
              { rect: [20, 52, 160, 78], name: 'chapter-3' },
              { rect: [236, 52, 380, 78], uri: 'https://example.org/' },
            ];
          }
          // A small web of links between slides, to test relations:
          // 2:02 links to 0:02 and to the title slide of chapter 3; 0:06 and 3:02 link to 2:02.
          const link = (text, name, x) => {
            lines.push({ text, size: 12, x, y: 30 });
            (page.links ??= []).push({ rect: [x - 4, 22, x + 150, 48], name });
          };
          if (c === 2 && s === 1 && f === 1) {
            link('See slide 0:02', 'frame-0-1-1', 24);
            link('Go to chapter 3', 'chapter-3', 240);
          }
          if ((c === 0 && s === 2 && f === 1) || (c === 3 && s === 1 && f === 1)) link('See slide 2:02', 'frame-2-1-1', 24);
          const num = push(page);
          if (step === 1) first = num;
        }
        if (target.page === undefined) target.page = first;
        if (section.page === undefined) section.page = first;
        target.children.push({ title: frameTitle, page: first });
      }
    }
  }
  return { size: SLIDE, pages, outline, title, ...(meta ? { meta } : {}) };
}

/**
 * One chapter of a lecture that gives a few slides to each concept, as groups at depth 3:
 * a section with four slides of its own and three groups of two, one with a long name; a
 * section that is a group of twelve between two short ones; a section of six slides. Some
 * slides hold a figure, a rectangle, so that a folded group has a slide worth showing.
 */
export function groups() {
  const pages = [];
  let counter = 0;
  // A figure: a dark rectangle over whole cells of the 16 by 9 grid a picture signature has.
  const cell = SLIDE[0] / 16;
  const figure = (columns, rows) => [{ rect: [6 * cell, cell, columns * cell, rows * cell], color: [0.25, 0.4, 0.6] }];
  const slide = (title, rects) => {
    const label = `1:${pad(++counter)}`;
    pages.push({ label, bg: TINTS[1], lines: [{ text: title, size: 20 }, { text: `Slide ${label}`, size: 12 }], ...(rects ? { rects } : {}) });
    return { title, page: pages.length - 1 };
  };
  /** `figures` gives, by the number of a slide in the group, the columns and rows its figure covers. */
  const group = (title, size, figures = {}) => {
    const children = Array.from({ length: size }, (_, i) => slide(`${title} ${i + 1}`, figures[i + 1] && figure(...figures[i + 1])));
    return { title, page: children[0].page, children };
  };
  /** `figures` gives, by the number of one of the section's own slides, the columns and rows its figure covers. */
  const section = (title, own, parts, figures = {}) => {
    const children = [
      ...Array.from({ length: own }, (_, i) => slide(`${title}: slide ${i + 1}`, figures[i + 1] && figure(...figures[i + 1]))),
      ...parts(),
    ];
    return { title, page: children[0].page, children };
  };
  const chapter = { title: '1. Principles', page: slide('1. Principles').page, children: [] };
  // The chapter's title slide is a slide of the chapter, not a bookmark below it.
  chapter.children.push(section('1.1 Docking Principles', 4, () => [
    // The second slide holds a figure over three eighths of the slide: it goes on the pile.
    group('Economy of movements', 2, { 2: [9, 6] }),
    // Text only: the first slide stays.
    group('Lengthy group name / one that has to wrap twice', 2),
    // A figure on the first slide, a little larger one on the second: the first stays.
    group('Open decks', 2, { 1: [8, 5], 2: [8, 6] }),
  ]));
  chapter.children.push(section('1.2 Case Studies', 0, () => [
    // Two slides with the same figure: the earlier one goes on the pile.
    group('Warm-up', 2), group('A long case study', 12, { 5: [9, 6], 9: [9, 6] }), group('Wrap-up', 1),
  ]));
  // Slides of its own and no groups. The third holds a figure over a third of the slide: it
  // goes on the section's pile.
  chapter.children.push(section('1.3 Summary', 6, () => [], { 3: [8, 6] }));
  return { size: SLIDE, pages, outline: [chapter], title: 'Fixture Groups' };
}

/**
 * Sections that open with an overview, as a slide template inserts one: a page that lists the
 * chapter's sections and has no bookmark of its own. "1.1 Terms" follows it with three slides of
 * text, "1.2 Models" with one of text and one with a figure over a third of the slide, "1.3
 * Outlook" with a group of two slides only. Labels run from 1:01 to 1:11.
 */
export function contents() {
  const pages = [];
  let counter = 0;
  const SECTIONS = ['1.1 Terms', '1.2 Models', '1.3 Outlook'];
  const cell = SLIDE[0] / 16;
  const page = (title, extra = {}) => {
    const label = `1:${pad(++counter)}`;
    pages.push({ label, bg: TINTS[2], lines: [{ text: title, size: 20 }, { text: `Slide ${label}`, size: 12 }], ...extra });
    return pages.length - 1;
  };
  const slide = (title, extra) => ({ title, page: page(title, extra), children: [] });
  const overview = (current) => page('Overview: 1. Basics', {
    lines: [{ text: 'Overview: 1. Basics', size: 20 }, ...SECTIONS.map((name) => ({ text: name === current ? `> ${name}` : name, size: 12 }))],
  });
  const section = (title, parts) => {
    const first = overview(title);
    return { title, page: first, children: parts() };
  };
  const chapter = { title: '1. Basics', page: page('1. Basics'), children: [] };
  chapter.children.push(section('1.1 Terms', () => [slide('Anchor'), slide('Trawl'), slide('Shoal')]));
  chapter.children.push(section('1.2 Models', () => [
    slide('A first model'),
    slide('A model as a picture', { rects: [{ rect: [6 * cell, cell, 8 * cell, 6 * cell], color: [0.25, 0.4, 0.6] }] }),
  ]));
  chapter.children.push(section('1.3 Outlook', () => {
    const first = pages.length;
    return [{ title: 'Next steps', page: first, children: [slide('Next step 1'), slide('Next step 2')] }];
  }));
  return { size: SLIDE, pages, outline: [chapter], title: 'Fixture Contents' };
}

/**
 * Chapters wrapped in parts, as a lecture with `\part` has them: chapters at the top before
 * and after the parts, sections with and without subsections. A part has no slide of its own
 * and points where its first chapter points. One page per slide, 32 slides: a cover, an index,
 * and chapters 0 to 5 with the labels `0:01` to `5:03`. A chapter's title slide has no bookmark
 * of its own. `3:02` alone holds the word "Nautilus".
 */
export function parts() {
  const pages = [];
  const outline = [];
  let chapterNumber = -1;
  let counter = 0;
  const slide = (title, text) => {
    const label = `${chapterNumber}:${pad(++counter)}`;
    const lines = [{ text: title, size: 20 }, { text: `Slide ${label}`, size: 12 }];
    if (text) lines.push({ text, size: 12 });
    pages.push({ label, bg: TINTS[chapterNumber % TINTS.length], lines });
    return { title, page: pages.length - 1 };
  };
  /** `sections`: name and number of slides, or name and the sizes of own slides and of each subsection. */
  const chapter = (name, sections) => {
    chapterNumber++;
    counter = 0;
    const title = `${chapterNumber}. ${name}`;
    const entry = { title, page: slide(title).page, children: [] };
    sections.forEach(([sectionName, size, groups = []], s) => {
      const number = `${chapterNumber}.${s + 1}`;
      const sectionTitle = `${number} ${sectionName}`;
      const text = (i) => (number === '3.1' && i === 0 ? 'Nautilus scans a network' : undefined);
      const children = Array.from({ length: size }, (_, i) => slide(`${sectionName} ${i + 1}`, text(i)));
      groups.forEach(([groupName, groupSize], g) => {
        const slides = Array.from({ length: groupSize }, (_, i) => slide(`${groupName} ${i + 1}`));
        children.push({ title: `${number}.${g + 1} ${groupName}`, page: slides[0].page, children: slides });
      });
      entry.children.push({ title: sectionTitle, page: children[0].page, children });
    });
    return entry;
  };
  const part = (title, chapters) => ({ title, page: chapters[0].page, children: chapters });

  pages.push({ label: '1', bg: [0.2, 0.3, 0.5], lines: [{ text: 'Fixture Parts', size: 30, y: 140 }] });
  pages.push({ label: '2', lines: [{ text: 'Index of Chapters', size: 22 }] });
  outline.push({ title: 'Index of Chapters', page: 1 });
  outline.push(chapter('Organization', [['Contact', 2], ['Exam', 2]]));
  outline.push(part('Part I · Basics', [
    chapter('Principles', [['Terms', 3], ['Models', 1, [['Tidal Models', 2], ['Trawl Models', 2]]]]),
    chapter('Methods', [['Reviews', 2], ['Tests', 2]]),
  ]));
  outline.push(part('Part II · Practice', [
    chapter('Tools', [['Sextants', 2], ['Floats', 2]]),
    chapter('Cases', [['Incidents', 2]]),
  ]));
  outline.push(chapter('Wrap-Up', [['Review', 2]]));
  return { size: SLIDE, pages, outline, title: 'Fixture Parts' };
}

/** An exercise sheet: parts with tasks, several tasks per page. */
export function sheet({ title = 'Exercise Sheets', meta } = {}) {
  const pages = [];
  const outline = [];
  for (let p = 0; p < 4; p++) {
    const lines = [{ text: `Exercise sheet page ${p + 1}`, size: 16 }];
    for (let t = 1; t <= 3; t++) lines.push({ text: `Task ${p + 1}.${t}: solve problem ${p * 3 + t}`, size: 12 });
    pages.push({ label: String(p + 1), lines });
    outline.push({
      title: `${p + 1}. Part ${p + 1}`, page: p,
      children: [1, 2, 3].map((t) => ({ title: `${p + 1}.${t}: Problem ${p * 3 + t}`, page: p })),
    });
  }
  return { size: A4, pages, outline, title, ...(meta ? { meta } : {}) };
}

/** Five pages, no outline, no page labels, no title. */
export function plain() {
  const pages = [];
  for (let p = 1; p <= 5; p++) pages.push({ lines: [{ text: `Plain page ${p}`, size: 24 }] });
  return { size: A4, pages, labels: false };
}

/**
 * Links into frames with overlay steps. Slide `1` links to the frame `2` by name, as a beamer
 * frame label does (its first page), to the second of its three steps by page, and to the frame
 * `3` of one page.
 */
export function links() {
  const pages = [];
  const frame = (label, steps, extra = {}) => {
    for (let step = 1; step <= steps; step++) {
      pages.push({
        label, ...(step === 1 ? extra : {}),
        lines: [{ text: `Frame ${label}`, size: 20 }, { text: `Slide ${label}, step ${step} of ${steps}`, size: 12 }],
      });
    }
  };
  frame('1', 1);
  const from = pages[0];
  from.lines.push(
    { text: 'To frame 2', size: 12, x: 24, y: 60 },
    { text: 'To step 2 of frame 2', size: 12, x: 160, y: 60 },
    { text: 'To frame 3', size: 12, x: 330, y: 60 },
  );
  // Pages: 0 is `1`; 1, 2, 3 are the steps of `2`; 4 is `3`.
  from.links = [
    { rect: [20, 52, 140, 78], name: 'frame-2' },
    { rect: [156, 52, 310, 78], page: 2 },
    { rect: [326, 52, 440, 78], name: 'frame-3' },
  ];
  frame('2', 3, { name: 'frame-2' });
  frame('3', 1, { name: 'frame-3' });
  const outline = [{ title: '1. Links', page: 0, children: [
    { title: 'Frame 1', page: 0 }, { title: 'Frame 2', page: 1 }, { title: 'Frame 3', page: 4 },
  ] }];
  return { size: SLIDE, pages, outline, title: 'Fixture Links' };
}

/** Labels 1, 2, 2, 2, 3 with a two-level outline; the first bookmark points at page 3. */
export function small() {
  const labels = ['a', 'b', 'c', 'c', 'c', 'd', 'e'];
  const pages = labels.map((label, i) => ({ label, lines: [{ text: `Small page ${i + 1} label ${label}`, size: 20 }] }));
  const outline = [{
    title: '1. Intro', page: 2,
    children: [{ title: '1.1 Scope', page: 2, children: [{ title: 'Frame c', page: 2 }, { title: 'Frame d', page: 5 }] }],
  }];
  return { size: SLIDE, pages, outline, title: 'Small Deck' };
}

/**
 * A later version of a deck from {@link deck}, with one edit of each kind:
 * - a slide inserted after `1:03`, so the labels after it shift (new `1:04`),
 * - another line of text on `0:04`,
 * - a rectangle drawn on `2:06`, with its text unchanged,
 * - the slide `3:04` removed,
 * - the slide `3:12` moved up to follow `3:07` (new `3:07`).
 * - the citations on `0:10` and `0:12` renumbered, `[41]` to `[42]`: no edit of these slides.
 * Labels are numbered anew, as a rebuild does, and so are the labels printed on the slides.
 */
export function revise(doc) {
  // Work on frames (pages that share a label) and on bookmarks that hold their page itself.
  const frames = [];
  for (const page of doc.pages) {
    const last = frames[frames.length - 1];
    if (last && last[0].label === page.label) last.push({ ...page, lines: page.lines.map((line) => ({ ...line })) });
    else frames.push([{ ...page, lines: page.lines.map((line) => ({ ...line })) }]);
  }
  const copies = new Map(frames.flat().map((page, i) => [i, page]));
  const bind = (items) => items.map((item) => ({
    ...item, page: item.page === undefined ? undefined : copies.get(item.page),
    children: item.children ? bind(item.children) : undefined,
  }));
  const outline = bind(doc.outline);
  const frameOf = (name) => frames.findIndex((frame) => frame[0].name === name);
  /** The list that holds the bookmark of a frame, and its place in it. */
  const bookmark = (frame, items = outline) => {
    for (let i = 0; i < items.length; i++) {
      if (!items[i].children?.length && items[i].page === frame[0]) return { list: items, at: i };
      const below = items[i].children ? bookmark(frame, items[i].children) : null;
      if (below) return below;
    }
    return null;
  };

  // Changed text and a changed picture.
  frames[frameOf('frame-0-1-3')][0].lines.push({ text: 'This line is new in the second version', size: 12 });
  frames[frameOf('frame-2-2-1')][0].rects = [{ rect: [150, 40, 150, 100], color: [0.1, 0.2, 0.6] }];

  // Citations renumbered, as after a new reference earlier in the deck: no change of their slides.
  for (const name of ['frame-0-3-1', 'frame-0-3-3']) {
    for (const page of frames[frameOf(name)]) {
      for (const line of page.lines) line.text = line.text.replace(/\[(\d+)\]/, (_, n) => `[${Number(n) + 1}]`);
    }
  }

  // An inserted slide.
  const before = frames[frameOf('frame-1-1-2')];
  const inserted = [{
    label: before[0].label, bg: before[0].bg,
    lines: [{ text: 'An Inserted Slide', size: 20 }, { text: 'Zero tide networks verify every request', size: 12 }],
  }];
  frames.splice(frameOf('frame-1-1-2') + 1, 0, inserted);
  const place = bookmark(before);
  place.list.splice(place.at + 1, 0, { title: 'An Inserted Slide', page: inserted[0] });

  // A removed slide.
  const gone = frames[frameOf('frame-3-1-3')];
  const goneAt = bookmark(gone);
  goneAt.list.splice(goneAt.at, 1);
  frames.splice(frames.indexOf(gone), 1);

  // A moved slide, with its bookmark.
  const moved = frames[frameOf('frame-3-3-3')];
  const movedAt = bookmark(moved);
  const [entry] = movedAt.list.splice(movedAt.at, 1);
  frames.splice(frames.indexOf(moved), 1);
  const target = frames[frameOf('frame-3-2-2')];
  frames.splice(frames.indexOf(target) + 1, 0, moved);
  const targetAt = bookmark(target);
  targetAt.list.splice(targetAt.at + 1, 0, entry);

  // Number the slides of each chapter anew, also where a slide prints its own label.
  const counters = new Map();
  for (const frame of frames) {
    const old = frame[0].label;
    if (!old.includes(':')) continue;
    const chapter = old.split(':')[0];
    const count = (counters.get(chapter) ?? 0) + 1;
    counters.set(chapter, count);
    const label = `${chapter}:${pad(count)}`;
    for (const page of frame) {
      page.label = label;
      for (const line of page.lines) line.text = line.text.replace(`Slide ${old},`, `Slide ${label},`);
    }
  }

  const pages = frames.flat();
  const unbind = (items) => items.map((item) => ({
    ...item, page: item.page === undefined ? undefined : pages.indexOf(item.page),
    children: item.children ? unbind(item.children) : undefined,
  }));
  return { ...doc, pages, outline: unbind(outline) };
}

/**
 * A talk as a presentation program exports it, the normal case of the web page: one bookmark
 * per page on one level, every second one a placeholder, no page labels, and a title that says
 * nothing and that every part shares.
 */
export function talk(part, titles) {
  const pages = [];
  const outline = titles.map((title, i) => {
    pages.push({ bg: TINTS[part % TINTS.length], lines: [{ text: title, size: 20 }, { text: `talk_part${part}, page ${i + 1}`, size: 12 }] });
    return { title: i % 2 === 1 ? `Slide number ${i + 1}` : title, page: i };
  });
  return { size: SLIDE, pages, outline, labels: false, title: 'Presentation' };
}

/** A talk with more bookmarks than pages, in two levels: a parent points where its first child does. */
export function talkNotes() {
  const pages = Array.from({ length: 10 }, (_, i) => ({
    bg: TINTS[3], lines: [{ text: TOPICS[i], size: 20 }, { text: `talk_notes, page ${i + 1}`, size: 12 }],
  }));
  let next = 0;
  const outline = [3, 2, 3, 2].map((size, part) => {
    const children = Array.from({ length: size }, () => ({ title: TOPICS[next], page: next++ }));
    return { title: `Part ${part + 1} of the notes`, page: children[0].page, children };
  });
  return { size: SLIDE, pages, outline, labels: false, title: 'Talk notes' };
}

/**
 * One page that needs what PDF.js loads besides its worker: the JPEG 2000 and the JBIG2 decoder
 * and the data of a standard font that no system has (ZapfDingbats). Not the colour engine for
 * ICC profiles: PDF.js uses it only where it is given CMaps, which sectile does not ship. Written by hand: `writePdf` knows no images.
 * The pictures are 64 by 64: a red to blue gradient (opj_compress) and a black square (jbig2 -p).
 */
export function decoders() {
  const jpx = Buffer.from('AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAAQAAAAEAAAw8HAAAAAAAPY29scgEAAAAAABAAAAGkanAyY/9P/1EALwAAAAAAQAAAAEAAAAAAAAAAAAAAAEAAAABAAAAAAAAAAAAAAw8BAQ8BAQ8BAf9SAAwAAAABAQUEBAAB/1wAE0CAiIiQiIiQiIiQiIiQiIiQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAABHQAB/5PP/DAUCJDemEff+JAwCz2LMOaf/3jASAPj4llwYNr/B4Cj/wYDAAs9izDmn6P/BgMADBfJmHNPgKH/QYKAA3/dUZ5Sd7b4v6H/QYJAAM/VUZ5Sd7cHgKD/YAIgPaY0WxDcWISz7mS2D318H1eg/2ACYD5ioq2IbixCWfcyWwe+vg99xFeAoH+CAJ2sKUEAwxgGDIUY6bkHZVYMTYBxAUOOWN3q5OsNxf9/oH+CEJ2WqQEAwxgGDIUY6bkHZVYMTYBxAUXH/M24BGnZfN+fkYCgP5Hw4Y1ip3/YXa9AAAABhHWAaQl612QFCNMkEg9N+AFyI6A/kZDhjAqjf9hdr0AAAAGEdYBpCX31S7e+MU48/9k=', 'base64');
  const jbig2 = Buffer.from('AAAAADAAAQAAABMAAABAAAAAQAAAAAAAAAAAAQAAAAAAASYAAQAAADAAAABAAAAAQAAAAAAAAAAAAAAD//3/Av7+/qojeuduL1nHptI//3//f/9veMJg/6w=', 'base64');
  const stream = (dictionary, data) => Buffer.concat([
    Buffer.from(`<< ${dictionary} /Length ${data.length} >>\nstream\n`), Buffer.from(data), Buffer.from('\nendstream'),
  ]);
  const image = (filter, extra) => `/Type /XObject /Subtype /Image /Width 64 /Height 64 /Filter /${filter}${extra}`;
  const content = 'q 110 0 0 110 30 110 cm /Jpx Do Q q 110 0 0 110 170 110 cm /Jbig Do Q ' +
    'BT /Dingbats 40 Tf 30 45 Td (abcde) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${SLIDE.join(' ')}] /Contents 4 0 R /Resources << ` +
      '/XObject << /Jpx 5 0 R /Jbig 6 0 R >> /Font << /Dingbats 7 0 R >> >> >>',
    stream('', content),
    stream(image('JPXDecode', ''), jpx),
    stream(image('JBIG2Decode', ' /ColorSpace /DeviceGray /BitsPerComponent 1'), jbig2),
    '<< /Type /Font /Subtype /Type1 /BaseFont /ZapfDingbats >>',
  ];
  const chunks = [Buffer.from('%PDF-1.7\n')];
  const offsets = [];
  let length = chunks[0].length;
  objects.forEach((body, i) => {
    const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), Buffer.from(body), Buffer.from('\nendobj\n')]);
    offsets.push(length);
    chunks.push(chunk);
    length += chunk.length;
  });
  const table = offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  chunks.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}` +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`));
  return Buffer.concat(chunks);
}

const write = (name, doc) => {
  const bytes = writePdf(doc);
  writeFileSync(join(out, name), bytes);
  console.log(`${name}: ${doc.pages.length} pages, ${bytes.length} bytes`);
};

const CHAPTERS = ['Organization', 'Introduction', 'Tidal Modelling', 'Cartography'];
const fixtureDeck = deck({ chapters: CHAPTERS, sections: 3, frames: 4, title: 'Fixture Deck' });
write('deck.pdf', fixtureDeck);
write('deck-v2.pdf', revise(fixtureDeck));
// A build caught half-way: the first half of the deck's bytes.
const whole = readFileSync(join(out, 'deck-v2.pdf'));
writeFileSync(join(out, 'cut.pdf'), whole.subarray(0, whole.length >> 1));
console.log(`cut.pdf: ${whole.length >> 1} bytes of deck-v2.pdf`);
// The same slides from another build: only producer, creation date and document id differ.
write('deck-meta.pdf', {
  ...fixtureDeck,
  meta: { producer: 'sectile fixtures, built again', created: 'D:20261119120000Z', id: '5ec711e0000000000000000000000002' },
});
write('handout.pdf', deck({ chapters: CHAPTERS.slice(0, 2), sections: 2, frames: 4, title: 'Fixture Handout' }));
// Chapters and sections, no groups.
write('sections.pdf', deck({ chapters: CHAPTERS.slice(0, 2), sections: 2, frames: 4, title: 'Fixture Sections', groups: false }));
write('groups.pdf', groups());
write('contents.pdf', contents());
write('parts.pdf', parts());
write('sheet.pdf', sheet());
write('plain.pdf', plain());
write('small.pdf', small());
write('links.pdf', links());
write('talk_part1.pdf', talk(1, TOPICS.slice(0, 12)));
write('talk_part2.pdf', talk(2, TOPICS.slice(7, 16)));
write('talk_notes.pdf', talkNotes());
writeFileSync(join(out, 'decoders.pdf'), decoders());
writeFileSync(join(out, 'cjk.pdf'), cjk());
write('pptx.pdf', pptx());
write('marp.pdf', marp());
write('marp-flat.pdf', marpFlat());
write('article.pdf', article());
write('article-v2.pdf', article({ revised: true }));
write('flat-deck.pdf', flatDeck());
write('bare-deck.pdf', bareDeck());
write('flat-deck-moved.pdf', movedDeck());
write('wrapped-deck.pdf', wrappedDeck());
write('untitled-deck.pdf', untitledDeck());
write('repeats-deck.pdf', repeatsDeck());
write('thesis.pdf', thesis());
write('exam.pdf', exam());
write('headed-deck.pdf', headedDeck());
write('headed-deck-v2.pdf', headedDeckSecond());
write('headed-deck-other.pdf', headedDeckOther());
write('titlebar-deck.pdf', titlebarDeck());
for (const { name, doc } of [...lectureFiles, ...sameTitleFiles]) write(name, doc);

// Frame tags: the record /SectileTags in the Info dictionary, as a build writes it (ASCII JSON,
// every other character as \uXXXX). Frames of the fixture deck: c:01 is a chapter's title,
// c:02 to c:13 its frames; c:03, c:07 and c:11 have three steps, c:05, c:09 and c:13 two.
// "Tide Exam Grading" are 1:13 (tagged) and 2:07 (untagged); no slide says "homework".
const ascii = (json) => json.replace(/[^\x20-\x7e]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
const tagRecord = (record) => ascii(JSON.stringify(record));
const TAGS = {
  task: { label: 'Task', axis: 'task', description: 'A task for the students', badge: false, internal: false },
  exam: { label: 'Exam', axis: 'task', description: 'A task from a past exam', badge: false, internal: false },
  homework: { label: 'Homework', axis: 'task', description: 'Übung for at home', badge: false, internal: false },
  example: { label: 'Example', axis: 'role', description: 'A worked example', badge: false, internal: false },
  grapnel: { label: 'Grapnel', axis: 'tool', description: 'A walkthrough in Grapnel', badge: false, internal: false },
};
const TAGGED = {
  '0:06': ['example'],
  '1:03': ['task', 'exam'],
  '1:05': ['task', 'homework'],
  '1:13': ['task', 'exam', 'example'],
  '2:04': ['task', 'exam'],
  '2:06': ['example', 'grapnel'],
  '2:09': ['task', 'homework'],
  '3:02': ['grapnel'],
  '3:03': ['grapnel'],
};
const tagged = (doc, record) => ({ ...doc, meta: { ...doc.meta, custom: { SectileTags: record } } });
const tagsJson = tagRecord({ version: 1, tags: TAGS, pages: TAGGED });
write('tags.pdf', tagged(fixtureDeck, tagsJson));
// Another deck that shares the tag exam, and has one of its own.
write('tags-other.pdf', tagged(deck({ chapters: CHAPTERS.slice(0, 2), sections: 2, frames: 4, title: 'Fixture Handout' }),
  tagRecord({
    version: 1,
    tags: { exam: TAGS.exam, lab: { label: 'Lab', axis: 'task', description: 'Done in the lab' } },
    pages: { '1:03': ['exam'], '1:04': ['lab'] },
  })));
// Records sectile ignores: cut off, and of a version it does not know.
write('tags-broken.pdf', tagged(fixtureDeck, tagsJson.slice(0, tagsJson.indexOf('"tags":') + 8)));
write('tags-v2.pdf', tagged(fixtureDeck, tagRecord({ version: 2, tags: TAGS, pages: TAGGED })));
// A valid record with odd entries: a page that is no list, a tag nobody declared, a label
// without a frame, a declared tag no page uses.
write('tags-odd.pdf', tagged(fixtureDeck, tagRecord({
  version: 1,
  tags: { exam: TAGS.exam, homework: TAGS.homework, unused: { label: 'Unused', axis: 'task' } },
  pages: { '1:03': ['exam'], '1:05': 'exam', '2:06': ['draft'], '9:99': ['exam'] },
})));

// A course as a build folder holds it: presentation and handout begin with the same title
// page; the lab is a course of its own whose name continues the course's.
const course = { keywords: 'CRS', subject: 'B.Sc. Fixtures' };
const lab = { keywords: 'CRS-Lab', subject: 'B.Sc. Fixtures' };
const COURSE = [...CHAPTERS, 'Harbour Pilotage'];
write('crs-presentation.pdf', deck({ chapters: COURSE, sections: 3, frames: 4, title: 'Fixture Course', meta: course }));
write('crs-handout.pdf', deck({ chapters: COURSE, sections: 3, frames: 4, title: 'Fixture Course', overlays: false, meta: course }));
write('crs-sheets.pdf', sheet({ title: 'Fixture Course', meta: course }));
write('crs-glossary-terms.pdf', { ...plain(), title: 'Fixture Course Glossary', meta: course });
write('crs-lab-sheets.pdf', sheet({ title: 'Fixture Course Lab', meta: lab }));
write('crs-lab-solutions.pdf', { ...small(), title: 'Fixture Course Lab', meta: lab });

if (process.argv.includes('--big')) {
  const many = Array.from({ length: 12 }, (_, i) => `Chapter ${i}`);
  write('big.pdf', deck({ chapters: many, sections: 6, frames: 8, title: 'Big Fixture Deck' }));
}

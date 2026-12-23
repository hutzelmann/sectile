// A generated course deck as a slide program exports it, for the tests of sections that come
// from outside the PDF. All of its content is invented.
import { readFileSync } from 'node:fs';

const FITTING = new URL('./static/flat-deck.sections.txt', import.meta.url);

const SLIDE = [453.543, 255.118];
const BACKGROUND = [0.96, 0.97, 1];

/** Chapters with their sections; a section without a name has no header line of its own. */
const CHAPTERS = [
  ['Networks', [
    ['Layers', ['The layer model', 'Frames and packets', 'Addresses']],
    ['Rigging', ['Static routes', 'Distance vectors', 'Link states', 'A rigging example']],
  ]],
  ['Storage', [
    ['Disks', ['Blocks and sectors', 'Wear and failure']],
    ['File systems', ['Inodes', 'Journals', 'Snapshots', 'A recovery example']],
  ]],
  ['Passages', [[null, ['Stevedoring', 'Signals', 'Pipes']]]],
  ['Backups', [[null, ['Full and incremental', 'Rotation', 'Restore drills', 'Offsite copies']]]],
];

/** The pages in order, each with its lines of text and the title its bookmark has. */
function slides() {
  const list = [];
  const add = (lines, bookmark = lines[0]) => list.push({ lines, bookmark });
  add(['Offshore Sailings in Practice', 'A generated course deck']);
  add(['Agenda', ...CHAPTERS.map(([chapter], i) => `${i + 1}  ${chapter}`)]);
  let n = 0;
  const content = (slide, header) => {
    n++;
    const lower = slide.toLowerCase();
    add([slide, header, `Point one about ${lower}`, `Point two about ${lower}`], n % 7 === 0 ? 'Title goes here' : slide);
  };
  for (const [chapter, sections] of CHAPTERS) {
    // A divider: only the chapter's name, and a placeholder as its bookmark.
    add([chapter], `Slide ${list.length + 1}`);
    for (const [section, titles] of sections) {
      for (const slide of titles) content(slide, section ? `${chapter} > ${section}` : chapter);
    }
    add([`Exercise: ${chapter}`, chapter, 'Work in pairs for ten minutes.']);
    add([`Summary of ${chapter}`, chapter, 'What to remember.']);
  }
  add(['Questions']);
  add(['Sources', 'All content of this deck is generated.']);
  return list;
}

function document(outline) {
  const pages = slides().map(({ lines }) => ({
    bg: BACKGROUND, lines: lines.map((text, i) => ({ text, size: i === 0 ? 20 : 11 })),
  }));
  return { size: SLIDE, pages, ...(outline ? { outline } : {}), labels: false, title: 'Generated Deck' };
}

/** One bookmark per page on one level, some of them placeholders, no page labels. */
export function flatDeck() {
  return document(slides().map(({ bookmark }, page) => ({ title: bookmark, page })));
}

/** Slides of the deck that show a figure, a small line that names its source, and no heading. */
const FIGURES = ['Frames and packets', 'Journals', 'Rotation'];

/**
 * The deck without bookmarks where not every slide has a heading: three show a figure alone,
 * and one continues the slide before it under the same heading.
 */
export function untitledDeck() {
  const doc = bareDeck();
  slides().forEach(({ lines: [title] }, i) => {
    const page = doc.pages[i];
    if (FIGURES.includes(title)) {
      page.lines = [{ text: 'Source: generated data', size: 8, y: 40 }];
      page.rects = [{ rect: [120, 60, 210, 140], color: [0.25, 0.4, 0.6] }];
    } else if (title === 'A rigging example') {
      page.lines[0] = { ...page.lines[0], text: 'Link states' };
    }
  });
  return doc;
}

/** The same pages without any bookmark. */
export function bareDeck() {
  return document(null);
}

/** The flat deck after a change: page 10 has moved behind page 20. */
export function movedDeck() {
  const doc = flatDeck();
  const [page] = doc.pages.splice(9, 1);
  doc.pages.splice(19, 0, page);
  return doc;
}

/** The fitting sections as bookmarks, all below one that names the course: a level too many. */
export function wrappedDeck() {
  const root = { title: 'Offshore Sailings in Practice', page: 0, children: [] };
  const open = [{ indent: -1, item: root }];
  for (const [, space, page, title] of readFileSync(FITTING, 'utf8').matchAll(/^([ ]*)(\d+) (.*)$/gm)) {
    while (open.at(-1).indent >= space.length) open.pop();
    const item = { title, page: Number(page) - 1, children: [] };
    open.at(-1).item.children.push(item);
    open.push({ indent: space.length, item });
  }
  return document([root]);
}

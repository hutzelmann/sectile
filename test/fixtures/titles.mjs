// Generated decks without bookmarks whose slides carry heading lines, for the tests of titles
// read from the slides. All of their content is invented.

const SIZE = [960, 540];
const TOTAL = 14;

const line = (text, size, y, x = 40) => ({ text, size, y, x });
const header = line('Offshore Sailings in Practice', 10, 520);
const footer = (page) => line(`Page ${page} of ${TOTAL}`, 10, 16);
const body = (topic) => [line(`Point one about ${topic.toLowerCase()}`, 14, 400), line(`Point two about ${topic.toLowerCase()}`, 14, 370)];

/** A slide with its heading in the place this deck has its headings. */
const headed = (title, more = []) => [line(title, 28, 470), ...body(title), ...more];

/** The lines of pages 1 to 14 without header and footer; null for the page without any text. */
const HEADED = [
  [line('Networks and Storage', 40, 300), line('A generated course deck', 18, 260)],
  headed('The layer model'),
  [line('Frames, packets and', 28, 470), line('addresses', 28, 438), ...body('frames')],
  headed('Addresses'),
  ...Array.from({ length: 5 }, () => headed('A rigging example')),
  // Two large marks of a figure.
  headed('Journals', [line('X', 36, 200, 300), line('X', 36, 200, 420)]),
  // Stacked lines: which of them names the slide is not clear.
  [line('2 Storage', 28, 470), line('2.1 Disks', 28, 448), line('2.1.3 Wear', 28, 426),
    line('Point one about wear', 14, 370), line('Point two about wear', 14, 340)],
  // Body text only.
  Array.from({ length: 6 }, (_, i) => line(`Body text number ${i + 1} of this page`, 14, 400 - 30 * i)),
  null,
  headed('Questions'),
];

export const headedTitles = [
  'Networks and Storage', 'The layer model', 'Frames, packets and addresses', 'Addresses',
  ...Array(5).fill('A rigging example'), 'Journals', null, null, null, 'Questions',
];

const headedPages = () => HEADED.map((lines, i) => (lines
  ? { lines: [header, footer(i + 1), ...lines] }
  : { rects: [{ rect: [200, 100, 560, 340], color: [0.25, 0.4, 0.6] }] }));

export function headedDeck() {
  const pages = headedPages();
  return { size: SIZE, pages, labels: false, title: 'Generated Headed Deck' };
}

/** A second version of it: page 6 is gone and a line of page 4 says something else. */
export function headedDeckSecond() {
  const pages = headedPages();
  pages[3] = { lines: pages[3].lines.map((l) => (l.text === 'Point one about addresses' ? { ...l, text: 'Addresses are numbers, and names stand for them' } : l)) };
  pages.splice(5, 1);
  return { size: SIZE, pages, labels: false, title: 'Generated Headed Deck' };
}

/** The same slides of another course: its header is another one. */
export function headedDeckOther() {
  const pages = headedPages().map((page) => (page.lines
    ? { lines: page.lines.map((l) => (l === header ? { ...l, text: 'Networks for Beginners' } : l)) }
    : page));
  return { size: SIZE, pages, labels: false, title: 'Another Headed Deck' };
}

export const titlebarTitles = ['Stevedoring', 'Signals', 'Pipes', 'Locks', 'Queues', 'Timers'];

/** A deck with a small title bar: each heading hardly larger than the text below it. */
export function titlebarDeck() {
  const pages = titlebarTitles.map((title) => ({
    lines: [line(title, 16, 500), line(`Point one about ${title.toLowerCase()}`, 12, 400), line(`Point two about ${title.toLowerCase()}`, 12, 370)],
  }));
  return { size: SIZE, pages, labels: false, title: 'Generated Title Bar Deck' };
}

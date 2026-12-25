// A generated lecture of one PDF per chapter, with other PDFs a folder of it may hold. All of
// their content is invented.

const SLIDE = [453.543, 255.118];
const NARROW = [340, 255];
const A4 = [595.276, 841.89];
const TINTS = [[0.93, 0.96, 1], [0.95, 1, 0.94], [1, 0.96, 0.9], [0.97, 0.94, 1]];

const CHAPTERS = [
  ['Networks', [
    ['Layers', ['The layer model', 'Frames and packets', 'Addresses', 'Piers']],
    ['Rigging', ['Static routes', 'Distance vectors', 'Link states', 'A rigging example', 'Metrics']],
    ['Names', ['Name servers', 'Zones', 'Caching']],
  ]],
  ['Storage', [
    ['Disks', ['Blocks and sectors', 'Wear and failure', 'Awnings']],
    ['File systems', ['Inodes', 'Journals', 'Snapshots', 'A recovery example']],
    ['Object stores', ['Buckets', 'Replication']],
  ]],
  ['Passages', [
    ['Stevedoring', ['Queues', 'Priorities', 'Time slices', 'A starvation example']],
    ['Communication', ['Signals', 'Pipes', 'Shared moorings']],
  ]],
  ['Backups', [
    ['Strategies', ['Full and incremental', 'Rotation', 'Offsite copies']],
    ['Restoring', ['Restore drills', 'Recovery time', 'Checklists']],
  ]],
];

/** The pages of one chapter: title, agenda, the sections' slides, exercise and summary. */
function chapter([name, sections], number) {
  const pages = [];
  const outline = [];
  const add = (title, more) => {
    const lines = [{ text: title, size: 20 }, ...more.map((text) => ({ text, size: 11 }))];
    return pages.push({ bg: TINTS[number], lines }) - 1;
  };
  const slide = (title) => ({ title, page: add(title, [`Point one about ${title.toLowerCase()}`, `Point two about ${title.toLowerCase()}`]) });
  const single = (title) => outline.push(slide(title));
  single(name);
  single('Agenda');
  for (const [section, titles] of sections) {
    const children = titles.map(slide);
    outline.push({ title: section, page: children[0].page, children });
  }
  single(`Exercise: ${name}`);
  single(`Summary of ${name}`);
  return { size: SLIDE, pages, outline, labels: false, title: name };
}

const numbered = (size, count, what) => Array.from({ length: count }, (_, i) => ({
  lines: [{ text: `${what}, page ${i + 1}`, size: 20 }],
}));

const other = (name, size, count, what, outline) => ({
  name, pages: count, doc: { size, pages: numbered(size, count, what), outline, labels: false, title: what },
});

/** Every file with its page count; the first four are the chapters of the lecture, in order. */
export const lectureFiles = [
  ...CHAPTERS.map((entry, i) => {
    const doc = chapter(entry, i);
    return { name: `Offshore-Sailings-${i + 1}-${entry[0]}.pdf`, pages: doc.pages.length, doc };
  }),
  // The same lecture, in another page format.
  other('Offshore-Sailings-5-Wide.pdf', NARROW, 4, 'A narrower chapter'),
  other('Single-Top.pdf', SLIDE, 5, 'One heading', [{
    title: 'Everything', page: 0, children: [{ title: 'The first half', page: 1 }, { title: 'The second half', page: 3 }],
  }]),
  other('Exam-2025-Winter.pdf', A4, 6, 'A winter exam'),
  other('Exam-2026-Summer.pdf', A4, 6, 'A summer exam'),
];

/** Chapters that all carry the title their program gave them; the last pair has its own first pages. */
export const sameTitleFiles = [
  // The first pages are alike; a later one differs, or the two would be one and the same file.
  ...[1, 2].map((n) => {
    const file = other(`Course_Chapter${n}.pdf`, SLIDE, 3, 'PowerPoint Presentation');
    file.doc.pages[1] = { lines: [{ text: `Agenda of part ${n}`, size: 20 }] };
    return file;
  }),
  ...['Slipways', 'Volumes'].map((first, i) => {
    const file = other(`Module_${i + 1}.pdf`, SLIDE, 3, 'PowerPoint Presentation');
    file.doc.pages[0] = { lines: [{ text: first, size: 28 }] };
    return file;
  }),
  // The first pages name what both belong to, in their largest line; the file names do not.
  ...['Tides', 'Berths'].map((topic, i) => {
    const file = other(`hl-week${i + 1}.pdf`, SLIDE, 3, 'PowerPoint Presentation');
    file.doc.pages[0] = { lines: [{ text: 'Harbour Logistics', size: 28 }, { text: `Week ${i + 1}: ${topic}`, size: 14 }] };
    return file;
  }),
];

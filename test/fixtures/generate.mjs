// Generates the fixture PDFs used by the unit and smoke tests.
// Usage: node test/fixtures/generate.mjs [--big]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writePdf } from './pdfwriter.mjs';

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
 * overlay steps, one section with subsections.
 */
export function deck({ chapters, sections, frames, title }) {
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
      const withSubsections = c === 1 && s === sections;
      let target = section;

      for (let f = 1; f <= frames; f++) {
        if (withSubsections && f % 2 === 1) {
          target = { title: `Topic ${(f + 1) / 2}`, children: [] };
          section.children.push(target);
        }
        const frameTitle = `${TOPICS[(c * 5 + s * 3 + f) % TOPICS.length]} ${c}.${s}.${f}`;
        const steps = f === 2 ? 3 : f === 4 ? 2 : 1;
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
  return { size: SLIDE, pages, outline, title };
}

/** An exercise sheet: parts with tasks, several tasks per page. */
export function sheet() {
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
  return { size: A4, pages, outline, title: 'Exercise Sheets' };
}

/** Five pages, no outline, no page labels, no title. */
export function plain() {
  const pages = [];
  for (let p = 1; p <= 5; p++) pages.push({ lines: [{ text: `Plain page ${p}`, size: 24 }] });
  return { size: A4, pages, labels: false };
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

const write = (name, doc) => {
  const bytes = writePdf(doc);
  writeFileSync(join(out, name), bytes);
  console.log(`${name}: ${doc.pages.length} pages, ${bytes.length} bytes`);
};

const CHAPTERS = ['Organization', 'Introduction', 'Tidal Modelling', 'Cartography'];
write('deck.pdf', deck({ chapters: CHAPTERS, sections: 3, frames: 4, title: 'Fixture Deck' }));
write('handout.pdf', deck({ chapters: CHAPTERS.slice(0, 2), sections: 2, frames: 4, title: 'Fixture Handout' }));
write('sheet.pdf', sheet());
write('plain.pdf', plain());
write('small.pdf', small());

if (process.argv.includes('--big')) {
  const many = Array.from({ length: 12 }, (_, i) => `Chapter ${i}`);
  write('big.pdf', deck({ chapters: many, sections: 6, frames: 8, title: 'Big Fixture Deck' }));
}

/**
 * The prompt that asks an AI assistant for the sections of a PDF, as the text of a sections
 * file. The reader carries it there; sectile contacts no service. One function per block of
 * the prompt.
 */
import { calledBy } from './titles.js';
import type { PdfFacts } from './features.js';
import type { DocumentModel } from './model.js';

/** What a prompt for an assistant that gets no PDF holds of every slide: its title, or its first words. */
export type Carried = 'titles' | 'text';

export interface PromptPdf {
  name: string;
  /** Of a PDF that was not opened only the page count is known. */
  facts: Pick<PdfFacts, 'pages'> & Partial<PdfFacts>;
  /** For `has: 'text'`: one line per slide, from {@link carryLines}. */
  lines?: readonly string[];
}

export interface PromptOptions {
  /** `pdfs`: the assistant reads the PDFs. `text`: it gets lines from sectile. */
  has: 'pdfs' | 'text';
  /** What the lines hold; `titles` when not said. */
  carried?: Carried;
}

/** What every block is made from. */
interface Asked {
  pdfs: readonly PromptPdf[];
  steps: boolean;
  labels: boolean;
  bookmarks: boolean;
  /** The PDFs of one lecture. */
  several: boolean;
  /** What the lines of the slides hold, for an assistant that gets no PDF; null when it gets the PDFs. */
  lines: Carried | null;
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function bookmarksOf({ bookmarks, levels = 1, slides }: PromptPdf['facts']): string {
  if (bookmarks === undefined) return '';
  if (bookmarks === 0) return '; no bookmarks';
  if (levels > 1) return `; ${count(bookmarks, 'bookmark')} on ${levels} levels`;
  return `; ${count(bookmarks, 'bookmark')} on one level${bookmarks === slides ? ', one per slide' : ''}`;
}

const LABELS = {
  none: '',
  plain: '; page labels',
  steps: '; page labels, where pages with the same label are steps of one slide',
};

/** The line about one PDF. */
function holds({ name, facts }: PromptPdf): string {
  const { pages, slides = pages, labels = 'none' } = facts;
  const unit = slides === pages ? count(pages, 'page') : `${count(pages, 'page')} that form ${count(slides, 'slide')}`;
  return `${name}: ${unit}${bookmarksOf(facts)}${LABELS[labels]}`;
}

function taskFromLines({ pdfs, several, lines }: Asked): string {
  const what = several ? `the ${pdfs.length} PDFs of one lecture` : 'a slide deck';
  const holding = lines === 'titles' ? 'its title where it has one' : 'the first words on it';
  return `Task
This is about ${what}. You do not get the ${several ? 'PDFs' : 'PDF'}. At the end of this text is one line for every slide, with its page number and ${holding}. Group the slides ${several ? 'of each PDF ' : ''}into chapters and sections and answer with a short text in the format below.`;
}

function task(asked: Asked): string {
  if (asked.lines) return taskFromLines(asked);
  const { pdfs, several } = asked;
  const what = several ? `the ${pdfs.length} PDFs of one lecture` : 'a slide deck as a PDF';
  return `Task
I give you ${what}: attached here, or in the folder you work in. Read ${several ? 'them' : 'it'} and group the slides ${several ? 'of each PDF ' : ''}into chapters and sections. Answer with a short text in the format below. That text is the whole result: do not create or change any PDF, and install nothing. If you cannot read the ${several ? 'PDFs' : 'PDF'}, say so and stop.`;
}

const why = () => `Why
I read the slides in sectile, a viewer that shows a PDF as a grid of slides. From your text it takes headings, a table of contents, a colour for each chapter and sections that fold.`;

function pageNumbers({ pdfs, labels, several, lines }: Asked): string {
  const last = pdfs[pdfs.length - 1];
  const how = lines
    ? 'The lines below give the number of every slide; use these numbers and no others.'
    : `Do not take the number printed on a slide${labels ? ' and not the page label' : ''}: the two often differ (a title slide without a number, numbers that start again, slides that build up over several pages). If your tool counts pages from 0, add 1.`;
  return `Page numbers
A page number is the position of a page in its PDF file: the first page is 1, the last page of ${last.name} is ${last.facts.pages}. ${how}${several ? ' Every PDF starts again at 1.' : ''}`;
}

function chapters({ several, lines }: Asked): string {
  const where = lines
    ? 'Find them in the lines below: an agenda, titles that repeat or announce a topic, numbers such as "2.3".'
    : 'Find them on the slides: divider slides, an agenda slide that lists the topics, a header or footer line that names the current topic, numbers such as "2.3".';
  const shown = lines ? 'numbers' : 'a header line, numbers';
  return `1. Chapters, level 1: the main topics of the ${several ? 'PDF' : 'deck'} in page order, usually 3 to 12. ${where} Use the wording of the slides, in their language. Do not translate and do not invent names.
2. Sections, level 2: where the slides of a chapter show sub-topics: ${shown}, divider slides, a title that several slides in a row share or begin with. Where they show none, make sections of your own only in a chapter of more than about 12 slides, and name each by the first slide title in it. A section has at least 2 slides. A third level of headings only where the slides themselves show three levels; never more.`;
}

/** Where the title of a slide comes from, and when it has none. */
function titleSource({ bookmarks, lines }: Asked): string {
  const bare = 'gets its page number alone';
  if (lines === 'titles') return `Its title is the one on its line. A slide whose line holds the number alone, or a placeholder, ${bare}.`;
  if (lines === 'text') return `Its title is the heading of the slide as its line shows it. A slide whose line shows no heading, or leaves you in doubt, ${bare}.`;
  const from = bookmarks
    ? 'Its title is that of the slide\'s bookmark. Where that is empty or a placeholder ("Slide 7", "Title goes here", a file name), take the heading line of the slide'
    : 'Its title is the heading line of the slide';
  return `${from}. A slide without a heading line, or where you are in doubt which line that is, ${bare}.`;
}

function titles(asked: Asked): string {
  return `3. Slides, the lowest entries: every slide gets exactly one entry with nothing below it, under the heading it belongs to; the only slides without one are the dividers of point 4. ${titleSource(asked)} Never make up a title. Slides in a row may have the same title: keep it as it is.${asked.steps ? ' A slide of several pages gets one entry, at its first page.' : ''}`;
}

function headings({ lines }: Asked): string {
  const unclear = lines
    ? 'Where the words do not show which entry is set off, count: the first repeat opens the first entry. Where you cannot tell from its line whether a slide is a divider, give it an entry of its own.'
    : 'Where the text of the page does not show which entry is set off, look at the picture of the page, or count: the first repeat opens the first entry.';
  return `4. A heading has the page where its chapter or section begins: the page of the first entry below it. One exception, the divider: a slide that only opens a topic and has no content of its own (a name, a date, a logo or a footer is no content) gets no entry of its own; the heading stands for it and has its page. A slide that repeats the agenda with one entry set off is such a divider, and that entry is the heading. ${unclear}
5. Slides before the first chapter (title slide, agenda) and after the last one (questions, literature, thanks) have their entries on level 1, outside the chapters.`;
}

const structure = (asked: Asked) => [
  `The structure to make${asked.several ? ', for each PDF on its own' : ''}`, chapters(asked), titles(asked), headings(asked),
].join('\n');

const textDocument = () => `If it is a text document
Full pages of running text (a report, a script, a paper) are no slides. Then list the headings only: chapters and sections, at most three levels, each with the page where it begins, from the printed table of contents where there is one. List no pages of their own, so points 3 to 5 do not apply. Keep the number of entries below half the number of pages; leave out the lowest level if you must.`;

const doNot = () => `Do not
- wrap a whole PDF in one top entry, not even when its first slide reads "Chapter 3" (the topics within it are then the chapters); do not make a chapter per slide;
- make a heading without slides;
- put numbers in front of titles that the slides do not print; if the slides number their headings, keep the numbers on every level ("2", "2.1");
- leave a single slide of a chapter between two of its sections: it belongs to the section before it.`;

function format({ pdfs, several }: Asked): string {
  const headers = pdfs.map(({ name, facts }) => `file: ${name}\npages: ${facts.pages}${several ? '\ntitle: …' : ''}`).join('\n\n');
  const filled = ', except that you fill in "title:" with what this PDF is within the lecture, in the words of its first slide';
  return `The format
Answer with one code block and in it nothing but this:
- first the line "sectile: 1"${several ? ', then a line "title:" with the name of the lecture' : ''};
- for ${several ? 'each PDF' : 'the PDF'} the header lines below, copied exactly${several ? filled : ''}, then its entries;
- an entry is one line: two spaces for every level below the first, the page number, then a space and the title;
- a heading is an entry with entries below it and always has a title; a slide is an entry with nothing below it, and one without a title is the page number alone.

The header lines
${headers}`;
}

const example = () => `An example of the form, with invented content and lines left out
sectile: 1

file: networks.pdf
pages: 36
1 Offshore Sailings in Practice
2 Agenda
3 Networks
  4 Layers
    4 The layer model
    5 Frames and packets
    6
  7 Rigging
    7 Static routes
35 Questions`;

function check({ steps, several, lines }: Asked): string {
  const numbers = lines
    ? 'Every page number is one of those given below, and an entry with nothing below it has the number of the line it is for.'
    : `Take ${several ? 'in each PDF ' : ''}three titles of slides, among them the last, and go to their pages by position: each title stands on its page. If it stands some pages before or after, your numbers are printed numbers; correct all of them.`;
  const every = steps ? 'slide' : 'page';
  return `Check before you answer
1. Every page number lies between 1 and the pages of ${several ? 'its PDF, and within a PDF' : 'the PDF, and'} it never goes down from one line to the next.
2. ${numbers}
3. For slides: every ${every} has exactly one entry with nothing below it, except dividers, and every heading has a title and entries below it. For a text document: fewer entries than half the pages.
4. No heading lies deeper than level 3, and ${several ? 'each PDF has' : 'there are'} at least 2 chapters.
Fix what fails and check again.`;
}

function after({ several, lines }: Asked): string {
  const reading = 'After the code block, say in one or two sentences which headings stand on the slides and which are your own reading.';
  if (lines) return reading;
  return `${reading} If you work in a folder and can write files, also save the content of the block as "sections.txt" beside the ${several ? 'PDFs' : 'PDF'}. Write no other file.`;
}

const slides = ({ pdfs, several }: Asked) =>
  `The slides\n${pdfs.map(({ name, lines = [] }) => [...(several ? [name] : []), ...lines].join('\n')).join('\n\n')}`;

function askedOf(pdfs: readonly PromptPdf[], { has, carried = 'titles' }: PromptOptions): Asked {
  const lines = has === 'text' ? carried : null;
  return {
    pdfs,
    lines,
    several: pdfs.length > 1,
    steps: pdfs.some(({ facts }) => facts.labels === 'steps'),
    labels: pdfs.some(({ facts }) => (facts.labels ?? 'none') !== 'none'),
    bookmarks: pdfs.some(({ facts }) => (facts.bookmarks ?? 0) > 0),
  };
}

/** The prompt for these PDFs. */
export function sectionsPrompt(pdfs: readonly PromptPdf[], options: PromptOptions = { has: 'pdfs' }): string {
  const asked = askedOf(pdfs, options);
  const { several } = asked;
  const blocks = [
    `Group the slides of ${several ? 'a lecture' : 'a deck'} into chapters and sections`,
    task(asked),
    why(),
    `The ${several ? 'PDFs' : 'PDF'}\n${pdfs.map(holds).join('\n')}`,
    pageNumbers(asked),
    structure(asked),
    textDocument(),
    doNot(),
    format(asked),
    example(),
    check(asked),
    after(asked),
    ...(asked.lines ? [slides(asked)] : []),
  ];
  return `${blocks.join('\n\n')}\n`;
}

/** The first words of a slide: at most this many characters. */
const FIRST_WORDS = 160;

function firstWords(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= FIRST_WORDS) return line || '(no text)';
  // Cut at a word boundary; a single longer word is cut where it is.
  const space = line.lastIndexOf(' ', FIRST_WORDS);
  return line.slice(0, space > 0 ? space : FIRST_WORDS);
}

/**
 * The lines the prompt carries: the page of the slide's first step, from 1, and its title or
 * its first words. `texts` holds the text of each slide. With `titles` the line of a slide
 * without a title is its page number alone.
 */
export function carryLines(
  kind: Carried, model: DocumentModel, texts: readonly string[] = [], read: readonly (string | null)[] = [],
): string[] {
  return model.frames.map((frame) => {
    // A slide without a title of its own is named by the one read from it.
    const words = kind === 'text' ? firstWords(texts[frame.index] ?? '') : (calledBy(frame.title, read[frame.index]) ?? '').replace(/\s+/g, ' ').trim();
    return `${frame.pages[0] + 1}${words ? ` ${words}` : ''}`;
  });
}

/** 1840 as "1 840". */
const grouped = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');

/** The sentence about what of the PDF the prompt contains, and how much. */
export function carried(kind: 'none' | Carried, lines: readonly string[] = [], fromSlides = false): string {
  if (kind === 'none') return 'The prompt contains the file name and no text of the slides.';
  // A line of a page number alone holds nothing of the slide.
  const held = lines.filter((line) => line.includes(' '));
  if (kind === 'titles' && fromSlides) {
    return `The prompt contains the titles of ${count(held.length, 'slide')}, read from the slides. Whoever gets the prompt gets that text.`;
  }
  const characters = held.reduce((sum, line) => sum + line.length - line.indexOf(' ') - 1, 0);
  const what = kind === 'titles' ? 'titles' : 'first words';
  return `The prompt contains the ${what} of ${count(held.length, 'slide')} (${grouped(characters)} characters). Whoever gets the prompt gets that text.`;
}

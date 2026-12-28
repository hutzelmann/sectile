/**
 * The prompt that asks an AI assistant for the sections of a PDF, slides or a text document, as
 * the text of a sections file. The reader carries it there; sectile contacts no service. One function per block of
 * the prompt.
 */
import { calledBy } from './titles.js';
import { SHORT_PDF } from './sections.js';
import type { PdfFacts } from './features.js';
import type { DocumentModel } from './model.js';

/** What a prompt for an assistant that gets no PDF holds of every page: its title, or its first words. */
export type Carried = 'titles' | 'text';

export interface PromptPdf {
  name: string;
  /** Of a PDF that was not opened only the page count is known. */
  facts: Pick<PdfFacts, 'pages'> & Partial<PdfFacts>;
  /** For `has: 'text'`: one line per page, from {@link carryLines}. */
  lines?: readonly string[];
  /** The PDF has sections of its own: only its header lines are asked for. */
  sectioned?: boolean;
}

export interface PromptOptions {
  /** `pdfs`: the assistant reads the PDFs. `text`: it gets lines from sectile. */
  has: 'pdfs' | 'text';
  /** What the lines hold; `titles` when not said. */
  carried?: Carried;
  /**
   * Whether several PDFs are known to belong together (`one`, the default) or are a collection
   * of which the assistant says what belongs together (`open`).
   */
  related?: 'one' | 'open';
}

/** What every block is made from. */
interface Asked {
  pdfs: readonly PromptPdf[];
  steps: boolean;
  labels: boolean;
  bookmarks: boolean;
  /** More than one PDF. */
  several: boolean;
  /** Which of them belong together is asked, not known. */
  open: boolean;
  /** What the lines of the pages hold, for an assistant that gets no PDF; null when it gets the PDFs. */
  lines: Carried | null;
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function bookmarksOf({ bookmarks, levels = 1, slides }: PromptPdf['facts']): string {
  if (bookmarks === undefined) return '';
  if (bookmarks === 0) return '; no bookmarks';
  if (levels > 1) return `; ${count(bookmarks, 'bookmark')} on ${levels} levels`;
  return `; ${count(bookmarks, 'bookmark')} on one level${bookmarks === slides ? ', one per page' : ''}`;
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

/** The line about one PDF, and what is asked of it where that is less than of the others. */
const heldBy = (pdf: PromptPdf) => `${holds(pdf)}${pdf.sectioned ? '; it has its sections: give its header lines only, no entries' : ''}`;

/** What a PDF can be; the assistant sees which. */
const KINDS = 'slides or a text document (a thesis, a report, an exam: pages of running text)';

/** The PDFs in a few words: known to belong together, or a collection. */
const whatOf = ({ pdfs, several, open }: Asked) => (!several ? 'a PDF' : open ? `${pdfs.length} PDFs` : `${pdfs.length} PDFs that belong together`);

function taskFromLines(asked: Asked): string {
  const { several, lines } = asked;
  const what = whatOf(asked);
  const holding = lines === 'titles' ? 'its title where it has one' : 'the first words on it';
  return `Task
This is about ${what}. You do not get the ${several ? 'PDFs' : 'PDF'}. At the end of this text is one line for every page, with its page number and ${holding}. A PDF is ${KINDS}. Find the chapters and sections ${several ? 'of each PDF ' : ''}and answer with a short text in the format below.`;
}

function task(asked: Asked): string {
  if (asked.lines) return taskFromLines(asked);
  const { several } = asked;
  const what = whatOf(asked);
  return `Task
I give you ${what}: attached here, or in the folder you work in. ${several ? 'Each' : 'It'} is ${KINDS}. Read ${several ? 'them' : 'it'} and find the chapters and sections${several ? ' of each PDF' : ''}. Answer with a short text in the format below. That text is the whole result: do not create or change any PDF, and install nothing. If you cannot read the ${several ? 'PDFs' : 'PDF'}, say so and stop.`;
}

const why = () => `Why
I read it in sectile, a viewer that shows all pages of a PDF in one grid. Your text gives it headings, a table of contents, a colour for each chapter and sections that fold.`;

function pageNumbers({ pdfs, labels, several, lines }: Asked): string {
  const last = pdfs[pdfs.length - 1];
  const how = lines
    ? 'The lines below give the number of every page; use these numbers and no others.'
    : `Do not take the number printed on a page${labels ? ' and not the page label' : ''}: the two often differ (a title page without a number, front pages numbered i, ii, numbers that start again, slides that build up over several pages). If your tool counts pages from 0, add 1.`;
  return `Page numbers
A page number is the position of a page in its PDF file: the first page is 1, the last page of ${last.name} is ${last.facts.pages}. ${how}${several ? ' Every PDF starts again at 1.' : ''}`;
}

function chapters({ lines }: Asked): string {
  const where = lines
    ? 'Find them in the lines below: an agenda, titles that repeat or announce a topic, numbers such as "2.3".'
    : 'Find them on the slides: divider slides, an agenda slide that lists the topics, a header or footer line that names the current topic, numbers such as "2.3".';
  const shown = lines ? 'numbers' : 'a header line, numbers';
  const whole = 'PDF';
  const printed = lines ? 'the lines show' : 'the PDF prints';
  return `1. Chapters, level 1: the main topics of the ${whole} in page order, usually 3 to 12. ${where} Do not wrap the whole ${whole} in one top entry, not even when its first slide reads "Chapter 3" (the topics within it are then the chapters), and make no chapter per slide.
2. Sections, level 2: the sub-topics of a chapter, where the slides show them: ${shown}, divider slides, a title that several slides in a row share or begin with. Where they show none, make sections of your own only in a chapter of more than about 12 slides. A section has at least 2 slides; a single slide between two sections belongs to the one before it. A third level only where the slides themselves show three; never more.
3. Names of chapters and sections: 2 to 6 words that say what the slides below are about, in the language of the slides; do not translate. Take the name the slides give the topic (agenda, divider, header line); else name what the slides below have in common, in words that stand on them. The title of the first slide is the name only if it covers them all. No whole sentence or question, not the name of the ${whole} or of the heading above, no two alike side by side. Numbers: where ${printed} a number with a topic (on its divider, in the agenda, in a header line), the heading begins with it as printed there, with the word before it: "Chapter 2.1 Soil", "2.1 Soil". The number does not count among the words, and it stays where only some headings or only one level have one. Add no number of your own: a topic printed without one has none.`;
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

/** What to do with slides in a row that have one title. */
function sameTitles({ lines }: Asked): string {
  if (lines === 'titles') return 'Never make up a title. You see the titles alone, so slides in a row may have the same one: keep it as it is.';
  const from = lines ? 'the line of that slide' : 'the slide itself (its text, a caption, the labels of a figure)';
  return `Slides in a row with the same title that show different things keep the title and get, after " | ", two to five words from ${from} that say what this one shows and its neighbours do not: "Kneading | by hand". Nothing is added to a slide with a title of its own, or to the steps of a slide that builds up. Never write what a slide does not show; in doubt keep the title alone.`;
}

function titles(asked: Asked): string {
  return `4. Slides, the lowest entries: every slide gets exactly one entry with nothing below it, under the heading it belongs to; the only slides without one are the dividers of point 5. ${titleSource(asked)} ${sameTitles(asked)}${asked.steps ? ' A slide of several pages gets one entry, at its first page.' : ''}`;
}

function headings({ lines }: Asked): string {
  const unclear = lines
    ? 'Where the words do not show which entry is set off, count: the first repeat opens the first entry. Where you cannot tell from its line whether a slide is a divider, give it an entry of its own.'
    : 'Where the text of the page does not show which entry is set off, look at the picture of the page, or count: the first repeat opens the first entry.';
  return `5. A heading has the page where its chapter or section begins: the page of the first entry below it. One exception, the divider: a slide that only opens a topic and has no content of its own (a name, a date, a logo or a footer is no content) gets no entry of its own; the heading stands for it and has the divider's page, not the next one. A slide that repeats the agenda with one entry set off is such a divider, and that entry is the heading. ${unclear}
6. Slides before the first chapter (a title slide, also one that names a whole course or book, an agenda) and after the last one (questions, literature, thanks) have their entries on level 1, outside the chapters: none of them is a heading.`;
}

const structure = (asked: Asked) => [
  `The structure to make${asked.several ? ', for each PDF on its own' : ''}: for slides`, chapters(asked), titles(asked), headings(asked),
].join('\n');

const textDocument = ({ lines }: Asked) => `The structure to make: for a text document
List the headings only, at most three levels, each with the page where it begins, and no pages of their own: points 4 to 6 do not apply. Take them from the printed table of contents where there is one, else from the headings in the text, in their words and with the numbers printed there ("2.1 Methods"), and number nothing yourself; an abstract, a bibliography and an appendix are chapters too. In an exam the tasks are the chapters ("Task 3: Tides") and their parts (a, b) the sections, named by what they ask.${lines ? '' : ' A table of contents gives printed numbers: go to each heading and take the position of its page.'} In a document of more than 20 pages keep the entries below half the number of pages; leave out the lowest level if you must.`;

/** Whether one of the PDFs is so short that it may have no chapters. */
const isShort = (pdfs: readonly PromptPdf[]) => pdfs.some(({ facts }) => facts.pages < SHORT_PDF);

function format({ pdfs, several, open }: Asked): string {
  // Of one PDF only its sections are asked: the viewer has no use for more.
  const more = several ? `\ntitle: …${open ? '\ngroup: …' : ''}\nkind: …` : '';
  const headers = pdfs.map(({ name, facts }) => `file: ${name}\npages: ${facts.pages}${more}`).join('\n\n');
  const group = open
    ? ' "group:" is the name of what the PDF belongs to (a course, a book, a series), in the same words for all PDFs that belong together; for a PDF that stands alone write "group: -".'
    : '';
  const whole = !several ? '' : open
    ? ', then a line "title:" naming the whole; leave it out unless all PDFs belong together'
    : ', then a line "title:" with the name of the whole, such as the course or the book';
  const filled = `, except that you fill in the lines that end in "…":
- "title:" is the name of this PDF's own part: it tells the PDF from the others and reads like theirs ("Chapter 0: Start" beside "Chapter 1: Soil"). Take the words of its first page, or, where that page names only the whole, of the next page or divider that names this part. No PDF has the title of the whole${open ? ' or of its group' : ''} if it shows a name of its own.${group} "kind:" says what the PDF is in a word or two of your own, such as lecture, exercises, exam, thesis, report. Leave out "title:" or "kind:" where the PDF does not tell; a person, a date or an institution is no title`;
  return `The format
Answer with one code block and in it nothing but this:
- first the line "sectile: 1"${whole};
- for ${several ? 'each PDF' : 'the PDF'} the header lines below, copied exactly${several ? filled : ''}, then its entries;
- an entry is one line: two spaces for every level below the first, the page number, then a space and the title;
- a title that begins with a printed number keeps it behind the page number: "12 2.1 Soil" is page 12 with the title "2.1 Soil";
- a heading always has a title; a slide is an entry with nothing below it, and one without a title is the page number alone${isShort(pdfs) ? `;
- a PDF of fewer than ${SHORT_PDF} pages needs no chapters: where it shows none, give its header lines alone` : ''}.

The header lines
${headers}`;
}

const example = () => `An example of the form, with invented content and lines left out; this PDF prints a number on its chapter dividers and none elsewhere, many print none
sectile: 1

file: garden-year.pdf
pages: 48
1 A Garden through the Year
2 Overview
3 Chapter 1 Soil
  4 Texture and structure
    4 Sand, silt and clay
    5 Reading a soil sample
    6
  7 Compost
    7 Compost heaps | an open heap
    8 Compost heaps | a closed bin
47 Further reading`;

function check({ pdfs, steps, several, open, lines }: Asked): string {
  const numbers = lines
    ? 'Every page number is one of those given below, and an entry with nothing below it has the number of the line it is for.'
    : `Take ${several ? 'in each PDF ' : ''}three entries, among them the last, and go to their pages by position: each title stands on its page. If it stands some pages before or after, your numbers are printed numbers; correct all of them.`;
  const every = steps ? 'slide' : 'page';
  // A short PDF may have none: of one alone nothing is demanded then.
  const short = isShort(pdfs);
  const chapters = several ? (short ? `each PDF of ${SHORT_PDF} pages or more has` : 'each PDF has') : (short ? 'if the PDF shows chapters, there are' : 'there are');
  return `Check before you answer
1. Every page number lies between 1 and the pages of ${several ? 'its PDF, and within a PDF' : 'the PDF, and'} it never goes down from one line to the next.
2. ${numbers}
3. For slides: every ${every} has exactly one entry with nothing below it, except dividers, and every heading has a title and slides below it. For a text document: at least two levels, and in one of more than 20 pages fewer entries than half the pages.
4. No heading lies deeper than level 3, and ${chapters} at least 2 chapters.
5. For slides: no heading repeats the heading above or beside it, or only the title of its first slide${lines === 'titles' ? '' : ', and what you added after " | " stands on its slide'}.
6. Every number that ${lines ? 'the lines show' : 'the PDF prints'} with a chapter or section stands in its heading as printed, behind the page number, also where other headings have none; no heading has a number that is not printed.${several ? `
7. No two PDFs have the same "title:", and none has the title of the whole${open ? ' or of its group' : ''} while a page of it names its own part.` : ''}
Fix what fails and check again.`;
}

function after({ several, lines }: Asked): string {
  const reading = `After the code block, say in one or two sentences which headings stand in the ${several ? 'PDFs' : 'PDF'} and which are your own reading.`;
  if (lines) return reading;
  return `${reading} If you work in a folder and can write files, also save the content of the block as "sections.txt" beside the ${several ? 'PDFs' : 'PDF'}. Write no other file.`;
}

const slides = ({ pdfs, several }: Asked) =>
  `The pages\n${pdfs.map(({ name, lines = [] }) => [...(several ? [name] : []), ...lines].join('\n')).join('\n\n')}`;

function askedOf(pdfs: readonly PromptPdf[], { has, carried = 'titles', related = 'one' }: PromptOptions): Asked {
  const lines = has === 'text' ? carried : null;
  return {
    pdfs,
    lines,
    several: pdfs.length > 1,
    open: pdfs.length > 1 && related === 'open',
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
    `Find the chapters and sections of ${several ? (asked.open ? 'some PDFs' : 'PDFs that belong together') : 'a PDF'}`,
    task(asked),
    why(),
    `The ${several ? 'PDFs' : 'PDF'}\n${pdfs.map(heldBy).join('\n')}`,
    pageNumbers(asked),
    structure(asked),
    textDocument(asked),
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

/** Who writes them and what stays as it is, as every dialog that asks an assistant begins; the steps say the rest. */
export const askIntro = (several = false): string => `An AI assistant writes them. The ${several ? 'PDFs are' : 'PDF is'} not changed.`;

/** What the second step of such a dialog is called. */
export const ASK_STEP = 'Paste it into an AI chat assistant you use';

/** What is sent to the assistant, said with that step: the PDFs where they are attached, else the text in the prompt. `sectioned`: some of them have sections and are asked for their names only. */
export function askSends(attach: boolean, pdfs: number, sectioned = false): string {
  const which = pdfs > 1 ? `the ${pdfs} PDFs` : 'the PDF';
  // Those that have sections are asked about too: the reader would else attach only the others.
  const all = sectioned ? ', also those that have sections: the assistant says what each is called' : '';
  return attach
    ? `Attach ${which} there too${all}. ${pdfs > 1 ? 'They are' : 'It is'} sent to the assistant and may leave your device.`
    : `Do not attach ${which}: the prompt holds what the assistant needs. That text is sent to the assistant and may leave your device.`;
}

/** 1840 as "1 840". */
const grouped = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');

/** The sentence about what of the PDF the prompt contains, and how much. */
export function carried(kind: 'none' | Carried, lines: readonly string[] = [], fromSlides = false): string {
  if (kind === 'none') return 'The prompt contains the file name and no text of the pages.';
  // A line of a page number alone holds nothing of the slide.
  const held = lines.filter((line) => line.includes(' '));
  if (kind === 'titles' && fromSlides) {
    return `The prompt contains the titles of ${count(held.length, 'page')}, read from the pages.`;
  }
  const characters = held.reduce((sum, line) => sum + line.length - line.indexOf(' ') - 1, 0);
  const what = kind === 'titles' ? 'titles' : 'first words';
  return `The prompt contains the ${what} of ${count(held.length, 'page')} (${grouped(characters)} characters).`;
}

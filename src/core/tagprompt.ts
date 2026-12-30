/**
 * The prompt that asks an AI assistant for tags of the pages of a PDF, and the reading of its
 * answer. It is a prompt of its own, apart from the one for sections: the answer holds lines
 * `tag name: pages` in the form of a sections file, and nothing of the headings. The reader
 * carries it to a chat assistant they use, and what they give it is sent there.
 */
import { mergeTags, tagKey, tagName, tagsOfLines, type PageTag } from './pagetags.js';
import type { Carried, PromptPdf } from './prompt.js';
import { blockFor, parseSections, versionProblem } from './sections.js';

/** A PDF to tag: as for sections, and the names of its chapters where it has any. */
export interface TagPromptPdf extends PromptPdf {
  chapters?: readonly string[];
}

export interface TagPromptOptions {
  /** `pdfs`: the assistant reads the PDFs. `text`: it gets lines from sectile. */
  has: 'pdfs' | 'text';
  /** What the lines hold; `text` when not said: titles alone seldom show what kind of page a page is. */
  carried?: Carried;
  /** The tags the reader wants. Empty: the assistant proposes a few. */
  wanted?: readonly string[];
  /** Tags the PDFs have already, by name: a page of that kind gets that name. */
  inUse?: readonly string[];
}

interface Asked {
  pdfs: readonly TagPromptPdf[];
  several: boolean;
  lines: Carried | null;
  wanted: string[];
  inUse: string[];
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const quoted = (names: readonly string[]) => names.map((name) => `"${name}"`).join(', ');

function task({ pdfs, several, lines }: Asked): string {
  const what = several ? `${pdfs.length} PDFs that belong together` : 'a PDF';
  const kinds = 'slides or a text document (lecture notes, a thesis, a report)';
  const aim = 'Mark pages with tags: a tag is a word for what kind of page a page is, such as "example" or "exercise", so that I can find all pages of one kind at once, in every chapter.';
  if (lines) {
    const holding = lines === 'titles' ? 'its title where it has one' : 'the first words on it';
    return `Task
This is about ${what}. You do not get the ${several ? 'PDFs' : 'PDF'}. At the end of this text is one line for every page, with its page number and ${holding}. A PDF is ${kinds}. ${aim} Answer with a short text in the format below.`;
  }
  return `Task
I give you ${what}: attached here, or in the folder you work in. ${several ? 'Each' : 'It'} is ${kinds}. Read ${several ? 'them' : 'it'} page by page. ${aim} Answer with a short text in the format below. That text is the whole result: do not create or change any PDF, and install nothing. If you cannot read the ${several ? 'PDFs' : 'PDF'}, say so and stop.`;
}

const why = () => `Why
I read it in sectile, a viewer that shows all pages of a PDF in one grid under its headings. A tag is a filter there: "#example" shows the pages tagged "example" and hides the others. The headings already say which topic a page belongs to. A tag is worth something only where it says what the headings do not.`;

function held({ name, facts, chapters = [] }: TagPromptPdf): string {
  const { pages, slides = pages } = facts;
  const unit = slides === pages ? count(pages, 'page') : `${count(pages, 'page')} that form ${count(slides, 'slide')}`;
  return `${name}: ${unit}${chapters.length > 0 ? `; its chapters: ${chapters.join('; ')}` : ''}`;
}

function pageNumbers({ pdfs, several, lines }: Asked): string {
  const last = pdfs[pdfs.length - 1];
  const how = lines
    ? 'The lines below give the number of every page; use these numbers and no others.'
    : 'Do not take the number printed on a page: the two often differ (a title page without a number, front pages numbered i, ii, slides that build up over several pages). If your tool counts pages from 0, add 1.';
  return `Page numbers
A page number is the position of a page in its PDF file: the first page is 1, the last page of ${last.name} is ${last.facts.pages}. ${how}${several ? ' Every PDF starts again at 1.' : ''}`;
}

/** Which tags: the reader's, or a few the assistant proposes. */
function which({ wanted, inUse, several }: Asked): string {
  const known = inUse.length > 0 ? ` The ${several ? 'PDFs have' : 'PDF has'} these tags already: ${quoted(inUse)}. A page of such a kind gets that name; pages that carry it already need not be listed again.` : '';
  if (wanted.length > 0) {
    return `Which tags
Use these tags and no others: ${quoted(wanted)}. For each, find every page that is one. Write the names exactly as given. A tag for which you find no page gets no line; say so after the code block.${known}`;
  }
  return `Which tags
Propose the tags yourself: 2 to 6, fewer where the ${several ? 'PDFs do' : 'PDF does'} not show more kinds. First go through the pages and note what kinds of page come back in different chapters; then keep the kinds that pass the rules below. If none does, answer with the header lines alone and say so: no tags is a good answer for a PDF whose pages are all of one kind.${known}`;
}

function rules({ lines, several }: Asked): string {
  const shown = lines ? 'its line shows' : 'the page shows';
  const seen = lines
    ? 'You see only the first words of each page: tag a page only where these words show its kind.'
    : 'Go by what stands on the page: a word such as "Example", "Exercise", "Definition", "Summary", a task put to the reader, a worked case with numbers, a listing of code. A page that says "for example" in passing is no example.';
  return `What makes a tag
1. A kind of page, not a topic. A tag says what a page is or what a reader does with it: example, exercise, definition, theorem, proof, summary, code, table, figure, question, recipe. A topic ("Photosynthesis", "Chapter 2") is what the headings are for: no tag that names a chapter or a section, and none whose pages are the pages of one heading.
2. It cuts across. The pages of a tag lie under at least two chapters${several ? ', or in at least two PDFs' : ''}; in a PDF without chapters, in at least two places apart.
3. It selects. A tag has at least 2 pages and at most half of all pages. A tag on nearly every page finds nothing; leave such a kind out.
4. Only what ${shown}. ${seen} Never tag what a PDF cannot show: how important or how hard a page is, whether it matters for an exam, whether it is good, new or optional.
5. In doubt, no tag. Most pages carry none. A page may carry several. Of a slide that builds up over several pages, list all its pages. In a text document a page carries a tag where something of that kind begins on it.
6. Names: one word, two at most, in the language of the ${several ? 'PDFs' : 'PDF'}, in the singular, as the ${several ? 'PDFs' : 'PDF'} itself would say it ("Beispiel" in a German PDF); no "#", no colon, no comma. ${several ? 'A kind has one name in all PDFs.' : 'A kind has one name.'}`;
}

function format({ pdfs, several }: Asked): string {
  const headers = pdfs.map(({ name, facts }) => `file: ${name}\npages: ${facts.pages}`).join('\n\n');
  return `The format
Answer with one code block and in it nothing but this:
- first the line "sectile: 1";
- for ${several ? 'each PDF' : 'the PDF'} the header lines below, copied exactly, then one line for each tag that has pages in it;
- a tag line is: the word "tag", the name, a colon, the page numbers. Numbers rise and are separated by commas; three or more pages in a row are a range, "9-11";
- no headings, no titles of pages, no other lines.

The header lines
${headers}

An example of the form, with invented content
sectile: 1

file: garden-year.pdf
pages: 48
tag example: 6, 14-16, 31
tag exercise: 12, 25, 40, 41`;
}

function check({ several, lines, wanted }: Asked): string {
  const look = lines
    ? 'For every tag take its first and its last page: the line of that page shows the kind.'
    : 'For every tag take its first page, its last page and one between, and go to them by position: each is of that kind. If the kind stands some pages before or after, your numbers are printed numbers; correct all of them.';
  const proposed = wanted.length > 0 ? '' : `
4. Every tag has at least 2 pages, at most half of the pages${several ? ' of the PDFs together' : ''}, and lies under more than one chapter. No tag is called like a chapter or a section. Remove a tag that fails; do not stretch it.`;
  return `Check before you answer
1. Every page number lies between 1 and the pages of ${several ? 'its PDF' : 'the PDF'}, and within a line the numbers rise.
2. ${look}
3. Go through the pages once more for each tag: a page of that kind that you missed is added.${proposed}
Fix what fails and check again.`;
}

const after = ({ wanted }: Asked) => `After the code block, say for each tag in one sentence by what you recognised its pages: a word printed on them, or your own reading.${wanted.length > 0 ? ' Name the tags I asked for that you did not find.' : ''} Write no file.`;

const pagesBlock = ({ pdfs, several }: Asked) =>
  `The pages\n${pdfs.map(({ name, lines = [] }) => [...(several ? [name] : []), ...lines].join('\n')).join('\n\n')}`;

/** The names as the prompt gives them: cleaned, each once. */
function names(typed: readonly string[] = []): string[] {
  const byKey = new Map<string, string>();
  for (const name of typed.map(tagName)) if (name !== '' && !byKey.has(tagKey(name))) byKey.set(tagKey(name), name);
  return [...byKey.values()];
}

/** What the reader typed as the tags wanted: names separated by commas, semicolons or lines. */
export const wantedTags = (typed: string): string[] => names(typed.split(/[,;\n]+/));

/** The prompt that asks for tags of these PDFs. */
export function tagsPrompt(pdfs: readonly TagPromptPdf[], options: TagPromptOptions = { has: 'pdfs' }): string {
  const asked: Asked = {
    pdfs,
    several: pdfs.length > 1,
    lines: options.has === 'text' ? options.carried ?? 'text' : null,
    wanted: names(options.wanted),
    inUse: names(options.inUse),
  };
  const blocks = [
    `Tag the pages of ${asked.several ? 'PDFs that belong together' : 'a PDF'}`,
    task(asked),
    why(),
    `The ${asked.several ? 'PDFs' : 'PDF'}\n${pdfs.map(held).join('\n')}`,
    pageNumbers(asked),
    which(asked),
    rules(asked),
    format(asked),
    check(asked),
    after(asked),
    ...(asked.lines ? [pagesBlock(asked)] : []),
  ];
  return `${blocks.join('\n\n')}\n`;
}

/** A PDF an assistant was asked to tag, with the names of its headings where they are known. */
export interface TaggedPdf {
  name: string;
  pages: number;
  headings?: readonly string[];
}

/** What an assistant's answer gives the PDFs it was asked about, and what of it does not fit. */
export interface TagAnswer {
  /** The tags of each PDF that got any, pages by position from 0. */
  fits: { name: string; tags: PageTag[] }[];
  /** With a problem nothing of the answer is taken. */
  problems: string[];
  /** What looks wrong in what fits and does not stop it. */
  warnings: string[];
  /** The answer is in the format and gives no tag: the assistant found no kind of page worth one. */
  none: boolean;
}

/** A tag on more than this share of the pages finds little. */
const WIDE_SHARE = 0.5;
/** From this many pages on a share is worth judging. */
const WIDE_FROM = 6;

const NO_TAGS = 'No line of this text is a tag. A line looks like: tag example: 4, 9-11';

/** The tags of all PDFs as one list: a tag of a name is one tag, and a page of another PDF another page. */
const joined = (fits: TagAnswer['fits']): PageTag[] =>
  fits.reduce<PageTag[]>((sum, fit, at) => mergeTags(sum, fit.tags.map((tag) => ({ name: tag.name, pages: tag.pages.map((page) => page + at * 1e6) }))), []);

/** What is said of tags that fit and find little: on most pages, or called like a heading. */
function doubts(fits: TagAnswer['fits'], pdfs: readonly TaggedPdf[]): string[] {
  const total = pdfs.reduce((sum, pdf) => sum + pdf.pages, 0);
  const headings = new Set(pdfs.flatMap((pdf) => pdf.headings ?? []).map(tagKey));
  const all = joined(fits);
  const warnings: string[] = [];
  for (const { name, pages } of all) {
    if (total >= WIDE_FROM && pages.length > total * WIDE_SHARE) warnings.push(`“${name}” is on ${pages.length} of ${total} pages: it will find little.`);
    if (headings.has(tagKey(name))) warnings.push(`“${name}” is also the name of a heading.`);
  }
  return warnings;
}

/** Of several, an answer that names other PDFs: where nothing of it fits, that is what is wrong with it; else it is a warning. */
function otherPdfs(answer: TagAnswer, file: ReturnType<typeof parseSections>, pdfs: readonly TaggedPdf[]): void {
  if (pdfs.length < 2) return;
  const key = (name: string) => name.replace(/\.pdf$/i, '').normalize('NFC').toLowerCase();
  const asked = new Set(pdfs.map(({ name }) => key(name)));
  const others = [...new Set(file.files.flatMap((block) => (block.file !== null && !asked.has(key(block.file)) ? [block.file] : [])))];
  if (others.length === 0) return;
  (answer.fits.length === 0 ? answer.problems : answer.warnings).push(`The answer names ${others.join(', ')}: ${others.length === 1 ? 'that is' : 'these are'} none of the PDFs asked about.`);
}

/**
 * Reads a pasted answer for the PDFs asked about. One PDF may take a block written for another
 * name; of several each takes the block of its own name. A PDF the answer gives no tags is no
 * problem: it has no page of these kinds.
 */
export function readTagAnswer(text: string, pdfs: readonly TaggedPdf[]): TagAnswer {
  const file = parseSections(text);
  const version = versionProblem(file);
  if (version) return { fits: [], problems: [version.message], warnings: [], none: false };
  if (!file.files.some((block) => (block.tags?.length ?? 0) > 0)) {
    // Header lines alone are an answer: no tags. Entries, or no line of the format, are not.
    const none = file.version !== null && file.files.length > 0 && file.files.every((block) => block.lines.length === 0);
    return { fits: [], problems: none ? [] : [NO_TAGS], warnings: [], none };
  }
  const several = pdfs.length > 1;
  const open = (text.match(/^[^\S\n\r\u2028\u2029]*```/gm) ?? []).length % 2 === 1;
  const answer: TagAnswer = { fits: [], problems: [], warnings: open ? ['The answer ends inside its code block: it may be cut off.'] : [], none: false };
  for (const { name, pages } of pdfs) {
    const of = (message: string) => (several ? `${name}: ${message}` : message);
    const chosen = blockFor(file, { name, pages, alone: !several }, several);
    if (!chosen.block) {
      // Of several, a PDF that the answer does not name has no tags; a wrong page count is said.
      if (!several || /pages/.test(chosen.why)) answer.problems.push(of(chosen.why.replace('These sections were', 'These tags were').replace(' The PDF has changed since.', '')));
      continue;
    }
    answer.warnings.push(...chosen.other.map(of));
    const { tags, problems } = tagsOfLines(chosen.block.tags ?? [], pages);
    answer.problems.push(...problems.map(({ message }) => of(message)));
    if (tags.length > 0) answer.fits.push({ name, tags });
  }
  otherPdfs(answer, file, pdfs);
  if (answer.problems.length > 0) return { ...answer, fits: [] };
  return { ...answer, warnings: [...answer.warnings, ...doubts(answer.fits, pdfs)] };
}

/** What a read answer gives, in a few words; null where nothing of it fits. */
export function tagAnswerSummary({ fits, none }: TagAnswer): string | null {
  if (none) return 'The answer gives no tags: the assistant found no kind of page that comes back.';
  if (fits.length === 0) return null;
  const tags = joined(fits);
  const pages = new Set(tags.flatMap((tag) => tag.pages)).size;
  return `${count(tags.length, 'tag')} on ${count(pages, 'page')}${fits.length > 1 ? ` of ${fits.length} PDFs` : ''}: ${tags.map((tag) => `${tag.name} ${tag.pages.length}`).join(', ')}`;
}

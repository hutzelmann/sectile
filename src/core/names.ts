/**
 * Names that repeat: what a title is made of when words were added to the printed one, what
 * the grid shows under a slide that is named like the one before it, and how many names of an
 * outline say nothing new.
 */
import type { DocumentModel, Frame, RawOutlineItem } from './model.js';

/**
 * In the title of a slide, what follows this was added to the printed title, to tell slides
 * with one printed title apart: "Kneading | the window test".
 */
export const ADDED = ' | ';

/** Shown in the place of a title that the slide before it has too. */
export const DITTO = '″';

/** A bar with space after it and, unless it begins the title, before it. */
const BAR = /(?<!\S)\|(?=\s)/g;
const LINE_BREAK = /[\n\r\u2028\u2029]/;

/** Where the bar stands that begins the added words; -1 where none does. */
function barIn(text: string): number {
  // Neither side of the bar holds a line break; the space around the bar may.
  const lines = text.split(LINE_BREAK);
  const least = text.slice(0, text.length - lines[lines.length - 1].length).trimEnd().length - 1;
  const most = lines[0].length + 1;
  for (const { index } of text.matchAll(BAR)) if (index >= least && index <= most) return index;
  return -1;
}

/** The printed title of a slide and the words added to it; without added words all is printed. */
export function nameParts(title: string): { printed: string; added: string } {
  const text = title.trim();
  const at = barIn(text);
  return at < 0 ? { printed: text, added: '' } : { printed: text.slice(0, at).trim(), added: text.slice(at + 1).trim() };
}

const plain = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * What stands directly before a slide in the grid: the title of the slide before it under the
 * same heading, or the name of the heading that begins with it; null where that is nothing.
 * `shown` says which slides the grid holds; a slide it leaves out stands before nothing.
 */
export function nameBefore(
  model: DocumentModel, frame: Frame, titleOf: (frame: Frame) => string | null, shown: (frame: Frame) => boolean = () => true,
): string | null {
  if (frame.heading?.frameIndex === frame.index) return frame.heading.title;
  const before = model.frames[frame.index - 1];
  return before && before.heading === frame.heading && shown(before) ? titleOf(before) : null;
}

/**
 * The title as the narrow caption of a slide shows it: what tells the slide apart comes first.
 * Added words stand before the printed title; a printed title that `before` has too is not
 * said again, and where nothing was added a mark stands for it.
 */
export function captionName(title: string | null, before: string | null): string {
  if (!title) return '';
  const { printed, added } = nameParts(title);
  const again = before !== null && printed !== '' && plain(nameParts(before).printed) === plain(printed);
  if (again || !printed) return added || DITTO;
  return added ? `${added} – ${printed}` : printed;
}

/** Headings from this share on that are named like their first slide are many. */
const MANY_HEADINGS = 1 / 3;
/** Slides from this share on that are named like a neighbour are many. */
const MANY_SLIDES = 1 / 5;
/** Fewer than this are never many. */
const AT_LEAST = 3;

export interface RepeatedNames {
  /** Headings named exactly like the first slide below them, and all headings. */
  headings: number;
  ofHeadings: number;
  /** Slides with the title of the slide before or after them, and all slides with a title. */
  slides: number;
  ofSlides: number;
  /** What the reader is told when these are many, else null. */
  finding: string | null;
}

const firstSlide = (item: RawOutlineItem): RawOutlineItem => (item.children.length > 0 ? firstSlide(item.children[0]) : item);

const are = (n: number, of: number, one: string, many: string) => `${n} of ${of} ${of === 1 ? one : many}`;

/** How many names of an outline repeat: headings their first slide, slides their neighbour. */
export function repeatedNames(items: readonly RawOutlineItem[]): RepeatedNames {
  const slides: string[] = [];
  let headings = 0;
  let ofHeadings = 0;
  const walk = (list: readonly RawOutlineItem[]) => {
    for (const item of list) {
      if (item.children.length === 0) {
        slides.push(plain(item.title));
        continue;
      }
      ofHeadings++;
      if (plain(firstSlide(item).title) === plain(item.title)) headings++;
      walk(item.children);
    }
  };
  walk(items);
  const titled = slides.filter((title) => title !== '');
  const alike = slides.filter((title, i) => title !== '' && (title === slides[i - 1] || title === slides[i + 1])).length;
  const said = [
    ...(headings >= AT_LEAST && headings >= ofHeadings * MANY_HEADINGS
      ? [`${are(headings, ofHeadings, 'heading', 'headings')} ${headings === 1 ? 'is' : 'are'} named exactly like the first page below`] : []),
    ...(alike >= AT_LEAST && alike >= titled.length * MANY_SLIDES
      ? [`${are(alike, titled.length, 'page', 'pages')} ${alike === 1 ? 'has' : 'have'} the same title as the page beside`] : []),
  ];
  const finding = said.length > 0 ? `${said.join(', and ')}. The assistant can name them better.` : null;
  return { headings, ofHeadings, slides: alike, ofSlides: titled.length, finding };
}

/**
 * What to send the assistant after an answer with many repeated names. It works where the
 * assistant can see the slides; from titles alone it can only rename headings.
 */
export const BETTER_NAMES = `Many names in your answer repeat. Please improve them and change nothing else: every page number, level and line stays.
- A heading says what the slides below it are about, in 2 to 6 words of the slides' language. Where it only repeats the title of its first slide and the slides below show more than that, name the topic they share. Headings side by side differ. A number printed with a heading stays in front of it.
- Where slides in a row have the same title and show different things, keep the title and add after " | " two to five words from that slide which say what it shows and its neighbours do not: "Kneading | by hand". Steps of one slide that builds up stay as they are.
- Use only what stands on the slides. Where you cannot see what a slide shows, leave its title as it is.
Answer with the whole text again in the same format.`;

/**
 * What the assistant can do for the names with what it gets, and what leaves the device for
 * it: said where the reader chooses. `pdfs` is the recommended way: it works for pages with one title.
 */
export const NAMES_FROM: Readonly<Record<'pdfs' | 'text' | 'titles', string>> = {
  pdfs: 'The assistant sees every page, so it can name the sections by what is on them and tell pages with the same title apart. For that it gets the whole PDF.',
  text: 'The assistant gets the first words of every page and nothing else. That is often enough to tell pages with the same title apart, not where they differ in a figure.',
  titles: 'The assistant gets the titles and nothing else. It can group the pages, but pages with the same title stay the same: it cannot see what each shows.',
};

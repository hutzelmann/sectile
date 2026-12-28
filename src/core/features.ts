/**
 * What a PDF gives beyond its pages, and what it lacks: sections (bookmarks that form
 * headings), steps (page labels), links between its pages, and tags.
 */
import type { DocumentModel, RawDocument, RawOutlineItem } from './model.js';

export type Need = 'sections' | 'steps' | 'links' | 'tags';

/** What sectile knows of the PDF shown; everything the panel and the prompt say comes from here. */
export interface PdfFacts {
  pages: number;
  slides: number;
  /** All bookmarks, and the deepest level (0 without any). */
  bookmarks: number;
  levels: number;
  /** Bookmarks that resolve to a page and have no children. */
  leaves: number;
  headings: number;
  chapters: number;
  labels: 'none' | 'plain' | 'steps';
  /** Slides with a link to another slide; null while the pages are still being read. */
  linked: number | null;
  tags: number;
}

interface OutlineCount { bookmarks: number; levels: number; leaves: number }

function countBookmarks(items: readonly RawOutlineItem[], pages: number): OutlineCount {
  const count = { bookmarks: 0, levels: 0, leaves: 0 };
  for (const item of items) {
    const below = countBookmarks(item.children, pages);
    const leaf = item.children.length === 0 && item.page !== null && item.page >= 0 && item.page < pages;
    count.bookmarks += 1 + below.bookmarks;
    count.levels = Math.max(count.levels, 1 + below.levels);
    count.leaves += below.leaves + (leaf ? 1 : 0);
  }
  return count;
}

export function pdfFacts(raw: RawDocument, model: DocumentModel, linked: number | null = null): PdfFacts {
  const labelled = raw.labels !== null && raw.labels.length === raw.numPages;
  const steps = model.frames.some((frame) => frame.pages.length > 1);
  return {
    pages: raw.numPages,
    slides: model.frames.length,
    ...countBookmarks(raw.outline, raw.numPages),
    headings: model.headings.length,
    chapters: model.chapters.length,
    labels: !labelled ? 'none' : steps ? 'steps' : 'plain',
    linked,
    tags: model.tags.length,
  };
}

/** The needs the PDF does not meet. `links` is left out while the pages are still being read. */
export function missingNeeds(facts: PdfFacts): Need[] {
  const missing: Record<Need, boolean> = {
    sections: facts.headings === 0,
    steps: facts.labels !== 'steps',
    links: facts.linked === 0,
    tags: facts.tags === 0,
  };
  return (Object.keys(missing) as Need[]).filter((need) => missing[need]);
}

/** What each need makes available, for the panel. Plain words, no markup. */
export const NEEDS: Readonly<Record<Need, { name: string; gives: string; holds: string }>> = {
  sections: {
    name: 'Sections',
    gives: 'a table of contents, a colour for each chapter, sections that fold, numbers per chapter',
    holds: 'Sections are bookmarks in the PDF that have bookmarks below them.',
  },
  steps: {
    name: 'Steps',
    gives: 'a slide that builds up over several pages as one card',
    holds: 'The PDF marks such pages with one page label. The program that wrote the slides sets it.',
  },
  links: {
    name: 'Links between pages',
    gives: 'for a selected page, the pages it links to and the pages that link to it',
    holds: 'These are links inside the PDF from one page to another.',
  },
  tags: {
    name: 'Tags',
    gives: 'filters by kind of page, such as exercises',
    holds: 'A tool writes them into the PDF as a record called SectileTags, or a sections file beside the PDF gives them; sectile’s documentation describes both.',
  },
};

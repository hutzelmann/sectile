/**
 * What a PDF's pages and bookmarks mean: which pages form a slide, what a bookmark without
 * children is, which heading wraps chapters. `model.ts` assembles the model from this answer
 * alone, so a better reading of some kind of PDF is a change here.
 */
import type { LeafBookmarks, ModelSettings, RawDocument, RawOutlineItem } from './model.js';

export interface Structure {
  /**
   * The slides in order. Every page belongs to exactly one slide and a slide's pages are
   * consecutive. `label` is what the PDF prints and may repeat; `name` addresses the slide
   * and no two slides share one.
   */
  slides: { label: string; name: string; pages: number[] }[];
  /** The outline to make headings and titles from. A reader may reshape what the PDF holds. */
  outline: readonly RawOutlineItem[];
  /** What a bookmark without children is. */
  leaves: 'title' | 'heading' | 'part';
  /** Whether a heading wraps chapters; given its title and its children's titles. */
  isPart(title: string, children: readonly string[]): boolean;
}

export type StructureReader = (raw: RawDocument, settings: ModelSettings) => Structure;

/** Leaf bookmarks per frame at or below which `auto` treats leaves as frame titles. */
export const AUTO_TITLE_MAX_RATIO = 1.5;
/** Leaf bookmarks per frame below which `auto` treats leaves as headings of longer sections. */
export const AUTO_TITLE_MIN_RATIO = 0.5;

/** The label the PDF gives each page, or '' where it gives none. */
function givenLabels(raw: RawDocument): string[] {
  const usable = raw.labels !== null && raw.labels.length === raw.numPages;
  return Array.from({ length: raw.numPages }, (_, page) => (usable ? raw.labels![page] ?? '' : ''));
}

type Slide = Omit<Structure['slides'][number], 'name'>;

/**
 * Names each slide by its label; a slide whose label an earlier one has gets the number of its
 * first page added.
 */
function uniqueNames(slides: readonly Slide[]): Structure['slides'] {
  const taken = new Set<string>();
  return slides.map(({ label, pages }) => {
    let name = label;
    // A label may itself read like a name made here.
    while (taken.has(name)) name = `${name} (p. ${pages[0] + 1})`;
    taken.add(name);
    return { label, name, pages };
  });
}

/** Consecutive pages with one label are the steps of one slide. */
function groupByLabel(raw: RawDocument): Slide[] {
  const slides: Slide[] = [];
  givenLabels(raw).forEach((given, page) => {
    const label = given !== '' ? given : String(page + 1);
    const last = slides[slides.length - 1];
    // Pages without a label of their own never merge.
    if (last && given !== '' && last.label === label) last.pages.push(page);
    else slides.push({ label, pages: [page] });
  });
  return slides;
}

function countLeaves(items: readonly RawOutlineItem[]): number {
  let n = 0;
  for (const item of items) n += item.children.length ? countLeaves(item.children) : item.branch ? 0 : 1;
  return n;
}

export function resolveLeafMode(
  raw: RawDocument, frameCount: number, setting: LeafBookmarks,
): 'title' | 'heading' | 'part' {
  if (setting !== 'auto') return setting;
  if (frameCount === 0) return 'heading';
  const ratio = countLeaves(raw.outline) / frameCount;
  if (ratio < AUTO_TITLE_MIN_RATIO) return 'heading';
  // More leaves than frames: several share a page. As headings all but the last of a page
  // would stand over nothing.
  return ratio <= AUTO_TITLE_MAX_RATIO ? 'title' : 'part';
}

/** The leading number of a title ("4.", "12", "4.2"), or null. */
function leadingNumber(title: string): string | null {
  return /^(\d+(?:\.\d+)*\.?)\s+\S/.exec(title.trim())?.[1] ?? null;
}

/**
 * Whether a heading wraps chapters, as a `\part` does: its title has no leading number, and
 * among its sub-headings at least one has a leading number and all those that do have one of
 * a single component ("4." or "12", not "4.2").
 */
export function isPartTitle(title: string, children: readonly string[]): boolean {
  if (leadingNumber(title) !== null) return false;
  const numbers = children.map(leadingNumber).filter((n): n is string => n !== null);
  return numbers.length > 0 && numbers.every((n) => /^\d+\.?$/.test(n));
}

function structureOf(slides: readonly Slide[], raw: RawDocument, settings: ModelSettings): Structure {
  const leaves = resolveLeafMode(raw, slides.length, settings.leafBookmarks ?? 'auto');
  return { slides: uniqueNames(slides), outline: raw.outline, leaves, isPart: isPartTitle };
}

/** Page labels name the slides, equal neighbours are steps, the ratio decides the leaves. */
export const readByLabels: StructureReader = (raw, settings) => structureOf(groupByLabel(raw), raw, settings);

/** Every page is a slide named by its label, or its number without one. No steps. */
export const readByPages: StructureReader = (raw, settings) => structureOf(
  givenLabels(raw).map((given, page) => ({ label: given !== '' ? given : String(page + 1), pages: [page] })),
  raw, settings,
);

/** The readers the `structure` setting can name. */
export const STRUCTURE_READERS: Readonly<Record<'labels' | 'pages', StructureReader>> = {
  labels: readByLabels,
  pages: readByPages,
};

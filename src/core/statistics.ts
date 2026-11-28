/**
 * How big a deck is: rows of headings with what lies below them, and the size of a file.
 * Pure data in, pure data out.
 */
import type { DocumentModel, Frame, Heading } from './model.js';

/** What the rows of the table are, by the level of their headings. */
export type StatisticsKind = 'chapter' | 'section' | 'subsection';

/**
 * Where a row without a heading stands: its slides come before the first row's heading,
 * after the last one's slides, or also between rows.
 */
export type OutsidePlace = 'before' | 'after' | 'outside';

export interface StatisticsCounts {
  /** Headings of level 2 below the row's heading. */
  sections: number;
  /** Headings of level 3 and deeper below the row's heading. */
  subsections: number;
  slides: number;
  pages: number;
}

export interface StatisticsRow extends StatisticsCounts {
  /** The row's heading, or null for slides that belong to none of the rows' headings. */
  heading: Heading | null;
  /** Set when `heading` is null. */
  place: OutsidePlace | null;
}

export interface DeckStatistics {
  kind: StatisticsKind;
  /** In reading order. Empty for a PDF without headings. */
  rows: StatisticsRow[];
  /** All slides and pages of the PDF; sections and subsections of all rows. */
  total: StatisticsCounts & { headings: number };
  /** Which columns hold something. */
  columns: { sections: boolean; subsections: boolean; pages: boolean };
}

const kindOf = (level: number): StatisticsKind => (level <= 1 ? 'chapter' : level === 2 ? 'section' : 'subsection');

const pagesOf = (frames: readonly Frame[]): number => frames.reduce((sum, frame) => sum + frame.pages.length, 0);

function countBelow(heading: Heading): { sections: number; subsections: number; frames: Frame[] } {
  let sections = 0;
  let subsections = 0;
  const frames = [...heading.frames];
  for (const child of heading.children) {
    if (child.level === 2) sections++;
    else if (child.level >= 3) subsections++;
    const below = countBelow(child);
    sections += below.sections;
    subsections += below.subsections;
    frames.push(...below.frames);
  }
  return { sections, subsections, frames };
}

/**
 * The rows are the headings of level 1. While there is just one of them and it has
 * sub-headings, its sub-headings are the rows instead, so the table never has a single row.
 * Slides under none of the rows' headings form a row before the first, and one after the last.
 */
export function deckStatistics(model: DocumentModel): DeckStatistics {
  let rowHeadings: Heading[] = model.roots;
  while (rowHeadings.length === 1 && rowHeadings[0].children.length > 0) rowHeadings = rowHeadings[0].children;
  const kind = kindOf(rowHeadings[0]?.level ?? 1);

  const rows: StatisticsRow[] = [];
  const inRows = new Set<number>();
  for (const heading of rowHeadings) {
    const below = countBelow(heading);
    for (const frame of below.frames) inRows.add(frame.index);
    rows.push({
      heading, place: null, sections: below.sections, subsections: below.subsections,
      slides: below.frames.length, pages: pagesOf(below.frames),
    });
  }

  if (rows.length > 0) {
    const first = Math.min(...[...inRows], Number.POSITIVE_INFINITY);
    const last = Math.max(...[...inRows], Number.NEGATIVE_INFINITY);
    const outside = model.frames.filter((frame) => !inRows.has(frame.index));
    const before = outside.filter((frame) => frame.index < first);
    const rest = outside.filter((frame) => frame.index >= first);
    const outsideRow = (frames: Frame[], place: OutsidePlace): StatisticsRow => ({
      heading: null, place, sections: 0, subsections: 0, slides: frames.length, pages: pagesOf(frames),
    });
    if (before.length > 0) rows.unshift(outsideRow(before, 'before'));
    if (rest.length > 0) rows.push(outsideRow(rest, rest.every((frame) => frame.index > last) ? 'after' : 'outside'));
  }

  const sum = (key: 'sections' | 'subsections') => rows.reduce((total, row) => total + row[key], 0);
  const total = {
    headings: rowHeadings.length,
    sections: sum('sections'),
    subsections: sum('subsections'),
    slides: model.frames.length,
    pages: model.numPages,
  };
  return {
    kind,
    rows,
    total,
    columns: { sections: total.sections > 0, subsections: total.subsections > 0, pages: model.numPages > model.frames.length },
  };
}

const PLURAL: Record<StatisticsKind, string> = { chapter: 'chapters', section: 'sections', subsection: 'subsections' };

/** "4 chapters", "1 section". */
export function countName(count: number, kind: StatisticsKind): string {
  return `${count} ${count === 1 ? kind : PLURAL[kind]}`;
}

/** "Before the first chapter", "After the last section", "Outside the chapters". */
export function outsideName(place: OutsidePlace, kind: StatisticsKind): string {
  if (place === 'before') return `Before the first ${kind}`;
  if (place === 'after') return `After the last ${kind}`;
  return `Outside the ${PLURAL[kind]}`;
}

/**
 * A file size in decimal units, as file managers give it: whole kilobytes, at least 1 kB,
 * and megabytes with one decimal place from 1000 kB on. Number and unit are joined by a
 * non-breaking space.
 */
export function formatSize(bytes: number): string {
  const kilobytes = Math.max(1, Math.round(bytes / 1e3));
  if (kilobytes < 1000) return `${kilobytes} kB`;
  return `${(bytes / 1e6).toFixed(1)} MB`;
}

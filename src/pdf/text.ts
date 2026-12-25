import type { PageLines, TextLine } from '../core/titles.js';

/** The part of a PDF.js document that text extraction needs. */
export interface PdfTextSource {
  getPage(pageNumber: number): Promise<{
    /** The page box: left, bottom, right, top. Needed for the lines. */
    view?: number[];
    getTextContent(): Promise<{ items: unknown[] }>;
    cleanup?(): unknown;
  }>;
}

function textOf(items: readonly unknown[]): string {
  const parts: string[] = [];
  for (const item of items) {
    const str = (item as { str?: unknown }).str;
    if (typeof str === 'string' && str !== '') parts.push(str);
  }
  return parts.join(' ');
}

/** Text of one page (0-based index), words separated by spaces. */
export async function extractPageText(doc: PdfTextSource, pageIndex: number): Promise<string> {
  const page = await doc.getPage(pageIndex + 1);
  return textOf((await page.getTextContent()).items);
}

/** A piece of text as PDF.js gives it, with its place in the page box. */
interface Run { text: string; size: number; x: number; y: number; width: number }

/** The runs of horizontal text. */
function runsOf(items: readonly unknown[], view: readonly number[]): Run[] {
  return items.flatMap((item) => {
    const { str, transform, width } = item as { str?: unknown; transform?: number[]; width?: number };
    if (typeof str !== 'string' || str.trim() === '' || !transform) return [];
    const [a, b, c, d, e, f] = transform;
    // Turned text is no heading line.
    if (Math.abs(b) > Math.abs(a)) return [];
    return [{ text: str, size: Math.hypot(c, d), x: e - view[0], y: f - view[1], width: width ?? 0 }];
  });
}

/** A line in the making; `sizes` counts its characters by size in tenths. */
interface Joined extends Run { sizes: Map<number, number> }

const countSize = (sizes: Map<number, number>, { text, size }: Run) => {
  const key = Math.round(size * 10);
  return sizes.set(key, (sizes.get(key) ?? 0) + text.trim().length);
};

/** Runs that follow one another on one baseline are one line. */
function joinRuns(runs: readonly Run[]): Joined[] {
  const lines: Joined[] = [];
  for (const run of runs) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - run.y) < 0.35 * Math.max(last.size, run.size) && run.x >= last.x - 1) {
      const gap = run.x - (last.x + last.width);
      const space = gap > 0.15 * run.size && !last.text.endsWith(' ') && !run.text.startsWith(' ') ? ' ' : '';
      last.text += space + run.text;
      last.width = Math.max(last.width, run.x + run.width - last.x);
      countSize(last.sizes, run);
    } else {
      lines.push({ ...run, sizes: countSize(new Map(), run) });
    }
  }
  return lines;
}

const rounded = (share: number) => Math.round(share * 1000) / 1000;

/** The lines of a page from its text items and its page box. */
export function pageLines(items: readonly unknown[], view: readonly number[]): TextLine[] {
  const width = view[2] - view[0];
  const height = view[3] - view[1];
  return joinRuns(runsOf(items, view)).flatMap(({ text, x, y, sizes }) => {
    const words = text.replace(/\s+/g, ' ').trim();
    if (words === '') return [];
    // The size of a line is the size most of its characters have.
    const size = [...sizes].sort((a, b) => b[1] - a[1])[0][0] / 10;
    return [{ text: words, size: rounded(size / height), top: rounded(1 - (y + size) / height), left: rounded(x / width) }];
  });
}

/** What is kept of a page's lines: enough for its heading and for what repeats on every page. */
const LARGEST = 8;
const TOPMOST = 4;
const CHARACTERS = 160;

/** The largest and the topmost lines, each cut short, in their order. */
export function keptLines(lines: readonly TextLine[]): TextLine[] {
  const largest = [...lines].sort((a, b) => b.size - a.size).slice(0, LARGEST);
  const topmost = [...lines].sort((a, b) => a.top - b.top).slice(0, TOPMOST);
  return lines.filter((line) => largest.includes(line) || topmost.includes(line))
    .map((line) => ({ ...line, text: line.text.slice(0, CHARACTERS) }));
}

/** The text of a page and the lines its heading is read from, from one reading of the page. */
export async function extractPage(doc: PdfTextSource, pageIndex: number): Promise<{ text: string; head: PageLines; lines: TextLine[] }> {
  const page = await doc.getPage(pageIndex + 1);
  const { items } = await page.getTextContent();
  const view = page.view ?? [0, 0, 1, 1];
  const portrait = view[3] - view[1] > view[2] - view[0];
  const lines = pageLines(items, view);
  return { text: textOf(items), head: { portrait, lines: keptLines(lines) }, lines };
}

/**
 * Text of all steps of a frame. The last step, the fully built slide, comes first and whole,
 * so that phrases on it stay intact; earlier steps add only the words it does not have.
 */
export async function extractFrameText(doc: PdfTextSource, pages: readonly number[]): Promise<string> {
  if (pages.length === 0) return '';
  const last = await extractPageText(doc, pages[pages.length - 1]);
  const texts: string[] = [];
  for (const pageIndex of pages.slice(0, -1)) texts.push(await extractPageText(doc, pageIndex));
  return combineFrameText([...texts, last]);
}

/** The text of a frame from the texts of its pages, in page order: see `extractFrameText`. */
export function combineFrameText(texts: readonly string[]): string {
  if (texts.length === 0) return '';
  const full = texts[texts.length - 1];
  const seen = new Set(full.split(/\s+/));
  const extra: string[] = [];
  for (const text of texts.slice(0, -1)) {
    for (const word of text.split(/\s+/)) {
      if (word !== '' && !seen.has(word)) {
        seen.add(word);
        extra.push(word);
      }
    }
  }
  return extra.length ? `${full} ${extra.join(' ')}` : full;
}

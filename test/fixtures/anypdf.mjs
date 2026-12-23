// PDFs that are not lecture decks: slides as PowerPoint and Marp export them, and a text document.

const SLIDE = [453.543, 255.118];
const A4 = [595.276, 841.89];
const A4_LANDSCAPE = [841.89, 595.276];
const TINT = [0.95, 1, 0.94];

/** Twelve pages that each say which they are, without page labels. */
const slides = (kind) => Array.from({ length: 12 }, (_, i) => ({
  bg: TINT, lines: [{ text: `Page ${i + 1} of the ${kind}`, size: 20 }],
}));

const TITLES = [
  'Aims', 'Schedule', 'Title goes here', 'Sources', 'Anchors', 'Trawls',
  'Title goes here', 'Shoals', 'Cranes', 'Arrivals', 'Summary', 'Questions',
];

const flat = () => TITLES.map((title, page) => ({ title, page }));

/** One bookmark per page on one level, two of them the same placeholder, no page labels. */
export function pptx() {
  return { size: SLIDE, pages: slides('talk'), outline: flat(), labels: false, title: 'Fixture Slides' };
}

/** Bookmarks in two levels: three sections, ten slides named below them, each section at its first. */
export function marp() {
  const section = (title, pages) => ({ title, page: pages[0], children: pages.map((page) => ({ title: TITLES[page], page })) });
  const outline = [section('Basics', [0, 1, 2, 3]), section('Analysis', [4, 5, 6]), section('Practice', [8, 9, 10])];
  return { size: SLIDE, pages: slides('talk'), outline, labels: false, title: 'Fixture Sections of a Talk' };
}

/** The pages of {@link marp} with one bookmark per page on one level. */
export function marpFlat() {
  return { ...marp(), outline: flat() };
}

/**
 * A text document: pages labelled i to iii, then 1 to 10, then 1 again, a sparse outline of
 * five bookmarks on three levels, and one landscape page. With `revised` a page is inserted
 * before page 9 and the citation [3] is numbered [4].
 */
export function article({ revised = false } = {}) {
  const pages = Array.from({ length: 14 }, (_, i) => ({
    ...(i === 5 ? { size: A4_LANDSCAPE } : {}),
    lines: [{ text: `Page ${i + 1} of the article`, size: 16 }],
  }));
  pages[6].lines.push({ text: `The bound follows from [${revised ? 4 : 3}].`, size: 12 });
  const [preface, method, setup, data, results] = [0, 3, 4, 5, 9].map((page) => pages[page]);
  if (revised) pages.splice(8, 0, { lines: [{ text: 'An inserted page of the article', size: 16 }] });
  const labels = ['i', 'ii', 'iii', ...Array.from({ length: pages.length - 4 }, (_, i) => String(i + 1)), '1'];
  pages.forEach((page, i) => { page.label = labels[i]; });
  const at = (title, page, children) => ({ title, page: pages.indexOf(page), ...(children ? { children } : {}) });
  const outline = [at('Preface', preface), at('Method', method, [at('Setup', setup, [at('Data', data)])]), at('Results', results)];
  return { size: A4, pages, outline, title: 'Fixture Article' };
}

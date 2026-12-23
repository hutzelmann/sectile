// What the list is made of: a card per PDF, its pile as thick as its pages, and the head of a
// course's shelf.
import { addressOf, ago, clock } from './util.js';

/** How thick the pile of the PDF with the most pages is, in pixels: a little less than the gap between cards. */
const PILE_MOST = 14;

/**
 * Thickness of a card's pile in pixels, against the PDF with the most pages in the folder:
 * that one is `PILE_MOST` thick, the others by the cube root of their share. The middle way,
 * chosen against the square root and the logarithm: a deck of 1000 pages stands out from one
 * of 500 (14 and 11 px), and solutions of 90 pages from sheets of 20 (6 and 4 px). None for a
 * single page.
 */
const pileThickness = (pages, most) => (!pages || pages <= 1 || !most
  ? 0 : Math.max(1, Math.round(PILE_MOST * Math.cbrt(Math.min(1, pages / most)))));

/** The pile as shadows: a sheet every two pixels, the last one at the full thickness. */
function pileShadows(thickness) {
  const offsets = [];
  for (let at = 2; at < thickness; at += 2) offsets.push(at);
  if (thickness > 0) offsets.push(thickness);
  return offsets.map((at, i) => `${at}px ${at}px 0 -1px var(--sheet), ${at}px ${at}px 0 0 ${i === offsets.length - 1 ? 'var(--edge)' : 'var(--page-edge)'}`)
    .join(', ') || '0 0 transparent';
}

const FRESH_MS = 3600000;
const isFresh = (file) => Date.now() - file.time < FRESH_MS;

/** A picture in its frame: a page in landscape shows whole, of an upright page the top. */
function frame(box, canvas) {
  box.classList.toggle('upright', canvas.height > canvas.width);
  box.replaceChildren(canvas);
}

/**
 * The cards of the PDFs. `covers` gives their first pages, `formatSize` writes their size, and
 * `outlined(name)` says whether a card is the one the reader came back from.
 */
export function cardMaker({ covers, formatSize, outlined }) {
  const pagesOf = (file) => file.pages ?? covers.coverOf(file)?.pages ?? 0;
  const info = (file) => {
    const pages = pagesOf(file);
    return [
      ago(file.time),
      pages ? `${pages} ${pages === 1 ? 'page' : 'pages'}` : '',
      file.size && formatSize ? formatSize(file.size) : '',
      file.builds ? `${file.builds} ${file.builds === 1 ? 'rebuild' : 'rebuilds'}` : '',
    ].filter(Boolean).join(' · ');
  };
  /** The link to one PDF: the room for its picture and a caption with its kind. */
  const linkTo = (entry, file) => {
    const link = document.createElement('a');
    link.href = addressOf(file.name);
    link.title = `${file.name}, built ${clock(file.time)}`;
    link.dataset.name = file.name;
    link.classList.toggle('fresh', isFresh(file));
    link.classList.toggle('came-from', outlined(file.name));
    const cover = document.createElement('div');
    cover.className = 'cover';
    const caption = document.createElement('div');
    caption.className = 'caption';
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = entry.label;
    const line = document.createElement('span');
    line.className = 'info';
    line.textContent = info(file);
    caption.append(name, line);
    link.append(cover, caption);
    return link;
  };
  return {
    pagesOf,
    /** `most`: pages of the PDF with the most pages in the folder, as far as known. */
    card(entry, file, most) {
      const item = document.createElement('li');
      const thickness = pileThickness(pagesOf(file), most);
      item.dataset.pile = String(thickness);
      item.style.setProperty('--pile', pileShadows(thickness));
      item.dataset.name = file.name;
      item.classList.toggle('fresh', isFresh(file));
      const link = linkTo(entry, file);
      item.append(link);
      const cover = covers.coverOf(file);
      if (cover) frame(link.querySelector('.cover'), cover.canvas);
      return item;
    },
    /** Puts a new cover into the card of its PDF. */
    place(within, file) {
      const link = within.querySelector(`a[data-name="${CSS.escape(file.name)}"]`);
      const cover = covers.coverOf(file);
      if (!link || !cover) return;
      link.querySelector('.info').textContent = info(file);
      frame(link.querySelector('.cover'), cover.canvas);
    },
  };
}

export function headOf(shelf, files) {
  const head = document.createElement('div');
  head.className = 'shelf-head';
  const name = document.createElement('h2');
  name.textContent = shelf.name;
  name.title = shelf.key === null ? 'PDFs whose names share no prefix' : `PDFs whose names begin with "${shelf.key}"`;
  const about = document.createElement('span');
  about.className = 'about';
  about.textContent = [shelf.title === shelf.name ? null : shelf.title, shelf.subject].filter(Boolean).join(' · ');
  about.title = about.textContent;
  head.append(name, about);
  const newest = Math.max(...files.map((file) => file.time));
  if (files.some(isFresh)) {
    const mark = document.createElement('span');
    mark.className = 'shelf-fresh';
    mark.textContent = `built ${ago(newest)}`;
    mark.title = `Built at ${clock(newest, true)}`;
    head.append(mark);
  }
  return head;
}

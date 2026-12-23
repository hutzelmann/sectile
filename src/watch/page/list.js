// The PDFs of the watched folder on shelves, one per course, each PDF as a card with its first
// page, for a page opened without ?file=.
import { formatSize, renderCover } from './sectile.js';
import { cardMaker, headOf } from './cards.js';
import { coverStore } from './covers.js';
import { indexStyles } from './styles.js';
import { FOLLOW, getJson } from './util.js';

/** Width of a card, and the gap between cards and between trays. */
const CARD_WIDTH = 200;
const GAP = 16;

/**
 * Back from a PDF: its card is shown and outlined for a moment, once; a reload does not
 * repeat it.
 */
function cameFrom() {
  const from = new URLSearchParams(window.location.search).get('from');
  if (from !== null) history.replaceState(history.state, '', './');
  let outlineUntil = from === null ? 0 : Date.now() + 2000;
  let shown = false;
  return {
    outlined: (name) => name === from && Date.now() < outlineUntil,
    show(main) {
      if (from === null || shown) return;
      shown = true;
      const link = main.querySelector(`a[data-name="${CSS.escape(from)}"]`);
      link?.closest('li').scrollIntoView({ block: 'center' });
      setTimeout(() => {
        outlineUntil = 0;
        for (const each of main.querySelectorAll('.came-from')) each.classList.remove('came-from');
      }, Math.max(0, outlineUntil - Date.now()));
    },
  };
}

/** The folder's name, the folder, and the link that follows the builds. */
function headerOf(name, listing) {
  const header = document.createElement('header');
  const heading = document.createElement('h1');
  heading.textContent = name;
  const folder = document.createElement('span');
  folder.className = 'folder';
  // Inside the home folder from ~, the whole path on hover.
  const path = listing.folderShown ?? listing.folder;
  folder.textContent = listing.files.length ? path : `${path} holds no PDF yet.`;
  folder.title = listing.folder;
  header.append(heading, folder);
  const last = [...listing.files].sort((a, b) => b.time - a.time)[0];
  if (last) {
    const follow = document.createElement('a');
    follow.className = 'follow';
    follow.dataset.testid = 'follow-latest';
    follow.href = FOLLOW;
    follow.textContent = `Follow latest build: ${last.name}`;
    follow.title = 'Shows whichever PDF is built last and changes to the next one you build.';
    header.append(follow);
  }
  return header;
}

const byNameOf = (listing) => new Map(listing.files.map((file) => [file.name, file]));

function shelvesOf(listing, cards) {
  const most = Math.max(0, ...listing.files.map(cards.pagesOf));
  const byName = byNameOf(listing);
  const all = document.createElement('div');
  all.className = 'shelves';
  all.append(...listing.shelves.map((shelf) => {
    const section = document.createElement('section');
    section.className = 'shelf';
    section.dataset.key = shelf.key ?? '';
    const files = shelf.entries.map((entry) => byName.get(entry.name)).filter(Boolean);
    // PDFs that share nothing with each other need no heading nor tray when there is nothing else.
    if (shelf.key !== null || listing.shelves.length > 1) section.append(headOf(shelf, files));
    else section.classList.add('bare');
    const list = document.createElement('ul');
    list.append(...shelf.entries.filter((entry) => byName.has(entry.name))
      .map((entry) => cards.card(entry, byName.get(entry.name), most)));
    section.append(list);
    return section;
  }));
  return all;
}

function mount() {
  const main = document.createElement('main');
  main.id = 'watch-index';
  const style = document.createElement('style');
  style.textContent = indexStyles(GAP, CARD_WIDTH);
  document.head.append(style);
  document.body.append(main);
  return main;
}

/** @param {{ api: string, name?: string }} watch */
export function showIndex(watch) {
  const { api } = watch;
  const name = watch.name || 'Watched PDFs';
  document.title = `${name} · PDFs`;
  const back = cameFrom();
  const main = mount();
  const covers = coverStore(renderCover, (file) => cards.place(main, file));
  const cards = cardMaker({ covers, formatSize, outlined: back.outlined });
  /** The last answer of the server. */
  let listing = null;

  /** Lays out everything anew from the last answer and the covers made so far. */
  const build = () => {
    main.replaceChildren(headerOf(name, listing), shelvesOf(listing, cards));
    back.show(main);
  };
  const render = async () => {
    try {
      listing = await getJson(`${api}files`);
    } catch {
      return;
    }
    // A server without shelves: one shelf of all.
    listing.shelves ??= [{ key: null, name: 'Other PDFs', title: null, subject: null,
      entries: listing.files.map((file) => ({ name: file.name, kind: '', label: file.name })) }];
    const byName = byNameOf(listing);
    build();
    covers.want(listing.shelves.flatMap((shelf) => shelf.entries.map((entry) => byName.get(entry.name)).filter(Boolean)));
  };
  void render();
  const events = new EventSource(`${api}events`);
  events.addEventListener('change', render);
  events.addEventListener('files', render);
  // The ages in the cards go on.
  setInterval(render, 60000);
}

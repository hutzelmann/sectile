// The page's side of `sectile watch` for one PDF: follows its rebuilds and lets the reader
// choose which earlier state to compare with. The extension `changes` only gets `base`, the viewer `reload()`;
// which states exist is the server's business.
import { changes } from '../changes/index.ts';
import { readSpotlight } from '../logic/spotlight.ts';
import { CARET, menuButton } from './menu.js';
import { choiceFor, noComparison, phraseOf, sinceControls, targetOf } from './since.js';
import { addStyles } from './styles.js';
import { FOLLOW, addressOf, ago, fullTime, getJson } from './util.js';

/** What a rebuild changed, in a few words. */
function summary(counts) {
  const parts = [];
  if (counts.changed) parts.push(`${counts.changed} changed`);
  if (counts.added) parts.push(`${counts.added} new`);
  if (counts.moved) parts.push(`${counts.moved} moved`);
  if (counts.removed) parts.push(`${counts.removed} removed`);
  return parts.length ? parts.join(', ') : 'no visible change';
}

/** A link at the start of the viewer's toolbar back to the list, which then shows `file`'s card. */
function homeLink(file) {
  const link = document.createElement('a');
  link.slot = 'toolbar-start';
  link.href = `./?from=${encodeURIComponent(file)}`;
  link.title = 'All PDFs';
  link.setAttribute('aria-label', 'All PDFs');
  link.dataset.testid = 'home';
  // Four cards: the list.
  link.innerHTML = '<svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">'
    + '<rect x="2" y="2" width="6" height="6" rx="1.5"/><rect x="10" y="2" width="6" height="6" rx="1.5"/>'
    + '<rect x="2" y="10" width="6" height="6" rx="1.5"/><rect x="10" y="10" width="6" height="6" rx="1.5"/></svg>'
    + '<span class="sw-word">All PDFs</span>';
  return link;
}

/**
 * Back to a PDF in the same tab, the grid shows the place it showed when the reader left,
 * unless the address names a slide. Kept in the tab only: another tab starts at the top.
 */
function keepPlace(viewer, file) {
  const key = `sectile-watch-place:${file}`;
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (saved && !/(^|[#&])p=/.test(window.location.hash.slice(1))) viewer.place = saved;
  } catch {
    // Nothing kept, or nothing readable: the grid starts at the top.
  }
  const save = () => {
    try {
      const place = viewer.place;
      if (place) sessionStorage.setItem(key, JSON.stringify(place));
    } catch {
      // A tab without storage starts at the top next time.
    }
  };
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
}

/**
 * The PDF shown, in the toolbar: a button named by course and kind ("CRS › Presentation")
 * that opens the folder's PDFs by shelf, as the list shows them, after a switch "Follow
 * builds". Names the browser's tab by course and kind too.
 */
function documentMenu(api, file, following, viewer) {
  let listing = null;
  const { wrap, button } = menuButton({
    slot: 'toolbar-start', testid: 'document', label: 'PDFs of the folder',
    fill(add) {
      add.item({
        role: 'menuitemcheckbox', text: 'Follow builds', hint: 'Shows whichever PDF you build next',
        checked: following, value: 'follow',
        onChoose: () => window.location.assign(following ? addressOf(file) : FOLLOW),
      });
      if (!listing) return;
      const byName = new Map(listing.files.map((item) => [item.name, item]));
      for (const shelf of listing.shelves) {
        add.separator();
        add.heading(listing.shelves.length === 1 && shelf.key === null ? 'PDFs' : shelf.name);
        for (const entry of shelf.entries.filter((each) => byName.has(each.name))) {
          add.item({
            role: 'menuitemradio', text: entry.label, detail: ago(byName.get(entry.name).time),
            checked: entry.name === file, value: entry.name,
            onChoose: () => { if (entry.name !== file || following) window.location.assign(addressOf(entry.name)); },
          });
        }
      }
    },
  });
  button.title = 'The PDF shown; choose another, or follow your builds';
  const name = (text) => {
    const words = document.createElement('span');
    words.className = 'text';
    words.append(...text);
    button.replaceChildren(words);
    button.insertAdjacentHTML('beforeend', CARET);
  };
  name([file]);
  const fill = async () => {
    try {
      listing = await getJson(`${api}files`);
    } catch {
      return;
    }
    listing.shelves ??= [{ key: null, name: 'PDFs', entries: listing.files.map((item) => ({ name: item.name, kind: '', label: item.name })) }];
    // A PDF with a kind on a course's shelf; else the PDF keeps its name, and the tab its title.
    const shelf = listing.shelves.find((each) => each.key !== null && each.entries.some((entry) => entry.name === file && entry.kind));
    if (!shelf) return;
    const kind = shelf.entries.find((entry) => entry.name === file).label;
    const sep = document.createElement('span');
    sep.className = 'sep';
    sep.textContent = '›';
    name([`${shelf.name} `, sep, ` ${kind}`]);
    viewer.dataset.tab = `${shelf.name} ${kind}`;
    document.title = viewer.dataset.tab;
  };
  void fill();
  return { element: wrap, refill: () => void fill() };
}

/** How old the PDF shown is, or that the page follows the builds. */
function showAge(status, head, following) {
  // Roughly how long ago; the exact time on request.
  if (following) {
    const dot = document.createElement('span');
    dot.className = 'live';
    status.replaceChildren(dot, 'Following builds');
    status.title = `Shows whichever PDF of the folder you build next. This one was built ${fullTime(head.time)}.`;
  } else {
    status.textContent = `Built ${ago(head.time)}`;
    status.title = `Built ${fullTime(head.time)}`;
  }
}

/** Tells where the lightbox dims a slide, by asking the server's spotlight program. */
const spotlightOf = ({ api, name }, current) => async ({ page, basePage }) => {
  const { state, mode } = current();
  const against = mode === 'base' ? (state.baseFolder ? 'base' : null) : targetOf(state, mode)?.id;
  if (against === null || against === undefined) return null;
  try {
    return readSpotlight(await getJson(
      `${api}spotlight?file=${name}&head=${state.head.id}&against=${against}&page=${page}&basePage=${basePage}`));
  } catch {
    return null;
  }
};

/** The id of the state at this address of the server, or "base" for the base folder. */
const stateIn = (url) => /\/snapshot\/([^/]+)\//.exec(url)?.[1] ?? 'base';

/**
 * Asks the server what difftych found between the two versions at these addresses. A newer
 * question ends the one before.
 */
function comparedByServer(viewer, extension, { api, name }) {
  let asked = null;
  return async ({ url, base }) => {
    asked?.abort();
    asked = new AbortController();
    const answer = await fetch(`${api}compare?file=${name}&head=${stateIn(url)}&against=${stateIn(base)}`,
      { signal: asked.signal, cache: 'no-store' });
    // A newer build came: the page hears of it and asks again.
    if (answer.status === 409) return new Promise(() => {});
    const body = await answer.json();
    if (!answer.ok) throw new Error(body.error);
    const { baseCacheKey } = extension();
    const other = (hash, side) => hash && body[side]?.sha256 !== hash;
    if (other(viewer.cacheKey, 'after') || other(baseCacheKey, 'before')) throw new Error('difftych compared other files.');
    return body;
  };
}

/** Without difftych the builds are followed and nothing is compared. */
function uncompared(viewer, reason) {
  viewer.use(changes());
  viewer.append(noComparison(reason));
  return { apply: () => {}, menu: null, rebuilt: () => viewer.notify('Rebuilt') };
}

/**
 * The comparison of the PDF shown: what it is compared with, chosen by the reader, set on the
 * viewer, and the news about it after a rebuild. `shown` holds the server's answer.
 */
function comparison(viewer, shown, { api, name, file, spotlight }) {
  const compare = viewer.use(changes({ compare: comparedByServer(viewer, () => compare, { api, name }) }));
  const fallback = () => (shown.state.baseFolder ? 'base' : 'last');
  const choice = choiceFor(file, fallback);
  /** Time of a rebuild whose result is still to be told. */
  let announce = null;
  const current = () => ({ state: shown.state, mode: choice.mode, choose, forget });
  const controls = sinceControls(current);
  viewer.append(controls.sentence, controls.seen);
  // With a spotlight program on the server, the lightbox dims what did not change.
  if (spotlight) compare.spotlight = spotlightOf({ api, name }, current);

  /** Address of the state to compare with, or null when there is none. */
  const baseUrl = () => {
    const { state } = shown;
    if (choice.mode === 'base') return state.baseFolder ? `${api}base/${name}` : null;
    const snapshot = targetOf(state, choice.mode);
    return snapshot ? `${api}snapshot/${snapshot.id}/${name}` : null;
  };

  const apply = () => {
    // A choice whose state is gone (an old build fell out, the earlier builds were forgotten,
    // the server started anew): back to the default.
    const { state } = shown;
    const mode = choice.mode;
    const known = mode === 'last' || mode === 'start' || (mode === 'base' && state.baseFolder)
      || (mode === 'seen' && state.pinned) || (mode.startsWith('build:') && targetOf(state, mode));
    if (!known) choice.mode = fallback();
    controls.show();
    const url = baseUrl();
    // Named before it is set: the comparison starts with it.
    compare.baseCacheKey = choice.mode === 'base' ? null : targetOf(state, choice.mode)?.hash ?? null;
    compare.base = url;
    if (announce !== null && url === null) {
      viewer.notify('Rebuilt');
      announce = null;
    }
  };

  function choose(value) {
    choice.mode = value;
    choice.remember();
    announce = null;
    apply();
  }
  // Marking as seen is the server's pin under a plainer name.
  controls.seen.addEventListener('click', async () => {
    try {
      shown.state = await getJson(`${api}pin?file=${name}&id=${shown.state.head.id}`, { method: 'POST' });
      choose('seen');
    } catch {
      viewer.notify('This state could not be marked as seen.');
    }
  });
  async function forget() {
    try {
      shown.state = await getJson(`${api}reset?file=${name}`, { method: 'POST' });
      choose(fallback());
      viewer.notify('Earlier builds forgotten. This state is the new start.');
    } catch {
      viewer.notify('The earlier builds could not be forgotten.');
    }
  }
  viewer.addEventListener('changes', (event) => {
    if (announce === null || !event.detail.complete) return;
    const against = choice.mode === 'last' ? '' : ` ${phraseOf(shown.state, choice.mode)}`;
    viewer.notify(`Rebuilt: ${summary(event.detail.counts)}${against}`);
    announce = null;
  });
  return { apply, menu: controls.menu, rebuilt: (time) => { announce = time; } };
}

/** One rebuild at a time; a notice that arrives meanwhile is taken up afterwards. */
function oneAtATime(run) {
  let busy = false;
  let again = false;
  const refresh = async () => {
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      await run();
    } catch {
      // The server is gone or busy; the next notice brings another try.
    } finally {
      busy = false;
      if (again) {
        again = false;
        void refresh();
      }
    }
  };
  return refresh;
}

/** The server's news: the PDF shown was built again, or with `following` another one was. */
function listen({ api, file, following }, refresh, refill) {
  const events = new EventSource(`${api}events`);
  let leave = 0;
  // Another page would end a presentation: go once it is over.
  const goToLatest = () => {
    if (document.fullscreenElement) document.addEventListener('fullscreenchange', goToLatest, { once: true });
    else window.location.replace(FOLLOW);
  };
  events.addEventListener('change', (event) => {
    if (JSON.parse(event.data).file === file) {
      // Built again itself: it is the latest, stay.
      clearTimeout(leave);
      document.removeEventListener('fullscreenchange', goToLatest);
      void refresh();
    } else if (following) {
      // A build may write several PDFs; go to the last of them once it is quiet.
      clearTimeout(leave);
      leave = setTimeout(goToLatest, 1500);
    }
    refill();
  });
  events.addEventListener('files', refill);
  // After a lost connection the browser connects again; catch up on what was missed.
  events.addEventListener('open', () => void refresh());
}

/**
 * Shows the current state of `file` in the viewer and keeps it current.
 * With `following`, the page changes to another PDF of the folder as soon as that is built.
 * @param {HTMLElement & { src: string, base: string | null, reload(url?: string): Promise<boolean>, notify(note: string): void }} viewer
 * @param {string} file
 * @param {{ api: string, compare: string | null }} watch
 */
export async function follow(viewer, file, watch, following = false) {
  const { api } = watch;
  const name = encodeURIComponent(file);
  const snapshotUrl = (id) => `${api}snapshot/${id}/${name}`;
  const readState = () => getJson(`${api}state?file=${name}`);
  addStyles();
  // A folder has a list to go back to and other PDFs to choose; one watched PDF has neither.
  const documents = watch.file ? null : documentMenu(api, file, following, viewer);
  if (!watch.file) viewer.append(homeLink(file), documents.element);
  const status = document.createElement('span');
  status.slot = 'toolbar-start';
  status.className = 'sw-status';
  status.dataset.testid = 'status';
  viewer.append(status);

  const shown = { state: null };
  try {
    shown.state = await readState();
  } catch {
    // Not a PDF the server knows (yet): let the viewer say what it cannot show.
    viewer.src = file;
    return;
  }
  // The bytes name what is kept of a state: the same bytes are never rendered twice.
  viewer.cacheKey = shown.state.head.hash ?? null;
  keepPlace(viewer, file);
  viewer.src = snapshotUrl(shown.state.head.id);
  const compared = watch.compare
    ? uncompared(viewer, watch.compare)
    : comparison(viewer, shown, { api, name, file, spotlight: watch.spotlight });
  const apply = () => {
    showAge(status, shown.state.head, following);
    compared.apply();
  };

  const refresh = oneAtATime(async () => {
    const next = await readState();
    if (next.head.id !== shown.state.head.id) {
      // The grid stays where it is; the new version takes the place of the old one.
      const before = viewer.cacheKey;
      viewer.cacheKey = next.head.hash ?? null;
      if (!(await viewer.reload(snapshotUrl(next.head.id)))) viewer.cacheKey = before;
      else {
        shown.state = next;
        compared.rebuilt(next.head.time);
        apply();
      }
    } else {
      // The same build, but what is kept may have changed (a reset in another window).
      shown.state = next;
      apply();
    }
  });
  listen({ api, file, following }, refresh, () => documents?.refill());
  // The ages shown go on; not under an open menu.
  setInterval(() => { if (!compared.menu?.matches(':popover-open')) apply(); }, 30000);
  apply();
}

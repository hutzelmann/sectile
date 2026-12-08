// The page's side of `sectile watch`: follows the rebuilds of the PDF shown and lets the
// reader choose which earlier state to compare with. The viewer element only gets `base`
// and `reload()`; which states exist is the server's business.

const clock = (time, seconds = false) => new Date(time).toLocaleTimeString([], {
  hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}),
});

async function getJson(url, init) {
  const response = await fetch(url, { cache: 'no-store', ...init });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

/** What a rebuild changed, in a few words. */
function summary(counts) {
  const parts = [];
  if (counts.changed) parts.push(`${counts.changed} changed`);
  if (counts.added) parts.push(`${counts.added} new`);
  if (counts.moved) parts.push(`${counts.moved} moved`);
  if (counts.removed) parts.push(`${counts.removed} removed`);
  return parts.length ? parts.join(', ') : 'no visible change';
}

/** The PDFs of the watched folder, the one built last first. */
async function recent(api) {
  const listing = await getJson(`${api}files`);
  listing.files.sort((a, b) => b.time - a.time || (a.name < b.name ? -1 : 1));
  return listing;
}

/** Name of the PDF built last, or null when the folder holds none. */
export async function latest(watch) {
  try {
    return (await recent(watch.api)).files[0]?.name ?? null;
  } catch {
    return null;
  }
}

/** How long ago, in a word or two. */
function ago(time) {
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)}h ago`;
  return `${Math.round(minutes / (24 * 60))}d ago`;
}

const FOLLOW = '?follow';
const addressOf = (name) => `?file=${encodeURIComponent(name)}`;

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
    + '<rect x="2" y="10" width="6" height="6" rx="1.5"/><rect x="10" y="10" width="6" height="6" rx="1.5"/></svg>';
  return link;
}

/** Styles of the watch page's own controls; they use the viewer's theme, which they inherit. */
function addStyles() {
  if (document.getElementById('sectile-watch-styles')) return;
  const style = document.createElement('style');
  style.id = 'sectile-watch-styles';
  style.textContent = `
    .sw-menu { display: inline-flex; flex: none; min-width: 0; }
    .sw-menu-button { display: inline-flex; align-items: center; gap: 6px; height: 34px; max-width: 44vw; padding: 0 8px 0 10px;
      border: 0; border-radius: 8px; background: transparent; color: var(--_fg); font: inherit; font-size: 13.5px;
      font-weight: 650; white-space: nowrap; cursor: pointer; }
    .sw-menu-button > .text { overflow: hidden; text-overflow: ellipsis; }
    .sw-menu-button:hover, .sw-menu-button[aria-expanded="true"] { background: var(--_hover); }
    .sw-menu-button:focus-visible { outline: 2px solid var(--_accent); outline-offset: 2px; }
    .sw-menu-button .sep { color: var(--_muted); font-weight: 400; margin: 0 1px; }
    .sw-menu-button .caret { flex: none; color: var(--_muted); }
    .sw-menu-list { position: fixed; inset: auto; margin: 0; padding: 6px 0; min-width: 250px;
      max-width: min(380px, calc(100vw - 16px)); max-height: calc(100vh - 24px); overflow: auto; box-sizing: border-box;
      border: 0; border-radius: 10px; background: var(--_card); color: var(--_fg); font-size: 13px;
      box-shadow: 0 12px 32px -8px rgb(16 24 40 / 0.38), 0 0 0 1px var(--_border); }
    .sw-menu-list [role^="menuitem"] { position: relative; display: flex; align-items: center; gap: 12px; width: 100%;
      box-sizing: border-box; padding: 6px 14px 6px 30px; border: 0; background: none; color: inherit; font: inherit;
      text-align: left; cursor: pointer; }
    .sw-menu-list [role^="menuitem"]:hover, .sw-menu-list [role^="menuitem"]:focus-visible { background: var(--_hover); outline: none; }
    .sw-menu-list [role^="menuitem"]:disabled { opacity: 0.45; cursor: default; background: none; }
    .sw-menu-list [role="menuitemradio"][aria-checked="true"] { font-weight: 650; }
    .sw-menu-list [role="menuitemradio"][aria-checked="true"]::before { content: '\\2713'; position: absolute; left: 11px;
      color: var(--_accent); font-weight: 700; }
    .sw-menu-list .detail { margin-left: auto; color: var(--_muted); font-size: 12px; font-weight: 400;
      font-variant-numeric: tabular-nums; white-space: nowrap; }
    .sw-menu-list .hint { display: block; color: var(--_muted); font-size: 11.5px; font-weight: 400; }
    /* Course names keep their own spelling ("LinAlg", "OS-Lab"). */
    .sw-menu-list .heading { padding: 9px 14px 3px; color: var(--_muted); font-size: 12px; font-weight: 700; }
    .sw-menu-list [role="separator"] { height: 1px; margin: 5px 0; background: var(--_border); }
    .sw-switch { position: relative; flex: none; width: 28px; height: 16px; margin-left: auto; border-radius: 999px;
      background: var(--_border); transition: background-color 0.12s; }
    .sw-switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%;
      background: #fff; box-shadow: 0 1px 2px rgb(0 0 0 / 0.3); transition: left 0.12s; }
    [aria-checked="true"] > .sw-switch { background: var(--_accent); }
    [aria-checked="true"] > .sw-switch::after { left: 14px; }
    .sw-status { display: inline-flex; flex: none; align-items: center; gap: 6px; margin: 0 4px; padding: 3px 9px;
      border-radius: 999px; background: var(--_hover); color: var(--_muted); font-size: 12px; white-space: nowrap; }
    .sw-since { display: inline-flex; flex: none; align-items: center; gap: 2px; margin-right: 6px; color: var(--_muted);
      font-size: 12.5px; white-space: nowrap; }
    .sw-since .sw-menu-button { height: 28px; padding: 0 6px 0 8px; font-size: 12.5px; box-shadow: inset 0 0 0 1px var(--_border); margin-left: 4px; }
    .sw-since .sw-note { margin-left: 6px; color: var(--_muted); }
    .sw-status .live { width: 7px; height: 7px; border-radius: 50%; background: var(--_link-to);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--_link-to) 22%, transparent); }`;
  document.head.append(style);
}

let menus = 0;
const CARET = '<svg class="caret" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * A button that opens a menu. The menu is a popover in the top layer, so no bar clips it; a
 * click outside or Escape closes it. `fill(add)` builds the items each time it opens.
 * @param {{ slot?: string, testid: string, label: string, fill: (add: ReturnType<typeof menuParts>) => void }} options
 */
function menuButton({ slot, testid, label, fill }) {
  const wrap = document.createElement('span');
  if (slot) wrap.slot = slot;
  wrap.className = 'sw-menu';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sw-menu-button';
  button.dataset.testid = testid;
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.id = `sw-menu-${++menus}`;
  menu.className = 'sw-menu-list';
  menu.popover = 'auto';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', label);
  menu.dataset.testid = `${testid}-menu`;
  // The browser toggles the menu: a click on the button never counts as a click outside.
  button.setAttribute('popovertarget', menu.id);
  wrap.append(button, menu);
  const items = () => [...menu.querySelectorAll('[role^="menuitem"]:not(:disabled)')];
  menu.addEventListener('beforetoggle', (event) => {
    if (event.newState === 'open') {
      menu.replaceChildren();
      fill(menuParts(menu));
    }
  });
  menu.addEventListener('toggle', (event) => {
    const open = event.newState === 'open';
    button.setAttribute('aria-expanded', String(open));
    if (!open) return;
    // Under the button, inside the window.
    const at = button.getBoundingClientRect();
    menu.style.top = `${Math.round(at.bottom + 4)}px`;
    menu.style.left = `${Math.round(Math.max(8, Math.min(at.left, window.innerWidth - menu.offsetWidth - 8)))}px`;
    menu.style.maxHeight = `${Math.max(160, window.innerHeight - at.bottom - 16)}px`;
    (menu.querySelector('[aria-checked="true"]:not(:disabled)') ?? items()[0])?.focus();
  });
  menu.addEventListener('keydown', (event) => {
    const all = items();
    const at = all.indexOf(document.activeElement);
    const to = event.key === 'ArrowDown' ? (at + 1) % all.length
      : event.key === 'ArrowUp' ? (at - 1 + all.length) % all.length
        : event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : null;
    if (to === null || all.length === 0) return;
    event.preventDefault();
    all[to].focus();
  });
  // Tabbing out of the menu closes it.
  menu.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget) && menu.matches(':popover-open')) menu.hidePopover();
  });
  window.addEventListener('resize', () => { if (menu.matches(':popover-open')) menu.hidePopover(); });
  return { wrap, button, menu };
}

/** What a menu is made of: items that close it when chosen, headings and separators. */
function menuParts(menu) {
  const add = (node) => { menu.append(node); return node; };
  const choose = (item, onChoose) => item.addEventListener('click', () => {
    menu.hidePopover();
    onChoose();
  });
  return {
    item({ role = 'menuitem', text, detail = '', hint = '', checked, disabled = false, value, onChoose }) {
      const item = document.createElement('button');
      item.type = 'button';
      item.setAttribute('role', role);
      if (checked !== undefined) item.setAttribute('aria-checked', String(checked));
      if (value !== undefined) item.dataset.value = value;
      item.disabled = disabled;
      const words = document.createElement('span');
      words.textContent = text;
      if (hint) {
        const small = document.createElement('span');
        small.className = 'hint';
        small.textContent = hint;
        words.append(small);
      }
      item.append(words);
      if (role === 'menuitemcheckbox') {
        const knob = document.createElement('span');
        knob.className = 'sw-switch';
        item.append(knob);
      } else if (detail) {
        const time = document.createElement('span');
        time.className = 'detail';
        time.textContent = detail;
        item.append(time);
      }
      choose(item, onChoose);
      return add(item);
    },
    heading(text) {
      const heading = document.createElement('div');
      heading.className = 'heading';
      heading.setAttribute('role', 'presentation');
      heading.textContent = text;
      return add(heading);
    },
    separator() {
      const line = document.createElement('div');
      line.setAttribute('role', 'separator');
      return add(line);
    },
  };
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

/** A time to show in full: the clock today, with the day before that. */
const fullTime = (time) => (new Date(time).toDateString() === new Date().toDateString()
  ? clock(time, true) : new Date(time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }));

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

/**
 * Shows the current state of `file` in the viewer and keeps it current.
 * With `following`, the page changes to another PDF of the folder as soon as that is built.
 * @param {HTMLElement & { src: string, base: string | null, reload(url?: string): Promise<boolean>, notify(note: string): void }} viewer
 * @param {string} file
 * @param {{ api: string }} watch
 */
export async function follow(viewer, file, watch, following = false, readSpotlight = () => null) {
  const { api } = watch;
  const name = encodeURIComponent(file);
  const snapshotUrl = (id) => `${api}snapshot/${id}/${name}`;
  const readState = () => getJson(`${api}state?file=${name}`);
  addStyles();
  // A folder has a list to go back to and other PDFs to choose; one watched PDF has neither.
  const documents = watch.file ? null : documentMenu(api, file, following, viewer);
  if (!watch.file) viewer.append(homeLink(file), documents.element);
  // How old the PDF shown is, or that the page follows the builds.
  const status = document.createElement('span');
  status.slot = 'toolbar-start';
  status.className = 'sw-status';
  status.dataset.testid = 'status';
  viewer.append(status);

  let state;
  try {
    state = await readState();
  } catch {
    // Not a PDF the server knows (yet): let the viewer say what it cannot show.
    viewer.src = file;
    return;
  }
  // The bytes name what is kept of a state: the same bytes are never rendered twice.
  viewer.cacheKey = state.head.hash ?? null;
  keepPlace(viewer, file);
  viewer.src = snapshotUrl(state.head.id);

  // What the slides are compared with: 'last' (the build before the one shown), 'seen' (the
  // state marked as seen; the server's pin), 'start', 'base', or 'build:<id>'. Kept in the tab.
  const fallback = () => (state.baseFolder ? 'base' : 'last');
  const stored = `sectile-watch-since:${file}`;
  let mode;
  try {
    mode = sessionStorage.getItem(stored) ?? fallback();
  } catch {
    mode = fallback();
  }
  const remember = () => {
    try {
      sessionStorage.setItem(stored, mode);
    } catch {
      // A tab without storage starts from the default.
    }
  };
  /** Time of a rebuild whose result is still to be told. */
  let announce = null;

  /** The state compared with, or null when there is none (yet). */
  const target = () => (mode === 'last' ? state.previous : mode === 'seen' ? state.pinned : mode === 'start' ? state.start
    : state.builds.find((build) => `build:${build.id}` === mode) ?? null);
  /** The words that complete "Changes …". */
  const phrase = (which) => (which === 'last' ? 'in the last build' : which === 'seen' ? 'since you marked as seen'
    : which === 'start' ? 'since the start of the session' : which === 'base' ? 'against the base folder'
      : `since the build of ${clock(state.builds.find((build) => `build:${build.id}` === which)?.time ?? 0)}`);

  // "Changes in the last build: 2 changed, 1 new …", at the start of the changes bar.
  const sentence = document.createElement('span');
  sentence.slot = 'changes-start';
  sentence.className = 'sw-since';
  const word = document.createElement('span');
  word.textContent = 'Changes';
  const since = menuButton({
    testid: 'since', label: 'What the slides are compared with',
    fill(add) {
      const at = (snapshot) => (snapshot ? clock(snapshot.time) : '');
      const radio = (value, detail, more = {}) => add.item({
        role: 'menuitemradio', text: phrase(value), detail, value, checked: mode === value,
        onChoose: () => choose(value), ...more,
      });
      if (state.baseFolder) radio('base', '');
      // The last build's own time: its changes are what this choice shows.
      radio('last', state.previous ? at(state.head) : '', state.previous ? {} : { hint: 'none yet' });
      radio('seen', at(state.pinned), state.pinned ? {} : { disabled: true, hint: 'press "Mark as seen" first' });
      radio('start', at(state.start));
      // Older builds that are still kept and have no name of their own, newest first.
      const named = new Set([state.head.id, state.start.id, state.previous?.id, state.pinned?.id]);
      const older = [...state.builds].reverse().filter((build) => !named.has(build.id));
      if (older.length) add.heading('Earlier builds');
      for (const build of older) radio(`build:${build.id}`, '');
      add.separator();
      add.item({
        text: 'Forget earlier builds', hint: 'What you see becomes the start', value: 'forget',
        onChoose: () => void forget(),
      });
    },
  });
  since.button.title = 'What the slides are compared with';
  const note = document.createElement('span');
  note.className = 'sw-note';
  note.dataset.testid = 'since-note';
  sentence.append(word, since.wrap, note);

  const seen = document.createElement('button');
  seen.slot = 'changes-actions';
  seen.dataset.testid = 'mark-seen';
  seen.textContent = '\u2713 Mark as seen';
  seen.title = 'Compare later builds with what you see now, until you mark again';
  viewer.append(sentence, seen);

  /** Address of the state to compare with, or null when there is none. */
  const baseUrl = () => {
    if (mode === 'base') return state.baseFolder ? `${api}base/${name}` : null;
    const snapshot = target();
    return snapshot ? snapshotUrl(snapshot.id) : null;
  };

  // With a spotlight program on the server, the lightbox dims what did not change.
  if (watch.spotlight) {
    viewer.spotlight = async ({ page, basePage }) => {
      const against = mode === 'base' ? (state.baseFolder ? 'base' : null) : target()?.id;
      if (against === null || against === undefined) return null;
      try {
        return readSpotlight(await getJson(
          `${api}spotlight?file=${name}&head=${state.head.id}&against=${against}&page=${page}&basePage=${basePage}`));
      } catch {
        return null;
      }
    };
  }

  const apply = () => {
    // A choice whose state is gone (an old build fell out, the earlier builds were forgotten,
    // the server started anew): back to the default.
    const known = mode === 'last' || mode === 'start' || (mode === 'base' && state.baseFolder)
      || (mode === 'seen' && state.pinned) || (mode.startsWith('build:') && target());
    if (!known) mode = fallback();
    since.button.dataset.mode = mode;
    const words = document.createElement('span');
    words.className = 'text';
    words.textContent = phrase(mode);
    since.button.replaceChildren(words);
    since.button.insertAdjacentHTML('beforeend', CARET);
    note.textContent = mode === 'last' && !state.previous ? 'none yet: they show after your next build'
      : mode === 'seen' && !state.pinned ? 'nothing marked as seen yet' : '';
    note.hidden = note.textContent === '';
    seen.disabled = mode === 'seen' && state.pinned?.id === state.head.id;
    // Roughly how long ago; the exact time on request.
    if (following) {
      const dot = document.createElement('span');
      dot.className = 'live';
      status.replaceChildren(dot, 'Following builds');
      status.title = `Shows whichever PDF of the folder you build next. This one was built ${fullTime(state.head.time)}.`;
    } else {
      status.textContent = `Built ${ago(state.head.time)}`;
      status.title = `Built ${fullTime(state.head.time)}`;
    }
    const url = baseUrl();
    // Named before it is set: the comparison starts with it.
    viewer.baseCacheKey = mode === 'base' ? null : target()?.hash ?? null;
    viewer.base = url;
    if (announce !== null && url === null) {
      viewer.notify('Rebuilt');
      announce = null;
    }
  };

  function choose(value) {
    mode = value;
    remember();
    announce = null;
    apply();
  }
  // Marking as seen is the server's pin under a plainer name.
  seen.addEventListener('click', async () => {
    try {
      state = await getJson(`${api}pin?file=${name}&id=${state.head.id}`, { method: 'POST' });
      choose('seen');
    } catch {
      viewer.notify('This state could not be marked as seen.');
    }
  });
  async function forget() {
    try {
      state = await getJson(`${api}reset?file=${name}`, { method: 'POST' });
      choose(fallback());
      viewer.notify('Earlier builds forgotten. This state is the new start.');
    } catch {
      viewer.notify('The earlier builds could not be forgotten.');
    }
  }
  viewer.addEventListener('changes', (event) => {
    if (announce === null || !event.detail.complete) return;
    const against = mode === 'last' ? '' : ` ${phrase(mode)}`;
    viewer.notify(`Rebuilt: ${summary(event.detail.counts)}${against}`);
    announce = null;
  });

  // One rebuild at a time; a notice that arrives meanwhile is taken up afterwards.
  let busy = false;
  let again = false;
  const refresh = async () => {
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      const next = await readState();
      if (next.head.id !== state.head.id) {
        // The grid stays where it is; the new version takes the place of the old one.
        const before = viewer.cacheKey;
        viewer.cacheKey = next.head.hash ?? null;
        if (!(await viewer.reload(snapshotUrl(next.head.id)))) viewer.cacheKey = before;
        else {
          state = next;
          announce = next.head.time;
          apply();
        }
      } else {
        // The same build, but what is kept may have changed (a reset in another window).
        state = next;
        apply();
      }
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
    documents?.refill();
  });
  events.addEventListener('files', () => documents?.refill());
  // The ages shown go on; not under an open menu.
  setInterval(() => { if (!since.menu.matches(':popover-open')) apply(); }, 30000);
  // After a lost connection the browser connects again; catch up on what was missed.
  events.addEventListener('open', () => void refresh());
  apply();
}

/** How thick the pile of the PDF with the most pages is, in pixels: a little less than the gap between cards. */
const PILE_MOST = 14;

/**
 * Thickness of a card's pile in pixels, against the PDF with the most pages in the folder:
 * that one is `PILE_MOST` thick, the others by the cube root of their share. The middle way,
 * chosen against the square root and the logarithm: a deck of 1000 pages stands out from one
 * of 500 (14 and 11 px), and solutions of 90 pages from sheets of 20 (6 and 4 px). None for a
 * single page.
 */
export const pileThickness = (pages, most) => (!pages || pages <= 1 || !most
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
/** Width of a card, and the gap between cards and between trays. */
const CARD_WIDTH = 200;
const GAP = 16;

/**
 * The PDFs of the watched folder on shelves, one per course, each PDF as a card with its
 * first page, for a page opened without ?file=.
 * @param {{ api: string, name?: string }} watch
 * @param {(url: string, width: number, key?: string) => Promise<{ canvas: HTMLCanvasElement, pages: number, kept: boolean } | null>} [renderCover]
 * @param {(bytes: number) => string} [formatSize] how the viewer writes the size of a file
 */
export function showIndex(watch, renderCover, formatSize) {
  const { api } = watch;
  const name = watch.name || 'Watched PDFs';
  document.title = `${name} · PDFs`;
  // Back from a PDF: its card is shown and outlined for a moment, once; a reload does not repeat it.
  const from = new URLSearchParams(window.location.search).get('from');
  if (from !== null) history.replaceState(history.state, '', './');
  let outlineUntil = from === null ? 0 : Date.now() + 2000;
  let shownFrom = false;
  const main = document.createElement('main');
  main.id = 'watch-index';
  const style = document.createElement('style');
  style.textContent = `
    body { background: light-dark(oklch(0.935 0.004 250), #0b0c0f); color: light-dark(#161a1f, #eceef1); font-size: 13px; }
    #watch-index { max-width: 1800px; margin: 0 auto; padding: 20px 20px 40px;
      --sheet: light-dark(#fff, #1e2126); --edge: light-dark(rgb(22 26 31 / 0.3), rgb(255 255 255 / 0.24));
      --page-edge: light-dark(rgb(22 26 31 / 0.16), rgb(255 255 255 / 0.12));
      --rule: light-dark(rgb(22 26 31 / 0.14), rgb(255 255 255 / 0.13)); --mat: light-dark(#dfe3e9, #14161a);
      --strip: light-dark(#eceff3, #2a2e35); --tray: light-dark(#d8dde4, #17191e); --accent: light-dark(#0f5fd0, #74adff); --fresh: light-dark(#946200, #f5c211);
      --lift: 0 1px 2px rgb(16 24 40 / 0.12); }
    #watch-index header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; margin: 0 0 18px; }
    #watch-index h1 { font-size: 18px; margin: 0; }
    #watch-index .folder { flex: 1; min-width: 0; opacity: 0.7; overflow-wrap: anywhere; }
    #watch-index .follow { flex: none; padding: 7px 12px; border-radius: 8px; background: var(--accent);
      color: light-dark(#fff, #0b0c0f); font-weight: 600; text-decoration: none; }
    /* Each course on a tray; trays as wide as their cards, side by side where they fit. */
    #watch-index .shelves { display: flex; flex-wrap: wrap; align-items: flex-start; gap: ${GAP}px; }
    #watch-index .shelf { flex: 0 1 auto; min-width: 0; max-width: 100%; box-sizing: border-box;
      padding: 9px 14px 16px 12px; border-radius: 12px; background: var(--tray); }
    #watch-index .shelf.bare { padding: 0; background: none; }
    /* The heading takes the tray's width and never widens it. */
    #watch-index .shelf-head { display: flex; align-items: baseline; gap: 8px; width: 0; min-width: 100%; margin: 0 0 9px; }
    #watch-index .shelf-head h2 { flex: none; font-size: 15px; margin: 0; }
    #watch-index .shelf-head .about { flex: 1; min-width: 0; opacity: 0.7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #watch-index .shelf-head .shelf-fresh { flex: none; color: var(--fresh); font-size: 11.5px; font-weight: 600; }
    #watch-index ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: ${GAP}px; }
    #watch-index ul > li { flex: none; width: ${CARD_WIDTH}px; }
    /* A card is a pile of pages, thicker for more pages; set per card. Shadows take no room. */
    #watch-index li { --pile: 0 0 transparent; }
    #watch-index li > a { display: flex; flex-direction: column; color: inherit; text-decoration: none;
      background: var(--sheet); box-shadow: 0 0 0 1px var(--edge), var(--pile), var(--lift);
      transition: box-shadow 0.16s ease, transform 0.16s ease; }
    #watch-index li > a:hover { transform: translateY(-2px);
      box-shadow: 0 0 0 1px var(--edge), var(--pile), 0 8px 20px -4px rgb(16 24 40 / 0.3); }
    #watch-index li > a:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--accent), var(--pile); }
    #watch-index .cover { aspect-ratio: 16 / 9; display: flex; justify-content: center; overflow: hidden; background: var(--mat); }
    #watch-index .cover canvas { display: block; height: 100%; width: auto; max-width: 100%; object-fit: contain;
      box-shadow: 0 0 0 1px var(--rule); }
    #watch-index .cover.upright canvas { width: 100%; height: auto; align-self: flex-start; box-shadow: none; }
    #watch-index .caption { display: flex; flex-direction: column; gap: 2px; padding: 7px 9px 8px;
      border-top: 1px solid var(--rule); background: var(--strip); }
    #watch-index .name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #watch-index .info { opacity: 0.75; font-size: 11.5px; font-variant-numeric: tabular-nums;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* Built within the hour: the label strip says so, in the colour the viewer uses for changes. */
    #watch-index .fresh .caption { background: color-mix(in srgb, var(--fresh) 18%, var(--sheet)); }
    #watch-index .fresh .info { color: var(--fresh); opacity: 1; font-weight: 600; }
    #watch-index li > a.came-from { outline: 3px solid var(--accent); outline-offset: 3px; }`;
  document.head.append(style);
  document.body.append(main);

  /** The last answer of the server. */
  let listing = null;
  // Covers by name and build time: made once, one after the other, in the order of the shelves.
  const covers = new Map();
  const keyOf = (file) => `${file.name}@${file.time}`;
  /** The cover of a PDF's build; while that is made, the one of the build before. */
  const coverOf = (file) => covers.get(keyOf(file))
    ?? [...covers].find(([key, value]) => value && key.startsWith(`${file.name}@`))?.[1] ?? null;
  const pagesOf = (file) => file.pages ?? coverOf(file)?.pages ?? 0;
  const byNameOf = () => new Map(listing.files.map((file) => [file.name, file]));

  const info = (file) => {
    const pages = pagesOf(file);
    return [
      ago(file.time),
      pages ? `${pages} ${pages === 1 ? 'page' : 'pages'}` : '',
      file.size && formatSize ? formatSize(file.size) : '',
      file.builds ? `${file.builds} ${file.builds === 1 ? 'rebuild' : 'rebuilds'}` : '',
    ].filter(Boolean).join(' · ');
  };
  /** A picture in its frame: a page in landscape shows whole, of an upright page the top. */
  const frame = (box, canvas) => {
    box.classList.toggle('upright', canvas.height > canvas.width);
    box.replaceChildren(canvas);
  };
  /** The link to one PDF: the room for its picture and a caption with its kind. */
  const linkTo = (entry, file) => {
    const link = document.createElement('a');
    link.href = addressOf(file.name);
    link.title = `${file.name}, built ${clock(file.time)}`;
    link.dataset.name = file.name;
    link.classList.toggle('fresh', isFresh(file));
    link.classList.toggle('came-from', file.name === from && Date.now() < outlineUntil);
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
  /** Pages of the PDF with the most pages in the folder, as far as known. */
  let most = 0;
  const card = (entry, file) => {
    const item = document.createElement('li');
    const thickness = pileThickness(pagesOf(file), most);
    item.dataset.pile = String(thickness);
    item.style.setProperty('--pile', pileShadows(thickness));
    item.dataset.name = file.name;
    item.classList.toggle('fresh', isFresh(file));
    const link = linkTo(entry, file);
    item.append(link);
    const cover = coverOf(file);
    if (cover) frame(link.querySelector('.cover'), cover.canvas);
    return item;
  };
  const headOf = (shelf, files) => {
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
  };

  /** Lays out everything anew from the last answer and the covers made so far. */
  const build = () => {
    if (!listing) return;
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
    most = Math.max(0, ...listing.files.map(pagesOf));
    const byName = byNameOf();
    const shelves = listing.shelves.map((shelf) => {
      const section = document.createElement('section');
      section.className = 'shelf';
      section.dataset.key = shelf.key ?? '';
      const files = shelf.entries.map((entry) => byName.get(entry.name)).filter(Boolean);
      // PDFs that share nothing with each other need no heading nor tray when there is nothing else.
      if (shelf.key !== null || listing.shelves.length > 1) section.append(headOf(shelf, files));
      else section.classList.add('bare');
      const list = document.createElement('ul');
      list.append(...shelf.entries.filter((entry) => byName.has(entry.name)).map((entry) => card(entry, byName.get(entry.name))));
      section.append(list);
      return section;
    });
    const all = document.createElement('div');
    all.className = 'shelves';
    all.append(...shelves);
    main.replaceChildren(header, all);
    if (from !== null && !shownFrom) {
      shownFrom = true;
      const link = main.querySelector(`a[data-name="${CSS.escape(from)}"]`);
      link?.closest('li').scrollIntoView({ block: 'center' });
      setTimeout(() => {
        outlineUntil = 0;
        for (const each of main.querySelectorAll('.came-from')) each.classList.remove('came-from');
      }, Math.max(0, outlineUntil - Date.now()));
    }
  };
  /** Puts a new cover into the card of its PDF. */
  const place = (file) => {
    const link = main.querySelector(`a[data-name="${CSS.escape(file.name)}"]`);
    const cover = coverOf(file);
    if (!link || !cover) return;
    link.querySelector('.info').textContent = info(file);
    frame(link.querySelector('.cover'), cover.canvas);
  };
  let wanted = [];
  let drawing = false;
  const draw = async () => {
    if (drawing || !renderCover) return;
    drawing = true;
    try {
      for (;;) {
        const next = wanted.find((file) => !covers.has(keyOf(file)));
        if (!next) break;
        const key = keyOf(next);
        // Kept under the hash of the bytes: only a PDF that was built since is rendered.
        const cover = await renderCover(encodeURIComponent(next.name), 440, next.hash).catch(() => null);
        if (cover?.kept) cover.canvas.dataset.kept = 'true';
        covers.set(key, cover);
        for (const [old] of covers) if (old !== key && old.startsWith(`${next.name}@`)) covers.delete(old);
        place(next);
      }
    } finally {
      drawing = false;
    }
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
    const byName = byNameOf();
    wanted = listing.shelves.flatMap((shelf) => shelf.entries.map((entry) => byName.get(entry.name)).filter(Boolean));
    build();
    void draw();
  };
  void render();
  const events = new EventSource(`${api}events`);
  events.addEventListener('change', render);
  events.addEventListener('files', render);
  // The ages in the cards go on.
  setInterval(render, 60000);
}

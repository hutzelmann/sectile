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
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return `${Math.round(minutes / (24 * 60))} d ago`;
}

const FOLLOW = '?follow';
const addressOf = (name) => `?file=${encodeURIComponent(name)}`;

/**
 * The choice of the PDF shown, for the changes bar: the PDFs of the folder, the one built
 * last first, and "latest build", which keeps to whatever is built.
 */
function deckChoice(api, file, following) {
  const select = document.createElement('select');
  select.slot = 'changes-actions';
  select.dataset.testid = 'deck-choice';
  select.title = 'The PDF shown. "Latest build" changes to whichever PDF is built.';
  select.setAttribute('aria-label', 'PDF shown');
  const fill = async () => {
    let listing;
    try {
      listing = await recent(api);
    } catch {
      return;
    }
    const option = (value, text) => {
      const item = document.createElement('option');
      item.value = value;
      item.textContent = text;
      return item;
    };
    const group = document.createElement('optgroup');
    group.label = 'Built last first';
    group.append(...listing.files.map((item) => option(addressOf(item.name), `${item.name} · ${ago(item.time)}`)));
    select.replaceChildren(option(FOLLOW, following ? `Latest build: ${file}` : 'Latest build (follow)'), group);
    select.value = following ? FOLLOW : addressOf(file);
  };
  select.addEventListener('change', () => window.location.assign(select.value));
  // Do not rebuild the list under an open menu.
  let open = false;
  select.addEventListener('focus', () => { open = true; });
  select.addEventListener('blur', () => { open = false; void fill(); });
  void fill();
  return { select, refill: () => { if (!open) void fill(); } };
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

  let state;
  try {
    state = await readState();
  } catch {
    // Not a PDF the server knows (yet): let the viewer say what it cannot show.
    viewer.src = file;
    return;
  }
  viewer.src = snapshotUrl(state.head.id);

  // What to compare with: 'previous', 'start', 'pinned', 'base', or 'build:<id>'.
  let mode = state.baseFolder ? 'base' : 'previous';
  /** Time of a rebuild whose result is still to be told. */
  let announce = null;

  const select = document.createElement('select');
  select.slot = 'changes-actions';
  select.dataset.testid = 'compare-with';
  select.title = 'What the slides are compared with';
  select.setAttribute('aria-label', 'Compare with');
  const pin = document.createElement('button');
  pin.slot = 'changes-actions';
  pin.dataset.testid = 'pin';
  pin.textContent = 'Pin this state';
  pin.title = 'Keep the state shown now to compare later builds with it';
  const reset = document.createElement('button');
  reset.slot = 'changes-actions';
  reset.dataset.testid = 'reset-states';
  reset.textContent = 'Reset';
  reset.title = 'Forget the earlier builds and the pin: the state shown now becomes the start, and nothing counts as changed until the next build';
  const built = document.createElement('span');
  built.slot = 'changes-actions';
  built.dataset.testid = 'built';
  // One watched file leaves nothing to choose.
  const decks = watch.file ? null : deckChoice(api, file, following);
  viewer.append(...(decks ? [decks.select] : []), built, select, pin, reset);

  /** Address of the state to compare with, or null when there is none. */
  const baseUrl = () => {
    if (mode === 'base') return state.baseFolder ? `${api}base/${name}` : null;
    const target = mode === 'previous' ? state.previous
      : mode === 'start' ? state.start
        : mode === 'pinned' ? state.pinned
          : state.builds.find((build) => `build:${build.id}` === mode);
    return target ? snapshotUrl(target.id) : null;
  };

  // With a spotlight program on the server, the lightbox dims what did not change.
  if (watch.spotlight) {
    viewer.spotlight = async ({ page, basePage }) => {
      const target = mode === 'base' ? (state.baseFolder ? 'base' : null)
        : mode === 'previous' ? state.previous?.id : mode === 'start' ? state.start.id
          : mode === 'pinned' ? state.pinned?.id : mode.slice('build:'.length);
      if (target === null || target === undefined) return null;
      try {
        return readSpotlight(await getJson(
          `${api}spotlight?file=${name}&head=${state.head.id}&against=${target}&page=${page}&basePage=${basePage}`));
      } catch {
        return null;
      }
    };
  }

  const apply = () => {
    // An older build that fell out of the ring: back to the default.
    if (mode.startsWith('build:') && !state.builds.some((build) => `build:${build.id}` === mode)) mode = 'previous';
    const options = [
      ...(state.baseFolder ? [['base', 'Base folder']] : []),
      ['previous', state.previous ? `Previous build (${clock(state.previous.time)})` : 'Previous build (none yet)'],
      ['start', `Start of session (${clock(state.start.time)})`],
      ['pinned', state.pinned ? `Pinned (${clock(state.pinned.time)})` : 'Pinned (nothing pinned)'],
    ];
    // Older builds that are still kept, newest first.
    const named = new Set([state.head.id, state.start.id, state.previous?.id, state.pinned?.id]);
    for (const build of [...state.builds].reverse()) {
      if (!named.has(build.id)) options.push([`build:${build.id}`, `Build of ${clock(build.time, true)}`]);
    }
    select.replaceChildren(...options.map(([value, text]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = `Compare with: ${text}`;
      option.disabled = value === 'pinned' && !state.pinned;
      return option;
    }));
    select.value = mode;
    built.textContent = state.previous ? `Built ${clock(state.head.time)}` : 'Watching';
    const url = baseUrl();
    viewer.base = url;
    if (announce !== null && url === null) {
      viewer.notify(`Rebuilt ${clock(announce)}`);
      announce = null;
    }
  };

  select.addEventListener('change', () => {
    mode = select.value;
    announce = null;
    apply();
  });
  pin.addEventListener('click', async () => {
    try {
      state = await getJson(`${api}pin?file=${name}&id=${state.head.id}`, { method: 'POST' });
      mode = 'pinned';
      apply();
    } catch {
      viewer.notify('This state could not be pinned.');
    }
  });
  reset.addEventListener('click', async () => {
    try {
      state = await getJson(`${api}reset?file=${name}`, { method: 'POST' });
      mode = state.baseFolder ? 'base' : 'previous';
      announce = null;
      apply();
      viewer.notify('Earlier builds forgotten. This state is the new start.');
    } catch {
      viewer.notify('The earlier builds could not be reset.');
    }
  });
  viewer.addEventListener('changes', (event) => {
    if (announce === null || !event.detail.complete) return;
    const against = mode === 'previous' ? '' : ' against what you compare with';
    viewer.notify(`Rebuilt ${clock(announce)}: ${summary(event.detail.counts)}${against}`);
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
        if (await viewer.reload(snapshotUrl(next.head.id))) {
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
  events.addEventListener('change', (event) => {
    if (JSON.parse(event.data).file === file) {
      // Built again itself: it is the latest, stay.
      clearTimeout(leave);
      void refresh();
    } else if (following) {
      // A build may write several PDFs; go to the last of them once it is quiet.
      clearTimeout(leave);
      leave = setTimeout(() => window.location.replace(FOLLOW), 1500);
    }
    decks?.refill();
  });
  events.addEventListener('files', () => decks?.refill());
  // After a lost connection the browser connects again; catch up on what was missed.
  events.addEventListener('open', () => void refresh());
  apply();
}

/**
 * The PDFs of the watched folder as cards with their first page, the one built last first,
 * for a page opened without ?file=.
 * @param {{ api: string }} watch
 * @param {(url: string, width: number) => Promise<{ canvas: HTMLCanvasElement, pages: number } | null>} [renderCover]
 */
export function showIndex(watch, renderCover) {
  const { api } = watch;
  document.title = 'sectile watch';
  const main = document.createElement('main');
  main.id = 'watch-index';
  const style = document.createElement('style');
  style.textContent = `
    body { background: light-dark(#d3d8df, #0b0c0f); color: light-dark(#161a1f, #eceef1); font-size: 13px; }
    #watch-index { max-width: 1500px; margin: 0 auto; padding: 20px 20px 40px; }
    #watch-index header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; margin: 0 0 16px; }
    #watch-index h1 { font-size: 18px; margin: 0; }
    #watch-index .folder { flex: 1; min-width: 0; opacity: 0.7; overflow-wrap: anywhere; }
    #watch-index .follow { flex: none; padding: 7px 12px; border-radius: 8px; background: light-dark(#0f5fd0, #74adff);
      color: light-dark(#fff, #0b0c0f); font-weight: 600; text-decoration: none; }
    #watch-index ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 16px;
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
    #watch-index li a { display: flex; flex-direction: column; color: inherit; text-decoration: none;
      background: light-dark(#fff, #1e2126);
      box-shadow: 0 0 0 1px light-dark(rgb(22 26 31 / 0.3), rgb(255 255 255 / 0.24)), 0 1px 2px rgb(16 24 40 / 0.12);
      transition: box-shadow 0.16s ease, transform 0.16s ease; }
    #watch-index li a:hover { transform: translateY(-2px);
      box-shadow: 0 0 0 1px light-dark(rgb(22 26 31 / 0.3), rgb(255 255 255 / 0.24)), 0 8px 20px -4px rgb(16 24 40 / 0.3); }
    #watch-index li a:focus-visible { outline: none; box-shadow: 0 0 0 3px light-dark(#0f5fd0, #74adff); }
    #watch-index .cover { aspect-ratio: 16 / 9; display: flex; justify-content: center; overflow: hidden;
      background: light-dark(#dfe3e9, #14161a); }
    #watch-index .cover canvas { display: block; height: 100%; width: auto; max-width: 100%; object-fit: contain;
      box-shadow: 0 0 0 1px light-dark(rgb(22 26 31 / 0.14), rgb(255 255 255 / 0.13)); }
    #watch-index .cover.upright canvas { width: 100%; height: auto; align-self: flex-start; box-shadow: none; }
    #watch-index .caption { display: flex; flex-direction: column; gap: 2px; padding: 7px 9px 8px;
      border-top: 1px solid light-dark(rgb(22 26 31 / 0.14), rgb(255 255 255 / 0.13)); background: light-dark(#eceff3, #2a2e35); }
    #watch-index .name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #watch-index .info { opacity: 0.75; font-size: 11.5px; font-variant-numeric: tabular-nums;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* Built within the hour: the label strip says so, in the colour the viewer uses for changes. */
    #watch-index li.fresh .caption { background: color-mix(in srgb, light-dark(#946200, #f5c211) 18%, light-dark(#fff, #1e2126)); }
    #watch-index li.fresh .info { color: light-dark(#946200, #f5c211); opacity: 1; font-weight: 600; }`;
  document.head.append(style);
  document.body.append(main);

  // Covers by name and build time: made once, one after the other, in the order of the list.
  const covers = new Map();
  let wanted = [];
  let drawing = false;
  const draw = async () => {
    if (drawing || !renderCover) return;
    drawing = true;
    try {
      for (;;) {
        const next = wanted.find((file) => !covers.has(`${file.name}@${file.time}`));
        if (!next) break;
        const key = `${next.name}@${next.time}`;
        const cover = await renderCover(encodeURIComponent(next.name), 440).catch(() => null);
        covers.set(key, cover);
        for (const [old] of covers) if (old !== key && old.startsWith(`${next.name}@`)) covers.delete(old);
        if (cover) place(next);
      }
    } finally {
      drawing = false;
    }
  };
  /** Puts what is known of a PDF's cover into its card. */
  const place = (file) => {
    const cover = covers.get(`${file.name}@${file.time}`)
      // While the new cover is made, the one of the build before stays.
      ?? [...covers].find(([key, value]) => value && key.startsWith(`${file.name}@`))?.[1];
    const item = [...main.querySelectorAll('li')].find((each) => each.dataset.name === file.name);
    if (!item || !cover) return;
    const box = item.querySelector('.cover');
    // Every card has the same picture area. A page in landscape shows whole, on a mat where
    // it is less wide than the area; of an upright page the top shows, which says what it is.
    box.classList.toggle('upright', cover.canvas.height > cover.canvas.width);
    box.replaceChildren(cover.canvas);
    item.querySelector('.info').textContent = info(file, cover.pages);
  };
  const info = (file, pages) => [
    ago(file.time),
    pages ? `${pages} ${pages === 1 ? 'page' : 'pages'}` : '',
    file.builds ? `${file.builds} ${file.builds === 1 ? 'rebuild' : 'rebuilds'}` : '',
  ].filter(Boolean).join(' · ');

  const render = async () => {
    let listing;
    try {
      listing = await recent(api);
    } catch {
      return;
    }
    const header = document.createElement('header');
    const heading = document.createElement('h1');
    heading.textContent = 'Watched PDFs';
    const folder = document.createElement('span');
    folder.className = 'folder';
    folder.textContent = listing.folder;
    header.append(heading, folder);
    const first = listing.files[0];
    if (first) {
      const follow = document.createElement('a');
      follow.className = 'follow';
      follow.dataset.testid = 'follow-latest';
      follow.href = FOLLOW;
      follow.textContent = `Follow latest build: ${first.name}`;
      follow.title = 'Shows whichever PDF is built last and changes to the next one you build.';
      header.append(follow);
    }
    const list = document.createElement('ul');
    for (const file of listing.files) {
      const item = document.createElement('li');
      item.dataset.name = file.name;
      if (Date.now() - file.time < 3600000) item.className = 'fresh';
      const link = document.createElement('a');
      link.href = addressOf(file.name);
      link.title = `${file.name}, built ${clock(file.time)}`;
      const cover = document.createElement('div');
      cover.className = 'cover';
      const caption = document.createElement('div');
      caption.className = 'caption';
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = file.name;
      const line = document.createElement('span');
      line.className = 'info';
      line.textContent = info(file, 0);
      caption.append(name, line);
      link.append(cover, caption);
      item.append(link);
      list.append(item);
    }
    if (listing.files.length === 0) folder.textContent += ' holds no PDF yet.';
    main.replaceChildren(header, list);
    wanted = listing.files;
    for (const file of wanted) place(file);
    void draw();
  };
  void render();
  const events = new EventSource(`${api}events`);
  events.addEventListener('change', render);
  events.addEventListener('files', render);
  // The ages in the cards go on.
  setInterval(render, 60000);
}

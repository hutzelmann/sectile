/*
 * The comparison with an earlier version of the deck. Installed with `viewer.use(changes())`;
 * it fires on the element `changes` (`ChangesDetail`) when the comparison has a result.
 */
import type { SpotlightProvider } from '../logic/spotlight.js';
import type { Extension } from '../../viewer/extension.js';
import { changesBar, removedPanel } from './bar.js';
import { decorate, mapColour } from './cards.js';
import { lightboxPart, Versions } from './lightbox.js';
import { ChangesState, type ChangesDetail, type Compare } from './state.js';
import { changesStyles } from './styles.js';


export interface ChangesExtension extends Extension {
  /** URL of the version compared with, or null. */
  base: string | null;
  /** Names the content of that version, to keep what was read of it. */
  baseCacheKey: string | null;
  /** Finds what changed within a slide, for the lightbox. */
  spotlight: SpotlightProvider | null;
  /** Show only the slides that changed against `base`. */
  only: boolean;
  /** Counts and page labels of what changed; null without `base` and while comparing. */
  readonly result: ChangesDetail | null;
}

export interface ChangesOptions {
  /** Brings what difftych found; without it the viewer compares text and pictures itself. */
  compare?: Compare;
  /** Says what else in a slide's text is no change; replaces the masking of citations. */
  normalize?: (text: string) => string;
}

export function changes(options: ChangesOptions = {}): ChangesExtension & { readonly state: ChangesState } {
  const state = new ChangesState(options.normalize, options.compare);
  const versions = new Versions(state);
  return {
    id: 'changes',
    styles: changesStyles,
    state,
    setup(viewer) {
      state.ctx = viewer;
      return () => state.close();
    },
    document: (deck, was) => state.document(deck, was),
    filter: () => (state.only && state.diff ? {
      frames: new Set(state.flagged),
      empty: 'No page changed against the earlier version.',
      lift: () => {
        state.only = false;
        state.ctx?.refresh();
      },
    } : null),
    lightbox: lightboxPart(state, versions, () => state.ctx),
    key: (event, where) => where === 'lightbox' && !!state.ctx?.lightbox && versions.key(event, state.ctx.lightbox),
    moved() {
      state.cursor = null;
    },
    bar: changesBar(state),
    panels: { removed: (host) => removedPanel(state, host) },
    decorate: (target) => decorate(state, target),
    mapColour: (target) => mapColour(state, target),
    get base() {
      return state.base;
    },
    set base(url) {
      if (url === state.base) return;
      state.base = url;
      state.rebase();
    },
    get baseCacheKey() {
      return state.baseKey;
    },
    set baseCacheKey(key) {
      state.baseKey = key;
    },
    get spotlight() {
      return state.spotlight;
    },
    set spotlight(provider) {
      state.spotlight = provider;
      state.ctx?.refresh();
    },
    get only() {
      return state.only;
    },
    set only(only) {
      if (only === state.only) return;
      state.only = only;
      state.ctx?.refresh({ keepPlace: true });
    },
    get result() {
      return state.result();
    },
  };
}

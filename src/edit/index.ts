/*
 * The editing extension: the reader corrects the names and levels of headings, removes
 * headings and starts sections, where they see them. Installed with `viewer.use(editing())`;
 * a viewer without it has nothing of this.
 *
 * Reading is the normal state: "Edit" in the toolbar begins editing of sections and tags alike,
 * "Done" in the line under the toolbar ends it. The PDF is never changed: its headings become
 * sections given from outside. After every change and every undo the element fires
 * `sectionsedit` (`SectionsEditDetail`), so that the page can keep the change.
 */
import type { Decoration, Extension, Target, ViewerContext } from '../viewer/extension.js';
import { toggleLevels } from './levels.js';
import { EditState, LEVELS } from './state.js';
import { editStyles } from './styles.js';
import { tagStyles } from './tagstyles.js';
import { TagWork } from './tags.js';
import { showAsk } from './tagask.js';
import { giveWay, toggleField } from './tagview.js';
import { PENCIL, begin, beginByHand, drawEntries, drawFoot, drawLine, end } from './view.js';

export type { SectionsEditDetail } from './state.js';

export interface EditingExtension extends Extension {
  /** True while the reader edits. */
  readonly active: boolean;
  /** Begins editing, as "Edit" does; nothing while no PDF is shown. */
  start(): void;
  /** Ends editing, as "Done" does. Changes stay. */
  stop(): void;
  /** Takes back the last change; false where there is none. */
  undo(): boolean;
}

function decorate(state: EditState, target: Target): Decoration | null {
  if (!state.on || !state.offered) return null;
  if (target.kind === 'slide' || target.as !== 'row') return null;
  const row = state.rows().find((each) => each.heading === target.heading);
  if (!row?.editable) return null;
  const words = `Change “${row.heading.title}” in the table of contents`;
  return { pieces: [{
    at: 'edge', class: 'edit-at-heading', icon: PENCIL, title: words, label: words,
    press: () => {
      state.menu = row.key;
      state.renaming = null;
      state.focus = { key: row.key, what: 'more' };
      state.showContents();
      state.ctx?.refresh({ keepPlace: true });
    },
  }] };
}

/** Ctrl+Z or Cmd+Z takes back, in reading as in editing; T opens the tag field, S starts a section at the page that has the focus, Shift+S opens the levels for it; Escape closes the field or the menu, then ends editing. */
function key(state: EditState, work: TagWork, event: KeyboardEvent): boolean {
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'z') return state.undo();
  if (!state.on) return false;
  const letter = event.ctrlKey || event.metaKey || event.altKey ? '' : event.key.toLowerCase();
  if (letter === 't') toggleField(work, true);
  else if (letter === 's' && state.offered) sectionKey(state, event);
  else if (event.key === 'Escape') escape(state, work);
  else return false;
  return true;
}

/** S on a page starts a section there; with Shift the level is chosen first, in the menu. */
function sectionKey(state: EditState, event: KeyboardEvent): void {
  const tile = event.composedPath().find((node) => node instanceof HTMLElement && node.matches('.tile')) as HTMLElement | undefined;
  const at = tile ? Number(tile.dataset.frame) : undefined;
  if (!event.shiftKey) state.startHere(at);
  else if (state.menu !== LEVELS) toggleLevels(state, at, tile ?? null);
}

/** Escape closes what is open, the innermost first: the tag field, a menu, then editing. */
function escape(state: EditState, work: TagWork): void {
  if (work.open) toggleField(work, false);
  else if (state.menu !== null) {
    // The menu of a row, or the one of the levels: its button has the focus again.
    state.focus = { key: state.menu, what: 'more' };
    state.menu = null;
    state.ctx?.refresh();
  } else end(state);
}

function setup(state: EditState, viewer: ViewerContext): () => void {
  state.ctx = viewer;
  const { element } = viewer;
  // The note of the viewer took an answer back: what was done since cannot be taken back over that.
  const forget = (event: Event) => { if ((event as CustomEvent<{ undone: boolean }>).detail.undone) state.forget(); };
  // A press beside an open menu closes it.
  const press = (event: Event) => {
    if (state.menu === null) return;
    const inside = event.composedPath().some((node) => node instanceof Element && node.matches('.edit-menu, .edit-more, .edit-level, .edit-ask, .edit-at-heading'));
    if (inside) return;
    state.menu = null;
    viewer.refresh();
  };
  element.addEventListener('sectionsanswer', forget);
  element.addEventListener('pointerdown', press);
  return () => {
    element.removeEventListener('sectionsanswer', forget);
    element.removeEventListener('pointerdown', press);
    state.on = false;
    state.ctx = null;
  };
}

export interface EditingOptions {
  /** Asked when the reader ends editing after a change: what the viewer's note says then, such
   *  as how the page keeps the changes; null for nothing. */
  afterDone?(): string | null;
}

export function editing(options: EditingOptions = {}): EditingExtension {
  const state = new EditState();
  const work = new TagWork(state);
  state.tagging = work;
  state.afterDone = options.afterDone ?? null;
  return {
    id: 'edit',
    styles: editStyles + tagStyles,
    setup: (viewer) => setup(state, viewer),
    document: (deck) => state.document(deck),
    decorate: (target) => decorate(state, target),
    key: (event, where) => where === 'grid' && key(state, work, event),
    answered: (said, back) => state.answered(said, back),
    keys: [
      ['`F2`', 'while editing, on a heading of the table of contents: renames it; `Enter` keeps, `Esc` leaves'],
      ['`T`', 'while editing: opens the field for the tags of the selected pages'],
      ['`S`', 'while editing, on a page: starts a section there, as “Section here” does at the first selected page'],
      ['`Shift` `S`', 'while editing, on a page: opens the levels for a heading there: part, chapter, section or below'],
      ['`Esc`', 'while editing: ends it, once no name is typed and no menu or field is open'],
      ['`Ctrl` `Z`', 'undoes the last change to the sections or tags'],
    ],
    // Said with what else the PDF cannot give: tags can be made here.
    missing: (deck) => (deck.model.tags.length === 0 ? [{ name: 'tags of your own', why: '“Edit” in the toolbar adds them.' }] : []),
    tapSelects: () => state.on,
    tool: {
      label: 'Edit', icon: PENCIL, title: 'Edit sections and tags. The PDF itself is not changed.', place: 'contents',
      pressed: () => state.on,
      press: () => { if (state.on) end(state); else if (state.deck) begin(state); },
    },
    bar: {
      label: 'Editing', icon: PENCIL, always: true,
      present: () => state.on,
      render: (host) => drawLine(state, host, work),
    },
    contents: {
      sections: true,
      // Where headings can be changed here, also the first is started here.
      byHand: () => (state.deck && state.offered ? () => beginByHand(state) : null),
      foot: (host) => drawFoot(state, host),
      entries: (host) => drawEntries(state, host),
      replaces: () => state.on && state.offered,
    },
    tags: {
      adds: true,
      all: () => state.on,
      foot: (host) => giveWay(work, host),
      // By hand: editing begins with the field open.
      byHand: () => (state.deck ? () => {
        if (!state.on) begin(state);
        state.focus = null;
        toggleField(work, true);
      } : null),
      // From the tag panel or the dialog for sections: editing begins, and the dialog for tags opens in its line.
      ask: () => {
        if (!state.on) begin(state);
        state.focus = null;
        showAsk(work);
      },
    },
    get active() { return state.on; },
    start() { if (state.deck && !state.on) begin(state); },
    stop() { end(state, false); },
    undo: () => state.undo(),
  };
}

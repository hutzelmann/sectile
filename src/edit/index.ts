/*
 * The editing extension: the reader corrects the names and levels of headings, removes
 * headings and starts sections, where they see them. Installed with `viewer.use(editing())`;
 * a viewer without it has nothing of this.
 *
 * Reading is the normal state: "Edit" at the foot of the table of contents begins editing,
 * "Done" in the line under the toolbar ends it. The PDF is never changed: its headings become
 * sections given from outside. After every change and every undo the element fires
 * `sectionsedit` (`SectionsEditDetail`), so that the page can keep the change.
 */
import type { Decoration, Extension, Target, ViewerContext } from '../viewer/extension.js';
import { EditState } from './state.js';
import { editStyles } from './styles.js';
import { PENCIL, PLUS, begin, drawEntries, drawFoot, drawLine, end } from './view.js';

export type { SectionsEditDetail } from './state.js';

export interface EditingExtension extends Extension {
  /** True while the reader edits. */
  readonly active: boolean;
  /** Begins editing, as "Edit" does; nothing where there is nothing to edit. */
  start(): void;
  /** Ends editing, as "Done" does. Changes stay. */
  stop(): void;
  /** Takes back the last change; false where there is none. */
  undo(): boolean;
}

function decorate(state: EditState, target: Target): Decoration | null {
  if (!state.on) return null;
  if (target.kind === 'slide') {
    // One handle per page: on its first step.
    if ((target.step ?? 0) > 0 || !state.canStart(target.frame)) return null;
    const { frame } = target;
    return { pieces: [{
      at: 'caption', class: 'edit-start-here', icon: PLUS, text: target.small ? undefined : 'Section',
      title: 'Start a section here', label: `Start a section at page ${frame.label}`, press: () => state.start(frame),
    }] };
  }
  if (target.as !== 'row') return null;
  const row = state.rows().find((each) => each.heading === target.heading);
  if (!row?.editable) return null;
  const words = `Change “${row.heading.title}” in the table of contents`;
  return { pieces: [{
    at: 'edge', class: 'edit-at-heading', icon: PENCIL, title: words, label: words,
    press: () => {
      state.menu = row.key;
      state.renaming = null;
      state.focus = { key: row.key, what: 'more' };
      // Opening the contents draws them; open already, they are drawn anew.
      if (state.ctx?.contents(true)) state.ctx.refresh({ keepPlace: true });
    },
  }] };
}

/** Ctrl+Z or Cmd+Z takes back, in reading as in editing; Escape closes the menu, then ends editing. */
function key(state: EditState, event: KeyboardEvent): boolean {
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'z') return state.undo();
  if (event.key !== 'Escape' || !state.on) return false;
  if (state.menu !== null) {
    state.focus = { key: state.menu, what: 'more' };
    state.menu = null;
    state.ctx?.refresh();
  } else end(state);
  return true;
}

function setup(state: EditState, viewer: ViewerContext): () => void {
  state.ctx = viewer;
  const { element } = viewer;
  // Sections that came anew from an answer or went: what was done before cannot be taken back over them.
  const forget = () => state.forget();
  // A press beside an open menu closes it.
  const press = (event: Event) => {
    if (state.menu === null) return;
    const inside = event.composedPath().some((node) => node instanceof Element && node.matches('.edit-menu, .edit-more, .edit-at-heading'));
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
  state.afterDone = options.afterDone ?? null;
  return {
    id: 'edit',
    styles: editStyles,
    setup: (viewer) => setup(state, viewer),
    document: (deck) => state.document(deck),
    decorate: (target) => decorate(state, target),
    key: (event, where) => where === 'grid' && key(state, event),
    bar: {
      label: 'Editing', icon: PENCIL, always: true,
      present: () => state.on,
      render: (host) => drawLine(state, host),
    },
    contents: {
      sections: true,
      foot: (host) => drawFoot(state, host),
      entries: (host) => drawEntries(state, host),
      replaces: () => state.on,
    },
    get active() { return state.on; },
    start() { if (state.offered && !state.on) begin(state); },
    stop() { end(state, false); },
    undo: () => state.undo(),
  };
}

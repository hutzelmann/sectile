/*
 * The marks extension: marks a host page lays over slides, with a legend the reader switches.
 * Installed with `viewer.use(marks())`; the viewer knows nothing of marks.
 *
 * It fires on the element `mark` (`MarkDetail`) when the reader activates a mark, which a page
 * may cancel to keep the viewer where it is, and `markkinds` (`MarkKindsDetail`) when the kinds
 * switched off changed. In the bar it has the slots `marks-start` and `marks-actions`.
 */
import type { Extension, Target, ViewerContext } from '../viewer/extension.js';
import { marksBar } from './bar.js';
import { lightboxPart } from './lightbox.js';
import { listPanel } from './list.js';
import { markStyles } from './styles.js';
import { decorateGroup, decorateSlide, mapColour } from './cards.js';
import type { Mark, MarkKind } from './logic.js';
import { MarkState } from './state.js';

export * from './logic.js';
export type { MarkDetail, MarkKindsDetail } from './state.js';

export interface MarksExtension extends Extension {
  /** The marks shown on the slides. Null (the default): no marks, and nothing of them is shown. */
  marks: readonly Mark[] | null;
  /** The legend of the kinds, most important first. */
  kinds: readonly MarkKind[] | null;
  /** Show only the slides that carry shown marks. */
  only: boolean;
  /** Kinds switched off, in the order of the legend. */
  get hidden(): string[];
  set hidden(kinds: readonly string[] | null);
  /** Marks whose label or step the PDF does not have; null while that is not known. */
  readonly unplaced: Mark[] | null;
  /** The marks on the slides of a range text (`1:01-2:06, 3:04`), all kinds, in document order. */
  in(range: string): Mark[];
}

export function marks(): MarksExtension & { readonly state: MarkState } {
  const state = new MarkState();
  return {
    id: 'marks',
    styles: markStyles,
    state,
    setup(viewer: ViewerContext) {
      state.ctx = viewer;
    },
    document() {
      state.stale();
    },
    moved(by) {
      if (by === 'reveal') state.cursor = null;
    },
    bar: marksBar(state),
    panels: { list: (host) => listPanel(state, host) },
    lightbox: lightboxPart(state),
    filter: () => (state.only && state.placed ? {
      frames: new Set(state.shown.keys()),
      empty: 'No slide carries a mark that is shown.',
      lift: () => {
        state.only = false;
        state.ctx?.refresh();
      },
    } : null),
    decorate: (target: Target) => (target.kind === 'slide' ? decorateSlide(state, target) : decorateGroup(state, target)),
    mapColour: (target: Target) => mapColour(state, target),
    get marks() {
      return state.list;
    },
    set marks(list) {
      state.list = list;
      state.changed();
    },
    get kinds() {
      return state.legend;
    },
    set kinds(kinds) {
      state.legend = kinds;
      state.changed();
    },
    get only() {
      return state.only;
    },
    set only(only) {
      if (only === state.only) return;
      state.only = only;
      state.ctx?.refresh({ keepPlace: true });
    },
    get hidden(): string[] {
      return state.ordered(state.hiddenKinds);
    },
    set hidden(kinds: readonly string[] | null) {
      state.setHidden(new Set((kinds ?? []).filter((kind) => typeof kind === 'string')));
    },
    get unplaced() {
      return state.placed ? [...state.placed.unplaced] : null;
    },
    in: (range) => state.in(range),
  };
}


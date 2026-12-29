/*
 * What the element and its controllers see of each other. A controller owns one concern and
 * reaches the others only through this: the element and, by their types, the controllers.
 */
import type { DocumentModel } from '../core/model.js';
import type { Address } from './address.js';
import type { Folds } from './folds.js';
import type { Missing } from './missing.js';
import type { Opening } from './opening.js';
import type { Panels } from './panels.js';
import type { Previews } from './previews.js';
import type { GridView } from './view.js';
import type { Scrolling } from './scroll.js';
import type { DeckMap } from './map.js';
import type { Navigate } from './navigate.js';
import type { Search } from './search.js';
import type { SlideText } from './textindex.js';
import type { Reload } from './reload.js';
import type { PdfDocument } from './document.js';
import type { Deck, Target } from './extension.js';
import type { Surfaces } from './surfaces.js';
import type { Trays } from './trays.js';
import type { Toolbar } from './toolbar.js';
import type { ExtensionHost } from './host.js';
import type { MinimapGeometry } from './minimap.js';
import type { SlideSelection } from './selection.js';
import type { Settings } from './settings.js';
import type { Tags } from './tags.js';
import type { Zoom } from './zoom.js';
import type { SectileViewer } from './viewer.js';

export interface ViewerParts {
  /** The element: its attributes, its shadow root and its events. */
  readonly host: SectileViewer;
  readonly address: Address;
  readonly tags: Tags;
  readonly panels: Panels;
  readonly zoom: Zoom;
  readonly previews: Previews;
  readonly selection: SlideSelection;
  readonly opening: Opening;
  readonly extensions: {
    closePanel(focus: boolean): boolean;
    /** Whether an extension says that a tap selects; that every tag shows on the cards. */
    tapSelects(): boolean;
    allTags(): boolean;
    tags(): ReturnType<ExtensionHost['tags']>;
    tagWays(): ReturnType<ExtensionHost['tagWays']>;
    keys(): ReturnType<ExtensionHost['keys']>;
    /** Their buttons in the toolbar, as they stand now. */
    tools(): ReturnType<ExtensionHost['tools']>;
    /** Offers a key to the extensions; true when one took it. */
    key(event: KeyboardEvent, where: 'grid' | 'lightbox'): boolean;
    /** Whether one takes what the dialog for sections did among its own steps. */
    answered(said: string, back: () => void): boolean;
    /** What begins making sections by hand, where an extension offers that for the PDF shown. */
    byHand(): (() => void) | null;
    /** Lifts their filters that hide this slide. */
    lift(frame: number): void;
    /** What they add to a slide or a group. */
    decorate(target: Target): ReturnType<ExtensionHost['decorate']>;
    /** What they cannot give for this PDF. */
    missing(deck: Deck): ReturnType<ExtensionHost['missing']>;
    /** Gives them the PDF shown now. */
    document(deck: Deck | null, was: Deck | null): void;
    mapColouring(model: DocumentModel): Partial<MinimapGeometry>;
    /** What their filters let through of the slides shown. */
    filters(): ReturnType<ExtensionHost['filters']>;
    /** Tells them that the reader moved in the grid. */
    moved(by: 'reveal' | 'wheel'): void;
  };
  readonly document: PdfDocument;
  readonly text: SlideText;
  readonly reload: Reload;
  readonly view: GridView;
  readonly scroll: Scrolling;
  readonly map: DeckMap;
  readonly settings: Settings;
  /** What extensions draw outside the grid: panels and their share of the bar. */
  readonly surfaces: Surfaces;
  readonly trays: Trays;
  readonly toolbar: Toolbar;
  readonly folds: Folds;
  readonly missing: Missing;
  readonly navigate: Navigate;
  /** A drawn value of a controller changed; `was` is what it was. */
  touch(key: string, was: unknown): void;
  readonly search: Search;
}

/**
 * The values of a controller that are drawn: a change of one says so, as the element's own
 * reactive properties do.
 */
export function drawn<T extends object>(parts: Pick<ViewerParts, 'touch'>, values: T): T {
  const held = { ...values };
  const state = {} as T;
  for (const key of Object.keys(values) as (keyof T & string)[]) {
    Object.defineProperty(state, key, {
      get: () => held[key],
      set: (value: T[typeof key]) => {
        const was = held[key];
        if (Object.is(value, was)) return;
        held[key] = value;
        parts.touch(key, was);
      },
    });
  }
  return state;
}

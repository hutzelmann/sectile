/*
 * The contract an extension of the viewer is written against. An extension is a plain object;
 * what exists many times on screen it describes as data, which the viewer draws, and for what
 * exists once it gets an empty element to fill. Types only, and no type of a UI library.
 */
import type { DocumentModel, Frame, Heading, PageTag, RawOutlineItem } from '../core/model.js';

/** Draws into an element of the viewer. Called on every update of the viewer while the place
 *  is shown; it must be cheap when nothing changed. The viewer empties the element when the
 *  place goes away. */
export type Surface = (host: HTMLElement) => void;

export interface Extension {
  /** Names it. Also names its slots in the bar (`<id>-start`, `<id>-actions`), its test ids
   *  and what it keeps in the browser. */
  readonly id: string;
  /** CSS for everything it draws. Adopted into the shadow roots of viewer and lightbox. In it
   *  `var(--sectile-…)` of a colour is the colour in use: the page's, else the default. */
  readonly styles?: string;
  /** Called once by `use()`. May return what undoes it. */
  setup?(viewer: ViewerContext): void | (() => void);
  /** The slides are known, the outline grew, the PDF was reloaded (`was`: the one before, open
   *  until this call returns), or the PDF went (null). */
  document?(deck: Deck | null, was: Deck | null): void;
  /** The slides it lets through, or null for all. The grid shows what search and every
   *  extension let through. */
  filter?(): Filter | null;
  /** What it draws on a card, a pile or a heading that is in view. */
  decorate?(target: Target): Decoration | null;
  /** Its colour for a slide or pile on the map, as a CSS value, or null. Several colours share
   *  the box. Colours of the theme are named as in `styles`: `var(--sectile-tone-info)`. */
  mapColour?(target: Target): string | null;
  /** Its section of the bar under the toolbar. */
  readonly bar?: BarSection;
  /** Its panels, shown in the row of popovers; opened with `viewer.panel(name)`. */
  readonly panels?: Readonly<Record<string, Surface>>;
  /** What it adds to the lightbox. */
  readonly lightbox?: LightboxPart;
  /** What it adds to the table of contents. */
  readonly contents?: ContentsPart;
  /** What it adds to the tags. */
  readonly tags?: TagsPart;
  /** Its button in the toolbar, such as the way into a mode of its own. */
  readonly tool?: ToolPart;
  /** True: for as long as it says so, a tap with a finger on a card selects or deselects it
   *  instead of enlarging the page. */
  tapSelects?(): boolean;
  /** The viewer went to a slide (`goTo`, a link, the contents, an extension's `reveal`), or
   *  the reader turned the wheel or pointed into the map. For an extension that steps through slides:
   *  where it was no
   *  longer holds. */
  moved?(by: 'reveal' | 'wheel'): void;
  /** A key was pressed and no text is being typed. True: it is handled. Asked before the
   *  viewer's own keys. */
  key?(event: KeyboardEvent, where: 'grid' | 'lightbox'): boolean;
  /** Sections came or went through the viewer's dialog: `said` says what happened, `back` takes
   *  it back. True: the extension says it and takes it back among its own steps, and the viewer
   *  shows no note with "Undo" for it. */
  answered?(said: string, back: () => void): boolean;
  /** Its rows of the table of keys in "About this PDF": the keys, then what they do. A word
   *  between backticks is drawn as a key. */
  readonly keys?: readonly (readonly [keys: string, does: string])[];
  /** What of its features the PDF shown cannot give, listed in the panel that says what is
   *  missing. Asked when the document changes. */
  missing?(deck: Deck): readonly MissingFeature[];
}

/** What an extension adds to the table of contents. */
export interface ContentsPart {
  /** Drawn at the foot of the table of contents, below the entries and in view while they scroll. */
  foot?: Surface;
  /** Drawn in the place of the viewer's entries, for as long as `replaces` says so. */
  entries?: Surface;
  /** True: the extension draws the entries itself. */
  replaces?(): boolean;
  /** True: it offers the way to change sections itself; the viewer's own entry for that at the
   *  foot is not drawn. */
  readonly sections?: boolean;
  /** Asked where the PDF shown has no sections: what begins making them by hand here, or null
   *  where that cannot be. With it the dialog for sections first offers both ways, by hand and
   *  with an assistant, and calls it once the dialog has closed for the first. */
  byHand?(): (() => void) | null;
}

/** A button in the toolbar; `label` is its name, and its word where words show. Its test id is `<id>-tool`. */
export interface ToolPart {
  label: string;
  /** Name of one of the viewer's icons, or SVG markup. */
  icon: string;
  /** Said to a pointer that rests on it; default: the label. */
  title?: string;
  /** `contents`: it stands beside the button of the table of contents, for what works on the headings. Default: after the viewer's tools for the view. */
  place?: 'contents';
  /** True: it is drawn as pressed, such as while its mode is on. */
  pressed?(): boolean;
  press(): void;
}
/** What an extension adds to the tags: a way to make them. */
export interface TagsPart {
  /** True: tags can be added, so the tag button stands also for a PDF without tags. */
  readonly adds?: boolean;
  /** Drawn at the foot of the tag panel, below the chips. */
  foot?: Surface;
  /** True: every card shows the edge of all its tags, as if each were pinned. */
  all?(): boolean;
  /** Asked while the tag panel is open: what begins adding tags by hand here, or null where that
   *  cannot be. With it and `ask` the panel offers both ways, by hand and with an assistant. */
  byHand?(): (() => void) | null;
  /** Opens its own way to get tags from an assistant: the dialog for sections then offers to go there. */
  ask?(): void;
}

/** A feature an extension could give with another PDF. */
export interface MissingFeature {
  /** What the reader would get, as in "filters by kind of slide". */
  name: string;
  /** Why not, in plain words: what the PDF would have to hold. */
  why: string;
  /** A prompt for an assistant that can supply it, when there is one. */
  prompt?(): string;
}

export type Target =
  /** A card or a box of the map. `step` is null where it stands for the whole slide. `small`:
   *  it has no room for words. */
  | { kind: 'slide'; frame: Frame; step: number | null; small: boolean }
  /** A pile, a folder tab, the name of a group or a heading row. `frames` are the slides it
   *  stands for: those in the pile, else all under the heading. `folded` says whether they
   *  are hidden. */
  | { kind: 'group'; heading: Heading; frames: readonly Frame[]; folded: boolean;
      as: 'pile' | 'tab' | 'name' | 'row' };

export interface Decoration {
  /** Class names for the card itself. */
  class?: string;
  /** `data-*` attributes for the card itself, without the prefix. */
  data?: Readonly<Record<string, string>>;
  /** Words added to the card's accessible name. */
  label?: string;
  pieces?: readonly Piece[];
}

/** One element the core draws for the extension. */
export interface Piece {
  /** `strip`: along the left edge of the picture. `picture`: over the picture. `caption`: in
   *  the caption, after the title. `edge`: along the bottom of the card; of a heading row, at
   *  the end of the row and outside the button that folds its section. */
  at: 'strip' | 'picture' | 'caption' | 'edge';
  class: string;
  text?: string;
  /** Name of one of the viewer's icons, or SVG markup. */
  icon?: string;
  title?: string;
  /** Accessible name. A piece without one, and without `press`, is hidden from assistive
   *  technology. */
  label?: string;
  data?: Readonly<Record<string, string>>;
  style?: string;
  /** The element drawn, where it has no `press`; default `span`. */
  element?: 'span' | 'i' | 'b';
  /** Pieces inside this one; their `at` is ignored. */
  parts?: readonly Piece[];
  /** Makes it a button. */
  press?(event: MouseEvent): void;
  /** For a button that opens a panel. */
  expanded?: boolean;
}

export interface Filter {
  frames: ReadonlySet<number>;
  /** Said in the empty grid when this filter left nothing and no query is typed. */
  empty?: string;
  /** The viewer has to show a slide this filter hides: switch the filter off, at once. */
  lift?(): void;
}

export interface BarSection {
  /** The name of its group in the bar, and of the bar's button where it is the only section. */
  label: string;
  /** Its word in the button's name where the bar holds several; else `label`. */
  name?: string;
  /** Where the section stands among the others, the lower the earlier; default 100. Equal
   *  ones stand in the order installed. */
  order?: number;
  /** Shown on the bar's button in the toolbar, which the core draws from the sections. */
  icon: string;
  /** False: the section has nothing to show. */
  present(): boolean;
  /** True: while it has something to show, the section shows whether or not the reader has
   *  the bar open, and it has no share in the bar's button. */
  readonly always?: boolean;
  /** The number on the bar's button in the toolbar. */
  count?(): number | null;
  /** Words after the name of the bar's button, such as what is switched off. */
  note?(): string;
  render: Surface;
}

export interface Position { frame: number; step: number }

/** The page shown enlarged or presented, see the `pagechange` event and `SectileViewer.current`. */
export interface ShownPage {
  /** Index of the frame in the document model. */
  frameIndex: number;
  /** Overlay step, 0-based. */
  step: number;
  /** 0-based page index, counted through all PDFs shown, as in `select`. */
  pageIndex: number;
  /** PDF page label. */
  pageLabel: string;
  /** The number the page's card shows. */
  number: string;
  /** From a bookmark or a sections list. */
  title: string | null;
  /** Read from the page itself; null where none was, or not yet. */
  readTitle: string | null;
  /** The PDF the page is in. */
  source: {
    /** Its place in `model.sources`, from 0. */
    index: number;
    /** Its file name. */
    name: string;
    /** Its title, as in `model.sources`. */
    title: string | null;
    /** 0-based page index within it. */
    page: number;
  };
  /** The headings above the page, the outermost first. */
  headings: string[];
  /** Enlarged in the page, or presented on the full screen. */
  mode: 'large' | 'presentation';
}

export interface LightboxPart {
  /** Drawn beside the count of steps, for a slide that has several. */
  steps?(host: HTMLElement, at: Position): void;
  /** Drawn in the header, after the label and path of the slide. */
  header?(host: HTMLElement, at: Position): void;
  /** A layer over the slide, of its size, that takes no pointer events. */
  overlay?(host: HTMLElement, at: Position, size: { width: number; height: number }): void;
  /**
   * Another slide to show in place of this one, such as its earlier version in another deck.
   * The lightbox then shows no links and no text layer. With `held` it stays on this slide and
   * only makes the other one ready, so that a switch to it shows at once. The presentation on
   * the full screen shows neither this nor the overlay.
   */
  picture?(at: Position): { deck: Deck; frame: number; step: number; held?: boolean } | null;
  /** A class name for the element that holds the slide, such as for a frame around it. */
  slideClass?(at: Position): string | null;
  /** The lightbox closed. */
  closed?(): void;
}

/** What is open: the slides of one PDF, later of several (section 7.6). Slides are addressed
 *  by their index in `model.frames` and a step, never by a page number. */
export interface Deck {
  /** The PDFs it is made of, in order; `model.frames[i].source` indexes this list. */
  readonly sources: readonly DeckSource[];
  readonly model: DocumentModel;
  /** The text of every slide; resolves when all of it is read. */
  texts(progress?: (share: number) => void): Promise<readonly string[]>;
  /** The title read from each slide, for slides that get none from a bookmark or a sections
   *  list; null where none is read. Resolves when the text is read. */
  readTitles(): Promise<readonly (string | null)[]>;
  /** A small picture signature of a step of a slide, for telling two apart. */
  signature(frame: number, step: number): Promise<Uint8Array | null>;
  /** Width and height of a step of a slide in points. */
  pageSize(frame: number, step: number): Promise<{ width: number; height: number } | null>;
}
export interface OpenedDeck extends Deck { close(): void }

/** One of the PDFs of a deck. */
export interface DeckSource {
  key: string;
  url: string;
  title: string | null;
  /** Its file name. */
  name: string;
  /** How many pages it has. */
  pages: number;
  /** True where its headings were given from outside the PDF; false where they are its own bookmarks. */
  given: boolean;
  /** The tags given for its pages from outside the PDF, by position from 0; those of its record are not among them. */
  tags: readonly PageTag[];
  /** Its model as when it is shown alone; of the only PDF, the deck's model. */
  readonly model: DocumentModel;
}

/** What an extension may ask of the viewer. */
export interface ViewerContext {
  /** The `<sectile-viewer>`: for listening to its events and for slotted content. */
  readonly element: HTMLElement;
  readonly deck: Deck | null;
  /** Indices of the slides in the grid now, in order. */
  readonly shown: readonly number[];
  readonly selection: ReadonlySet<number>;
  /** The slide at the top of what is in view; null before there are slides. */
  readonly top: number | null;
  select(frames: Iterable<number>): void;
  /** Scrolls to a slide; `mark` rings it. */
  reveal(frame: number, options?: { mark?: boolean; centre?: boolean }): void;
  /** Opens a slide in the lightbox. */
  open(frame: number, step?: number): void;
  readonly lightbox: Position | null;
  /** The page shown enlarged or presented, as the element's `current`; its `pagechange` event
   *  tells when it is another. */
  readonly current: ShownPage | null;
  /** The extension's data changed: ask it again and draw. With `keepPlace` what is in view
   *  stays where it is while the grid changes around it; with `show` the grid, once drawn,
   *  scrolls so that this slide is in view, opening nothing. */
  refresh(options?: { keepPlace?: boolean; show?: number }): void;
  /** The SVG markup of one of the viewer's icons, as `Piece.icon` names them. */
  icon(name: string): string;
  /** Shows one of the extension's panels, or none. Escape and a click in the grid close it;
   *  focus then returns to where it was. */
  panel(name: string | null): void;
  readonly openPanel: string | null;
  /** A short note at the bottom of the viewer. */
  say(note: string): void;
  /** Whether the table of contents is open; with `open` it is opened or closed first. */
  contents(open?: boolean): boolean;
  /**
   * Gives one of the PDFs shown another outline (null: its own bookmarks again) and, among
   * several PDFs, another title. The headings are built anew from what was read: the pages in
   * view stay, and no PDF is opened again unless its own bookmarks were never read. With `tags`
   * it gets other tags for its pages (null: none). The element's `outline`, `pageTags` or
   * `sources` say the new state.
   */
  restructure(source: number, change: { outline?: RawOutlineItem[] | null; title?: string | null; tags?: PageTag[] | null }): void;
  /** Fires an event on the element. Returns false when it was cancelled. */
  emit(type: string, detail: unknown, cancelable?: boolean): boolean;
  /** Opens another PDF beside the one shown. The viewer keeps the PDF shown before the last
   *  reload for a while and hands that one out when its address is asked for. */
  openDeck(url: string, options?: { cacheKey?: string | null }): Promise<OpenedDeck>;
  /** Small values kept in this browser, under the extension's id. */
  readonly kept: { get(key: string): string | null; set(key: string, value: string | null): void };
}

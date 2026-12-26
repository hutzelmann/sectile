/* What one extension may ask of the viewer, made of what the element hands over. */
import type { Deck, Extension, OpenedDeck, Position, ShownPage, ViewerContext } from './extension.js';

type Restructure = ViewerContext['restructure'];

/** What the element gives its extensions, as functions: its members stay private. */
export interface ContextSource {
  element: HTMLElement;
  deck(): Deck | null;
  shown(): readonly number[];
  selection(): ReadonlySet<number>;
  top(): number | null;
  select(frames: Set<number>): void;
  reveal(frame: number, options?: { mark?: boolean; centre?: boolean }): void;
  open(frame: number, step?: number): void;
  lightbox(): Position | null;
  current(): ShownPage | null;
  refresh(keepPlace: boolean, show?: number): void;
  icon(name: string): string;
  say(note: string): void;
  contents(open?: boolean): boolean;
  restructure: Restructure;
  panel(extension: Extension, name: string | null): void;
  openPanel(extension: Extension): string | null;
  openDeck(url: string, cacheKey: string | null): Promise<OpenedDeck>;
}

export function createContext(parts: ContextSource, extension: Extension, kept: ViewerContext['kept']): ViewerContext {
  return {
    element: parts.element,
    get deck() {
      return parts.deck();
    },
    get shown() {
      return parts.shown();
    },
    get selection() {
      return parts.selection();
    },
    get top() {
      return parts.top();
    },
    select: (frames) => parts.select(new Set(frames)),
    reveal: (frame, options) => parts.reveal(frame, options),
    open: (frame, step) => parts.open(frame, step),
    get lightbox() {
      return parts.lightbox();
    },
    get current() {
      return parts.current();
    },
    refresh: (options) => parts.refresh(options?.keepPlace === true, options?.show),
    icon: (name) => parts.icon(name),
    panel: (name) => parts.panel(extension, name),
    get openPanel() {
      return parts.openPanel(extension);
    },
    say: (note) => parts.say(note),
    contents: (open) => parts.contents(open),
    restructure: (source, change) => parts.restructure(source, change),
    emit: (type, detail, cancelable = false) =>
      parts.element.dispatchEvent(new CustomEvent(type, { detail, cancelable, bubbles: true, composed: true })),
    openDeck: (url, options) => parts.openDeck(url, options?.cacheKey ?? null),
    kept,
  };
}

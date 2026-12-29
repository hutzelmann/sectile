import type { DocumentModel } from '../core/model.js';
import type { MinimapGeometry } from './minimap.js';
import type {
  BarSection, ContentsPart, Deck, Decoration, Extension, Filter, LightboxPart, MissingFeature, Surface, TagsPart, Target, ToolPart, ViewerContext,
} from './extension.js';

type Kept = ViewerContext['kept'];

const NONE: readonly never[] = Object.freeze([]);

/** The sheet of each `styles` string, shared by every viewer of the page. */
const sheets = new Map<string, CSSStyleSheet>();

/**
 * A colour an extension names as `var(--sectile-…)` is the colour in use: the page's, else the
 * viewer's default. The page's property alone is unset unless the page overrides it.
 */
const themed = (css: string): string => css.replace(/var\(--sectile-(?=(tone|change|chapter|link)-|(mark|accent|fg|bg|muted|border|card)\b)/g, 'var(--_');

function sheetOf(styles: string): CSSStyleSheet {
  let sheet = sheets.get(styles);
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(themed(styles));
    sheets.set(styles, sheet);
  }
  return sheet;
}

const adopted = new WeakMap<ShadowRoot, readonly CSSStyleSheet[]>();

/** Puts the sheets of the extensions after the root's own, in place of those given before. */
export function adoptSheets(root: ShadowRoot, sheetsNow: readonly CSSStyleSheet[]): void {
  const before = adopted.get(root) ?? [];
  if (before.length === sheetsNow.length && before.every((sheet, i) => sheet === sheetsNow[i])) return;
  root.adoptedStyleSheets = [...root.adoptedStyleSheets.filter((sheet) => !before.includes(sheet)), ...sheetsNow];
  adopted.set(root, sheetsNow);
}

/** Small values in the browser under the extension's id; without storage they are not kept. */
function keptUnder(id: string): Kept {
  const full = (key: string) => `sectile.${id}.${key}`;
  return {
    get(key) {
      try {
        return localStorage.getItem(full(key));
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        if (value === null) localStorage.removeItem(full(key));
        else localStorage.setItem(full(key), value);
      } catch {
        // Storage is full or not allowed.
      }
    },
  };
}

interface Installed {
  dispose: (() => void) | null;
  /** The lightbox part with its functions guarded; the same object for as long as installed. */
  part: LightboxPart | null;
}

/**
 * The extensions of one viewer, in the order they were installed. Every call into one is
 * guarded: what throws is reported once for that extension and counts as no contribution.
 */
export class ExtensionHost {
  readonly #context: (extension: Extension, kept: Kept) => ViewerContext;
  readonly #installed = new Map<Extension, Installed>();
  readonly #reported = new WeakSet<Extension>();
  #deck: Deck | null = null;

  constructor(context: (extension: Extension, kept: Kept) => ViewerContext) {
    this.#context = context;
  }

  get list(): readonly Extension[] {
    return [...this.#installed.keys()];
  }

  /** Runs a function of an extension. */
  guard<T>(extension: Extension, run: () => T, instead: T): T {
    try {
      return run();
    } catch (error) {
      if (!this.#reported.has(extension)) {
        this.#reported.add(extension);
        console.error(`sectile: the extension "${extension.id}" failed`, error);
      }
      return instead;
    }
  }

  use(extension: Extension): void {
    if (this.#installed.has(extension)) return;
    const installed: Installed = { dispose: null, part: null };
    // Listed before `setup`, so one that installs another stays ahead of it.
    this.#installed.set(extension, installed);
    installed.part = this.#guardedPart(extension);
    const context = this.#context(extension, keptUnder(extension.id));
    const dispose = this.guard(extension, () => extension.setup?.(context), undefined);
    installed.dispose = typeof dispose === 'function' ? dispose : null;
    const deck = this.#deck;
    if (deck) this.guard(extension, () => extension.document?.(deck, null), undefined);
  }

  remove(extension: Extension): void {
    const installed = this.#installed.get(extension);
    if (!installed) return;
    this.#installed.delete(extension);
    const { dispose } = installed;
    if (dispose) this.guard(extension, dispose, undefined);
  }

  document(deck: Deck | null, was: Deck | null): void {
    this.#deck = deck;
    for (const extension of this.list) this.guard(extension, () => extension.document?.(deck, was), undefined);
  }

  /** What each extension gives, without those that give nothing. */
  #collect<T>(ask: (extension: Extension) => T | null | undefined): T[] {
    const found: T[] = [];
    for (const extension of this.#installed.keys()) {
      const value = this.guard(extension, () => ask(extension), null);
      if (value !== null && value !== undefined) found.push(value);
    }
    return found;
  }

  filters(): Filter[] {
    return this.#collect((extension) => extension.filter?.());
  }

  decorate(target: Target): Decoration[] {
    return this.#collect((extension) => extension.decorate?.(target));
  }

  mapColours(target: Target): string[] {
    return this.#collect((extension) => extension.mapColour?.(target)).map(themed);
  }

  /** What the map asks for the colours of its slides and piles; nothing without extensions. */
  mapColouring(model: DocumentModel): Pick<MinimapGeometry, 'colours' | 'pileColours'> {
    if (this.#installed.size === 0) return {};
    return {
      colours: (frame, step) => this.mapColours({ kind: 'slide', frame: model.frames[frame], step, small: true }),
      pileColours: (id) => {
        const heading = model.headings[id];
        return this.mapColours({ kind: 'group', heading, frames: heading.frames, folded: true, as: 'pile' });
      },
    };
  }

  /** What each extension cannot give for this PDF; its prompts are guarded too. */
  missing(deck: Deck): { id: string; features: MissingFeature[] }[] {
    return this.#collect((extension) => {
      const features = [...extension.missing?.(deck) ?? []].map(({ name, why, prompt }) => ({
        name, why,
        ...(prompt ? { prompt: () => this.guard(extension, () => prompt.call(extension), '') } : {}),
      }));
      return features.length > 0 ? { id: extension.id, features } : null;
    });
  }

  /** Switches off the filters that hide this slide. */
  lift(frame: number): void {
    for (const extension of this.list) {
      this.guard(extension, () => {
        const filter = extension.filter?.();
        if (filter && !filter.frames.has(frame)) filter.lift?.();
      }, undefined);
    }
  }

  moved(by: 'reveal' | 'wheel'): void {
    for (const extension of this.list) this.guard(extension, () => extension.moved?.(by), undefined);
  }

  /** The extensions that own a section of the bar, in the order of their sections. */
  bars(): { ext: Extension; bar: BarSection }[] {
    return this.#collect((ext) => (ext.bar ? { ext, bar: ext.bar } : null))
      .sort((a, b) => (a.bar.order ?? 100) - (b.bar.order ?? 100));
  }

  /** The sections of the bar that have something to show. */
  sections(): { ext: Extension; bar: BarSection }[] {
    return this.bars().filter(({ ext, bar }) => this.guard(ext, () => bar.present(), false));
  }

  /** The buttons extensions put into the toolbar, as they stand now. */
  tools(): { id: string; tool: ToolPart; pressed: boolean; press(): void }[] {
    return this.#collect((ext) => (ext.tool ? { id: ext.id, tool: ext.tool, pressed: ext.tool.pressed?.() === true, press: () => this.guard(ext, () => ext.tool!.press(), undefined) } : null));
  }

  /** The rows the extensions add to the table of keys. */
  keys(): (readonly [string, string])[] { return this.#collect((ext) => ext.keys).flat(); }

  /** The extensions that add to the tags. */
  tags(): { ext: Extension; part: TagsPart }[] {
    return this.#collect((ext) => (ext.tags ? { ext, part: ext.tags } : null));
  }

  /** Whether an extension says that every tag shows on the cards; that a tap selects. */
  /** The two ways to add tags, of the first extension that gives both now; null without one. */
  tagWays(): { hand(): void; ai(): void } | null {
    for (const { ext, part } of this.tags()) {
      const hand = part.ask && this.guard(ext, () => part.byHand?.(), null);
      if (hand) return { hand: () => this.guard(ext, hand, undefined), ai: () => this.guard(ext, () => part.ask!(), undefined) };
    }
    return null;
  }

  allTags(): boolean { return this.tags().some(({ ext, part }) => this.guard(ext, () => part.all?.() === true, false)); }
  tapSelects(): boolean { return this.#collect((ext) => (ext.tapSelects ? ext : null)).some((ext) => this.guard(ext, () => ext.tapSelects!(), false)); }

  /** The extensions that add to the table of contents. */
  contents(): { ext: Extension; part: ContentsPart }[] {
    return this.#collect((ext) => (ext.contents ? { ext, part: ext.contents } : null));
  }

  /** What begins making sections by hand for the PDF shown, where an extension offers that; else null. */
  byHand(): (() => void) | null {
    for (const { ext, part } of this.contents()) {
      const begin = this.guard(ext, () => part.byHand?.() ?? null, null);
      if (begin) return () => this.guard(ext, begin, undefined);
    }
    return null;
  }

  /** The extension that draws the entries of the table of contents itself now, if one does. */
  contentsBy(): Extension | null {
    return this.contents().find(({ ext, part }) => part.entries && this.guard(ext, () => part.replaces?.() === true, false))?.ext ?? null;
  }

  /** Lets an extension draw into an element of the viewer. */
  draw(extension: Extension, surface: Surface, element: HTMLElement): void {
    this.guard(extension, () => surface(element), undefined);
  }

  /** Asks each extension in turn whether it takes this key. */
  key(event: KeyboardEvent, where: 'grid' | 'lightbox'): boolean {
    return this.list.some((extension) => this.guard(extension, () => extension.key?.(event, where) === true, false));
  }

  /** Whether an extension takes what the dialog for sections did among its own steps. */
  answered(said: string, back: () => void): boolean {
    return this.list.some((extension) => this.guard(extension, () => extension.answered?.(said, back) === true, false));
  }

  /** The same list while there are none, so that nothing is drawn for them. */
  lightboxParts(): readonly LightboxPart[] {
    const parts = [...this.#installed.values()].flatMap(({ part }) => (part ? [part] : []));
    return parts.length > 0 ? parts : NONE;
  }

  #guardedPart(extension: Extension): LightboxPart | null {
    const part = extension.lightbox;
    if (!part) return null;
    const guarded: LightboxPart = {};
    if (part.steps) guarded.steps = (host, at) => this.guard(extension, () => part.steps!(host, at), undefined);
    if (part.header) guarded.header = (host, at) => this.guard(extension, () => part.header!(host, at), undefined);
    if (part.overlay) guarded.overlay = (host, at, size) => this.guard(extension, () => part.overlay!(host, at, size), undefined);
    if (part.picture) guarded.picture = (at) => this.guard(extension, () => part.picture!(at), null);
    if (part.slideClass) guarded.slideClass = (at) => this.guard(extension, () => part.slideClass!(at), null);
    if (part.closed) guarded.closed = () => this.guard(extension, () => part.closed!(), undefined);
    return guarded;
  }

  /** One sheet per distinct `styles` string of the installed extensions. */
  styleSheets(): readonly CSSStyleSheet[] {
    const found = new Set<CSSStyleSheet>();
    for (const extension of this.#installed.keys()) {
      const sheet = this.guard(extension, () => (extension.styles ? sheetOf(extension.styles) : null), null);
      if (sheet) found.add(sheet);
    }
    return found.size > 0 ? [...found] : NONE;
  }
}

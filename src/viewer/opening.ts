/*
 * Which slide the lightbox shows: opening it, stepping through it and closing it again.
 */
import type { TileSpec } from '../core/layout.js';
import { pageAt, type DocumentModel } from '../core/model.js';
import type { LargeViewDetail, PageChangeDetail, SelectDetail } from './details.js';
import type { ShownPage } from './extension.js';
import type { LightboxPosition } from './lightbox/lightbox.js';
import { drawn, type ViewerParts } from './parts.js';
import { samePage, shownPage } from './shown.js';
import { fileNameOf } from './util.js';

export class Opening {
  readonly #parts: ViewerParts;
  readonly state: {
    /** The slide shown in the lightbox; null while it is closed. */
    position: LightboxPosition | null;
    /**
     * The page found that a presentation showed last: after a page from outside the search,
     * the talk goes on from it. Null without one.
     */
    resume: number | null;
  };

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, { position: null as LightboxPosition | null, resume: null as number | null });
  }

  #large = false;
  /** The page last told of, and the model it was of. */
  #told: ShownPage | null = null;
  #toldModel: DocumentModel | null = null;

  /** The page shown enlarged or presented; null while none is. */
  get current(): ShownPage | null {
    const { position } = this.state;
    const { host, document, text } = this.#parts;
    if (!position || !document.model) return null;
    const source = document.model.frames[position.frame]?.source ?? 0;
    const file = document.files[source];
    return shownPage(document.model, position, {
      readTitle: text.titles[position.frame] ?? null,
      name: file ? file.name || fileNameOf(file.url) : '',
      mode: host.renderRoot.querySelector('sectile-lightbox')?.presenting ? 'presentation' : 'large',
    });
  }

  /** Tells the host that the large view opened or closed, and that another page is shown, however it came. */
  announce(): void {
    const { host, document } = this.#parts;
    const open = this.state.position !== null;
    if (open !== this.#large) {
      this.#large = open;
      host.dispatchEvent(new CustomEvent<LargeViewDetail>('largeview', { detail: { open }, bubbles: true, composed: true }));
    }
    const shown = this.current;
    const same = samePage(this.#told, shown, document.model !== this.#toldModel);
    // Kept also when nothing is told: the next move is compared with where the page stands now.
    this.#told = shown;
    this.#toldModel = document.model;
    if (!same) host.dispatchEvent(new CustomEvent<PageChangeDetail>('pagechange', { detail: shown, bubbles: true, composed: true }));
  }

  /**
   * A new version of the PDF: the lightbox stays on its slide. `move` gives a slide's new
   * index, or -1. Returns what to call once the new version is in place.
   */
  adopt(old: DocumentModel, model: DocumentModel, move: (index: number) => number): () => void {
    const { position, resume } = this.state;
    if (resume !== null) this.state.resume = move(resume) >= 0 ? move(resume) : null;
    const shown = position ? move(position.frame) : -1;
    // A talk goes on when its slide is gone: at the nearest one before, else after.
    let instead = -1;
    if (position && shown < 0 && this.#parts.host.renderRoot.querySelector('sectile-lightbox')?.presenting) {
      for (let i = position.frame - 1; instead < 0 && i >= 0; i--) instead = move(i);
      for (let i = position.frame + 1; instead < 0 && i < old.frames.length; i++) instead = move(i);
    }
    this.state.position = position && shown >= 0
      ? { frame: shown, step: Math.min(position.step, model.frames[shown].pages.length - 1) }
      : instead >= 0 ? { frame: instead, step: model.frames[instead].pages.length - 1 } : null;
    return () => {
      if (this.#parts.host.deepLinks && position && shown < 0) {
        this.#parts.address.write({ slide: instead >= 0 ? model.frames[instead].name : null });
      }
    };
  }

  /** Shows a slide, at its last step unless another is named. */
  open(index: number, step?: number): boolean {
    const frame = this.#parts.document.model?.frames[index];
    if (!frame) return false;
    const last = frame.pages.length - 1;
    this.state.position = { frame: index, step: Math.min(last, Math.max(0, step ?? last)) };
    this.#parts.selection.enlarged();
    this.#remember();
    return true;
  }

  /** Opens a slide: fires `select` and, unless the host cancels it, shows the lightbox. */
  activate(tile: TileSpec): void {
    const { frame, step } = tile;
    const model = this.#parts.document.model!;
    const event = new CustomEvent<SelectDetail>('select', {
      detail: { frameIndex: frame.index, step, pageIndex: pageAt(model, frame, step), pageLabel: frame.label, title: frame.title, readTitle: this.#parts.text.titles[frame.index] ?? null },
      bubbles: true, composed: true, cancelable: true,
    });
    if (!this.#parts.host.dispatchEvent(event)) return;
    this.open(frame.index, step);
    if (this.#parts.host.deepLinks) this.#parts.address.write({ slide: frame.name });
  }

  readonly onExtensionKey = (event: CustomEvent<KeyboardEvent>): void => {
    if (this.#parts.extensions.key(event.detail, 'lightbox')) event.preventDefault();
  };

  readonly onNavigate = (event: CustomEvent<LightboxPosition>): void => {
    this.state.position = event.detail;
    this.#remember();
    const { host, address, document: { model } } = this.#parts;
    if (host.deepLinks && model) address.write({ slide: model.frames[event.detail.frame].name });
  };

  /** The presentation was started from the overview: leaving it leads back there. */
  fromOverview = false;
  /** The page the large view was closed on last; null before, and for another PDF. */
  left: number | null = null;

  /** The presentation began or ended. */
  onPresenting(): void {
    this.announce();
    this.#remember();
    if (!this.#presenting && this.fromOverview) this.close();
  }

  get #presenting(): boolean {
    return this.#parts.host.renderRoot.querySelector('sectile-lightbox')?.presenting ?? false;
  }

  /**
   * A page found that is presented is where the talk stands; so is one that is enlarged once
   * a talk has begun. A page from outside the search leaves that as it is.
   */
  #remember(): void {
    const { position, resume } = this.state;
    const matches = this.#parts.search.matches;
    if (position && !this.#outside(position.frame)) this.#inGrid = position.frame;
    if (!position || !matches?.has(position.frame) || (resume === null && !this.#presenting)) return;
    if (resume !== position.frame) this.state.resume = position.frame;
  }

  /** The talk has no place any more: another search, another PDF. With `unless`, only where these pages do not hold it. */
  forget(unless: ReadonlySet<number> | null = null): void {
    if (this.state.resume !== null && !unless?.has(this.state.resume)) this.state.resume = null;
  }

  /** The page shown last that the grid holds. */
  #inGrid: number | null = null;

  /** A page the search did not find and the grid does not hold: a link led there. */
  #outside(frame: number): boolean {
    const { found, laid } = this.#parts.search;
    return !!found && !!laid && !found.has(frame) && !laid.has(frame);
  }

  readonly close = (): void => {
    const shown = this.state.position;
    this.fromOverview = false;
    if (!shown) return;
    this.state.position = null;
    // Closing never empties the search: from a page it hides, the grid goes back to the one shown last that it holds, else to the next it holds.
    const laid = this.#parts.search.order(true);
    const back = this.#inGrid !== null && !this.#outside(this.#inGrid) ? this.#inGrid : laid.find((frame) => frame > shown.frame) ?? laid.at(-1);
    const position = this.#outside(shown.frame) && back !== undefined ? { frame: back } : shown;
    this.left = position.frame;
    // The address named the open slide; closed, it would only mark that slide on the next visit.
    if (this.#parts.host.deepLinks) this.#parts.address.write({ slide: null });
    // A single selected slide follows the reader to the slide they left the lightbox on;
    // a selection of several slides is kept as it is.
    this.#parts.selection.followTo(position.frame);
    this.#parts.navigate.reveal(position.frame, { focus: true });
  };
}

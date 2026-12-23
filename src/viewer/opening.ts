/*
 * Which slide the lightbox shows: opening it, stepping through it and closing it again.
 */
import type { TileSpec } from '../core/layout.js';
import { pageAt, type DocumentModel } from '../core/model.js';
import type { LargeViewDetail, SelectDetail } from './details.js';
import type { LightboxPosition } from './lightbox/lightbox.js';
import { drawn, type ViewerParts } from './parts.js';

export class Opening {
  readonly #parts: ViewerParts;
  readonly state: {
    /** The slide shown in the lightbox; null while it is closed. */
    position: LightboxPosition | null;
  };

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, { position: null as LightboxPosition | null });
  }

  #large = false;

  /** Tells the host that the large view opened or closed, however it did. */
  announce(): void {
    const open = this.state.position !== null;
    if (open === this.#large) return;
    this.#large = open;
    this.#parts.host.dispatchEvent(new CustomEvent<LargeViewDetail>('largeview', { detail: { open }, bubbles: true, composed: true }));
  }

  /**
   * A new version of the PDF: the lightbox stays on its slide. `move` gives a slide's new
   * index, or -1. Returns what to call once the new version is in place.
   */
  adopt(old: DocumentModel, model: DocumentModel, move: (index: number) => number): () => void {
    const { position } = this.state;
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
    this.state.position = { frame: frame.index, step };
    if (this.#parts.host.deepLinks) this.#parts.address.write({ slide: frame.name });
  }

  readonly onExtensionKey = (event: CustomEvent<KeyboardEvent>): void => {
    if (this.#parts.extensions.key(event.detail, 'lightbox')) event.preventDefault();
  };

  readonly onNavigate = (event: CustomEvent<LightboxPosition>): void => {
    this.state.position = event.detail;
    const { host, address, document: { model } } = this.#parts;
    if (host.deepLinks && model) address.write({ slide: model.frames[event.detail.frame].name });
  };

  readonly close = (): void => {
    const position = this.state.position;
    if (!position) return;
    this.state.position = null;
    // The address named the open slide; closed, it would only mark that slide on the next visit.
    if (this.#parts.host.deepLinks) this.#parts.address.write({ slide: null });
    // A single selected slide follows the reader to the slide they left the lightbox on;
    // a selection of several slides is kept as it is.
    this.#parts.selection.followTo(position.frame);
    this.#parts.navigate.reveal(position.frame, { focus: true });
  };
}

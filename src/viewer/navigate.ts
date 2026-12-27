/*
 * Going to a slide or a heading: what hides it is opened or lifted, and it is marked or ringed.
 */
import { fitsFolder, isGroup } from '../core/layout.js';
import type { Heading } from '../core/model.js';
import { drawn, type ViewerParts } from './parts.js';

export class Navigate {
  readonly #parts: ViewerParts;
  readonly state: {
    /** The slide that was jumped to and is marked for it. */
    marked: number | null;
    /** Id of the group that was jumped to and is ringed for it, or null. */
    ringed: number | null;
  };

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, { marked: null as number | null, ringed: null as number | null });
  }

  /** Takes off the mark of a slide and the ring of a group that was jumped to. */
  unmark(): void {
    this.state.marked = null;
    this.state.ringed = null;
  }

  /** Mark and ring as they stand in a new version of the PDF; -1 means gone. */
  carry(frame: (index: number) => number, heading: (id: number) => number): void {
    const { marked, ringed } = this.state;
    this.state.marked = marked !== null && frame(marked) >= 0 ? frame(marked) : null;
    this.state.ringed = ringed !== null && heading(ringed) >= 0 ? heading(ringed) : null;
  }

  scrollToHeading(heading: Heading): void {
    this.#parts.folds.openAround(heading.parent);
    if (this.#parts.search.laid && this.#parts.view.shown && !this.#parts.view.shown.has(heading.id)) {
      this.#parts.search.query = '';
      this.#parts.search.run();
    }
    this.#parts.scroll.show({ kind: 'heading', id: heading.id, align: 'top' });
    // Among several groups or folders in a row, a ring says which one was meant. A section
    // with a row of its own gets none; the ring is drawn only where a row of tiles holds it.
    this.state.ringed = isGroup(heading) || fitsFolder(heading) ? heading.id : null;
    if (this.#parts.view.state.narrow) this.#parts.panels.state.contents = false;
    this.#parts.host.requestUpdate();
  }

  /** Makes a frame visible: opens collapsed sections, drops a filter that hides it, scrolls. */
  reveal(frameIndex: number, options: { mark?: boolean; focus?: boolean; centre?: boolean } = {}): void {
    const model = this.#parts.document.model;
    if (!model) return;
    this.#parts.scroll.sync();
    const frame = model.frames[frameIndex];
    this.#parts.folds.openAround(frame.heading);
    // A slide in a pile without a name: the pile opens.
    if (frame.heading) this.#parts.folds.unpile(frame.heading);
    if (this.#parts.search.laid && !this.#parts.search.laid.has(frameIndex)) {
      // Hidden: by "related only", by an extension, by the search, or by several. Lift what hides it.
      if (this.#parts.host.relatedOnly) this.#parts.host.relatedOnly = false;
      this.#parts.extensions.lift(frameIndex);
      if (this.#parts.search.found && !this.#parts.search.found.has(frameIndex)) {
        this.#parts.search.query = '';
        this.#parts.search.run();
      }
      this.#parts.search.filter();
    }
    this.#parts.extensions.moved('reveal');
    if (options.mark) this.state.marked = frameIndex;
    if (this.#parts.document.structure < 1) this.#parts.scroll.follow(frameIndex);
    this.#parts.scroll.show({ kind: 'frame', id: frameIndex, align: options.centre ? 'centre' : 'reveal', focus: options.focus });
    this.#parts.host.requestUpdate();
  }
}

/*
 * The element at rest: a host page that hides it for a while says so (`paused`). Until it is
 * shown again nothing is made or read, and the grid keeps its layout and its place.
 */
import type { ViewerParts } from './parts.js';

export class Rest {
  readonly #parts: ViewerParts;
  #on = false;
  /** What goes on once the rest is over. */
  #waiting: (() => void)[] = [];

  constructor(parts: ViewerParts) {
    this.#parts = parts;
  }

  get on(): boolean {
    return this.#on;
  }

  set(on: boolean): void {
    if (on === this.#on) return;
    const { scroll, previews, view, host } = this.#parts;
    if (on) {
      // Where the grid stands, asked while it still has a box.
      scroll.sync();
      this.#on = true;
      // The preview in the making is finished; no other is begun.
      previews.source?.want(new Map());
      return;
    }
    this.#on = false;
    // A grid that had no box meanwhile stands at its start again: back to where it stood.
    const scroller = view.scroller;
    if (scroller && Math.abs(scroller.scrollTop - scroll.top) > 0.5) scroller.scrollTop = scroll.top;
    view.measure();
    host.requestUpdate();
    for (const go of this.#waiting.splice(0)) go();
  }

  /** Resolves when the element is not at rest: at once, or when it is shown again. */
  over(): Promise<void> {
    return this.#on ? new Promise((resolve) => { this.#waiting.push(resolve); }) : Promise.resolve();
  }
}

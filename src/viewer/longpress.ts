/*
 * A finger held on a page: after half a second without moving, the page is selected. A scroll,
 * a second finger, a move or a lift before that is no long press. A finger that rested and
 * then scrolls, without a lift between, was on its way: what it selected is taken back.
 */

/** How long a finger rests before the page under it is selected, and before a presentation shows its exit button. */
export const HOLD_MS = 500;
/** How far it may slip meanwhile, in CSS pixels: further is the start of a scroll. */
const SLIP = 10;

export class LongPress {
  /** Selects the page; gives what takes that back, or nothing where the press changed nothing. */
  readonly #held: (frame: number) => (() => void) | void;
  /** Takes back what the press selected, while its finger is still down. */
  #undo: (() => void) | null = null;
  #timer = 0;
  #start: { pointer: number; x: number; y: number } | null = null;
  /** The page selected by the press whose finger is still down, or was lifted just now: its click does nothing more. */
  #done: { frame: number; at: number } | null = null;

  constructor(held: (frame: number) => (() => void) | void) {
    this.#held = held;
  }

  /** A pointer went down in the grid; `on` when a long press there may select. */
  down(event: PointerEvent, on: boolean): void {
    // A second finger makes it a pinch.
    const second = this.#start !== null;
    this.lift();
    this.#done = null;
    if (!on || second || event.pointerType !== 'touch' || !event.isPrimary) return;
    const target = event.target as Element;
    const tile = target.closest?.<HTMLElement>('.tile');
    // On the page or its caption, not on a button of its own beside them.
    if (!tile || target.closest('button:not(.thumb), a')) return;
    const frame = Number(tile.dataset.frame);
    this.#start = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    this.#timer = window.setTimeout(() => {
      this.#start = null;
      this.#done = { frame, at: performance.now() };
      this.#undo = this.#held(frame) ?? null;
    }, HOLD_MS);
  }

  move(event: PointerEvent): void {
    const start = this.#start;
    if (start && event.pointerId === start.pointer && Math.hypot(event.clientX - start.x, event.clientY - start.y) > SLIP) this.cancel();
  }

  /** The finger was lifted: no long press any more; what one selected stays. */
  lift(): void {
    window.clearTimeout(this.#timer);
    this.#start = null;
    this.#undo = null;
  }

  /** The browser took the touch for a scroll, or the grid moved: no long press, and none that just was. */
  cancel(): void {
    this.#undo?.();
    this.lift();
  }

  /** Whether the click that follows the lift belongs to a press that has selected this page already. */
  took(frame: number): boolean {
    const done = this.#done;
    this.#done = null;
    return done !== null && done.frame === frame && performance.now() - done.at < 1500;
  }

  /** The browser's own answer to a long press (a menu, a callout) stays away from a page that a finger holds. */
  menu(event: Event, touch: boolean): void {
    if (touch && (event.target as Element).closest?.('.tile')) event.preventDefault();
  }
}

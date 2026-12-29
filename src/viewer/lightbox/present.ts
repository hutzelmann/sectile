/*
 * The presentation: the stage on the full screen, with its keys, the label typed there, the
 * blank screen, the screen kept on, and the exit button and the line that show for a moment.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { findTyped } from '../../core/model.js';
import { placeAmong, type Blank, type PresentAction } from '../../core/present.js';
import { icons } from '../icons.js';
import { moveAction } from '../lightboxkeys.js';
import { HOLD_MS } from '../longpress.js';
import { drawn } from '../parts.js';
import type { LightboxView } from './view.js';

/** How long the exit button and the mouse pointer stay after the last movement in the presentation. */
const AWAKE_MS = 2000;
/** How long a label that is being typed, or a message, stays on the screen. */
const TYPED_MS = 5000;

export class Presentation {
  readonly #view: LightboxView;
  readonly state: {
    /** True while the stage is on the full screen; follows the browser, see onFullscreenChange. */
    presenting: boolean;
    /** Whether the exit button and the mouse pointer show. */
    awake: boolean;
    blank: Blank | null;
    /** The page label typed so far. */
    typed: string;
    /** A message of the lightbox itself, such as that a label typed does not exist. */
    message: string;
  };

  constructor(view: LightboxView) {
    this.#view = view;
    this.state = drawn(view, { presenting: false, awake: false, blank: null as Blank | null, typed: '', message: '' });
  }

  #awakeTimer = 0;
  #typedTimer = 0;
  #wakeLock: WakeLockSentinel | null = null;
  /** Where the mouse was seen last, to tell a movement from a layout that changed under it. */
  #mouse: { x: number; y: number } | null = null;
  #restTimer = 0;
  /** When the finger that rested was lifted; Infinity while it rests. The click of that lift is none. */
  #rested = -Infinity;
  /** When the last presentation ended: an Escape pressed before that has done its work. */
  endedAt = -Infinity;
  /** The full screen is asked for, and the browser has not told of it yet. */
  #asked = false;

  /** Shows the slide alone on the full screen. Needs a key press or click of the reader. */
  start(): void {
    const stage = this.#view.stage;
    if (!stage || !this.#view.position || this.state.presenting || !document.fullscreenEnabled) return;
    this.#asked = true;
    // The stage, not the dialog: the standard allows no dialog on the full screen.
    stage.requestFullscreen({ navigationUI: 'hide' }).catch(() => {
      this.#asked = false;
      this.#tell('The browser did not allow the full screen.');
    });
  }

  leave(): void {
    // Refused only when fullscreen has ended already.
    if (this.#view.stage?.matches(':fullscreen')) document.exitFullscreen().catch(() => {});
  }

  /** The browser decides when the presentation starts and ends; this follows it. */
  onFullscreenChange(): void {
    const on = this.#view.stage?.matches(':fullscreen') ?? false;
    // Escape right after the start: the browser took the key, and tells of the beginning only when
    // the full screen is left again. The presentation began and ended all the same.
    if (!on && this.#asked) this.setPresenting(true);
    this.#asked = false;
    this.setPresenting(on);
    // Closed while the browser was still on its way to the full screen.
    if (this.state.presenting && !this.#view.position) this.leave();
  }

  setPresenting(on: boolean): void {
    if (on === this.state.presenting) return;
    this.state.presenting = on;
    this.state.blank = null;
    this.type('');
    if (on) {
      this.#mouse = null;
      this.wake();
      document.addEventListener('visibilitychange', this.#keepScreenOn);
      void this.#keepScreenOn();
    } else {
      this.endedAt = performance.now();
      clearTimeout(this.#awakeTimer);
      document.removeEventListener('visibilitychange', this.#keepScreenOn);
      void this.#wakeLock?.release().catch(() => {});
      this.#wakeLock = null;
    }
  }

  /** Asks that the screen does not go dark. Browsers drop the lock when the page is hidden. */
  #keepScreenOn = async (): Promise<void> => {
    if (document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!this.state.presenting || (this.#wakeLock && !this.#wakeLock.released)) await lock.release();
      else this.#wakeLock = lock;
    } catch {
      // Refused, as on low battery: the presentation goes on without.
    }
  };

  /** Shows the exit button and the mouse pointer for a moment. */
  wake(): void {
    this.state.awake = true;
    clearTimeout(this.#awakeTimer);
    this.#awakeTimer = window.setTimeout(() => { this.state.awake = false; }, AWAKE_MS);
  }

  /** A finger went down: one that rests shows the exit button, and its lift steps nothing. */
  press(): void {
    clearTimeout(this.#restTimer);
    this.#rested = -Infinity;
    if (this.state.presenting) this.#restTimer = window.setTimeout(() => { this.#rested = Infinity; this.wake(); }, HOLD_MS);
  }

  /** The finger was lifted at this time: the button it brought stays for its moment. */
  lift(at: number): void {
    clearTimeout(this.#restTimer);
    if (this.#rested !== Infinity) return;
    this.wake();
    this.#rested = at;
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.state.presenting || event.pointerType !== 'mouse') return;
    const last = this.#mouse;
    this.#mouse = { x: event.screenX, y: event.screenY };
    if (last && (last.x !== event.screenX || last.y !== event.screenY)) this.wake();
  }

  type(text: string): void {
    this.state.typed = text;
    this.state.message = '';
    this.#fadeNote();
  }

  #tell(message: string): void {
    this.state.typed = '';
    this.state.message = message;
    this.#fadeNote();
  }

  #fadeNote(): void {
    clearTimeout(this.#typedTimer);
    if (this.state.typed === '' && this.state.message === '') return;
    this.#typedTimer = window.setTimeout(() => this.type(''), TYPED_MS);
  }

  /** The keys that move, the same in the lightbox and in the presentation. */
  onMoveKey(event: KeyboardEvent): void {
    if (!this.#view.model) return;
    const action = moveAction(event, this.#view.root, this.state.presenting, {
      typed: this.state.typed, blank: this.state.blank, labels: this.#view.model.frames.map((frame) => frame.label),
    });
    if (!action) return;
    event.preventDefault();
    // A key held down steps on, but does not switch back and forth.
    if (event.repeat && action.kind !== 'step' && action.kind !== 'slide' && action.kind !== 'type') return;
    if (action.kind === 'leave' && !this.state.presenting) this.start();
    else this.perform(action);
  }

  perform(action: PresentAction): void {
    if (action.kind === 'type') {
      this.type(action.text);
      return;
    }
    this.type('');
    switch (action.kind) {
      case 'step': this.#step(action.direction); break;
      case 'slide': this.#view.stepFrame(action.direction); break;
      case 'first': this.#goFirst(); break;
      case 'last': this.#goLast(); break;
      case 'blank': this.state.blank = action.blank; break;
      case 'resume': this.state.blank = null; break;
      case 'leave': this.leave(); break;
      case 'goto': {
        const frame = this.#view.model ? findTyped(this.#view.model, action.label, this.#view.frame) : null;
        if (frame) this.#view.go({ frame: frame.index, step: 0 });
        else this.#tell(`Page ${action.label} was not found.`);
      }
    }
  }

  /** A step past the end shows the line, which says that it is the end. */
  #step(direction: 1 | -1): void {
    if (!this.#view.step(direction) && this.#view.talkLine) this.wake();
  }

  onClick(event: MouseEvent): void {
    // A finger that rested has shown the exit button; the click of its lift neither steps nor presses that button.
    if (event.timeStamp - this.#rested < 300) return;
    // Here and not when the finger lifts: the click of a tap must not find the exit button that the tap brings back.
    this.wake();
    const control = (event.target as HTMLElement).closest('a, button');
    // The next Enter is to step, not to follow the same link again.
    if (control?.tagName === 'A') this.#view.stage?.focus({ preventScroll: true });
    else if (control?.classList.contains('leave')) this.leave();
    // A tap with a finger is a click too; a swipe and a pinch are none.
    else if (!control) this.perform(this.state.blank !== null ? { kind: 'resume' } : { kind: 'step', direction: 1 });
  }

  /** Which slide of how many is shown, as on the enlarged page; at the end "the last of the 4 shown". */
  get #line(): string {
    const { frame, model, order, position, greyed } = this.#view;
    if (!this.#view.talkLine || !frame || !model || !position) return '';
    const end = position.step === frame.pages.length - 1 && this.#view.neighbour(frame.index, 1) === null;
    return placeAmong(order, frame.index, order.length < model.frames.length ? (greyed ? 'found' : 'shown') : '', end);
  }

  /**
   * What stands over the slide presented: the blank screen, what is read out (`name`), and the
   * strip of the exit button with the line, which show and go together.
   */
  over(name: string): TemplateResult {
    const { blank } = this.state;
    const line = this.#line;
    return html`
            ${blank !== null ? html`<div class="blank ${blank}" data-testid="present-blank"></div>` : nothing}
            <div class="spoken" aria-live="polite">${blank !== null ? `Screen is ${blank}` : name}</div>
            <div class="talk">
              <button class="tool leave" title="Leave the presentation (Esc)" aria-label="Leave the presentation"
                data-testid="present-leave">${icons.leave}Leave<kbd class="keys">Esc</kbd></button>
              ${line ? html`<span class="line" data-testid="present-line">${line}<span class="keys"> · type a number, then Enter, for another page</span></span>` : nothing}
            </div>`;
  }

  #goFirst(): void {
    if (this.#view.order.length) this.#view.go({ frame: this.#view.order[0], step: 0 });
  }

  #goLast(): void {
    const last = this.#view.order[this.#view.order.length - 1];
    if (last !== undefined && this.#view.model) this.#view.go({ frame: last, step: this.#view.model.frames[last].pages.length - 1 });
  }
}

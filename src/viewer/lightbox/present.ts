/*
 * The presentation: the stage on the full screen, with its keys, the label typed there, the
 * blank screen, the screen kept on and the exit button that shows for a moment.
 */
import { cardWord, findTyped } from '../../core/model.js';
import type { Blank, PresentAction } from '../../core/present.js';
import { moveAction } from '../lightboxkeys.js';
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
  pointerType = 'mouse';
  /** When the last presentation ended: an Escape pressed before that has done its work. */
  endedAt = -Infinity;

  /** Shows the slide alone on the full screen. Needs a key press or click of the reader. */
  start(): void {
    const stage = this.#view.stage;
    if (!stage || !this.#view.position || this.state.presenting || !document.fullscreenEnabled) return;
    // The stage, not the dialog: the standard allows no dialog on the full screen.
    stage.requestFullscreen({ navigationUI: 'hide' }).catch(() => this.#tell('The browser did not allow the full screen.'));
  }

  leave(): void {
    // Refused only when fullscreen has ended already.
    if (this.#view.stage?.matches(':fullscreen')) document.exitFullscreen().catch(() => {});
  }

  /** The browser decides when the presentation starts and ends; this follows it. */
  onFullscreenChange(): void {
    this.setPresenting(this.#view.stage?.matches(':fullscreen') ?? false);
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
      case 'step': this.#view.step(action.direction); break;
      case 'slide': this.#view.stepFrame(action.direction); break;
      case 'first': this.#goFirst(); break;
      case 'last': this.#goLast(); break;
      case 'blank': this.state.blank = action.blank; break;
      case 'resume': this.state.blank = null; break;
      case 'leave': this.leave(); break;
      case 'goto': {
        const frame = this.#view.model ? findTyped(this.#view.model, action.label, this.#view.frame) : null;
        if (frame) this.#view.go({ frame: frame.index, step: 0 });
        else this.#tell(`${this.state.presenting || cardWord(this.#view.model) === 'slide' ? 'Slide' : 'Page'} ${action.label} was not found.`);
      }
    }
  }

  onClick(event: MouseEvent): void {
    const control = (event.target as HTMLElement).closest('a, button');
    if (control) {
      // The next Enter is to step, not to follow the same link again.
      if (control.tagName === 'A') this.#view.stage?.focus({ preventScroll: true });
      return;
    }
    if (this.state.blank !== null) this.perform({ kind: 'resume' });
    else if (this.pointerType === 'mouse') this.perform({ kind: 'step', direction: 1 });
  }

  #goFirst(): void {
    if (this.#view.order.length) this.#view.go({ frame: this.#view.order[0], step: 0 });
  }

  #goLast(): void {
    const last = this.#view.order[this.#view.order.length - 1];
    if (last !== undefined && this.#view.model) this.#view.go({ frame: last, step: this.#view.model.frames[last].pages.length - 1 });
  }
}

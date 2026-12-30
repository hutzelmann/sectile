/*
 * A changed slide in the lightbox: a switch between before and after, the earlier version in
 * its place, and the spotlight that dims what did not change.
 */
import { html, nothing, render } from 'lit';
import type { LightboxPart, Position, ViewerContext } from '../../viewer/extension.js';
import type { Frame } from '../../core/model.js';
import type { SpotlightRegions, SpotlightSide } from '../logic/spotlight.js';
import { lightOf } from '../logic/result.js';
import { drawSpot, type SpotSide } from './spot.js';
import type { ChangesState } from './state.js';

type Size = { width: number; height: number };

interface Spot { regions: SpotlightRegions; before: Size; after: Size }
/** The earlier version of the slide shown: its slide, and the step of it that goes with the one shown. */
interface Earlier { frame: Frame; step: number }

/** False for a side that is shown as it is: most of it changed, or nothing on it did. */
const lights = (side: SpotlightSide): boolean => !side.whole && side.boxes.length + side.moved.length > 0;

export class Versions {
  /** True while the earlier version of the slide is asked for. */
  before = false;
  spotOn = true;
  readonly #state: ChangesState;
  #frame: number | null = null;

  constructor(state: ChangesState) {
    this.#state = state;
  }

  /** The earlier version of the slide at this place, when that slide changed. */
  of(at: Position): Earlier | null {
    // Each slide opens in its current version.
    if (at.frame !== this.#frame) {
      this.#frame = at.frame;
      this.before = false;
    }
    const { diff, other, stale } = this.#state;
    const frame = diff && other && !stale && diff.status[at.frame] === 'changed' ? other.model.frames[diff.baseOf[at.frame]] : undefined;
    if (!frame) {
      this.before = false;
      return null;
    }
    return this.#partner(at, other!.model.frames) ?? { frame, step: Math.min(at.step, frame.pages.length - 1) };
  }

  /** The earlier page that difftych paired with the page shown. */
  #partner(at: Position, frames: readonly Frame[]): Earlier | null {
    const { found, ctx } = this.#state;
    if (!found) return null;
    const { basePage } = lightOf(found, ctx!.deck!.model.frames[at.frame].pages[at.step]);
    const frame = basePage < 0 ? undefined : frames.find((each) => each.pages.includes(basePage));
    return frame ? { frame, step: frame.pages.indexOf(basePage) } : null;
  }

  /** True when the result lights a part of either version of the page shown: there is something to turn off and on. */
  dims(at: Position): boolean {
    const spot = this.spot(at);
    return spot !== null && [spot.regions.before, spot.regions.after].some(lights);
  }

  closed(): void {
    this.#frame = null;
    this.before = false;
  }

  #set(change: () => void): void {
    change();
    this.#state.ctx?.refresh();
  }

  setBefore(before: boolean): void {
    this.#set(() => { this.before = before; });
  }

  toggleSpot(): void {
    this.#set(() => { this.spotOn = !this.spotOn; });
  }

  /** B and S, on a slide that has an earlier version. */
  key(event: KeyboardEvent, at: Position): boolean {
    if (event.ctrlKey || event.metaKey || event.altKey || !this.of(at)) return false;
    if (event.key === 'b' || event.key === 'B') this.setBefore(!this.before);
    else if ((event.key === 's' || event.key === 'S') && this.dims(at)) this.toggleSpot();
    else return false;
    return true;
  }

  /** Where the page shown differs from its earlier version, as the result says. */
  spot(at: Position): Spot | null {
    const { found, ctx } = this.#state;
    const spot = found && lightOf(found, ctx!.deck!.model.frames[at.frame].pages[at.step]).spot;
    if (!spot) return null;
    const size = ([width, height]: readonly [number, number]): Size => ({ width, height });
    return { regions: spot.regions, before: size(spot.before), after: size(spot.after) };
  }

  /** The side of the spotlight that belongs to the version shown, when there is something to dim. */
  side(spot: Spot | null): SpotSide | null {
    if (!spot || !this.spotOn) return null;
    const side = this.before ? spot.regions.before : spot.regions.after;
    if (!lights(side)) return null;
    return { boxes: side.boxes, moved: side.moved, size: this.before ? spot.before : spot.after };
  }

  /** The words on the slide: which version this is, and remarks on the page unless the reader turned the dimming off. */
  tag(spot: Spot | null, before: Frame, dims: boolean): string {
    const words = this.before ? `Before${before.label ? ` · was ${before.label}` : ''}` : 'After · now';
    const notes = spot && (this.spotOn || !dims) ? (this.before ? spot.regions.before : spot.regions.after).notes.join(' ') : '';
    return notes ? `${words} ${notes}` : words;
  }
}

function switches(versions: Versions, spotlight: boolean) {
  return html`
    <div class="versions" role="group" aria-label="Version of this page" data-testid="lightbox-versions">
      <button aria-pressed=${versions.before ? 'true' : 'false'} data-testid="lightbox-before"
        title="Show this page as it was (B)" @click=${() => versions.setBefore(true)}>Before</button>
      <button aria-pressed=${versions.before ? 'false' : 'true'} data-testid="lightbox-after"
        title="Show this page as it is now (B)" @click=${() => versions.setBefore(false)}>After</button>
    </div>
    ${spotlight ? html`
      <div class="versions">
        <button aria-pressed=${versions.spotOn ? 'true' : 'false'} data-testid="lightbox-spotlight"
          title="Dim what did not change, so the change stands out (S)"
          @click=${() => versions.toggleSpot()}>Spotlight</button>
      </div>` : nothing}`;
}

export function lightboxPart(state: ChangesState, versions: Versions, ctx: () => ViewerContext | null): LightboxPart {
  return {
    header(host, at) {
      render(versions.of(at) ? switches(versions, versions.dims(at)) : nothing, host);
    },
    slideClass(at) {
      return versions.of(at) ? (versions.before ? 'before' : 'after') : null;
    },
    picture(at) {
      const earlier = versions.of(at);
      // While the current version shows, the earlier one is made ready, so a switch is at once.
      return earlier && ctx() ? { deck: state.other!, frame: earlier.frame.index, step: earlier.step, held: !versions.before } : null;
    },
    overlay(host, at, size) {
      const earlier = versions.of(at);
      const spot = earlier ? versions.spot(at) : null;
      const dims = !!earlier && versions.dims(at);
      render(html`
        ${earlier ? html`<span class="version ${versions.before ? 'was' : ''}" data-testid="lightbox-version">${versions.tag(spot, earlier.frame, dims)}</span>` : nothing}
        ${dims ? html`<canvas class="spot" data-testid="lightbox-spot" aria-hidden="true"></canvas>` : nothing}`, host);
      const canvas = host.querySelector<HTMLCanvasElement>('canvas.spot');
      if (canvas) drawSpot(canvas, versions.side(spot), `${at.frame}:${at.step}:${versions.before}`, size);
    },
    closed: () => versions.closed(),
  };
}

/*
 * A changed slide in the lightbox: a switch between before and after, the earlier version in
 * its place, and the spotlight that dims what did not change.
 */
import { html, nothing, render } from 'lit';
import type { LightboxPart, Position, ViewerContext } from '../../viewer/extension.js';
import type { Frame } from '../../core/model.js';
import type { SpotlightProvider, SpotlightRegions } from '../logic/spotlight.js';
import { lightOf } from '../logic/result.js';
import { drawSpot, type SpotSide } from './spot.js';
import type { ChangesState } from './state.js';

type Size = { width: number; height: number };

interface Spot { regions: SpotlightRegions; before: Size; after: Size }
/** The earlier version of the slide shown: its slide, and the step of it that goes with the one shown. */
interface Earlier { frame: Frame; step: number }

export class Versions {
  /** True while the earlier version of the slide is asked for. */
  before = false;
  spotOn = true;
  readonly #state: ChangesState;
  #frame: number | null = null;
  /** What the spotlight was asked about, and its answer. */
  #asked: readonly unknown[] = [];
  #spot: Spot | null = null;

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

  /** True when there is a way to tell what changed within a slide. */
  get tells(): boolean {
    return this.#state.spotlight !== null || this.#state.found !== null;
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
    else if ((event.key === 's' || event.key === 'S') && this.tells) this.toggleSpot();
    else return false;
    return true;
  }

  /**
   * Where the slide shown differs from its earlier version: asked of the spotlight tool, once
   * for each pair, else read from the difftych result.
   */
  spot(at: Position, earlier: Earlier): Spot | null {
    const ctx = this.#state.ctx!;
    const deck = ctx.deck!;
    const provider = this.#state.spotlight;
    const page = deck.model.frames[at.frame].pages[at.step];
    if (!provider) return this.#fromResult(page);
    const basePage = earlier.frame.pages[earlier.step];
    // The same pages of the same two versions, asked of the same tool: nothing new to learn.
    const asked = [provider, deck.sources[0], this.#state.other, page, basePage];
    if (asked.every((value, i) => value === this.#asked[i])) return this.#spot;
    this.#asked = asked;
    this.#spot = null;
    void this.#ask(provider, at, { frame: earlier.frame.index, step: earlier.step }, { page, basePage }, asked);
    return null;
  }

  #fromResult(page: number): Spot | null {
    const spot = this.#state.found && lightOf(this.#state.found, page).spot;
    if (!spot) return null;
    const size = ([width, height]: readonly [number, number]): Size => ({ width, height });
    return { regions: spot.regions, before: size(spot.before), after: size(spot.after) };
  }

  async #ask(
    provider: SpotlightProvider, at: Position, was: Position,
    pages: { page: number; basePage: number }, asked: readonly unknown[],
  ): Promise<void> {
    const ctx = this.#state.ctx!;
    try {
      const [regions, after, before] = await Promise.all([
        provider(pages),
        ctx.deck!.pageSize(at.frame, at.step),
        this.#state.other!.pageSize(was.frame, was.step),
      ]);
      if (this.#asked !== asked || !regions || !after || !before) return;
      this.#spot = { regions, before, after };
      ctx.refresh();
    } catch {
      // No answer: before and after show as they are.
    }
  }

  /** The side of the spotlight that belongs to the version shown, when there is something to dim. */
  side(spot: Spot | null): SpotSide | null {
    if (!spot || !this.spotOn) return null;
    const side = this.before ? spot.regions.before : spot.regions.after;
    if (side.whole || side.boxes.length + side.moved.length === 0) return null;
    return { boxes: side.boxes, moved: side.moved, size: this.before ? spot.before : spot.after };
  }

  /** The words on the slide: which version this is, and remarks of the spotlight tool. */
  tag(spot: Spot | null, before: Frame): string {
    const words = this.before ? `Before${before.label ? ` · was ${before.label}` : ''}` : 'After · now';
    const notes = spot && this.spotOn ? (this.before ? spot.regions.before : spot.regions.after).notes.join(' ') : '';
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
      render(versions.of(at) ? switches(versions, versions.tells) : nothing, host);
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
      const spot = earlier ? versions.spot(at, earlier) : null;
      render(html`
        ${earlier ? html`<span class="version ${versions.before ? 'was' : ''}" data-testid="lightbox-version">${versions.tag(spot, earlier.frame)}</span>` : nothing}
        ${versions.tells ? html`<canvas class="spot" data-testid="lightbox-spot" aria-hidden="true"></canvas>` : nothing}`, host);
      const canvas = host.querySelector<HTMLCanvasElement>('canvas.spot');
      if (canvas) drawSpot(canvas, versions.side(spot), `${at.frame}:${at.step}:${versions.before}`, size);
    },
    closed: () => versions.closed(),
  };
}

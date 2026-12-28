/*
 * The map of the deck at the right edge: what it shows, the frame of what is in view and
 * pointing into it.
 */
import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { rowAt, type Layout } from '../core/layout.js';
import { icons } from './icons.js';
import './minimap.js';
import type { MinimapGeometry } from './minimap.js';
import { drawn, type ViewerParts } from './parts.js';
import { readStoredFlag, storeFlag } from './util.js';

const STORAGE_KEY = 'sectile.minimap';

export class DeckMap {
  readonly #parts: ViewerParts;
  readonly state: { map: boolean };
  /** True once the host, an earlier visit or the width of the element decided about the map. */
  #chosen: boolean;
  #geometry: MinimapGeometry | null = null;
  /** The layout the map shows: the grid's own, or the whole deck while a search filters the grid. */
  #layout: Layout | null = null;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    const stored = readStoredFlag(STORAGE_KEY);
    this.#chosen = stored !== null;
    this.state = drawn(parts, { map: stored ?? true });
  }

  /** Takes over the `minimap` attribute. */
  fromHost(changed: PropertyValues): void {
    const { minimap } = this.#parts.host;
    if (!changed.has('minimap') || (minimap !== 'on' && minimap !== 'off')) return;
    this.#chosen = true;
    this.state.map = minimap === 'on';
  }

  /** The element was measured. True when the map was just taken away for want of room. */
  givesWay(narrow: boolean): boolean {
    if (this.#chosen || this.#parts.host.clientWidth <= 0) return false;
    // No choice from the host or an earlier visit: no map where room is scarce.
    this.#chosen = true;
    if (!narrow || !this.state.map) return false;
    this.state.map = false;
    return true;
  }

  /** The toolbar's button; `ready` once the grid is laid out. */
  button(ready: boolean): TemplateResult {
    return html`<button class="tool roomy" data-testid="minimap-toggle" aria-pressed=${this.state.map ? 'true' : 'false'}
            aria-label="Map of the PDF" title="Map of the PDF" ?disabled=${!ready}
            @click=${() => this.#toggle()}>${icons.map}<span class="word">Map</span></button>`;
  }

  render(): TemplateResult | typeof nothing {
    if (!this.state.map) return nothing;
    const view = this.#view();
    return html`
            <sectile-minimap class="map" data-testid="minimap"
              .geometry=${this.#geometry}
              .viewTop=${view.top}
              .viewHeight=${view.height}
              @seek=${(event: CustomEvent<number>) => this.#seek(event.detail)}
            ></sectile-minimap>`;
  }

  /** What the map draws, anew when something it shows changed. */
  update(has: (key: string) => boolean, relaid: boolean): void {
    const drawn = ['marked', 'map', 'selected', 'links', '_extRevision', 'matches'];
    if (relaid || drawn.some(has)) {
      // Under a search the map keeps the whole deck and shades what does not match, so the
      // reader sees where in the lecture the matches lie.
      this.#layout = this.#parts.view.layout && this.#parts.search.laid && this.state.map ? this.#parts.view.computeLayout(null) : this.#parts.view.layout;
      this.#geometry = this.#layout ? {
        layout: this.#layout, rowWidth: this.#parts.view.state.rowWidth, tileWidth: this.#parts.zoom.width, gap: this.#parts.zoom.gap,
        padding: this.#parts.view.padding, captionHeight: this.#parts.view.captionHeight, marked: this.#parts.navigate.state.marked, matches: this.#parts.search.matches,
        selected: this.#parts.selection.state.selected, relations: this.#parts.selection.relations,
        ...this.#parts.extensions.mapColouring(this.#parts.document.model!),
      } : null;
    }
  }

  /**
   * The visible part of the grid in the map's own layout. Without a search the two layouts
   * are one. Under a search the map shows the whole deck: the frame then spans from the
   * first to the last slide that is visible in the filtered grid.
   */
  #view(): { top: number; height: number } {
    const layout = this.#parts.view.layout;
    const map = this.#layout;
    if (!layout || !map || map === layout) return { top: this.#parts.scroll.top, height: this.#parts.view.state.viewHeight };
    const top = this.#parts.scroll.top - this.#parts.view.padding;
    const bottom = top + this.#parts.view.state.viewHeight;
    let first = -1;
    let last = -1;
    for (let i = layout.rows.length ? rowAt(layout.rows, top) : 0; i < layout.rows.length; i++) {
      const row = layout.rows[i];
      if (row.top >= bottom) break;
      if (row.kind !== 'tiles' || row.tiles.length === 0 || row.top + row.height <= top) continue;
      if (first === -1) first = row.tiles[0].frame.index;
      last = row.tiles[row.tiles.length - 1].frame.index;
    }
    const from = first >= 0 ? map.rowOfFrame[first] : -1;
    const to = last >= 0 ? map.rowOfFrame[last] : -1;
    if (from < 0 || to < 0) return { top: 0, height: 0 };
    const start = map.rows[from].top + this.#parts.view.padding;
    return { top: start, height: map.rows[to].top + map.rows[to].height + this.#parts.view.padding - start };
  }

  /** Of the matches in the grid, the one nearest to this slide; -1 without one. */
  #nearestShown(wanted: number, layout: Layout): number {
    let best = -1;
    for (const index of this.#parts.search.matches ?? []) {
      if (layout.rowOfFrame[index] < 0) continue;
      if (best < 0 || Math.abs(index - wanted) < Math.abs(best - wanted)) best = index;
    }
    return best;
  }

  /** The reader pointed at a place in the map: `position` is a scroll position in the map's layout. */
  #seek(position: number): void {
    this.#parts.scroll.unfollow();
    this.#parts.extensions.moved('wheel');
    const layout = this.#parts.view.layout;
    const map = this.#layout;
    if (!layout || !map || map === layout || !this.#parts.search.matches) {
      this.#parts.scroll.set(position);
      return;
    }
    // The map shows the whole deck, the grid only the matches: go to the match nearest to
    // the slide in the middle of where the frame was put.
    const middle = position + this.#view().height / 2 - this.#parts.view.padding;
    let wanted = -1;
    for (let i = map.rows.length ? rowAt(map.rows, middle) : 0; i < map.rows.length && wanted < 0; i++) {
      const row = map.rows[i];
      if (row.kind === 'tiles' && row.tiles.length > 0) wanted = row.tiles[0].frame.index;
    }
    if (wanted < 0) wanted = this.#parts.document.model ? this.#parts.document.model.frames.length - 1 : 0;
    const best = this.#nearestShown(wanted, layout);
    if (best < 0) return;
    this.#parts.scroll.show({ kind: 'frame', id: best, align: 'centre' });
    this.#parts.host.requestUpdate();
  }

  #toggle(): void {
    this.#parts.scroll.keepPlace();
    this.state.map = !this.state.map;
    this.#chosen = true;
    storeFlag(STORAGE_KEY, this.state.map);
  }
}

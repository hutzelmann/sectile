import { LitElement, css, html, type PropertyValues, type TemplateResult } from 'lit';
import type { Layout, TileSpec } from '../core/layout.js';
import type { Relations } from '../core/links.js';
import { cellOwner, rowAt } from '../core/layout.js';
import { theme } from './theme.js';

/** What the map needs to know about the grid, in the grid's own pixels. */
export interface MinimapGeometry {
  layout: Layout;
  /** Width of a row of tiles. */
  rowWidth: number;
  tileWidth: number;
  gap: number;
  /** Space around the rows, on every side. */
  padding: number;
  /** Height of the caption below a tile; the map draws the slide only. */
  captionHeight: number;
  /** Index of the marked frame, or null. */
  marked: number | null;
  /**
   * Frames that pass the search filter, or null without a filter. The layout given here
   * is then the whole deck; frames outside this set are drawn as shades.
   */
  matches: ReadonlySet<number> | null;
  /** Indices of the selected frames; drawn in the accent colour. */
  selected?: ReadonlySet<number>;
  /** What the selected frames link to and what links to them; drawn in their colours. */
  relations?: Relations;
  /** The colours extensions give a slide or pile, as CSS values; several share its box. */
  colours?: (frame: number, step: number | null) => string[];
  pileColours?: (heading: number) => string[];
}

interface Box { x: number; y: number; width: number; height: number }

/** Fills a box in equal vertical parts, one per colour. */
function fillParts(context: CanvasRenderingContext2D, colours: readonly string[], { x, y, width, height }: Box): void {
  const part = width / colours.length;
  colours.forEach((colour, i) => {
    context.fillStyle = colour;
    context.fillRect(x + i * part, y, part, height);
  });
}

/** The dashed outline of a box, in vertical parts where it has several colours. */
function outline(context: CanvasRenderingContext2D, colours: readonly string[], { x, y, width, height }: Box): void {
  const part = width / colours.length;
  context.lineWidth = 1;
  context.setLineDash([2, 2]);
  colours.forEach((colour, i) => {
    context.save();
    if (colours.length > 1) {
      context.beginPath();
      context.rect(x + i * part, y, part, height);
      context.clip();
    }
    context.strokeStyle = colour;
    context.strokeRect(x + 0.5, y + 0.5, Math.max(1, width - 1), Math.max(1, height - 1));
    context.restore();
  });
  context.setLineDash([]);
}

/** The colours of one drawing of the map. */
interface Palette {
  slide: string;
  muted: string;
  mark: string;
  accent: string;
  linkTo: string;
  linkFrom: string;
  colourOf(value: string): string;
}

/** The colour of what the reader is after, a selected, linked or marked slide; else null. */
function ownColour(g: MinimapGeometry, palette: Palette, index: number): string | null {
  if (g.selected?.has(index)) return palette.accent;
  if (g.relations?.to.has(index)) return palette.linkTo;
  if (g.relations?.from.has(index)) return palette.linkFrom;
  return index === g.marked ? palette.mark : null;
}

/** The colours of the extensions for one box. */
function flagColours(g: MinimapGeometry, palette: Palette, spec: TileSpec): string[] {
  const index = spec.frame.index;
  return (g.colours?.(index, spec.whole ? null : spec.step) ?? []).map((value) => palette.colourOf(value));
}

/** The box of one slide, or of one step where the grid shows steps as tiles. */
function drawTile(context: CanvasRenderingContext2D, g: MinimapGeometry, palette: Palette, spec: TileSpec, box: Box): void {
  const index = spec.frame.index;
  // Slightly see-through, so the chapter colour behind stays readable. Under a search,
  // slides that do not match are mere shades.
  const dimmed = g.matches !== null && !g.matches.has(index);
  const own = ownColour(g, palette, index);
  const parts = own ? [] : flagColours(g, palette, spec);
  const faint = dimmed ? 0.22 : g.matches ? 1 : 0.82;
  const flagged = dimmed ? 0.5 : 1;
  context.globalAlpha = own ? 1 : parts.length > 0 ? flagged : faint;
  context.fillStyle = own ?? (dimmed ? palette.muted : palette.slide);
  if (parts.length > 0) fillParts(context, parts, box);
  else context.fillRect(box.x, box.y, box.width, box.height);
  context.globalAlpha = 1;
}

/**
 * A narrow picture of the whole grid: bars for headings, small boxes for slides, and a
 * frame for the part that is visible. Clicking or dragging moves the grid.
 *
 * The map shows shape only and repeats what scrolling does, so it is hidden from assistive
 * technology and takes no keyboard focus.
 *
 * @fires seek - The reader wants this scroll position. Detail: number.
 */
export class SectileMinimap extends LitElement {
  static properties = {
    geometry: { attribute: false },
    viewTop: { type: Number },
    viewHeight: { type: Number },
    _hover: { state: true },
  };

  declare geometry: MinimapGeometry | null;
  /** Top of the visible part, in the pixels of the layout given in `geometry`. */
  declare viewTop: number;
  declare viewHeight: number;
  declare _hover: string;

  #resize: ResizeObserver | null = null;
  #width = 0;
  #height = 0;
  #drag: { pointer: number; grab: number } | null = null;
  #scheme: MediaQueryList | null = null;

  constructor() {
    super();
    this.geometry = null;
    this.viewTop = 0;
    this.viewHeight = 0;
    this._hover = '';
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.#resize = new ResizeObserver(() => this.#measure());
    this.#resize.observe(this);
    this.#scheme = window.matchMedia('(prefers-color-scheme: dark)');
    this.#scheme.addEventListener('change', this.#redraw);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#resize?.disconnect();
    this.#resize = null;
    this.#scheme?.removeEventListener('change', this.#redraw);
    this.#drag = null;
  }

  #redraw = (): void => {
    // Colours come from the style sheet; wait until the new scheme has been applied.
    requestAnimationFrame(() => this.#draw());
  };

  #measure(): void {
    const width = this.clientWidth;
    const height = this.clientHeight;
    if (width === this.#width && height === this.#height) return;
    this.#width = width;
    this.#height = height;
    this.#draw();
    this.requestUpdate();
  }

  protected updated(changed: PropertyValues): void {
    if (changed.has('geometry')) this.#draw();
  }

  /** Height of the grid's content, with its padding. */
  get #contentHeight(): number {
    const g = this.geometry;
    return g ? g.layout.height + 2 * g.padding : 0;
  }

  /**
   * Map pixels per grid pixel, across and down. The whole grid always fits the strip's
   * height; a short grid is not stretched beyond its proportions.
   */
  get #scale(): { x: number; y: number } {
    const g = this.geometry;
    if (!g || this.#width <= 0 || this.#height <= 0) return { x: 0, y: 0 };
    const x = this.#width / Math.max(1, g.rowWidth + 2 * g.padding);
    const y = Math.min(x, this.#height / Math.max(1, this.#contentHeight));
    return { x, y };
  }

  #draw(): void {
    const canvas = this.renderRoot.querySelector('canvas');
    const g = this.geometry;
    if (!canvas) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(this.#width * ratio));
    canvas.height = Math.max(1, Math.round(this.#height * ratio));
    const context = canvas.getContext('2d');
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, this.#width, this.#height);
    if (!g) return;

    const colour = (name: string): string => {
      const probe = this.renderRoot.querySelector<HTMLElement>(`.probe.${name}`);
      return probe ? getComputedStyle(probe).color : '#888';
    };
    /** The colour a CSS value stands for here, such as one with custom properties. */
    const resolved = new Map<string, string>();
    const colourOf = (value: string): string => {
      let found = resolved.get(value);
      const probe = this.renderRoot.querySelector<HTMLElement>('.probe.any');
      if (found === undefined && probe) {
        probe.style.color = '';
        probe.style.color = value;
        found = getComputedStyle(probe).color;
        resolved.set(value, found);
      }
      return found ?? '#888';
    };
    const slide = colour('slide');
    const muted = colour('muted');
    const mark = colour('mark');
    const accent = colour('accent');
    const linkTo = colour('link-to');
    const linkFrom = colour('link-from');
    const palette: Palette = { slide, muted, mark, accent, linkTo, linkFrom, colourOf };
    const { x: sx, y: sy } = this.#scale;
    const left = g.padding * sx;
    const tile = Math.max(1, g.tileWidth * sx);
    const pitch = (g.tileWidth + g.gap) * sx;


    // Chapter backgrounds first: how much of the deck each chapter takes.
    for (const band of g.layout.bands) {
      context.fillStyle = colour(`c${band.index % 6}`);
      context.fillRect(0, (band.top + g.padding) * sy, this.#width, Math.max(1, band.height * sy));
    }

    for (const row of g.layout.rows) {
      const top = (row.top + g.padding) * sy;
      if (row.kind === 'heading') {
        // Quiet marks: the chapter bands carry the structure, and colour is kept for what
        // stands out (changes, marks, the selection). A part: a hairline across, between the
        // bands of two chapters. Chapters, sections, deeper: shorter, thinner, fainter bars.
        const rank = row.heading.rank;
        const span = this.#width - 2 * left;
        const bottom = top + row.height * sy;
        context.fillStyle = muted;
        if (rank === 0) {
          context.globalAlpha = 0.45;
          context.fillRect(left, Math.round(top + row.height * sy / 2), span, 1);
        } else {
          const step = Math.min(rank, 3) - 1;
          context.globalAlpha = [0.9, 0.6, 0.45][step];
          const thickness = Math.max(1, Math.min([2, 1.5, 1][step], row.height * sy));
          context.fillRect(left, bottom - thickness, Math.max(4, span * [0.55, 0.35, 0.22][step]), thickness);
        }
        context.globalAlpha = 1;
      } else if (row.kind === 'tiles') {
        // The tiles stand below the lane for the names of groups, as in the grid.
        const below = top + row.lane * sy;
        const height = Math.max(1, (row.height - row.lane - g.captionHeight) * sy - 0.5);
        for (const part of row.parts) {
          // Where a group starts: a bar in the lane, as long as its tiles in this row and a
          // little short of the next group's.
          if (!part.first) continue;
          const thickness = Math.max(1, Math.min(2, row.lane * sy));
          context.globalAlpha = 0.5;
          context.fillStyle = muted;
          context.fillRect(left + part.from * pitch, below - thickness, Math.max(2, (part.to - part.from) * pitch + tile - 1.5), thickness);
          context.globalAlpha = 1;
        }
        row.cells.forEach((cell, column) => {
          if (cell.kind !== 'tile') {
            // The stub of a folded group, the placeholder of an empty one: an outline, in the
            // colours extensions give a pile.
            const colours = (cell.kind === 'stub' ? g.pileColours?.(cell.heading.id) ?? [] : []).map(colourOf);
            outline(context, colours.length > 0 ? colours : [muted], { x: left + column * pitch, y: below, width: tile, height });
            return;
          }
          drawTile(context, g, palette, cell.tile, { x: left + column * pitch, y: below, width: Math.max(1, tile - 0.5), height });
        });
      } else if (row.kind === 'ghost') {
        const height = Math.max(1, (row.height - g.captionHeight) * sy - 0.5);
        context.strokeStyle = muted;
        context.lineWidth = 1;
        context.setLineDash([2, 2]);
        context.strokeRect(left + 0.5, top + 0.5, Math.max(1, tile - 1), Math.max(1, height - 1));
        context.setLineDash([]);
      }
    }

  }

  /** Grid scroll position that puts the map position `y` in the middle of the visible part. */
  #scrollFor(y: number, grab: number): number {
    const { y: sy } = this.#scale;
    if (sy <= 0) return 0;
    return (y - grab) / sy;
  }

  #localY(event: PointerEvent): number {
    return event.clientY - this.getBoundingClientRect().top;
  }

  #onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || !this.geometry) return;
    const { y: sy } = this.#scale;
    const y = this.#localY(event);
    const top = this.viewTop * sy;
    const height = this.viewHeight * sy;
    // On the frame: drag it from where it was taken. Elsewhere: the frame jumps there, centred.
    const grab = y >= top && y <= top + height ? y - top : height / 2;
    this.#drag = { pointer: event.pointerId, grab };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.#seek(this.#scrollFor(y, grab));
    event.preventDefault();
  }

  #onPointerMove(event: PointerEvent): void {
    const y = this.#localY(event);
    if (this.#drag && this.#drag.pointer === event.pointerId) {
      this.#seek(this.#scrollFor(y, this.#drag.grab));
      return;
    }
    this.#describe(event.clientX - this.getBoundingClientRect().left, y);
  }

  #onPointerUp(event: PointerEvent): void {
    if (this.#drag?.pointer === event.pointerId) this.#drag = null;
  }

  /** Names the section or group under the pointer, as a tooltip. */
  #describe(x: number, y: number): void {
    const g = this.geometry;
    const { x: sx, y: sy } = this.#scale;
    if (!g || sx <= 0 || sy <= 0 || g.layout.rows.length === 0) return;
    const rows = g.layout.rows;
    const pointed = rowAt(rows, y / sy - g.padding);
    let name = '';
    for (let index = pointed; index >= 0 && name === ''; index--) {
      const row = rows[index];
      if (row.kind === 'heading' || row.kind === 'ghost') name = row.heading.title;
      if (row.kind !== 'tiles') continue;
      // Groups stand side by side: in the row pointed at, the column says which one.
      const column = Math.min(row.cells.length - 1, Math.max(0, index === pointed ? Math.floor((x / sx - g.padding) / (g.tileWidth + g.gap)) : 0));
      // In the lane above a section's folder stands its tab: the section, not the group below.
      const tab = index === pointed && y / sy - g.padding < row.top + row.lane
        ? row.parts.find((part) => part.kind === 'folder' && part.from <= column && column <= part.to) : undefined;
      name = tab ? tab.heading.title : cellOwner(row.cells[column])?.title ?? '';
      break;
    }
    if (name !== this._hover) this._hover = name;
  }

  #seek(scrollTop: number): void {
    this.dispatchEvent(new CustomEvent<number>('seek', { detail: scrollTop }));
  }

  protected render(): TemplateResult {
    const { y: sy } = this.#scale;
    const top = this.viewTop * sy;
    const height = this.viewHeight > 0 ? Math.max(6, this.viewHeight * sy) : 0;
    return html`
      <div class="strip" title=${this._hover} aria-hidden="true"
        data-filtered=${this.geometry?.matches ? 'true' : 'false'}
        @pointerdown=${this.#onPointerDown} @pointermove=${this.#onPointerMove}
        @pointerup=${this.#onPointerUp} @pointercancel=${this.#onPointerUp}>
        <canvas></canvas>
        <div class="view" data-testid="minimap-view" ?hidden=${height === 0}
          style="top:${top}px;height:${height}px"></div>
        <span class="probe slide"></span><span class="probe any"></span>
        <span class="probe muted"></span><span class="probe mark"></span><span class="probe accent"></span>
        <span class="probe link-to"></span><span class="probe link-from"></span>
        ${[0, 1, 2, 3, 4, 5].map((i) => html`<span class="probe c${i}" style="color:var(--_chapter-${i})"></span>`)}
      </div>
    `;
  }

  static styles = [theme, css`
    :host {
      display: block;
      position: relative;
      overflow: hidden;
      background: var(--_bg);
      border-left: 1px solid var(--_border);
      touch-action: none;
      user-select: none;
    }
    .strip {
      position: absolute;
      inset: 0;
      cursor: pointer;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
    .view {
      position: absolute;
      left: 0;
      right: 0;
      box-sizing: border-box;
      background: var(--_map-view);
      border-top: 1px solid var(--_accent);
      border-bottom: 1px solid var(--_accent);
      pointer-events: none;
    }
    .view[hidden] {
      display: none;
    }
    .probe {
      display: none;
    }
    .probe.slide { color: var(--_map-slide); }
    .probe.muted { color: var(--_muted); }
    .probe.mark { color: var(--_mark); }
    .probe.accent { color: var(--_accent); }
    .probe.link-to { color: var(--_link-to); }
    .probe.link-from { color: var(--_link-from); }
  `];
}

customElements.define('sectile-minimap', SectileMinimap);

declare global {
  interface HTMLElementTagNameMap {
    'sectile-minimap': SectileMinimap;
  }
}

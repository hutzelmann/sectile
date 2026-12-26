/*
 * The small pictures on the cards: which are asked for, painted onto the tiles, carried over to
 * a new version of the PDF, and which slide of a folded group lies on its pile.
 */
import type { ReactiveController } from 'lit';
import { coverOf, pictureShare } from '../core/cover.js';
import { rowAt, type Row } from '../core/layout.js';
import type { DocumentModel, Frame, Heading } from '../core/model.js';
import { PdfThumbnailSource, type Thumbnail, type ThumbnailSource } from '../pdf/thumbs.js';
import { deckPages, lastPage } from './pages.js';
import { drawn, type ViewerParts } from './parts.js';
import { pageAt } from '../core/model.js';
import { coverStartOf, pixelRatio } from './util.js';

export class Previews implements ReactiveController {
  readonly #parts: ViewerParts;
  /** Carried-over previews of slides in the grid that are not checked yet. */
  readonly state: { checking: number };
  /** Makes the previews of the PDF shown; null without one. */
  #source: ThumbnailSource | null = null;
  #frame = 0;
  #painted = new WeakMap<HTMLCanvasElement, { thumbnail: Thumbnail; page: number }>();
  /** For folded groups: which of their slides lies on the pile, as an index into their frames. */
  #covers = new Map<number, number>();
  /** How much picture the pages of this PDF show, as far as their signatures were read. */
  #shares = new Map<number, number>();
  /** Folded groups that wait for their cover, and those that were asked for. */
  #coverQueue: Heading[] = [];
  #coverAsked = new Set<number>();
  #coverBusy = false;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, { checking: 0 });
    parts.host.addController(this);
  }

  hostDisconnected(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }

  get source(): ThumbnailSource | null {
    return this.#source;
  }

  /** Takes over the previews of a PDF just read. */
  adopt(source: ThumbnailSource): void {
    this.#shares = new Map();
    this.#source = source;
    source.onReady = () => this.#schedulePaint();
  }

  /** Lets go of the previews of the PDF shown. */
  drop(): void {
    this.#source?.destroy();
    this.#source = null;
  }

  /** True once the slide on the pile of a group is chosen by its picture. */
  coverKnown(heading: number): boolean {
    return this.#covers.has(heading);
  }

  /** What is held and was done, for diagnostics and tests. */
  get counts(): {
    held: number; pixels: number; rendered: number; kept: number;
    carried: number; confirmed: number; replaced: number; waiting: number;
  } {
    const thumbs = this.#source as (ThumbnailSource & Partial<Pick<PdfThumbnailSource,
      'cachedCount' | 'cachedPixels' | 'renderedCount' | 'keptCount' | 'carriedCount' | 'confirmedCount' | 'replacedCount' | 'provisionalPages'>>) | null;
    // A host's own source of previews may count none of it.
    const known = (count: number | undefined) => count ?? 0;
    return {
      held: known(thumbs?.cachedCount), pixels: known(thumbs?.cachedPixels),
      rendered: known(thumbs?.renderedCount), kept: known(thumbs?.keptCount),
      carried: known(thumbs?.carriedCount), confirmed: known(thumbs?.confirmedCount),
      replaced: known(thumbs?.replacedCount), waiting: known(thumbs?.provisionalPages?.size),
    };
  }

  request(): void {
    const layout = this.#parts.view.layout;
    const thumbs = this.#source;
    if (!layout || !thumbs || this.#parts.view.rest.on) return;
    const { rows } = this.#parts.view.visibleRows();
    const width = Math.round(this.#parts.zoom.renderWidth * pixelRatio());
    const top = this.#parts.scroll.top - this.#parts.view.padding;
    const bottom = top + this.#parts.view.state.viewHeight;
    const inView: number[] = [];
    const nearby: number[] = [];
    for (const row of rows) {
      if (row.kind !== 'tiles') continue;
      const target = row.top + row.height > top && row.top < bottom ? inView : nearby;
      for (const tile of row.tiles) target.push(this.#pageOf(tile));
      target.push(...this.coverPages(row));
    }
    const wanted = new Map<number, number>();
    for (const page of inView) wanted.set(page, width);
    for (const page of nearby) if (!wanted.has(page)) wanted.set(page, width);
    thumbs.want(wanted, this.#ahead(wanted, width));
  }

  /**
   * The previews of all other slides shown in the grid, nearest to the view first, to be
   * made while the page is idle: a reader who comes back later finds them there. Not
   * before the text is read and a comparison is done; those serve the search and the flags.
   */
  #ahead(wanted: ReadonlyMap<number, number>, width: number): Map<number, number> {
    const later = new Map<number, number>();
    const layout = this.#parts.view.layout;
    const comparing = this.#parts.document.comparing;
    if (!layout || this.#parts.search.progress < 1 || comparing || this.#parts.document.structure < 1) return later;
    const rows = layout.rows;
    const centre = rowAt(rows, this.#parts.scroll.top - this.#parts.view.padding + this.#parts.view.state.viewHeight / 2);
    const add = (row: Row | undefined): void => {
      if (row?.kind !== 'tiles') return;
      for (const tile of row.tiles) {
        const page = this.#pageOf(tile);
        if (!wanted.has(page)) later.set(page, width);
      }
      for (const page of this.coverPages(row)) if (!wanted.has(page)) later.set(page, width);
    };
    for (let distance = 0; centre - distance >= 0 || centre + distance < rows.length; distance++) {
      add(rows[centre + distance]);
      if (distance > 0) add(rows[centre - distance]);
    }
    return later;
  }

  #schedulePaint(): void {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.paint();
    });
  }

  /** Copies available previews onto the tiles' canvases. */
  paint(): void {
    const thumbs = this.#source;
    if (!thumbs) return;
    const checking = this.#countChecking();
    if (checking !== this.state.checking) this.state.checking = checking;
    for (const canvas of this.#parts.host.renderRoot.querySelectorAll<HTMLCanvasElement>('canvas.preview')) {
      const page = Number(canvas.dataset.page);
      const thumbnail = thumbs.peek(page);
      const painted = this.#painted.get(canvas);
      if (!thumbnail || thumbnail.image.width === 0) continue;
      if (painted && painted.thumbnail === thumbnail && painted.page === page) continue;
      canvas.width = thumbnail.image.width;
      canvas.height = thumbnail.image.height;
      canvas.getContext('2d')?.drawImage(thumbnail.image, 0, 0);
      canvas.dataset.ready = 'true';
      this.#painted.set(canvas, { thumbnail, page });
    }
  }

  /** Carried-over previews of slides shown in the grid that are not checked yet. */
  #countChecking(): number {
    const thumbs = this.#source;
    const layout = this.#parts.view.layout;
    if (!(thumbs instanceof PdfThumbnailSource) || !layout) return 0;
    const waiting = thumbs.provisionalPages;
    if (waiting.size === 0) return 0;
    let count = 0;
    for (const row of layout.rows) {
      if (row.kind !== 'tiles') continue;
      for (const tile of row.tiles) if (waiting.has(this.#pageOf(tile))) count++;
      for (const page of this.coverPages(row)) if (waiting.has(page)) count++;
    }
    return count;
  }

  /**
   * Hands the previews of the version shown over to the source of the new one, by page of the
   * new version: within a slide found again, step by step from the last one, which is the one
   * the grid shows. A source that makes no previews ahead takes only those in and near view.
   */
  carry(old: DocumentModel, model: DocumentModel, target: readonly number[], thumbs: PdfThumbnailSource): void {
    const source = this.#source;
    if (!(source instanceof PdfThumbnailSource)) return;
    let near: Set<number> | null = null;
    if (!thumbs.makesAhead) {
      near = new Set();
      for (const row of this.#parts.view.visibleRows().rows) {
        if (row.kind !== 'tiles') continue;
        for (const tile of row.tiles) near.add(pageAt(old, tile.frame, tile.step));
        for (const page of this.coverPages(row)) near.add(page);
      }
    }
    const pageOf = new Map<number, number>();
    old.frames.forEach((frame, i) => {
      const now = target[i] >= 0 ? model.frames[target[i]] : undefined;
      if (!now) return;
      const was = deckPages(old, frame);
      const is = deckPages(model, now);
      const steps = Math.min(was.length, is.length);
      for (let s = 1; s <= steps; s++) pageOf.set(was[was.length - s], is[is.length - s]);
    });
    const carried = new Map<number, Thumbnail>();
    const left: Thumbnail[] = [];
    for (const [page, thumbnail] of source.handOver()) {
      const to = pageOf.get(page);
      if (to !== undefined && !carried.has(to) && (!near || near.has(page))) carried.set(to, thumbnail);
      else left.push(thumbnail);
    }
    for (const { image } of left) image.width = image.height = 0;
    thumbs.carry(carried);
  }

  /** A new reading of the outline: the groups are others, their covers are found anew. */
  forgetCovers(): void {
    this.#covers = new Map();
    this.#coverAsked = new Set();
    this.#coverQueue = [];
  }

  /** Asks for the covers of the folded groups near the view that have none yet. */
  wantCovers(): void {
    if (this.#parts.document.structure < 1 || !this.#parts.document.pages || this.#parts.view.rest.on) return;
    for (const row of this.#parts.view.visibleRows().rows) {
      if (row.kind !== 'tiles') continue;
      for (const cell of row.cells) {
        // One slide is its own cover.
        if (cell.kind !== 'stub' || cell.heading.frames.length < 2) continue;
        const { id } = cell.heading;
        if (this.#covers.has(id) || this.#coverAsked.has(id)) continue;
        this.#coverAsked.add(id);
        this.#coverQueue.push(cell.heading);
      }
    }
    if (!this.#coverBusy && this.#coverQueue.length > 0) void this.#findCovers();
  }

  /**
   * Finds, group by group, the slide that shows the most picture: reads the picture
   * signature of each slide (kept by content where the PDF has a key), one page at a time,
   * behind scrolling and the previews.
   */
  async #findCovers(): Promise<void> {
    const pages = this.#parts.document.pages;
    const model = this.#parts.document.model;
    if (!pages || !model) return;
    // Another PDF or another reading of its outline since: these groups are no longer shown.
    const stale = () => this.#parts.document.pages !== pages || this.#parts.document.model !== model;
    this.#coverBusy = true;
    try {
      for (let heading = this.#coverQueue.shift(); heading; heading = this.#coverQueue.shift()) {
        const shares: number[] = [];
        for (const frame of heading.frames) {
          const page = lastPage(model, frame);
          let share = this.#shares.get(page);
          if (share === undefined) {
            if (this.#parts.view.rest.on) await this.#parts.view.rest.over();
            if (stale()) return;
            const signature = await this.#parts.document.picture(page);
            if (stale()) return;
            share = pictureShare(signature);
            this.#shares.set(page, share);
            await new Promise((resolve) => setTimeout(resolve, 0));
            if (stale()) return;
          }
          shares.push(share);
        }
        this.#covers.set(heading.id, coverOf(shares, coverStartOf(heading)));
        this.#parts.host.requestUpdate();
      }
    } finally {
      this.#coverBusy = false;
    }
  }

  /**
   * The slide that lies on a pile: the first with a title of its own (an overview a template
   * inserted has none), until another is found to show clearly more picture.
   */
  coverFrame(heading: Heading): Frame {
    return heading.frames[this.#covers.get(heading.id) ?? coverStartOf(heading)] ?? heading.frames[0];
  }

  /** The deck page a tile shows. */
  #pageOf({ frame, step }: { frame: Frame; step: number }): number {
    return pageAt(this.#parts.document.model!, frame, step);
  }

  /** The pages shown on the piles of a row: the last step of each cover. */
  coverPages(row: Row): number[] {
    if (row.kind !== 'tiles') return [];
    const pages: number[] = [];
    for (const cell of row.cells) {
      if (cell.kind !== 'stub') continue;
      const cover = this.coverFrame(cell.heading);
      pages.push(lastPage(this.#parts.document.model!, cover));
    }
    return pages;
  }
}

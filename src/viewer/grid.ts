/*
 * The grid: the area that scrolls, with its messages, rows, cards and piles.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { repeat } from 'lit/directives/repeat.js';
import type { Cell, Row, TileSpec, TrayPart } from '../core/layout.js';
import { cardWord, pageAt, type Frame } from '../core/model.js';
import { DITTO, captionName, nameBefore, nameParts } from '../core/names.js';
import { icons } from './icons.js';
import type { ViewerParts } from './parts.js';
import { dataAttributes, decorated, groupTarget, type Decorated } from './pieces.js';
import { lastPage } from './pages.js';
import { renderPile } from './pile.js';
import { CHAPTER_COLOURS, cellKey, elementLevel, headingElement, rowKey } from './util.js';

function loadingWords({ opening, loadProgress }: ViewerParts['document']['state']): string {
  if (opening) return `Opening PDF ${Math.min(opening.open + 1, opening.total)} of ${opening.total}`;
  return `Loading${loadProgress !== null ? ` ${Math.round(loadProgress * 100)} %` : '…'}`;
}

export class Grid {
  readonly #parts: ViewerParts;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
  }

  render(): TemplateResult {
    const { view, scroll, selection, panels, document, search } = this.#parts;
    const layout = view.layout;
    const { rows } = view.visibleRows();
    const inset = layout ? view.rowInset(layout) : 0;
    // A grid for assistive technology, once it has rows: of them only those near the view are drawn, each with its number.
    const gridRole = layout && layout.rows.length > 0 ? 'grid' : undefined;
    return html`
          <div class="scroller" tabindex="-1" @scroll=${() => { scroll.onScroll(); selection.press.cancel(); }}
            @pointermove=${(event: PointerEvent) => selection.press.move(event)}
            @pointerup=${() => selection.press.lift()} @pointercancel=${() => selection.press.cancel()}
            @contextmenu=${(event: Event) => selection.contextMenu(event)}
            @focusin=${(event: FocusEvent) => selection.keys.focused(event)} @focusout=${() => queueMicrotask(() => selection.keys.apply())}
            @click=${panels.spent}
            @pointerdown=${(event: PointerEvent) => {
              // The press that closes something does nothing else: no long press, and its click is spent.
              selection.pointerDown(event, !panels.pressed(event));
              scroll.unfollow();
            }}>
            ${document.state.status === 'loading' ? html`
              <div class="message" role="status">${loadingWords(document.state)}</div>` : nothing}
            ${document.state.status === 'error' ? html`
              <div class="message error" role="alert">This PDF could not be shown. ${document.state.error}</div>` : nothing}
            ${layout && layout.rows.length === 0 && search.matches && search.matches.size === 0 ? html`
              <div class="message" role="status" data-testid="empty">
                ${search.emptyWords()}
              </div>` : nothing}
            <div class="sheet" style="height:${view.contentHeight}px" role=${ifDefined(gridRole)} aria-label=${ifDefined(gridRole && `${cardWord(document.model) === 'slide' ? 'Slides' : 'Pages'}`)}
              aria-multiselectable=${ifDefined(gridRole && 'true')} aria-rowcount=${ifDefined(gridRole && layout?.rows.length)}>
              ${view.visibleBands().map((band) => html`
                <div class="band" aria-hidden="true" data-chapter=${band.index}
                  style="top:${band.top + view.padding}px;height:${band.height}px;background:var(--_chapter-${band.index % CHAPTER_COLOURS});border-left-color:var(--_chapter-strong-${band.index % CHAPTER_COLOURS})"></div>`)}
              ${repeat(rows, (row) => rowKey(row), (row) => this.#row(row, inset))}
              ${this.#parts.trays.ring(inset)}
            </div>
          </div>`;
  }

  #row(row: Row, inset: number): TemplateResult {
    const top = row.top + this.#parts.view.padding;
    const layout = this.#parts.view.layout!;
    const at = layout.rows.indexOf(row) + 1;
    /** A row with one cell over all columns, which takes no box of its own. */
    const wide = (content: TemplateResult): TemplateResult => html`<div class="as-row" role="row" aria-rowindex=${at}><div class="as-cell" role="gridcell" aria-colspan=${layout.columns}>${content}</div></div>`;
    if (row.kind === 'heading') {
      const { heading } = row;
      const deco = decorated(this.#parts.extensions.decorate(groupTarget(heading, 'row', row.collapsed)));
      const button = html`
        <button class="heading-button" data-fk="h${heading.id}" aria-expanded=${row.collapsed ? 'false' : 'true'}
          data-count=${this.#parts.folds.said(heading.id)} aria-label=${heading.title + deco.label}
          @click=${() => this.#parts.folds.toggle(heading)}>
          <span class="chevron ${row.collapsed ? '' : 'open'}">${icons.chevron}</span>
          <span class="heading-text">${heading.title}</span>
          ${deco.at('caption')}
        </button>`;
      const style = `top:${top}px;height:${row.height}px;left:${this.#parts.view.padding}px;right:${this.#parts.view.padding}px`;
      return wide(headingElement(elementLevel(this.#parts.document.model, heading), `row heading rank-${Math.min(6, heading.rank)}`, style, heading.id, html`${button}${deco.at('edge')}`));
    }
    if (row.kind === 'ghost') {
      const width = this.#parts.zoom.width;
      return html`
        <div class="row tiles" role="row" aria-rowindex=${at} style="top:${top}px;left:${this.#parts.view.padding + inset}px" data-ghost=${row.heading.id}>
          <div class="ghost" role="gridcell" style="width:${width}px;height:${row.height}px">
            <span>No match in this section</span>
          </div>
        </div>`;
    }
    if (row.kind === 'break') {
      return wide(html`<div class="row break" role="separator"
        style="top:${top}px;height:${row.height}px;left:${this.#parts.view.padding}px;right:${this.#parts.view.padding}px"></div>`);
    }
    // The cells in their columns; before the first cell of each part of a group, its name, and
    // of a section in a folder, the folder with the name on its tab.
    const items: { key: string; view: TemplateResult }[] = [];
    let next = 0;
    let folder: TrayPart | null = null;
    row.cells.forEach((cell, column) => {
      const part = row.parts[next];
      if (part && part.from === column) {
        next++;
        if (part.kind === 'folder') {
          items.push({ key: `y${part.heading.id}`, view: this.#parts.trays.sectionFolder(row, part) });
          if (row.lane > 0) items.push({ key: `n${part.heading.id}`, view: this.#parts.trays.folderTab(row, part) });
        } else {
          items.push({ key: `y${part.heading.id}`, view: this.#parts.trays.tray(row, part) });
          // A row wholly inside its group has no lane: nothing to name, the tray goes on.
          if (row.lane > 0) items.push({ key: `n${part.heading.id}`, view: this.#parts.trays.groupName(row, part) });
        }
        folder = part.kind === 'folder' ? part : null;
      }
      if (folder && column > folder.to) folder = null;
      // A pile without a name lies in a folder: its section's, or one of its own.
      if (cell.kind === 'stub' && cell.own && !folder) items.push({ key: `f${cell.heading.id}`, view: this.#parts.trays.folder(row, column, cell.heading) });
      items.push({ key: cellKey(cell), view: this.#cell(cell, row.height - row.lane, folder !== null) });
    });
    return html`
      <div class="row tiles" role="row" aria-rowindex=${at} style="top:${top}px;left:${this.#parts.view.padding + inset}px;gap:${this.#parts.zoom.gap}px;padding-top:${row.lane}px">
        ${repeat(items, (item) => item.key, (item) => item.view)}
      </div>`;
  }

  /** A cell of a row; `inFolder` when it lies in the folder of a section. */
  #cell(cell: Cell, height: number, inFolder = false): TemplateResult {
    if (cell.kind === 'tile') return this.#tile(cell.tile);
    const width = this.#parts.zoom.width;
    if (cell.kind === 'ghost') {
      return html`
        <div class="ghost" role="gridcell" style="width:${width}px;height:${height}px" data-ghost=${cell.heading.id}>
          <span>No match in this section</span>
        </div>`;
    }
    // A folded group: a pile with one of its slides on top. A click opens it; the name in the
    // lane above is the control for the keyboard. A pile without a name has none above it, so
    // it is the control itself.
    const { heading } = cell;
    const frames = heading.frames;
    const cover = this.#parts.previews.coverFrame(heading);
    // A sheet every 2 px behind the slide, one for each further slide: at most three, and no
    // more than stay on the tray, a pixel inside its edge.
    const sheets = Math.max(0, Math.min(3, frames.length - 1, Math.floor((this.#parts.view.trayReach - 1) / 2)));
    const section = !cell.own && inFolder ? heading.parent : null;
    return html`<div class="as-cell" role="gridcell">${renderPile({
      heading, cover, page: lastPage(this.#parts.document.model!, cover), sheets, width, imageHeight: this.#parts.view.imageHeight, captionHeight: this.#parts.view.captionHeight,
      decided: frames.length === 1 || this.#parts.previews.coverKnown(heading.id),
      pins: this.#parts.tags.pinEdge(this.#parts.tags.pileTags(heading)),
      deco: decorated(this.#parts.extensions.decorate(groupTarget(heading, 'pile', true))),
      kind: section ? 'folder' : cell.own ? 'own' : 'group', dim: this.#parts.search.greys && this.#parts.folds.found(heading.id) === 0,
      word: cardWord(this.#parts.document.model),
      open: section ? () => this.#parts.folds.openFolder(section, heading) : cell.own ? () => this.#parts.folds.openPile(heading) : () => this.#parts.folds.toggle(heading),
    })}</div>`;
  }

  /** "Page 7", or "Slide 7" where slides build up over pages; among several PDFs with the PDF's name before it: two pages 7 are told apart. */
  #slideWords({ label, source }: Frame): string {
    const model = this.#parts.document.model!;
    const word = cardWord(model);
    return model.sources.length > 1 ? `${model.sources[source].title}, ${word} ${label}` : `${word === 'slide' ? 'Slide' : 'Page'} ${label}`;
  }

  /** Not found by the search and kept in the grid: greyed, and said so. */
  #lost(frame: Frame): { mark: string; words: string } {
    return this.#parts.search.matches?.has(frame.index) === false ? { mark: 'dim', words: ', not found' } : { mark: '', words: '' };
  }

  #tile(tile: TileSpec): TemplateResult {
    const { frame, step, whole } = tile;
    const steps = frame.pages.length;
    const page = pageAt(this.#parts.document.model!, frame, step);
    const width = this.#parts.zoom.width;
    const imageHeight = this.#parts.view.imageHeight;
    const title = this.#parts.text.titleOf(frame);
    const name = `${this.#slideWords(frame)}${title ? `: ${title}` : ''}${whole ? '' : `, step ${step + 1} of ${steps}`}`;
    const key = `${frame.index}-${step}`;
    const caption = this.#parts.view.captionHeight;
    const selected = this.#parts.selection.state.selected.has(frame.index);
    const linkTo = this.#parts.selection.relations.to.has(frame.index);
    const linkFrom = this.#parts.selection.relations.from.has(frame.index);
    // Small cards show the page label only; the title is in the tooltip.
    const size = caption <= 26 ? 'small' : 'large';
    const only = whole ? null : step;
    const deco = decorated(this.#parts.extensions.decorate({ kind: 'slide', frame, step: only, small: size === 'small' }));
    const lost = this.#lost(frame);
    return html`
      <div class="tile ${size} ${lost.mark} ${this.#parts.navigate.state.marked === frame.index ? 'marked' : ''} ${selected ? 'selected' : ''} ${linkTo ? 'link-to' : ''} ${linkFrom ? 'link-from' : ''} ${deco.class}" role="gridcell" aria-selected=${selected ? 'true' : 'false'} style="width:${width}px;--_image-height:${imageHeight}px" ${dataAttributes(deco.data)}
        data-frame=${frame.index} data-label=${frame.label} data-step=${step}>
        ${deco.at('strip')}${deco.at('picture')}
        <button class="thumb" data-fk="t${key}" style="height:${imageHeight}px" aria-label=${name + deco.label + lost.words} title=${title ?? frame.label}
          aria-pressed=${selected ? 'true' : 'false'}
          @click=${(event: MouseEvent) => this.#parts.selection.click(event, tile)}
          @dblclick=${() => this.#parts.selection.doubleClick(tile)}
          @keydown=${(event: KeyboardEvent) => this.#parts.selection.onTileKey(event, tile)}
          @mousedown=${(event: MouseEvent) => { if (event.shiftKey) event.preventDefault(); }}>
          <canvas class="preview" data-page=${page}></canvas>
        </button>
        ${this.#parts.host.deepLinks ? html`
          <button class="copy" data-fk="c${key}" aria-label="Copy link to ${cardWord(this.#parts.document.model)} ${frame.label}" title="Copy link to this ${cardWord(this.#parts.document.model)}"
            @click=${() => this.#parts.address.copyLink(frame.index)}>${icons.link}</button>` : nothing}
        ${this.#caption(tile, deco, caption)}
        ${this.#parts.tags.pinEdge(frame.tags)}
        ${deco.at('edge')}
      </div>`;
  }

  #caption(tile: TileSpec, deco: Decorated, height: number): TemplateResult {
    const { frame, step, whole } = tile;
    const steps = frame.pages.length;
    const key = `${frame.index}-${step}`;
    const linkTo = this.#parts.selection.relations.to.has(frame.index);
    const linkFrom = this.#parts.selection.relations.from.has(frame.index);
    const title = this.#parts.text.titleOf(frame) ?? '';
    // What stands directly before a page: its title is not said as loudly again.
    const matches = this.#parts.search.laid;
    const before = nameBefore(this.#parts.document.model!, frame, (each) => this.#parts.text.titleOf(each), (each) => !matches || matches.has(each.index));
    // Said again it stands quietly, so that what differs is seen first and no page looks nameless.
    const caption = captionName(title, before);
    const again = caption === DITTO;
    return html`
        <div class="caption" style="height:${height}px">
          <span class="label">${frame.label}</span>
          <span class="title ${again ? 'again' : ''}" title=${frame.parts.length > 1 ? frame.parts.join('\n') : title}>${again ? nameParts(title).printed : caption}</span>
          ${deco.at('caption')}
          ${linkTo ? html`<span class="tag to" data-testid="tag-to" title="The selection links to this ${cardWord(this.#parts.document.model)}">${icons.arrowOut}</span>` : nothing}
          ${linkFrom ? html`<span class="tag from" data-testid="tag-from" title="This ${cardWord(this.#parts.document.model)} links to the selection">${icons.arrowIn}</span>` : nothing}
          ${steps > 1 ? html`
            <button class="badge" data-fk="b${key}" data-testid="steps-badge"
              aria-label=${whole ? `Show the ${steps} steps of slide ${frame.label}` : `Hide the steps of slide ${frame.label}`}
              title=${whole ? `${steps} steps: show them` : 'Hide the steps'}
              aria-expanded=${whole ? 'false' : 'true'}
              ?disabled=${this.#parts.host.overlays === 'expand'}
              @click=${() => this.#parts.folds.toggleUnfold(frame)}>${icons.layers}${whole ? steps : `${step + 1}/${steps}`}</button>` : nothing}
        </div>`;
  }
}

/*
 * What lies behind the cards of a group: its tray or the folder of a section, the names on
 * them, and the ring around the group that was jumped to.
 */
import { html, nothing, type TemplateResult } from 'lit';
import type { Row, TilesRow, TrayPart } from '../core/layout.js';
import type { Heading } from '../core/model.js';
import { trayOutline, type TrayRect } from '../core/tray.js';
import { icons } from './icons.js';
import { NAME_COUNT_MIN_WIDTH, TRAY_RADIUS } from './measures.js';
import type { ViewerParts } from './parts.js';
import { decorated, groupTarget } from './pieces.js';
import { CHAPTER_COLOURS, chapterIndex, elementLevel, headingElement } from './util.js';

export class Trays {
  readonly #parts: ViewerParts;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
  }

  /**
   * Where a tray begins above the top of its row. A row with a lane holds the space above
   * the names itself; a row without one, wholly inside its group, reaches up into the gap.
   */
  #trayTop(row: TilesRow): number {
    return row.lane > 0 ? 0 : -this.#parts.view.trayReach;
  }

  /**
   * Where the tray of a part begins and ends, from the left edge of its row, and how far it
   * reaches into the space around the tiles: as far at an end of the group as where the group
   * is cut at a line break, so all trays begin and end in line with the columns.
   */
  #trayBox(part: TrayPart): { start: number; end: number; reach: number } {
    const reach = this.#parts.view.trayReach;
    const { left, width } = this.#partBox(part);
    return {
      start: left - reach,
      end: left + width + reach,
      reach,
    };
  }

  /** A group in a section's folder has no tray: the ring goes round its pile. */
  #pileRing(row: Row, id: number, left: number): TrayRect[] {
    if (row.kind !== 'tiles') return [];
    const column = row.cells.findIndex((cell) => cell.kind === 'stub' && cell.heading.id === id);
    if (column < 0) return [];
    const reach = this.#parts.view.trayReach;
    const x = left + column * (this.#parts.zoom.width + this.#parts.zoom.gap);
    const y = row.top + this.#parts.view.padding + row.lane;
    return [{
      left: x - reach, right: x + this.#parts.zoom.width + reach, top: y - reach, bottom: y + row.height - row.lane + reach,
      openLeft: false, openRight: false, joined: false,
    }];
  }

  /** The ring around the group that was jumped to: one line around all the parts of its tray. */
  ring(inset: number): TemplateResult | typeof nothing {
    const layout = this.#parts.view.layout;
    const id = this.#parts.navigate.state.ringed;
    const from = layout && id !== null ? layout.rowOfHeading[id] ?? -1 : -1;
    if (!layout || id === null || from < 0) return nothing;
    const rects: TrayRect[] = [];
    const left = this.#parts.view.padding + inset;
    for (let i = from; i < layout.rows.length; i++) {
      const row = layout.rows[i];
      const part = row.kind === 'tiles' ? row.parts.find((p) => p.heading.id === id) : undefined;
      if (row.kind !== 'tiles' || !part) break;
      const { start, end, reach } = this.#trayBox(part);
      rects.push({
        left: left + start, right: left + end,
        top: row.top + this.#parts.view.padding + this.#trayTop(row), bottom: row.top + this.#parts.view.padding + row.height + reach,
        openLeft: !part.first, openRight: !part.last, joined: part.joined >= 0,
      });
    }
    if (rects.length === 0) rects.push(...this.#pileRing(layout.rows[from], id, left));
    if (rects.length === 0) return nothing;
    // The picture is as high as the group; the line may stand out of it by its own width.
    const top = rects[0].top;
    const path = trayOutline(rects.map((rect) => ({ ...rect, top: rect.top - top, bottom: rect.bottom - top })), TRAY_RADIUS);
    return html`<svg class="ring" data-ring=${id} aria-hidden="true"
      style="top:${top}px;height:${rects[rects.length - 1].bottom - top}px"><path d=${path}></path></svg>`;
  }

  /** Left edge and width of a part of a group, from the left edge of its row. */
  #partBox(part: TrayPart): { left: number; width: number } {
    const pitch = this.#parts.zoom.width + this.#parts.zoom.gap;
    return { left: part.from * pitch, width: (part.to - part.from) * pitch + this.#parts.zoom.width };
  }

  /**
   * The tray of a group in one row: a surface around the names and the tiles, reaching the
   * same distance beyond them on every side. Its corners are rounded where the group begins
   * and ends, square where it is cut at a line break.
   */
  tray(row: TilesRow, part: TrayPart): TemplateResult {
    const gap = this.#parts.zoom.gap;
    const pitch = this.#parts.zoom.width + gap;
    const { start, end, reach } = this.#trayBox(part);
    const joined = part.joined >= 0;
    const r = (round: boolean) => (round ? `${TRAY_RADIUS}px` : '0');
    const radius = `${r(part.first)} ${r(part.last && !joined)} ${r(part.last)} ${r(part.first && !part.joinsNext)}`;
    // Between two rows of one group lies what lies between any two trays: the join fills it.
    const join = joined
      ? `;--_join-left:${(part.joined === part.from ? start : part.joined * pitch - reach) - start}px;--_join-height:${gap - 2 * reach}px`
      : '';
    const top = this.#trayTop(row);
    return html`<div class="tray ${joined ? 'joined' : ''}" aria-hidden="true" data-tray=${part.heading.id}
      style="left:${start}px;top:${top}px;width:${end - start}px;height:${row.height + reach - top}px;border-radius:${radius}${join}"></div>`;
  }

  /**
   * The folder of a pile without a name: a surface in the hue of its chapter, reaching as far
   * beyond the pile as a tray does on every side, with a tab without text at its top left.
   */
  folder(row: TilesRow, column: number, heading: Heading): TemplateResult {
    const reach = this.#parts.view.trayReach;
    const left = column * (this.#parts.zoom.width + this.#parts.zoom.gap) - reach;
    const chapter = this.#chapterColour(heading);
    const style = `left:${left}px;top:${row.lane - reach}px;width:${this.#parts.zoom.width + 2 * reach}px;`
      + `height:${row.height - row.lane + 2 * reach}px;--_tab:${this.#parts.view.tabHeight}px;--_strong:var(--_chapter-strong-${chapter})`;
    return html`<div class="folder" aria-hidden="true" data-folder=${heading.id} style=${style}></div>`;
  }

  /** Index of a heading's chapter among the chapter colours. */
  #chapterColour(heading: Heading): number {
    return this.#parts.document.model ? Math.max(0, chapterIndex(this.#parts.document.model, heading)) % CHAPTER_COLOURS : 0;
  }

  /**
   * The folder of a section in one row: the surface of a pile without a name, as long as the
   * section's piles in this row and reaching as far beyond them as a tray. Where the tab with
   * the name stands on it, the folder begins below the tab; elsewhere it fills the lane as a
   * tray does, joined to its part in the row above.
   */
  sectionFolder(row: TilesRow, part: TrayPart): TemplateResult {
    const gap = this.#parts.zoom.gap;
    const pitch = this.#parts.zoom.width + gap;
    const { start, end, reach } = this.#trayBox(part);
    const joined = part.joined >= 0;
    const tab = row.lane > 0 && !joined;
    const r = (round: boolean) => (round ? `${TRAY_RADIUS}px` : '0');
    const radius = `${r(part.first && !tab)} ${r(part.last && !joined)} ${r(part.last)} ${r(part.first && !part.joinsNext)}`;
    const join = joined
      ? `;--_join-left:${(part.joined === part.from ? start : part.joined * pitch - reach) - start}px;--_join-height:${gap - 2 * reach}px`
      : '';
    const top = tab ? row.lane - reach : this.#trayTop(row);
    const style = `left:${start}px;top:${top}px;width:${end - start}px;height:${row.height + reach - top}px;`
      + `border-radius:${radius};--_strong:var(--_chapter-strong-${this.#chapterColour(part.heading)})${join}`;
    return html`<div class="folder section ${joined ? 'joined' : ''}" aria-hidden="true" data-section-folder=${part.heading.id}
      style=${style}></div>`;
  }

  /**
   * The tab of a section's folder in the lane above its first piles: its heading, which opens
   * the whole section. As wide as the name needs, no wider than the folder. Where the folder goes
   * on in a row that has a lane, the name again, set back and no heading.
   */
  folderTab(row: TilesRow, part: TrayPart): TemplateResult {
    const { heading } = part;
    const { start, end, reach } = this.#trayBox(part);
    const line = row.lane - reach;
    const size = line < 20 ? 'small' : '';
    const colour = `--_strong:var(--_chapter-strong-${this.#chapterColour(heading)})`;
    if (part.joined >= 0 || !part.first) {
      // On the folder, which fills the lane here: the name again, as for a group.
      const { left, width } = this.#partBox(part);
      const clear = Math.max(1, Math.round(reach * 0.6));
      const style = `left:${left}px;top:${reach - clear}px;width:${width}px;height:${line}px;line-height:${line}px`;
      const view = html`↳ ${heading.title}`;
      return part.joined >= 0
        ? html`<div class="group-name again ${size}" style=${style} aria-hidden="true" title=${heading.title} data-again=${heading.id}>${view}</div>`
        : html`<div class="folder-tab again ${size}" style="left:${start}px;max-width:${end - start}px;height:${line + 1}px;${colour}"
            aria-hidden="true" title=${heading.title} data-again=${heading.id}>${view}</div>`;
    }
    const deco = decorated(this.#parts.extensions.decorate(groupTarget(heading, 'tab', true)));
    const button = html`
      <button class="heading-button" data-fk="h${heading.id}" aria-expanded="false"
        data-count=${this.#parts.folds.counts.get(heading.id) ?? 0} aria-label=${heading.title + deco.label} title=${heading.title}
        @click=${() => this.#parts.folds.openFolder(heading, 'all')}>
        <span class="chevron">${icons.chevron}</span>
        <span class="heading-text">${heading.title}</span>
        ${deco.at('caption')}
      </button>`;
    const narrow = end - start < NAME_COUNT_MIN_WIDTH ? 'no-count' : '';
    const style = `left:${start}px;max-width:${end - start}px;height:${line + 1}px;${colour}`;
    return html`<div class="as-cell" role="gridcell">${headingElement(elementLevel(this.#parts.document.model, heading), `folder-tab rank-${Math.min(6, heading.rank)} ${size} ${narrow}`, style, heading.id, button)}</div>`;
  }

  /**
   * The name of a group in the lane above its first tiles: its heading, which folds it.
   * Where the group goes on after a line break, the name again, set back and no heading.
   */
  groupName(row: TilesRow, part: TrayPart): TemplateResult {
    const { heading } = part;
    const { left, width } = this.#partBox(part);
    // The lane: the line the names stand on, and the tray's reach in addition. Most of that
    // lies between the name and the slides below it, so the letters stay clear of the frame;
    // the rest lies above the name.
    const reach = this.#parts.view.trayReach;
    const line = row.lane - reach;
    const clear = Math.max(1, Math.round(reach * 0.6));
    const style = `left:${left}px;top:${reach - clear}px;width:${width}px;height:${line}px;line-height:${line}px`;
    const size = line < 20 ? 'small' : '';
    if (!part.first) {
      return html`<div class="group-name again ${size}" style=${style} aria-hidden="true" title=${heading.title}
        data-again=${heading.id}>↳ ${heading.title}</div>`;
    }
    const collapsed = this.#parts.folds.state.collapsed.has(heading.id);
    const deco = decorated(this.#parts.extensions.decorate(groupTarget(heading, 'name', collapsed)));
    const button = html`
      <button class="heading-button" data-fk="h${heading.id}" aria-expanded=${collapsed ? 'false' : 'true'}
        data-count=${this.#parts.folds.counts.get(heading.id) ?? 0} aria-label=${heading.title + deco.label} title=${heading.title}
        @click=${() => this.#parts.folds.toggle(heading)}>
        <span class="chevron ${collapsed ? '' : 'open'}">${icons.chevron}</span>
        <span class="heading-text">${heading.title}</span>
        ${deco.at('caption')}
      </button>`;
    const narrow = width < NAME_COUNT_MIN_WIDTH ? 'no-count' : '';
    return html`<div class="as-cell" role="gridcell">${headingElement(elementLevel(this.#parts.document.model, heading), `group-name rank-${Math.min(6, heading.rank)} ${size} ${narrow}`, style, heading.id, button)}</div>`;
  }
}

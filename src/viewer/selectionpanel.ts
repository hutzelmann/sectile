/* The panel of the selection: its range, its links to other slides, copying and clearing. */
import { html, nothing, type TemplateResult } from 'lit';
import type { Relations } from '../core/links.js';
import { icons } from './icons.js';

export interface SelectionPanel {
  /** What a card is called: `slide` where slides build up over pages. */
  /** Number of selected slides. */
  size: number;
  text: string;
  relations: Relations;
  relatedOnly: boolean;
  /** A low strip below the grid, as a narrow viewer has it, instead of a panel over the grid. */
  strip: boolean;
  clear(): void;
  copy(): void;
  follow(kind: 'to' | 'from', select: boolean): void;
  toggleRelated(): void;
}

export function renderSelectionPanel({ size, text, relations, relatedOnly, strip, clear, copy, follow, toggleRelated }: SelectionPanel): TemplateResult {
  return html`
    <div class="${strip ? 'strip' : 'popover'} selection" data-testid="selection" role="group" aria-label="Selected pages" tabindex="-1">
      <div class="selection-head">
        <span class="selection-count" data-testid="selection-count">${size} page${size === 1 ? '' : 's'}${strip ? '' : ' selected'}</span>
      </div>
      <div class="selection-range">
        <span class="selection-text" data-testid="selection-text" title=${text}>${text}</span>
        <button class="selection-button" data-testid="selection-copy" @click=${copy}>Copy</button>
        <button class="selection-button plain" data-testid="selection-clear" title="Clear the selection" @click=${clear}>Clear</button>
      </div>
      ${relations.to.size + relations.from.size > 0 || relatedOnly ? html`
        <div class="selection-links">
          ${relations.to.size > 0 ? html`
            <button class="relation to" data-testid="links-to"
              title="The selection links to ${relations.to.size} other page${relations.to.size === 1 ? '' : 's'}. Click to go through them, Shift+click to select them."
              @click=${(event: MouseEvent) => follow('to', event.shiftKey)}>
              ${icons.arrowOut}<span>links to ${relations.to.size}</span></button>` : nothing}
          ${relations.from.size > 0 ? html`
            <button class="relation from" data-testid="linked-from"
              title="${relations.from.size} other ${relations.from.size === 1 ? `page links` : `pages link`} to the selection. Click to go through them, Shift+click to select them."
              @click=${(event: MouseEvent) => follow('from', event.shiftKey)}>
              ${icons.arrowIn}<span>linked from ${relations.from.size}</span></button>` : nothing}
          <button class="selection-toggle" data-testid="related-only" aria-pressed=${relatedOnly ? 'true' : 'false'}
            title="Show only the selected pages and the pages they are linked with"
            @click=${toggleRelated}>${icons.focus}<span>Only these</span></button>
        </div>` : nothing}
    </div>`;
}

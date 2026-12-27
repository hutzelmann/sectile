/*
 * A folded group as a pile with one of its slides on top. A click opens it; the name in the
 * lane above is the control for the keyboard. A pile without a name has none above it, so it
 * is the control itself.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { titleNumber } from '../core/layout.js';
import type { Frame, Heading } from '../core/model.js';
import { icons } from './icons.js';
import { dataAttributes, type Decorated } from './pieces.js';

export interface Pile {
  /** `own`: the heading's own slides, no name above. `folder`: a group in its section's folder,
   *  which has no name above it either. `group`: any other. */
  kind: 'own' | 'folder' | 'group';
  /** What a card is called: `slide` where slides build up over pages. */
  word: 'slide' | 'page';
  heading: Heading;
  /** The slide on top. */
  cover: Frame;
  /** The deck page that shows it. */
  page: number;
  /** True once the cover will not change any more. */
  decided: boolean;
  /** Sheets drawn behind the slide. */
  sheets: number;
  width: number;
  imageHeight: number;
  captionHeight: number;
  pins: TemplateResult | typeof nothing;
  /** None of its pages was found by the search. */
  dim: boolean;
  open(): void;
  deco: Decorated;
}

export function renderPile(pile: Pile): TemplateResult {
  const { heading, cover, decided, sheets, width, deco } = pile;
  const words = deco.label + (pile.dim ? ', nothing found' : '');
  const count = deco.at('caption');
  const pins = html`${pile.pins}${deco.at('edge')}`;
  const frames = heading.frames;
  const pages = frames.length === 1 ? frames[0].label : `${frames[0].label}\u2013${frames[frames.length - 1].label}`;
  const slides = `${frames.length} ${pile.word}${frames.length === 1 ? '' : 's'}`;
  const under = Array.from({ length: sheets }, (_, i) => {
    const at = (i + 1) * 2;
    return `${at}px ${at}px 0 0 var(--_card), ${at}px ${at}px 0 1px var(--_card-border)`;
  }).join(', ');
  const small = pile.captionHeight <= 26 ? 'small' : '';
  const style = `width:${width}px;--_image-height:${pile.imageHeight}px${under ? `;--_pile:${under}` : ''}`;
  const picture = html`
    <div class="stub-picture" style="height:${pile.imageHeight}px">
      <canvas class="preview" data-page=${pile.page}></canvas>
      ${deco.at('strip')}${deco.at('picture')}
    </div>`;
  const stack = html`<span class="stub-count">${icons.layers}${frames.length}</span>`;
  if (pile.kind === 'folder') {
    // The caption names the group where a slide's names its title; the pages go to the tooltip.
    const { number, rest } = titleNumber(heading.title);
    return html`
      <button class="stub in-folder ${small} ${pile.dim ? 'dim' : ''} ${deco.class}" style=${style} ${dataAttributes(deco.data)}
        data-stub=${heading.id} data-fk="p${heading.id}" data-sheets=${sheets} data-cover=${cover.label}
        ?data-decided=${decided}
        aria-expanded="false" aria-label="${heading.title}: show the ${slides}${words}" title="${heading.title}: ${pages}, ${slides}${words}"
        @click=${pile.open}>
        ${picture}
        <div class="caption" style="height:${pile.captionHeight}px">
          ${number ? html`<span class="label">${number}</span>` : nothing}
          <span class="title">${rest}</span>
          ${stack}
          ${count}
        </div>
        ${pins}
      </button>`;
  }
  if (pile.kind === 'own') {
    return html`
      <button class="stub own ${small} ${pile.dim ? 'dim' : ''} ${deco.class}" style=${style} ${dataAttributes(deco.data)}
        data-pile=${heading.id} data-fk="p${heading.id}" data-sheets=${sheets} data-cover=${cover.label}
        ?data-decided=${decided}
        aria-expanded="false" aria-label="${heading.title}: show the ${slides}${words}" title="${heading.title}: show the ${slides}${words}"
        @click=${pile.open}>
        ${picture}
        <div class="caption" style="height:${pile.captionHeight}px">
          <span class="label">${pages}</span>
          ${stack}
          ${count}
        </div>
        ${pins}
      </button>`;
  }
  return html`
    <div class="stub ${small} ${pile.dim ? 'dim' : ''} ${deco.class}" style=${style} ${dataAttributes(deco.data)}
      data-stub=${heading.id} data-sheets=${sheets} data-cover=${cover.label}
      ?data-decided=${decided}
      aria-hidden="true" title="${heading.title}: show the ${slides}${words}"
      @click=${pile.open}>
      ${picture}
      <div class="caption" style="height:${pile.captionHeight}px">
        <span class="label">${pages}</span>
        <span class="stub-count" title=${slides}>${icons.layers}${frames.length}</span>
        ${count}
      </div>
      ${pins}
    </div>`;
}

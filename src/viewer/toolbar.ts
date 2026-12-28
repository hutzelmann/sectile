/*
 * The toolbar with the search box, and the bar below it with what extensions put there.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { cardWord, type DocumentModel, type Heading } from '../core/model.js';
import type { BarToggleDetail } from './details.js';
import { downloadControl } from './download.js';
import { icons } from './icons.js';
import { drawn, type ViewerParts } from './parts.js';
import { iconOf } from './pieces.js';
import { renderResults } from './results.js';
import { barName, renderBarButton } from './surfaces.js';
import { readStoredFlag, storeFlag } from './util.js';

const STORAGE_KEY = 'sectile.changes';
/** The width in px the section in view keeps, with the button of the selection, while a tool shows its word: what it starts to shrink from. */
const ROOM = 120;

export class Toolbar {
  readonly #parts: ViewerParts;
  /** `changes`: the bar below the toolbar is open; its button hides it. */
  readonly state: { changes: boolean };

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, { changes: readStoredFlag(STORAGE_KEY) ?? true });
  }

  /** Opens or closes the bar, without keeping that as the reader's choice. */
  setOpen(open: boolean): void {
    if (open === this.state.changes) return;
    // The bar takes height from the grid: keep what is in view where it is.
    if (this.#parts.document.model) this.#parts.scroll.holdTop();
    this.state.changes = open;
    if (!open) this.#parts.surfaces.closeBarPanel();
  }

  /** The toolbar above the grid. */
  render(): TemplateResult {
    const { model } = this.#parts.document;
    const { layout } = this.#parts.view;
    const hasOverlays = model?.frames.some((frame) => frame.pages.length > 1) ?? false;
    const hasHeadings = (model?.headings.length ?? 0) > 0;
    // In a narrow viewer the button with words stands last, where the second row has room for it,
    // and the section in view after all tools, where it takes what room is left: read in the order seen.
    // Else the button of the selection stands at the end of the section in view and takes its room from it: nothing else moves when a selection begins.
    const add = this.#parts.missing.addButton();
    const crumbs = this.#crumbs(model);
    const [first, afterInfo, last] = this.#parts.view.state.narrow ? [nothing, add, crumbs] : [html`${add}<div class="where">${crumbs}${this.#parts.selection.button()}</div>`, nothing, nothing];
    return html`
        <div class="bar" role="group" aria-label="Viewer controls">
          <slot name="toolbar-start"></slot>
          ${hasHeadings ? this.#contentsButton() : this.#parts.missing.button('toc')}
          ${first}
          ${this.#searchBox(model, (model?.tags.length ?? 0) > 0)}
          ${this.#tagButton(model)}
          ${this.#parts.zoom.control(!!layout)}
          <span class="divider" aria-hidden="true"></span>
          ${hasHeadings ? this.#foldButton() : this.#parts.missing.button('fold')}
          ${this.#barButton()}
          ${this.#parts.map.button(!!layout)}
          ${hasOverlays ? this.#overlaysButton() : nothing}
          <button class="tool roomy late" data-testid="info-toggle" aria-expanded=${this.#parts.panels.state.info ? 'true' : 'false'}
            aria-label="About this PDF" title="About this PDF" ?disabled=${!layout || !model}
            @click=${() => this.#parts.panels.show('info')}>${icons.info}<span class="word">About</span></button>
          ${downloadControl(this.#parts)}
          ${afterInfo}
          ${model ? this.#tools() : nothing}
          ${last}
        </div>`;
  }

  /** The buttons with words that extensions put at the end, such as "Edit". */
  #tools(): TemplateResult[] {
    return this.#parts.extensions.tools().map(({ id, tool, pressed, press }) => html`
          <button class="tool worded ext" data-testid="${id}-tool" aria-pressed=${pressed ? 'true' : 'false'} title=${tool.title ?? tool.label}
            @click=${press}>${iconOf(tool.icon)}<span>${tool.label}</span></button>`);
  }

  #contentsButton(): TemplateResult {
    return html`
            <button class="tool worded brief" aria-label="Table of contents" title="Table of contents"
              aria-expanded=${this.#parts.panels.state.contents ? 'true' : 'false'} data-testid="toc-toggle"
              @click=${() => this.#parts.panels.toggleContents()}>
              ${icons.toc}<span>Contents</span>
            </button>`;
  }

  /** The section in view: its whole path where that fits, else its last heading alone (see .path). */
  #crumbs(model: DocumentModel | null): TemplateResult {
    const crumbs = this.#parts.view.crumbs();
    const { structure } = this.#parts.document;
    const crumb = (heading: Heading) => html`<button class="crumb" @click=${() => this.#parts.navigate.scrollToHeading(heading)}>${heading.title}</button>`;
    return html`
          <nav class="crumbs" data-testid="crumbs" aria-label="Current section" title=${crumbs.map(({ title }) => title).join(' › ') || nothing}>
            ${crumbs.length === 0
              ? html`<span class="doc-title" part="doc-title">${model?.title ?? ''}</span>`
              : html`<span class="path"><span class="up">${crumbs.slice(0, -1).map((heading) => html`${crumb(heading)}<span class="sep" aria-hidden="true">›</span>`)}</span>${crumb(crumbs[crumbs.length - 1])}</span>`}
            ${model && structure < 1 ? html`
              <span class="pending" data-testid="structure-pending">reading sections
                ${Math.round(structure * 100)}\u00a0%</span>` : nothing}
          </nav>`;
  }

  /** The tag button: where the PDF has tags, or an extension lets the reader add some. */
  #tagButton(model: DocumentModel | null): TemplateResult | typeof nothing {
    if (!model) return nothing;
    return model.tags.length > 0 || this.#parts.extensions.tags().some(({ part }) => part.adds) ? this.#parts.tags.button(model) : nothing;
  }

  #searchBox(model: DocumentModel | null, tagged: boolean): TemplateResult {
    return html`
          <div class="search ${this.#parts.search.status() === '' ? '' : 'has-status'} ${this.#parts.search.query === '' ? '' : 'filled'}">
            <span class="search-icon" aria-hidden="true">${icons.search}</span>
            <input type="search" placeholder="Search ${cardWord(model)}s" aria-label="Search ${cardWord(model)}s" data-testid="search"
              .value=${this.#parts.search.query} @input=${this.#parts.search.onInput} ?disabled=${!model}
              role=${tagged ? 'combobox' : nothing} aria-autocomplete=${tagged ? 'list' : nothing}
              aria-expanded=${tagged ? (this.#parts.tags.state.list ? 'true' : 'false') : nothing}
              aria-controls=${tagged ? 'tag-list' : nothing}
              aria-activedescendant=${this.#parts.tags.state.list ? `tag-option-${this.#parts.tags.state.list.highlight}` : nothing}
              @keydown=${tagged ? this.#parts.tags.onListKey : nothing}
              @keyup=${tagged ? this.#parts.tags.onCaret : nothing} @click=${tagged ? this.#parts.tags.onCaret : nothing}
              @blur=${() => { if (this.#parts.tags.state.list) this.#parts.tags.state.list = null; }} />
            ${this.#parts.tags.state.list && model ? this.#parts.tags.list(model, this.#parts.tags.state.list) : nothing}
            <span class="search-status" data-testid="search-status">${this.#parts.search.status()}</span>
            ${this.#searchButtons()}
          </div>`;
  }

  /** The buttons at the end of the search box. */
  #searchButtons(): TemplateResult {
    return html`
            ${this.#parts.search.query === '' ? nothing : html`
              <button class="search-clear" data-testid="search-clear" aria-label="Clear the search"
                title="Clear the search and type a new one" @click=${() => this.#parts.search.clear()}>${icons.close}</button>`}
            <button class="search-options" data-testid="search-options" aria-label="Search options and syntax"
              title="Search options and syntax" aria-expanded=${this.#parts.panels.state.options ? 'true' : 'false'}
              @click=${() => this.#parts.panels.show('options')}>${icons.options}</button>`;
  }

  #foldButton(): TemplateResult {
    const foldStep = this.#parts.folds.step;
    // Name, word and icon say what the next press does.
    const [foldName, word, icon] = foldStep === 'open' ? ['Expand all sections', 'Expand', icons.expand]
      : foldStep === 'piles' ? ['Fold sections into piles', 'Fold', icons.foldGroups] : ['Collapse all sections', 'Collapse', icons.collapse];
    return html`
            <button class="tool roomy" data-testid="collapse-all" data-step=${foldStep} aria-label=${foldName} title=${foldName}
              @click=${() => this.#parts.folds.fold(foldStep)}>
              ${icon}<span class="word">${word}</span>
            </button>`;
  }

  #overlaysButton(): TemplateResult {
    return html`
            <button class="tool roomy" data-testid="overlays-toggle" aria-pressed=${this.#parts.host.overlays === 'expand' ? 'true' : 'false'}
              aria-label="Show every overlay step" title="Show every overlay step"
              @click=${() => { this.#parts.scroll.keepPlace(); this.#parts.host.overlays = this.#parts.host.overlays === 'expand' ? 'collapse' : 'expand'; }}>
              ${icons.layers}<span class="word">Steps</span>
            </button>`;
  }

  #toggle(): void {
    // The bar takes height from the grid: keep what is in view where it is.
    this.#parts.scroll.keepPlace();
    this.state.changes = !this.state.changes;
    if (!this.state.changes) this.#parts.surfaces.closeBarPanel();
    storeFlag(STORAGE_KEY, this.state.changes);
    this.#parts.host.dispatchEvent(new CustomEvent<BarToggleDetail>('bartoggle', {
      detail: { open: this.state.changes }, bubbles: true, composed: true,
    }));
  }

  /** The button of the bar, with a share for what the element itself puts into it and each extension's. */
  #barButton(): TemplateResult | typeof nothing {
    const entries = this.#parts.surfaces.entries();
    return entries.length === 0 ? nothing : renderBarButton(entries, this.state.changes, () => this.#toggle());
  }

  /**
   * The bar below the toolbar: the sections of extensions, and what the host page put at its
   * end. It shows when there is either.
   */
  changesBar(): TemplateResult {
    const entries = this.#parts.surfaces.entries();
    const open = this.state.changes && entries.length > 0;
    // A section that shows always needs no open bar; alone, it names the bar.
    const always = this.#parts.surfaces.always();
    // The line of the search stands first, next to the search box it belongs to.
    return html`${renderResults(this.#parts)}
      <div class="changes" data-testid="changes" role="group" aria-label=${open || always === null ? barName(entries) : always}
        ?hidden=${!open && always === null}>
      ${this.#parts.surfaces.renderSections(open)}
        <span class="grow"></span>
      ${open ? this.#parts.surfaces.renderActions() : nothing}
      </div>`;
  }

  /**
   * Gives the toolbar a second row where its controls do not fit on one: what fits depends on
   * the host's own controls and the reader's text size, not on the width alone. Set by hand.
   */
  #fit(): void {
    const bar = this.#parts.host.renderRoot.querySelector<HTMLElement>('.bar');
    const zoom = bar?.querySelector<HTMLElement>('.zoom');
    // Not in a narrow viewer, where the section in view stands by itself.
    const where = bar?.querySelector<HTMLElement>('.where');
    if (!bar) return;
    // Measured as one row: the zoom control gives way first, and shows that room is short.
    const short = () => bar.scrollWidth > bar.clientWidth + 1 || (zoom ? zoom.scrollWidth > zoom.clientWidth + 1 : false);
    bar.removeAttribute('data-tight');
    bar.removeAttribute('data-brief');
    // The words of the tools that are known by their icon too: as many as fit before the search box and the section
    // in view get narrow, those of Tags and About last. The room is measured, not the name in it: scrolling changes no word.
    for (const tool of bar.querySelectorAll('[data-word]')) tool.removeAttribute('data-word');
    const tools = where ? [...bar.querySelectorAll('.roomy:not(.late)'), ...bar.querySelectorAll('.roomy.late')] : [];
    // The first that does not fit loses its word again, and ends the row of them.
    tools.find((tool) => tool.toggleAttribute('data-word', true) && (short() || where!.getBoundingClientRect().width < ROOM - 0.1))?.removeAttribute('data-word');
    // Then the words that only repeat an icon go; a second row comes when that is not enough.
    if (!short()) return;
    bar.setAttribute('data-brief', '');
    bar.toggleAttribute('data-tight', short());
  }

  /**
   * Whether a group in the bar starts a line of its own; the line between it and the one
   * before is then dropped. Set by hand: the template never binds this attribute.
   */
  checkWrap(): void {
    this.#fit();
    const groups = [...this.#parts.host.renderRoot.querySelectorAll<HTMLElement>('.changes > .bar-group')];
    for (const [i, group] of groups.entries()) {
      if (i > 0) group.toggleAttribute('data-wrapped', group.offsetTop > groups[i - 1].offsetTop + 2);
      else group.removeAttribute('data-wrapped');
    }
  }
}

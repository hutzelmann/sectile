/*
 * The line above the grid while a search or a filter holds: what becomes of the pages it did
 * not find, and the presentation of those found.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { cardWord } from '../core/model.js';
import { presentFirst, presentStart } from './start.js';
import { icons } from './icons.js';
import type { ViewerParts } from './parts.js';

/**
 * Presents from the overview; leaving the presentation leads back to it. False where the browser
 * has no full screen. `chosen` is the page to begin at; `these` says that the button "Present
 * these 7" asked, which begins at the first of them, not at the one in view.
 */
export function presentFound(parts: ViewerParts, chosen: number | null = null, these = false): boolean {
  const model = parts.document.model;
  if (!model || !globalThis.document.fullscreenEnabled) return false;
  const { selected } = parts.selection.state;
  const start = chosen ?? (these
    ? presentFirst(parts.search.order(), selected, parts.opening.state.resume)
    : presentStart(parts.search.order(), selected, parts.scroll.topFrame()));
  const frame = start === null ? undefined : model.frames[start];
  if (!frame) return false;
  // The first step: a talk builds the page up.
  parts.opening.activate({ frame, step: 0, whole: true });
  const lightbox = parts.host.renderRoot.querySelector('sectile-lightbox');
  // Within the reader's click still, which the browser asks for before it gives the full screen.
  void parts.host.updateComplete.then(() => lightbox?.updateComplete).then(() => {
    if (!parts.opening.state.position) return;
    parts.opening.fromOverview = true;
    lightbox?.present();
  });
  return true;
}

/**
 * "5 of 54 pages shown" where the search box does not say the count: a filter without a query, or one that narrows it.
 * That nothing is found is said once: by the empty grid, and here where the grid keeps its pages, greyed.
 */
function countWords(parts: ViewerParts, count: number, total: number, word: string): string {
  if (count === 0) return parts.view.layout?.rows.length === 0 ? '' : parts.search.emptyWords();
  if (parts.search.found?.size === count) return '';
  return parts.view.state.narrow ? `${count}/${total}` : `${count} of ${total} ${word}s shown`;
}

function others(parts: ViewerParts, word: string): TemplateResult {
  const grey = parts.search.greys;
  return html`
          <span class="others" role="group" aria-label="Other ${word}s in the overview">
            <span class="others-label" aria-hidden="true">Other ${word}s${parts.view.state.narrow ? '' : ' in the overview'}:</span>
            <button data-testid="others-hide" aria-pressed=${grey ? 'false' : 'true'}
              title="The overview shows only the ${word}s found" @click=${() => parts.search.treat('hide')}>Hidden</button>
            <button data-testid="others-grey" aria-pressed=${grey ? 'true' : 'false'}
              title="The overview keeps the other ${word}s, greyed: they can still be opened; presenting goes through the ${word}s found either way" @click=${() => parts.search.treat('grey')}>Greyed</button>
          </span>`;
}

export function renderResults(parts: ViewerParts): TemplateResult | typeof nothing {
  const { search, view, document: { model } } = parts;
  const matches = search.matches;
  if (!matches || !model) return nothing;
  const word = cardWord(model);
  const count = matches.size;
  const said = countWords(parts, count, model.frames.length, word);
  const some = count > 0 && count < model.frames.length;
  if (said === '' && count === 0) return nothing;
  return html`
        <div class="results" data-testid="results" role="group" aria-label="Search result">
          ${said === '' ? nothing : html`<span class="results-count" role="status" data-testid="results-count">${said}</span>`}
          ${some ? others(parts, word) : nothing}
          ${count === 0 || !globalThis.document.fullscreenEnabled ? nothing : html`
          <button class="results-present" data-testid="results-present"
            title="Present ${count === 1 ? `the ${word} found` : `the ${count} ${word}s found`} on the full screen (F)"
            @click=${() => presentFound(parts, null, true)}>${icons.present}<span>${view.state.narrow ? 'Present' : count === 1 ? `Present this ${word}` : `Present these ${count}`}</span></button>`}
        </div>`;
}

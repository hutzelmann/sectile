/*
 * The panels beside and over the grid: the table of contents, "About this PDF" with a table of
 * its parts, and the options of the search.
 */
import { html, nothing, type TemplateResult } from 'lit';
import type { DocumentModel, Heading } from '../core/model.js';
import type { Tag } from '../core/tags.js';
import { countName, deckStatistics, formatSize, outsideName, type StatisticsCounts } from '../core/statistics.js';
import { chapterStrong } from './util.js';

export interface InfoPanel {
  model: DocumentModel;
  name: string;
  /** Size of the PDF; null while unknown. */
  bytes: number | null;
  /** Share of the headings that are known. */
  structure: number;
  /** Scrolls to a heading named in the table. */
  go(heading: Heading): void;
}

export function renderInfo({ model, name, bytes, structure, go }: InfoPanel): TemplateResult {
  const stats = deckStatistics(model);
  const size = bytes === null ? '' : formatSize(bytes);
  const reading = structure < 1 ? `reading sections ${Math.round(structure * 100)}\u00a0%` : '';
  const { columns } = stats;
  const cell = (count: number) => (count === 0 ? html`<td><span class="none">–</span></td>` : html`<td>${count}</td>`);
  const cells = (row: StatisticsCounts) => html`
    ${columns.sections ? cell(row.sections) : nothing}
    ${columns.subsections ? cell(row.subsections) : nothing}
    ${cell(row.slides)}
    ${columns.pages ? cell(row.pages) : nothing}`;
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
  return html`
    <div class="popover info-panel" data-testid="info" role="group" aria-label="About this PDF" tabindex="-1">
      <div class="info-head">
        <span class="info-name" data-testid="info-name" title=${name}>${name}</span>
        <span class="info-size" data-testid="info-size">${[size, reading].filter(Boolean).join(' · ')}</span>
      </div>
      ${stats.rows.length === 0 ? html`
        <p class="info-line" data-testid="info-line">${plural(stats.total.slides, 'slide')}${columns.pages
          ? ` · ${plural(stats.total.pages, 'page')}` : ''}</p>` : html`
        <table class="info-table" data-testid="info-table">
          <thead>
            <tr>
              <th scope="col">${stats.kind[0].toUpperCase()}${stats.kind.slice(1)}</th>
              ${columns.sections ? html`<th scope="col">Sections</th>` : nothing}
              ${columns.subsections ? html`<th scope="col" title="Subsections" aria-label="Subsections">Subsec.</th>` : nothing}
              <th scope="col">Slides</th>
              ${columns.pages ? html`<th scope="col">Pages</th>` : nothing}
            </tr>
          </thead>
          <tbody>
            ${stats.rows.map((row) => {
              const heading = row.heading;
              if (!heading) {
                return html`<tr class="outside"><th scope="row">${outsideName(row.place!, stats.kind)}</th>${cells(row)}</tr>`;
              }
              return html`<tr class=${row.part ? 'part' : nothing}>
                <th scope="row" style="border-left-color:${chapterStrong(model, heading)}">
                  <button class="info-go" title="Go to ${heading.title}" @click=${() => go(heading)}>${heading.title}</button></th>${cells(row)}</tr>`;
            })}
          </tbody>
          <tfoot>
            <tr><th scope="row">${countName(stats.total.headings, stats.kind)}</th>${cells(stats.total)}</tr>
          </tfoot>
        </table>`}
    </div>`;
}

/** The panel below the search box: what to do with empty sections, and the syntax. */
export function renderOptions(tag: Tag | null, keepEmpty: boolean, onKeepEmpty: (keep: boolean) => void): TemplateResult {
  return html`
    <div class="popover search-panel" data-testid="search-panel" role="group" aria-label="Search options">
      <label class="switch">
        <input type="checkbox" data-testid="keep-empty" .checked=${keepEmpty}
          @change=${(event: Event) => onKeepEmpty((event.target as HTMLInputElement).checked)} />
        <span>Keep sections without a match, with a placeholder slide</span>
      </label>
      <table class="syntax">
        <caption>How to search</caption>
        <tr><th><code>rye bread</code></th><td>both words, in any order; small typos are fine</td></tr>
        <tr><th><code>rye OR wheat</code></th><td>one of them; <code>|</code> works too</td></tr>
        <tr><th><code>-exam</code></th><td>leave out slides with this word</td></tr>
        <tr><th><code>"rye bread"</code></th><td>exactly these words, side by side</td></tr>
        <tr><th><code>rye OR wheat -"old version"</code></th><td>all of it together</td></tr>
        ${tag ? html`
          <tr data-testid="syntax-tag"><th><code>#${tag.key}</code></th><td>slides tagged “${tag.label}”; type <code>#</code> for the list of tags</td></tr>
          <tr data-testid="syntax-tag-out"><th><code>-#${tag.key}</code></th><td>leave out slides tagged “${tag.label}”</td></tr>
          <tr><th><code>"#include"</code></th><td>a word with <code>#</code> on the slides, in quotes</td></tr>` : nothing}
      </table>
    </div>`;
}

export interface Contents {
  model: DocumentModel;
  /** The heading of what is at the top of the grid. */
  current: Heading | null;
  /** Headings in the grid under a search; null without one. */
  shown: ReadonlySet<number> | null;
  /** Slides in the grid under a search; null without one. */
  matches: ReadonlySet<number> | null;
  /** Number of slides under each heading. */
  counts: ReadonlyMap<number, number>;
  pages: boolean;
  go(heading: Heading): void;
  goPart(frame: number): void;
}

export function renderToc({ model, current, shown, matches, counts, pages, go, goPart }: Contents): TemplateResult {
  return html`
    <nav class="toc" aria-label="Table of contents" data-testid="toc">
      <ul>
        ${model.headings.map((heading) => html`
          <li>
            <button class="toc-entry rank-${Math.min(4, heading.rank)} ${shown && !shown.has(heading.id) ? 'dim' : ''}"
              style="padding-left:${12 + (Math.max(1, heading.rank) - 1) * 14}px;border-left-color:${chapterStrong(model, heading)}"
              aria-current=${heading === current ? 'location' : nothing}
              data-count=${pages ? nothing : counts.get(heading.id) ?? 0}
              data-page=${pages ? model.frames[heading.frameIndex]?.label ?? nothing : nothing} aria-label=${heading.title}
              @click=${() => go(heading)}><span class="toc-title">${heading.title}</span></button>
          </li>
          ${model.leafBookmarks === 'part' ? heading.frames.flatMap((frame) => frame.parts.map((part) => html`
            <li>
              <button class="toc-entry part ${matches && !matches.has(frame.index) ? 'dim' : ''}" data-testid="toc-part"
                style="padding-left:${12 + Math.max(1, heading.rank) * 14}px;border-left-color:${chapterStrong(model, heading)}"
                title="${part} (page ${frame.label})"
                @click=${() => goPart(frame.index)}>
                <span class="part-title">${part}</span><span class="part-page">${frame.label}</span></button>
            </li>`)) : nothing}`)}
      </ul>
    </nav>`;
}

export interface SearchState {
  total: number;
  /** Slides the search finds; null without one. */
  found: number | null;
  narrow: boolean;
  /** Share of the slide text that is read. */
  read: number;
  /** Previews carried over a rebuild that are not checked against the new version yet. */
  checking: number;
}

/** The words beside the search box. The count is that of the search, also while "related only" shows fewer slides. */
export function searchStatus({ total, found, narrow, read, checking }: SearchState): string {
  // Little room beside the typed words on a phone: the count only.
  if (narrow) return found !== null ? `${found}/${total}` : '';
  const parts: string[] = [];
  if (found !== null) parts.push(`${found} of ${total}`);
  if (read < 1) parts.push(`reading ${Math.round(read * 100)} %`);
  if (checking > 0) parts.push(`checking ${checking}`);
  return parts.join(' · ');
}

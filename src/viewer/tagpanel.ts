/* The templates of the frame tags: the list under the search box and the panel of chips. */
import { html, nothing, type TemplateResult } from 'lit';
import type { DocumentModel } from '../core/model.js';
import { tagState, type ParsedQuery } from '../core/query.js';
import type { Tag } from '../core/tags.js';
import { icons } from './icons.js';
import { tagStyle } from './tagstyle.js';
import { waysTemplate } from './ways.js';

/** The word with # being typed in the search box, and the entry of the tag list that is highlighted. */
export interface TagList {
  /** Where the word begins and ends in the query. */
  start: number;
  end: number;
  /** The word is `-#…`. */
  minus: boolean;
  /** What follows the #. */
  typed: string;
  highlight: number;
}

export interface TagListView {
  model: DocumentModel;
  list: TagList;
  entries: readonly Tag[];
  /** What picking each entry would give. */
  counts: ReadonlyMap<string, number>;
  pick(tag: Tag): void;
}

/** The list of tags under the search box, with the count each would give. */
export function renderTagList({ model, list, entries, counts, pick }: TagListView): TemplateResult {
  return html`
    <ul class="tag-list" id="tag-list" role="listbox" data-testid="tag-list" aria-label="Tags of ${model.title ?? 'this PDF'}">
      ${entries.map((tag, i) => html`
        <li class="tag-option ${i === list.highlight ? 'active' : ''}" id="tag-option-${i}" role="option"
          aria-selected=${i === list.highlight ? 'true' : 'false'} data-tag=${tag.key} style=${tagStyle(tag.key)}
          title=${tag.description ?? tag.label}
          @mousedown=${(event: MouseEvent) => event.preventDefault()}
          @click=${() => pick(tag)}>
          <i class="facet-dot" aria-hidden="true"></i><span class="tag-option-label">${tag.label}</span><span
            class="tag-option-key">#${tag.key}</span><span class="facet-count">${counts.get(tag.key) ?? 0}</span>
        </li>`)}
    </ul>`;
}

/** The deck's tags grouped by axis, in the order of the tags; tags without an axis last. */
function tagGroups(model: DocumentModel): { axis: string | null; tags: Tag[] }[] {
  const groups: { axis: string | null; tags: Tag[] }[] = [];
  for (const tag of model.tags) {
    if (tag.axis === null) continue;
    const group = groups.find((each) => each.axis === tag.axis);
    if (group) group.tags.push(tag);
    else groups.push({ axis: tag.axis, tags: [tag] });
  }
  const loose = model.tags.filter((tag) => tag.axis === null);
  if (loose.length > 0) groups.push({ axis: null, tags: loose });
  return groups;
}

export interface TagPanelView {
  model: DocumentModel;
  counts: ReadonlyMap<string, number>;
  totals: ReadonlyMap<string, number>;
  parsed: ParsedQuery | null;
  pins: ReadonlySet<string>;
  /** The extensions that draw at the foot of the panel. */
  feet: readonly string[];
  /** The two ways to add tags, where the reader can; null where not. */
  add: { hand(): void; ai(): void } | null;
  chip(tag: Tag, leaveOut: boolean): void;
  pin(key: string): void;
  /** Closes the panel: what stands at its foot leads out of it. */
  close(): void;
}

/** "Add tags", by hand or with an assistant; quieter where there are tags already. A press leads out of the panel. */
function addTags(add: NonNullable<TagPanelView['add']>, calm: boolean, close: () => void): TemplateResult {
  const way = (testId: string, word: string, sentence: string, begin: () => void) => ({ testId, word, sentence, press: () => { begin(); close(); } });
  return html`<div class="tags-add ${calm ? 'calm' : ''}" data-testid="tags-add">
    <span class="facet-axis">Add tags</span>
    ${waysTemplate('Two ways to add tags', [
      way('tags-hand', 'By hand', 'Select pages, then type a tag for them.', add.hand),
      way('tags-ai', 'With AI', 'An assistant you choose proposes tags; the PDF, or text from it, is sent there.', add.ai),
    ], calm)}
  </div>`;
}

/** The panel of tag chips behind the tag button: a group per axis. */
export function renderTagPanel({ model, counts, totals, parsed, pins, feet, add, chip, pin, close }: TagPanelView): TemplateResult {
  return html`
    <div class="popover tags-panel" data-testid="tag-panel" role="group" aria-label="Tags of the pages" tabindex="-1">
      ${model.tags.length === 0 ? html`<p class="tags-none" data-testid="tags-none">No tags yet.</p>` : nothing}
      ${tagGroups(model).map((group) => html`
        <div class="facet-group" data-axis=${group.axis ?? nothing}>
          ${group.axis !== null ? html`<span class="facet-axis">${group.axis}</span>` : nothing}
          ${group.tags.map((tag) => {
            const count = counts.get(tag.key) ?? 0;
            const state = parsed ? tagState(parsed, tag.key) : null;
            return html`
              <span class="facet ${state ?? ''} ${count === 0 ? 'none' : ''} ${pins.has(tag.key) ? 'pinned' : ''}"
                style="${tagStyle(tag.key)};--_digits:${String(totals.get(tag.key) ?? 0).length}"
                data-tag=${tag.key} data-testid="tag-chip">
                <button class="facet-main" aria-pressed=${state ? 'true' : 'false'}
                  @click=${(event: MouseEvent) => chip(tag, event.altKey)}
                  @keydown=${(event: KeyboardEvent) => {
                    // Enter acts as a click, Alt+Enter as an Alt-click.
                    if (event.key !== 'Enter') return;
                    event.preventDefault();
                    chip(tag, event.altKey);
                  }}
                  aria-label="${tag.label}: ${count} page${count === 1 ? '' : 's'}${state === 'excluded' ? ', left out' : ''}"
                  title=${tag.description ?? tag.label}>
                  <i class="facet-dot" aria-hidden="true"></i><span class="facet-label">${tag.label}</span><span
                    class="facet-count" data-testid="tag-count">${count}</span>
                </button>
                <button class="facet-pin" data-testid="tag-pin" aria-pressed=${pins.has(tag.key) ? 'true' : 'false'}
                  aria-label="Pin ${tag.label}: mark its pages with an edge"
                  title=${pins.has(tag.key) ? `Unpin ${tag.label}` : `Pin ${tag.label}: an edge in its colour on its pages`}
                  @click=${() => pin(tag.key)}>${icons.pin}</button>
              </span>`;
          })}
        </div>`)}
      ${add ? addTags(add, model.tags.length > 0, close) : nothing}
      ${feet.map((id) => html`<div class="tags-foot" data-tags-foot=${id} @click=${close}></div>`)}
    </div>`;
}

/*
 * What tagging draws: "Tag" in the line under the toolbar with its field, and the entry at the
 * foot of the tag panel.
 */
import { html, nothing, render, type TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { tagColor } from '../core/tags.js';
import { askDialog } from './tagask.js';
import type { TagRow, TagWork } from './tags.js';

const TAG = '<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3" fill="currentColor"/></svg>';
const DOTS = '<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';

/** Below this width the viewer is as narrow as a phone, as the viewer itself takes it. */
const NARROW = 640;

/** The colour of a tag as the viewer gives it, unless the host page sets one. */
function colour(key: string): string {
  const { light, dark } = tagColor(key);
  return `--_tag:var(--sectile-tag-${key.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}, light-dark(${light}, ${dark}))`;
}

/** Opens or closes the field. */
export function toggleField(work: TagWork, open = !work.open): void {
  work.open = open;
  if (open) work.used = true;
  work.typed = '';
  work.at = 0;
  work.more = work.renaming = work.problem = null;
  work.focus = open ? 'field' : 'button';
  const { ctx } = work.edit;
  // In a viewer as narrow as a phone the table of contents lies over the pages and the field: it gives way.
  if (open && ctx && ctx.element.clientWidth < NARROW) ctx.contents(false);
  ctx?.refresh();
}

function typedKey(work: TagWork, event: KeyboardEvent): void {
  // The keys of the viewer are not meant while a name is typed.
  event.stopPropagation();
  const { matches, add } = work.offer();
  const entries = matches.length + (add === null ? 0 : 1);
  // Space presses the box of the entry, where no name is being typed.
  if (event.key === 'Enter' || (event.key === ' ' && work.typed === '' && entries > 0)) work.take();
  else if (event.key === 'Escape') toggleField(work, false);
  else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && entries > 0) {
    work.at = (work.at + (event.key === 'ArrowDown' ? 1 : entries - 1)) % entries;
    work.edit.ctx?.refresh();
  } else return;
  event.preventDefault();
}

function nameKey(work: TagWork, row: TagRow, event: KeyboardEvent): void {
  event.stopPropagation();
  if (event.key === 'Enter') work.rename(row, (event.currentTarget as HTMLInputElement).value);
  else if (event.key === 'Escape') {
    work.renaming = null;
    work.focus = 'field';
    work.edit.ctx?.refresh();
  } else return;
  event.preventDefault();
}

/** How several pages are selected, said in the field: a plain click selects one alone. */
const HOW = (word: string) => (globalThis.matchMedia?.('(pointer: coarse)').matches
  ? `Tap a ${word} to select it, tap again to take it out. To enlarge a ${word}, press “Done” first.` : `Ctrl+click or Space adds a ${word}, Shift+click a range.`);

const STATE_WORDS = { all: 'on all selected', some: 'on some selected', none: 'on none selected' } as const;

/** What a tag's line says of where it comes from and how often it stands. */
function about(work: TagWork, row: TagRow): string {
  const count = `${row.total} ${work.word}${row.total === 1 ? '' : 's'}`;
  return row.held ? `${count}, from the PDF${row.own ? ' and added' : ''}` : count;
}

/** The box of a tag with its name: a press puts it on the selected, or takes it off them. */
function box(work: TagWork, row: TagRow, none: boolean): TemplateResult {
  // Nothing to press where the PDF holds it on all of them.
  const stays = row.state === 'all' && row.fixed;
  const title = none ? `Select ${work.word}s first` : stays ? 'It comes from the PDF and stays' : row.state === 'all' ? 'Take it off the selected' : 'Put it on all selected';
  return html`<button class="tag-pick" role="checkbox" data-testid="tag-pick" aria-checked=${row.state === 'all' ? 'true' : row.state === 'some' ? 'mixed' : 'false'}
    aria-disabled=${none || stays ? 'true' : 'false'} title=${title}
    aria-label="${row.label}${none ? '' : `: ${STATE_WORDS[row.state]}`}${row.fixed ? ', from the PDF' : ''}"
    @click=${() => work.toggle(row)}><i class="tag-box" aria-hidden="true"></i><span class="tag-label">${row.label}</span><small>${about(work, row)}</small></button>`;
}

/** "Rename" and "Remove from all pages" of a tag the reader added. */
function acts(work: TagWork, row: TagRow): TemplateResult {
  // A menu as the one of a heading: the arrows move in it, Escape closes it with the focus on its button.
  const key = (event: KeyboardEvent) => {
    const items = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const at = items.indexOf(event.target as HTMLButtonElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
    if (to === undefined && event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (to !== undefined) return items[(to + items.length) % items.length].focus();
    work.more = null;
    work.closed = row.key;
    work.focus = 'more';
    work.edit.ctx?.refresh();
  };
  return html`<span class="tag-acts" role="menu" aria-label="“${row.label}”" @keydown=${key}>
    <button role="menuitem" data-testid="tag-rename" ?disabled=${row.held} title=${row.held ? 'It comes from the PDF and keeps its name' : nothing} @click=${() => {
      work.renaming = row.key;
      work.focus = 'name';
      work.edit.ctx?.refresh();
    }}>Rename</button>
    <button role="menuitem" class="danger" data-testid="tag-remove" @click=${() => work.remove(row)}>Remove from all ${work.word}s</button></span>`;
}

function offered(work: TagWork, row: TagRow, at: number, none: boolean): TemplateResult {
  const open = work.more === row.key;
  const more = () => {
    work.more = open ? null : row.key;
    work.focus = open ? null : 'acts';
    work.renaming = null;
    work.edit.ctx?.refresh();
  };
  if (work.renaming === row.key) {
    return html`<li class="tag-offer" data-tag=${row.key} style=${colour(row.key)}>
      <input class="tag-name" data-testid="tag-name" aria-label="Name of the tag" maxlength="60" .value=${row.label}
        @keydown=${(event: KeyboardEvent) => nameKey(work, row, event)}
        @blur=${(event: FocusEvent) => { if (work.renaming === row.key) work.rename(row, (event.target as HTMLInputElement).value); }} /></li>`;
  }
  return html`<li class="tag-offer ${at === work.at ? 'active' : ''}" data-tag=${row.key} style=${colour(row.key)}>
    ${box(work, row, none)}
    ${row.own ? html`<button class="tag-more" data-testid="tag-more" aria-haspopup="menu" aria-expanded=${open ? 'true' : 'false'} aria-label="Rename or remove “${row.label}”"
      title="Rename or remove “${row.label}”" @click=${more}>${unsafeHTML(DOTS)}</button>` : nothing}
    ${open ? acts(work, row) : nothing}
  </li>`;
}

function field(work: TagWork): TemplateResult {
  const { matches, add } = work.offer();
  const count = work.edit.ctx?.selection.size ?? 0;
  const { word } = work;
  return html`<div class="tag-field" data-testid="tag-field" role="group" aria-label="Tags of the selected ${word}s">
    <p class="tag-for" data-testid="tag-for">${count === 0 ? `Select ${word}s to tag them.` : html`${count} ${word}${count === 1 ? '' : 's'} selected
      <button class="tag-clear" data-testid="tag-clear" title="Select none, to begin with other ${word}s" @click=${() => {
        work.edit.ctx?.select([]);
        work.focus = 'field';
        work.edit.ctx?.refresh();
      }}>Clear</button>`}
      <span class="tag-how">${HOW(word)}</span></p>
    <input class="tag-typed" data-testid="tag-typed" aria-label="Find or add a tag" placeholder="Find or add a tag" maxlength="60" autocomplete="off" spellcheck="false"
      .value=${work.typed} @keydown=${(event: KeyboardEvent) => typedKey(work, event)}
      @input=${(event: Event) => {
        work.typed = (event.target as HTMLInputElement).value;
        work.at = 0;
        work.problem = null;
        work.edit.ctx?.refresh();
      }} />
    <ul class="tag-offers" data-testid="tag-offers">
      ${matches.map((row, at) => offered(work, row, at, count === 0))}
      ${add === null ? nothing : html`<li class="tag-offer ${work.at === matches.length ? 'active' : ''}">
        <button class="tag-pick tag-new" data-testid="tag-add" aria-disabled=${count === 0 ? 'true' : 'false'} @click=${() => work.add(add)}><span class="tag-label">Add “${add}”</span></button></li>`}
      ${matches.length === 0 && add === null ? html`<li class="tag-empty">No tags yet. Type a name to add one.</li>` : nothing}
    </ul>
    ${work.refused ? html`<p class="tag-problem" role="alert" data-testid="tag-problem">${work.refused}</p>` : nothing}
    <div class="tag-foot-row">
      <button data-testid="tag-close" @click=${() => toggleField(work, false)}>Close</button>
    </div>
  </div>`;
}

/** "Tag" in the line, with its field and the dialog that asks an assistant. */
export function tagTool(work: TagWork): TemplateResult {
  return html`<span class="edit-tagging">
    <button class="edit-tag" data-testid="edit-tag" aria-expanded=${work.open ? 'true' : 'false'} title="Tags of the selected ${work.word}s (T)"
      @click=${() => toggleField(work)}>${unsafeHTML(TAG)}<span>Tag</span></button>
    ${work.open ? field(work) : nothing}
    ${work.asking ? askDialog(work) : nothing}
  </span>`;
}

/** After the line is drawn: the focus goes where it was asked for, and the dialog opens. */
export function afterLine(work: TagWork, host: HTMLElement): void {
  const dialog = host.querySelector<HTMLDialogElement>('dialog.tag-ask');
  if (dialog && !dialog.open) dialog.showModal();
  const active = host.querySelector<HTMLElement>('.tag-offer.active');
  // What was opened under a tag is in view, else the entry that Enter takes.
  (host.querySelector<HTMLElement>('.tag-acts, .tag-name') ?? active)?.scrollIntoView?.({ block: 'nearest' });
  const { focus } = work;
  if (!focus) return;
  const target = host.querySelector<HTMLElement>({ field: '.tag-typed', button: '.edit-tag', name: '.tag-name', ask: '.tag-wanted', acts: '.tag-acts button:not(:disabled)', more: `.tag-offer[data-tag="${work.closed}"] .tag-more` }[focus]);
  if (!target) return;
  work.focus = null;
  target.focus({ preventScroll: true });
  if (focus === 'name') (target as HTMLInputElement).select();
}

/** The foot of the tag panel: the way into tagging. */
export function drawTagFoot(work: TagWork, host: HTMLElement, begin: () => void): void {
  const { edit } = work;
  const any = (edit.deck?.model.tags.length ?? 0) > 0;
  // The tag panel opened over the field (its foot is drawn for the first time): the field gives
  // way, as the panel did for it.
  const fresh = host.dataset.drawn !== 'yes';
  host.dataset.drawn = 'yes';
  if (fresh && edit.on && work.open) queueMicrotask(() => { if (work.open) toggleField(work, false); });
  render(!edit.deck || edit.on ? nothing : html`<button data-testid="tags-edit" @click=${begin}>${unsafeHTML(TAG)}<span>${any ? 'Edit tags' : 'Add tags'}</span></button>`, host);
}

/*
 * What editing draws: the headings to work on with their menus and name fields, the way to
 * remove sections at the foot of the table of contents, and the line under the toolbar.
 */
import { html, nothing, render, type TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { chapterOf } from '../core/model.js';
import { afterLevels, levelTool, menuKey } from './levels.js';
import { RESTORE, type Action, type EditState, type Row } from './state.js';
import type { TagWork } from './tags.js';
import { showAsk } from './tagask.js';
import { afterLine, tagTool } from './tagview.js';

const PENCIL = '<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';
const DOTS = '<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
export { PENCIL };
const TICK = '<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';

/** The colours a chapter can have; they go round. */
const CHAPTER_COLOURS = 6;

/** A finger neither double-clicks nor presses F2: the "…" beside the name renames there, and no hint names the keys. */
const COARSE = globalThis.matchMedia?.('(pointer: coarse)');

type Sections = HTMLElement & { sectionsOffer?: string | null; openSections?(change?: boolean): boolean };

/** Starts editing: the handles show, the line says so. */
export function begin(state: EditState): void {
  state.on = true;
  state.said = null;
  state.acts = 0;
  if (state.tagging) state.tagging.used = false;
  const first = state.rows()[0];
  state.focus = first ? { key: first.key, what: 'entry' } : null;
  const { ctx } = state;
  // The headings to work on stand in the table of contents: it opens, unless it would lie over the pages.
  if (ctx && first && !state.narrow) state.showContents();
  ctx?.refresh({ keepPlace: true });
}

/** Chosen in the dialog that offers both ways to sections: editing begins, the line says the first thing to do, and the keys stand on the first page. */
export function beginByHand(state: EditState): void {
  if (!state.on) begin(state);
  const { ctx } = state;
  if (!ctx) return;
  const button = state.narrow ? '“Section”' : '“Section here”';
  state.said = ctx.selection.size > 0 ? `Press ${button}: a chapter or section starts at the selected page.` : `Select a page, then press ${button}: a chapter or section starts there.`;
  ctx.refresh({ keepPlace: true });
  // The button of the first page drawn: Space selects it, S starts a section there.
  ctx.element.shadowRoot?.querySelector<HTMLElement>('.tile .thumb')?.focus({ preventScroll: true });
}

const toEdit = (viewer: HTMLElement): void => (viewer.shadowRoot?.querySelector<HTMLElement>('[data-testid="edit-tool"]') ?? viewer).focus({ preventScroll: true });

/** Ends editing; every change stays. With `focus` it goes to "Edit". */
export function end(state: EditState, focus = true): void {
  if (!state.on) return;
  state.on = false;
  state.menu = state.renaming = state.focus = null;
  // Pages selected for tagging were selected for that: reading begins with none.
  if (state.tagging?.used) state.ctx?.select([]);
  if (state.tagging) state.tagging.open = state.tagging.asking = false;
  const { ctx } = state;
  state.leaveContents();
  ctx?.refresh({ keepPlace: true });
  // What the page has to say of the changes, such as how they are kept.
  const note = state.acts > 0 ? state.afterDone?.() : null;
  if (note) ctx?.say(note);
  // At once, not with the next picture: a key pressed before that would find the focus outside the viewer and be lost.
  if (focus && ctx) toEdit(ctx.element);
}

/** The foot of the table of contents while editing: the way to remove sections that are not in the PDF. */
export function drawFoot(state: EditState, host: HTMLElement): void {
  const element = state.ctx?.element as Sections | undefined;
  const one = state.deck?.sources.length === 1;
  // Of several PDFs the dialog removes them, where it says of which.
  // Where the PDF's own sections were changed here, removing the changed ones brings them back: the button says that.
  const editing = one
    ? (state.given.length > 0 ? html`<button data-testid="edit-remove-sections" @click=${() => state.removeSections()}><span>${state.restores ? RESTORE : 'Remove sections'}</span></button>` : nothing)
    : (state.given.length > 0 && element?.sectionsOffer ? html`<button data-testid="edit-remove-sections" aria-haspopup="dialog" @click=${() => element.openSections?.(true)}><span>Remove sections…</span></button>` : nothing);
  render(state.on ? editing : nothing, host);
}

/** What the assistant in the line writes: tags while their field is open or where the dialog for sections has nothing to offer, else sections. */
const asksTags = (state: EditState, work: TagWork): boolean => work.open || !(state.ctx?.element as Sections | undefined)?.sectionsOffer;

function ask(state: EditState, work: TagWork): void {
  if (asksTags(state, work) || !(state.ctx!.element as Sections).openSections?.(true)) showAsk(work);
}

const ACTIONS: readonly { action: Action; words: string }[] = [
  { action: 'rename', words: 'Rename' },
  { action: 'up', words: 'One level up' },
  { action: 'down', words: 'One level down' },
  { action: 'part', words: 'Start a part here' },
  { action: 'remove', words: 'Remove heading' },
];

function choose(state: EditState, row: Row, action: Action): void {
  if (state.why(row, action)) return;
  state.menu = null;
  if (action !== 'rename') return state.act(row, action);
  state.renaming = row.key;
  state.focus = { key: row.key, what: 'name' };
  state.ctx?.refresh();
}

function menu(state: EditState, row: Row): TemplateResult {
  return html`<div class="edit-menu" role="menu" aria-label="Change “${row.heading.title}”" data-testid="edit-menu"
    @keydown=${(event: KeyboardEvent) => menuKey(state, row.key, event)}>
    ${ACTIONS.map(({ action, words }) => {
      const why = state.why(row, action);
      // What can never apply to the heading of a PDF is left out, not explained.
      if ((row.kind === 'pdf' && why) || (action === 'part' && !state.partOffered(row))) return nothing;
      const note = why ?? state.note(row, action);
      return html`<button role="menuitem" data-action=${action} class=${action === 'remove' ? 'danger' : ''} aria-disabled=${why ? 'true' : 'false'}
        @click=${() => choose(state, row, action)}><span>${words}</span>${action === 'rename' ? html`<kbd>F2</kbd>` : nothing}
        ${note ? html`<small>${note}</small>` : nothing}</button>`;
    })}
  </div>`;
}

function nameKey(state: EditState, row: Row, event: KeyboardEvent): void {
  // The keys of the viewer are not meant while a name is typed.
  event.stopPropagation();
  const input = event.currentTarget as HTMLInputElement;
  if (event.key === 'Enter') state.rename(row, input.value);
  else if (event.key === 'Escape') {
    state.renaming = null;
    state.focus = { key: row.key, what: 'entry' };
    state.ctx?.refresh();
  } else return;
  event.preventDefault();
}

/** Goes to a heading's pages; a table of contents that lies over them gives way. */
function go(state: EditState, frame: number): void {
  const { ctx } = state;
  if (!ctx) return;
  if (state.narrow) ctx.contents(false);
  ctx.reveal(frame);
}

function entry(state: EditState, row: Row, colour: string): TemplateResult {
  const { heading, key } = row;
  const rank = Math.min(4, Math.max(1, heading.rank));
  const open = state.menu === key;
  const toggle = () => {
    state.menu = open ? null : key;
    state.renaming = null;
    state.focus = open ? null : { key, what: 'more' };
    state.ctx?.refresh();
  };
  const rename = () => choose(state, row, 'rename');
  return html`<li class="edit-row rank-${rank}" data-row=${key} style="border-left-color:${colour};padding-left:${12 + (rank - 1) * 14}px">
    ${state.renaming === key ? html`<input class="edit-name" data-testid="edit-name" aria-label="Name of the heading" maxlength="200" .value=${heading.title}
        @keydown=${(event: KeyboardEvent) => nameKey(state, row, event)}
        @blur=${(event: FocusEvent) => { if (state.renaming === key) state.rename(row, (event.target as HTMLInputElement).value); }} />
      <button class="edit-keep" data-testid="edit-keep" aria-label="Keep this name" title="Keep this name (Enter)"
        @click=${(event: Event) => { if (state.renaming === key) state.rename(row, ((event.currentTarget as HTMLElement).previousElementSibling as HTMLInputElement).value); }}>${unsafeHTML(TICK)}</button>`
      : html`<button class="edit-entry" title=${row.editable && !COARSE?.matches ? 'Double-click or F2 to rename' : heading.title}
        @click=${() => go(state, heading.frameIndex)} @dblclick=${row.editable ? rename : null}
        @keydown=${(event: KeyboardEvent) => { if (event.key === 'F2' && row.editable) { event.preventDefault(); rename(); } }}>${heading.title}</button>`}
    ${row.editable && state.renaming !== key ? html`<button class="edit-more" data-testid="edit-more" aria-haspopup="menu" aria-expanded=${open ? 'true' : 'false'}
      aria-label="Change “${heading.title}”" title="Change “${heading.title}”" @click=${toggle}>${unsafeHTML(DOTS)}</button>` : nothing}
    ${open ? menu(state, row) : nothing}
  </li>`;
}

/** Gives the focus to what asked for it, once its row is drawn. */
function focusAsked(state: EditState, host: HTMLElement): void {
  const { focus } = state;
  if (!focus) return;
  const row = [...host.querySelectorAll<HTMLElement>('[data-row]')].find((each) => each.dataset.row === focus.key);
  // A name is typed where its field is; else the row may be on its way.
  const target = focus.what === 'name' ? row?.querySelector<HTMLInputElement>('.edit-name')
    : row?.querySelector<HTMLElement>(state.menu === focus.key ? '[role="menuitem"]:not([aria-disabled="true"])' : focus.what === 'more' ? '.edit-more' : '.edit-entry');
  if (!target) return;
  state.focus = null;
  target.focus();
  if (target instanceof HTMLInputElement) target.select();
  row?.scrollIntoView({ block: 'nearest' });
}

/** The headings to work on, in the place of the entries of the table of contents. */
export function drawEntries(state: EditState, host: HTMLElement): void {
  const model = state.deck?.model;
  if (!model || !state.on) {
    render(nothing, host);
    return;
  }
  const colour = (row: Row) => {
    const chapter = chapterOf(row.heading);
    return chapter ? `var(--_chapter-strong-${model.chapters.indexOf(chapter) % CHAPTER_COLOURS})` : 'transparent';
  };
  render(html`<ul class="edit-list" data-testid="edit-list">${state.rows().map((row) => entry(state, row, colour(row)))}</ul>`, host);
  focusAsked(state, host);
  // A menu that would reach below the contents opens upwards.
  const menu = host.querySelector<HTMLElement>('.edit-menu');
  if (!menu) return;
  menu.classList.remove('up');
  const within = (host.closest('.toc') ?? host).getBoundingClientRect();
  const box = menu.getBoundingClientRect();
  if (box.bottom > within.bottom && box.top - box.height - 30 > within.top) menu.classList.add('up');
}

/** The line under the toolbar: that editing is on, what happened last, and "Done" before the one "Undo": the button that acts stands first, as everywhere. */
export function drawLine(state: EditState, host: HTMLElement, work: TagWork): void {
  const none = state.undoable === 0;
  render(html`
    <span class="edit-what">${unsafeHTML(PENCIL)}<span>Editing</span></span>
    <span class="edit-said${state.said === null ? ' hint' : ''}" role="status" aria-live="polite" data-testid="edit-said">${state.line}</span>
    ${tagTool(work)}
    ${state.offered ? levelTool(state) : nothing}
    <button class="edit-ask" data-testid="edit-ask" aria-haspopup="dialog" title="An assistant of your choice writes them from a prompt" @click=${() => ask(state, work)}>${asksTags(state, work) ? 'Tags' : 'Sections'} with AI</button>
    <button class="edit-done" data-testid="edit-done" title="Leave editing. Nothing is discarded." @click=${() => end(state)}>Done</button>
    <button class="edit-undo" data-testid="edit-undo" aria-disabled=${none ? 'true' : 'false'} title=${none ? 'Nothing to undo yet' : 'Undo the last change'}
      @click=${() => { state.undo(); }}>Undo</button>`, host);
  afterLine(work, host);
  afterLevels(state, host);
}

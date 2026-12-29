/*
 * "With AI" in the line of editing, with its menu: what an assistant can write for this PDF,
 * sections or tags. In a viewer that offers no sections it asks for tags at once, and says so.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { CARET, menuKey } from './levels.js';
import { AI, type EditState } from './state.js';
import { showAsk } from './tagask.js';
import type { TagWork } from './tags.js';

type Sections = HTMLElement & { missingFeatures?: string; sectionsOffer?: string | null; openSections?(change?: boolean): boolean };

/** Why the assistant cannot be asked for sections here; null where it can. */
function whyNoSections(state: EditState): string | null {
  if ((state.ctx!.element as Sections).sectionsOffer) return null;
  const model = state.deck?.model;
  if (!model || model.headings.length === 0) return 'The PDF is still being read.';
  return state.deck!.sources.length === 1 ? 'This PDF has sections of its own.' : 'These PDFs have sections of their own.';
}

function toggle(state: EditState, work: TagWork): void {
  const open = state.menu === AI;
  state.menu = open ? null : AI;
  // One thing at a time: the menu would lie under the tag field.
  if (!open) work.open = false;
  state.renaming = null;
  state.focus = open ? null : { key: AI, what: 'more' };
  state.ctx?.refresh();
}

/** Asks for what was chosen. The button has the focus first: the dialog gives it back there. */
function ask(state: EditState, work: TagWork, what: 'sections' | 'tags', from: Event): void {
  (from.currentTarget as HTMLElement).closest('.edit-split')?.querySelector<HTMLElement>('.edit-ask')?.focus({ preventScroll: true });
  state.menu = state.focus = null;
  if (what === 'tags') showAsk(work);
  else {
    state.ctx?.refresh();
    (state.ctx!.element as Sections).openSections?.(true);
  }
}

function menu(state: EditState, work: TagWork): TemplateResult {
  const why = whyNoSections(state);
  return html`<div class="edit-menu edit-drop" role="menu" aria-label="What an assistant writes" data-testid="edit-ai"
    @keydown=${(event: KeyboardEvent) => menuKey(state, AI, event)}>
    <button role="menuitem" data-testid="edit-ai-sections" aria-disabled=${why ? 'true' : 'false'}
      @click=${(event: Event) => { if (!why) ask(state, work, 'sections', event); }}><span>Sections</span>
      <small>${why ?? 'Chapters and sections for the table of contents.'}</small></button>
    <button role="menuitem" data-testid="edit-ai-tags" @click=${(event: Event) => ask(state, work, 'tags', event)}><span>Tags</span>
      <small>Kinds of page, such as examples or exercises.</small></button>
  </div>`;
}

export function aiTool(state: EditState, work: TagWork): TemplateResult {
  const title = 'An assistant of your choice writes them from a prompt';
  const alone = (state.ctx!.element as Sections).missingFeatures === 'hide';
  const open = state.menu === AI;
  return html`<span class="edit-split">
    <button class="edit-ask" data-testid="edit-ask" aria-haspopup=${alone ? 'dialog' : 'menu'} aria-expanded=${alone ? nothing : open ? 'true' : 'false'} title=${title}
      @click=${() => (alone ? showAsk(work) : toggle(state, work))}>${alone ? 'Tags with AI' : html`With AI ${unsafeHTML(CARET)}`}</button>
    ${open && !alone ? menu(state, work) : nothing}
  </span>`;
}

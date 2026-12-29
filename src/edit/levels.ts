/*
 * "Section here" with its menu of levels: what the new heading will be (a part, a chapter, a
 * section or below) and where it lands, said before it is pressed.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { AI, LEVELS, type EditState, type LevelItem } from './state.js';

export const CARET = '<svg class="icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

/** Arrow keys move in a menu; Escape closes it and gives its button the focus; Tab leaves it. `key` names the menu: a row's key, or the levels. */
export function menuKey(state: EditState, key: string, event: KeyboardEvent): void {
  const element = event.currentTarget as HTMLElement;
  const items = [...element.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const at = items.indexOf((element.getRootNode() as ShadowRoot).activeElement as HTMLElement);
  const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
  if (to !== undefined) items[(to + items.length) % items.length].focus();
  else if (event.key === 'Escape' || event.key === 'Tab') {
    state.menu = null;
    state.focus = event.key === 'Escape' ? { key, what: 'more' } : null;
    state.ctx?.refresh();
    if (event.key === 'Tab') return;
  } else return;
  event.preventDefault();
  event.stopPropagation();
}

/** Opens the menu of levels, or closes it: for the page `at` where a key was pressed on one, which then gets the focus back; else for the first selected. */
export function toggleLevels(state: EditState, at?: number, back: HTMLElement | null = null): void {
  const open = state.menu === LEVELS;
  state.menu = open ? null : LEVELS;
  state.menuAt = at;
  state.menuBack = back;
  state.renaming = null;
  state.focus = open ? null : { key: LEVELS, what: 'more' };
  state.ctx?.refresh();
}

function level(state: EditState, { level: on, word, note, why, usual }: LevelItem): TemplateResult {
  return html`<button role="menuitem" data-level=${word} ?data-usual=${usual} aria-disabled=${why ? 'true' : 'false'}
    @click=${() => { if (!why) state.startHere(state.menuAt, on); }}><span>${word}</span>${usual ? html`<kbd>S</kbd>` : nothing}
    <small>${why ?? note}</small></button>`;
}

function menu(state: EditState): TemplateResult {
  const levels = state.levels(state.menuAt);
  return html`<div class="edit-menu edit-drop edit-levels" role="menu" aria-label=${levels ? `A heading that starts at page ${levels.frame.label}` : 'A heading that starts at a page'} data-testid="edit-levels"
    @keydown=${(event: KeyboardEvent) => menuKey(state, LEVELS, event)}>
    ${levels ? html`<p class="edit-levels-at" data-testid="edit-levels-at">Starts at page ${levels.frame.label}</p>${levels.items.map((item) => level(state, item))}`
      : html`<button role="menuitem" aria-disabled="true" data-testid="edit-levels-none"><span>Select a page first</span><small>The heading starts there.</small></button>`}
  </div>`;
}

/** "Section here" and, joined to it, the button that opens the levels. */
export function levelTool(state: EditState): TemplateResult {
  const open = state.menu === LEVELS;
  return html`<span class="edit-split">
    <button class="edit-here" data-testid="edit-here" title="Start a section at the first selected page (S: at the page the keys stand on)" @click=${() => state.startHere()}>Section<span> here</span></button>
    <button class="edit-level" data-testid="edit-level" aria-haspopup="menu" aria-expanded=${open ? 'true' : 'false'} aria-label="Part, chapter, section or below"
      title="Part, chapter, section or below: what starts at the page (Shift+S: at the page the keys stand on)" @click=${() => toggleLevels(state)}>${unsafeHTML(CARET)}</button>
    ${open ? menu(state) : nothing}
  </span>`;
}

/** After the line is drawn: the focus goes into the menu of the line that opened (to the level "Section here" takes), or back to what opened it. */
export function afterMenus(state: EditState, host: HTMLElement): void {
  const key = state.focus?.key;
  if (key !== LEVELS && key !== AI) return;
  const open = state.menu === key;
  const items = host.querySelector<HTMLElement>('.edit-drop');
  const closed = key === AI ? host.querySelector<HTMLElement>('.edit-ask') : state.menuBack?.isConnected ? state.menuBack : host.querySelector<HTMLElement>('.edit-level');
  const target = open
    ? items?.querySelector<HTMLElement>('[data-usual]') ?? items?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? items?.querySelector<HTMLElement>('[role="menuitem"]')
    : closed;
  if (!target) return;
  state.focus = null;
  if (!open) state.menuBack = null;
  target.focus({ preventScroll: true });
}

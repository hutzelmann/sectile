/* The list of the marks of one slide, shown as a panel when its card holds several. */
import { html, nothing, render } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import type { Mark } from './logic.js';
import { kindOf, markLine, stepPhrase } from './phrases.js';
import type { ListedMarks, MarkState } from './state.js';

function entry(state: MarkState, mark: Mark) {
  const model = state.ctx?.deck?.model ?? null;
  const kind = kindOf(state.placed, mark);
  const step = stepPhrase(model, mark);
  return html`
    <li><button class="mark-entry" data-testid="mark-entry" aria-label=${markLine(state.placed, model, mark)}
      @click=${() => state.activate(mark)}>
      <i class="dot tone-${kind.tone}"></i><span class="mark-kind">${kind.name}</span>
      ${step ? html`<span class="mark-step">${step}</span>` : nothing}
      <span class="mark-text">${mark.text ?? ''}</span></button></li>`;
}

/** Opens the list of a card's marks, or closes it where it is open. */
export function toggleList(state: MarkState, listed: ListedMarks): void {
  const ctx = state.ctx;
  if (!ctx) return;
  const open = ctx.openPanel === 'list' && state.listed?.key === listed.key;
  ctx.panel(null);
  state.listed = open ? null : listed;
  if (open) return;
  state.focusList = true;
  ctx.panel('list');
}

export function listPanel(state: MarkState, host: HTMLElement): void {
  const ctx = state.ctx!;
  const listed = state.listed;
  const frame = listed ? ctx.deck?.model.frames[listed.frame] : undefined;
  const marks = listed ? state.ofCard(listed.frame, listed.step) : [];
  if (!frame || marks.length === 0) {
    // Its marks are gone: so is the list. Closed once this drawing is done.
    queueMicrotask(() => ctx.panel(null));
    return;
  }
  host.classList.add('mark-list');
  host.dataset.testid = 'mark-list';
  host.setAttribute('role', 'group');
  host.setAttribute('aria-label', `Marks of slide ${frame.label}`);
  render(html`
    <div class="selection-head">
      <span class="selection-count">Marks of ${frame.label}</span>
      <button class="selection-clear" aria-label="Close the list of marks" title="Close (Esc)"
        @click=${() => ctx.panel(null)}>${unsafeHTML(ctx.icon('close'))}</button>
    </div>
    <ul>${marks.map((mark) => entry(state, mark))}</ul>`, host);
  if (!state.focusList) return;
  state.focusList = false;
  host.querySelector<HTMLElement>('.mark-entry')?.focus();
}

/*
 * The comparison's section of the bar under the toolbar: what changed in numbers, "Only
 * changes", previous and next, "Select", and the list of the slides that are gone.
 */
import { html, nothing, render, type TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import type { BarSection, ViewerContext } from '../../viewer/extension.js';
import type { ChangeStatus, DeckDiff } from '../logic/diff.js';
import { WORDS } from './cards.js';
import type { ChangesState } from './state.js';

const PANEL = 'removed';

/** How many slides changed, are new, moved or gone; or how far the comparison is. */
function summary(state: ChangesState, diff: DeckDiff | null): TemplateResult {
  const percent = state.progress > 0 ? ` ${Math.round(state.progress * 100)}\u00a0%` : '';
  if (state.phase === 'failed') {
    return state.byResult && !state.unreadable ? html`<span class="changes-note" title=${state.failure}>This build could not be compared.</span>`
      : html`<span class="changes-note">The earlier version could not be read.</span>`;
  }
  if (!diff) return html`<span class="changes-note">Comparing with the earlier version…${percent}</span>`;
  const part = (kind: Exclude<ChangeStatus, 'same'>) => {
    const count = diff.status.reduce((n, status) => n + (status === kind ? 1 : 0), 0);
    return count === 0 ? nothing : html`
      <span class="tally ${kind}" data-testid="count-${kind}"><i class="dot"></i>${count} ${WORDS[kind]}</span>`;
  };
  const busy = state.stale || state.phase === 'waiting' || state.phase === 'reading';
  return html`
    ${state.mostlyChanged ? html`<span class="changes-note" data-testid="mostly-changed">Most of this deck changed:</span>` : nothing}
    ${state.flagged.length + diff.removed.length === 0 ? html`<span class="changes-note">No changes</span>` : nothing}
    ${part('changed')}${part('added')}${part('moved')}
    ${diff.removed.length > 0 ? removedButton(state.ctx!, diff.removed.length) : nothing}
    ${busy ? html`<span class="changes-note">updating…</span>`
      : state.phase === 'pictures' ? html`<span class="changes-note" data-testid="changes-pictures">checking pictures${percent}</span>` : nothing}`;
}

function removedButton(ctx: ViewerContext, count: number): TemplateResult {
  const open = ctx.openPanel === PANEL;
  return html`
    <button class="tally removed" data-testid="count-removed" aria-expanded=${open ? 'true' : 'false'}
      title="Pages of the earlier version that are gone"
      @click=${() => ctx.panel(ctx.openPanel === PANEL ? null : PANEL)}><i class="dot"></i>${count} removed</button>`;
}

function buttons(state: ChangesState): TemplateResult {
  const ctx = state.ctx!;
  const icon = (name: string) => unsafeHTML(ctx.icon(name));
  return html`
    <button class="changes-toggle" data-testid="changes-only" aria-pressed=${state.only ? 'true' : 'false'}
      title="Show only the pages that changed, are new or moved"
      @click=${() => state.toggleOnly()}>${icon('focus')}<span>Only changes</span></button>
    <button class="tool" data-testid="change-prev" aria-label="Previous change" title="Previous change"
      @click=${() => state.step(-1)}>${icon('prev')}</button>
    <button class="tool" data-testid="change-next" aria-label="Next change" title="Next change"
      @click=${() => state.step(1)}>${icon('next')}</button>
    <button class="changes-toggle" data-testid="changes-select"
      title="Select the pages that changed, are new or moved"
      @click=${() => ctx.select(state.flagged)}>Select</button>`;
}

export function changesBar(state: ChangesState): BarSection {
  return {
    label: 'Changes against the earlier version',
    name: 'Changes',
    icon: 'changes',
    order: 10,
    // The page's words at the start of the section keep it there without a comparison.
    present: () => !state.several && (state.base !== null || !!state.ctx?.element.querySelector(':scope > [slot="changes-start"]')),
    count: () => (state.base && state.diff ? state.flagged.length + state.diff.removed.length : null),
    render(host) {
      const diff = state.diff;
      render(state.base === null ? nothing : html`
        <span class="changes-summary" data-testid="changes-summary" role="status">${summary(state, diff)}</span>
        ${diff && state.flagged.length > 0 ? buttons(state) : nothing}`, host);
    },
  };
}

/** The slides of the earlier version that are gone, each with the slide it followed. */
export function removedPanel(state: ChangesState, host: HTMLElement): void {
  const ctx = state.ctx!;
  const diff = state.diff;
  const model = ctx.deck?.model;
  if (!diff || !model) {
    // Nothing to list any more. Closed once this drawing is done.
    queueMicrotask(() => ctx.panel(null));
    return;
  }
  host.classList.add('removed-panel');
  host.dataset.testid = 'removed-list';
  host.setAttribute('role', 'group');
  host.setAttribute('aria-label', 'Removed pages');
  const base = state.other?.model.frames ?? [];
  const go = (frame: number): void => {
    ctx.panel(null);
    ctx.reveal(frame, { mark: true, centre: true });
  };
  render(html`
    <ul>
      ${diff.removed.map((slide) => {
        const after = slide.after >= 0 ? model.frames[slide.after] : null;
        return html`
          <li>
            <span class="label">${base[slide.base]?.label ?? ''}</span>
            <span class="removed-title">${base[slide.base]?.title ?? 'Untitled page'}</span>
            ${after ? html`
              <button class="removed-after" title="Go to the page it followed"
                @click=${() => go(after.index)}>after ${after.label}</button>`
              : html`<span class="removed-after">at the start</span>`}
          </li>`;
      })}
    </ul>`, host);
}

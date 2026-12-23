/*
 * The marks' section of the bar: a switch per kind with its count, "Only marked", previous and
 * next, "Select", and the marks without a place.
 */
import { html, nothing, render, type TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import type { BarSection } from '../viewer/extension.js';
import { stepOf, type Mark, type PlacedMarks, type ResolvedKind } from './logic.js';
import type { MarkState } from './state.js';

/** Number of marks the reader sees. */
function shownCount(state: MarkState): number {
  let count = 0;
  for (const marks of state.shown.values()) count += marks.length;
  return count;
}

/**
 * With marks but none shown, what the bar's button adds to its name: ", 12 marks switched
 * off", or ", no marks". Otherwise "".
 */
function hiddenPhrase(state: MarkState): string {
  if (shownCount(state) > 0) return '';
  let hidden = 0;
  for (const [kind, count] of state.placed?.counts ?? []) if (state.hiddenKinds.has(kind)) hidden += count;
  return hidden > 0 ? `, ${hidden} ${hidden === 1 ? 'mark' : 'marks'} switched off` : ', no marks';
}

function toggleKind(state: MarkState, kind: string): void {
  // Cards gain or lose flags, and with "only marked" the grid changes: keep the place.
  const next = new Set(state.hiddenKinds);
  if (next.has(kind)) next.delete(kind);
  else next.add(kind);
  state.ctx?.refresh({ keepPlace: true });
  state.setHidden(next);
}

function toggleOnly(state: MarkState): void {
  const on = !state.only;
  state.only = on;
  const frames = state.frames;
  if (on && frames.length > 0) {
    // Go on from the first marked slide at or after what is in view.
    const from = state.ctx?.top ?? 0;
    state.ctx?.refresh({ show: frames.find((index) => index >= from) ?? frames[frames.length - 1] });
  } else {
    state.ctx?.refresh({ keepPlace: true });
  }
}

/** Goes to the next or the previous slide with shown marks, round and round. */
function step(state: MarkState, direction: 1 | -1): void {
  const ctx = state.ctx;
  if (!ctx) return;
  const inGrid = new Set(ctx.shown);
  const frames = state.frames.filter((index) => inGrid.has(index));
  if (frames.length === 0) return;
  const top = ctx.top ?? 0;
  const from = state.cursor ?? (direction === 1 ? top - 1 : top);
  const next = direction === 1
    ? frames.find((index) => index > from) ?? frames[0]
    : frames.findLast((index) => index < from) ?? frames[frames.length - 1];
  ctx.reveal(next, { mark: true, centre: true });
  state.cursor = next;
}

function kindButton(state: MarkState, placed: PlacedMarks, kind: ResolvedKind): TemplateResult {
  const on = !state.hiddenKinds.has(kind.kind);
  const count = placed.counts.get(kind.kind) ?? 0;
  return html`
    <button class="tally mark-kind tone-${kind.tone}" data-testid="mark-kind" data-kind=${kind.kind}
      aria-pressed=${on ? 'true' : 'false'}
      title="${on ? 'Hide' : 'Show'} the marks “${kind.name}”"
      @click=${() => toggleKind(state, kind.kind)}><i class="dot"></i>${count} ${kind.name}</button>`;
}

const at = (mark: Mark) => (stepOf(mark) === null ? mark.label : `${mark.label} step ${stepOf(mark)! + 1}`);

function section(state: MarkState): TemplateResult {
  const ctx = state.ctx!;
  const icon = (name: string) => unsafeHTML(ctx.icon(name));
  const placed = state.placed;
  const kinds = placed ? placed.kinds.filter((kind) => (placed.counts.get(kind.kind) ?? 0) > 0) : [];
  const unplaced = placed?.unplaced ?? [];
  return html`<span class="marks-icon" aria-hidden="true">${icon('flag')}</span>
    ${placed && kinds.length === 0 ? html`<span class="changes-note" data-testid="marks-none">No marks</span>` : nothing}
    ${kinds.map((kind) => kindButton(state, placed!, kind))}
    ${state.frames.length > 0 ? html`
      <button class="changes-toggle" data-testid="marks-only" aria-pressed=${state.only ? 'true' : 'false'}
        title="Show only the slides that carry marks"
        @click=${() => toggleOnly(state)}>${icon('focus')}<span>Only marked</span></button>
      <button class="tool" data-testid="mark-prev" aria-label="Previous mark" title="Previous mark"
        @click=${() => step(state, -1)}>${icon('prev')}</button>
      <button class="tool" data-testid="mark-next" aria-label="Next mark" title="Next mark"
        @click=${() => step(state, 1)}>${icon('next')}</button>
      <button class="changes-toggle" data-testid="marks-select" title="Select the slides that carry marks"
        @click=${() => ctx.select(state.frames)}>Select</button>` : nothing}
    ${unplaced.length > 0 ? html`
      <span class="changes-note" data-testid="marks-unplaced"
        title="Not in this PDF: ${[...new Set(unplaced.map(at))].join(', ')}"
        >${unplaced.length} not in this PDF</span>` : nothing}`;
}

export function marksBar(state: MarkState): BarSection {
  return {
    label: 'Marks',
    icon: 'flag',
    // After the changes against an earlier version.
    order: 20,
    present: () => Array.isArray(state.list),
    count: () => shownCount(state) || null,
    note: () => hiddenPhrase(state),
    render(host) {
      render(section(state), host);
    },
  };
}

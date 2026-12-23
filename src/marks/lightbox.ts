/* The marks in the header of the lightbox: tags, and a pip per step of the slide. */
import { html, nothing, render } from 'lit';
import type { LightboxPart, Position } from '../viewer/extension.js';
import { stepOf, type MarkTone } from './logic.js';
import { kindOf, markLine } from './phrases.js';
import type { MarkState } from './state.js';

/** The marks on the slide and those on the step shown, as tags; a press activates one. */
function tags(state: MarkState, at: Position) {
  const marks = state.ofCard(at.frame, at.step);
  if (marks.length === 0) return nothing;
  const model = state.ctx?.deck?.model ?? null;
  return html`
    <div class="marks" role="group" aria-label="Marks" data-testid="lightbox-marks">
      ${marks.map((mark) => {
        const kind = kindOf(state.placed, mark);
        const line = markLine(state.placed, model, mark);
        return html`<button class="marktag tone-${kind.tone}" data-testid="lightbox-mark" aria-label=${line} title=${line}
          @click=${() => state.activate(mark)}>${kind.name}</button>`;
      })}
    </div>`;
}

/** A pip per step, filled for the steps that hold marks of their own. */
function pips(state: MarkState, at: Position) {
  const steps = state.ctx?.deck?.model.frames[at.frame]?.pages.length ?? 0;
  // The marks come most important first: the first on a step gives its tone.
  const marked = new Map<number, MarkTone>();
  for (const mark of state.shown.get(at.frame) ?? []) {
    const step = stepOf(mark);
    if (step !== null && !marked.has(step)) marked.set(step, kindOf(state.placed, mark).tone);
  }
  if (marked.size === 0) return nothing;
  const name = `Steps with marks: ${[...marked.keys()].sort((a, b) => a - b).map((step) => step + 1).join(', ')}`;
  return html`<span class="mark-steps" data-testid="lightbox-mark-steps" role="img" aria-label=${name} title=${name}>${
    Array.from({ length: steps }, (_, step) => html`<i class="${marked.has(step) ? `has tone-${marked.get(step)}` : ''} ${step === at.step ? 'current' : ''}"></i>`)}</span>`;
}

export function lightboxPart(state: MarkState): LightboxPart {
  return {
    steps: (host, at) => { render(pips(state, at), host); },
    header: (host, at) => { render(tags(state, at), host); },
  };
}

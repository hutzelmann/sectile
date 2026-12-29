/*
 * The two ways to what a PDF lacks, by hand and with an assistant: two buttons of one rank, each
 * with its sentence. The dialog for sections and the tag panel draw them alike.
 */
import { css, html, type TemplateResult } from 'lit';

export interface Way {
  testId: string;
  word: string;
  sentence: string;
  press(event: Event): void;
}

/** The buttons, side by side; `calm` where what they add is there already. `label` names the group. */
export function waysTemplate(label: string, ways: readonly Way[], calm = false): TemplateResult {
  return html`<div class="ways ${calm ? 'calm' : ''}" role="group" aria-label=${label}>
    ${ways.map(({ testId, word, sentence, press }) => html`<button data-testid=${testId} @click=${press}><strong>${word}</strong>
      <span>${sentence}</span></button>`)}
  </div>`;
}

export const waysStyles = css`
  /* Side by side, of one weight; one below the other where there is no room. */
  .ways {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 10px;
    margin: 12px 0 4px;
  }
  .ways button {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-height: var(--_small);
    padding: 12px;
    border: 1px solid var(--_border);
    border-radius: var(--_radius-small);
    background: var(--_card);
    color: var(--_fg);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .ways button:hover {
    border-color: var(--_accent);
  }
  .ways strong {
    font-size: 14px;
  }
  .ways span {
    color: var(--_muted);
    font-size: var(--_text-small);
  }
  /* Quieter: no frame until the pointer is there, and closer. */
  .ways.calm {
    gap: 4px;
    margin: 0;
  }
  .ways.calm button {
    gap: 2px;
    padding: 6px 8px;
    border-color: transparent;
    background: transparent;
  }
  .ways.calm button:hover {
    border-color: var(--_border);
    background: var(--_hover);
  }
  .ways.calm strong {
    font-size: 13px;
  }
`;

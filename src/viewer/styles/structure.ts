import { css } from 'lit';

/** What stands in the panel about what the PDF lacks; its surface is the popover's. */
export const structureStyles = css`
  :host {
    display: block;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  :host([hidden]) {
    display: none;
  }
  :host(:focus) {
    outline: none;
  }
  h2 {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: var(--_bold);
  }
  p {
    margin: 0 0 8px;
  }
  fieldset {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 12px 0 8px;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 4px;
    padding: 0;
    color: var(--_muted);
    font-size: 11px;
    font-weight: var(--_bold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  fieldset label {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }
  .recommended {
    margin-left: 4px;
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--_accent-soft);
    color: var(--_accent);
    font-size: 11px;
    font-weight: var(--_bold);
  }
  fieldset small {
    display: block;
    color: var(--_muted);
    font-size: var(--_text-small);
  }
  .stacked {
    display: block;
    margin: 14px 0 6px;
    padding-top: 12px;
    border-top: 1px solid var(--_border);
    color: var(--_muted);
    font-size: 11px;
    font-weight: var(--_bold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .problems, .warnings {
    margin: 10px 0;
    padding: 8px 8px 8px 24px;
    border-radius: var(--_radius-small);
    color: var(--_fg);
    background: color-mix(in srgb, var(--_tone-error) 14%, transparent);
  }
  .warnings {
    background: color-mix(in srgb, var(--_tone-warning) 16%, transparent);
  }
  div.warnings {
    padding-left: 10px;
  }
  div.warnings p:last-child {
    margin: 0;
  }
  [role='status'] {
    font-weight: var(--_bold);
  }
  label {
    display: flex;
    align-items: baseline;
    gap: 6px;
    cursor: pointer;
  }
  input {
    margin: 0;
    accent-color: var(--_accent);
  }
  .quiet {
    color: var(--_muted);
    font-size: var(--_text-small);
  }
  textarea {
    display: block;
    box-sizing: border-box;
    width: 100%;
    margin: 0 0 8px;
    padding: 8px;
    border: 1px solid var(--_border);
    border-radius: var(--_radius-small);
    background: var(--_bg);
    color: var(--_fg);
    font: var(--_text-small)/1.45 var(--_mono);
    resize: vertical;
  }
  button {
    min-height: var(--_small);
    padding: 2px 12px;
    border: 1px solid var(--_border);
    border-radius: var(--_radius-small);
    background: var(--_hover);
    color: var(--_fg);
    font: inherit;
    cursor: pointer;
  }
  /* The two ways to sections: side by side, of one weight, each with its sentence; one below the other where the dialog is narrow. */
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
    padding: 12px;
    background: var(--_card);
    text-align: left;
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
  button.back {
    margin: 0 0 8px;
    padding: 0 8px 0 4px;
    border: 0;
    background: transparent;
    color: var(--_muted);
  }
  button.back:hover {
    background: var(--_hover);
  }
  button.primary {
    border-color: transparent;
    background: var(--_accent);
    color: var(--_accent-fg);
    font-weight: var(--_bold);
  }
  details {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--_border);
  }
  summary {
    cursor: pointer;
    font-weight: var(--_bold);
  }
  ul {
    margin: 8px 0 0;
    padding-left: 18px;
    color: var(--_muted);
  }
  li + li {
    margin-top: 6px;
  }
  li strong {
    color: var(--_fg);
  }
`;

import { css } from 'lit';

/** The three steps to sections through an assistant. */
export const askStyles = css`
  :host {
    display: block;
    color: var(--_fg);
    font: 13px/1.45 var(--_font);
  }
  ol {
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
    counter-reset: step;
  }
  ol > li {
    position: relative;
    padding: 0 0 14px 36px;
    color: var(--_muted);
    counter-increment: step;
  }
  ol > li::before {
    content: counter(step);
    position: absolute;
    left: 0;
    top: -2px;
    box-sizing: border-box;
    width: 24px;
    height: 24px;
    border: 1px solid var(--_border);
    border-radius: 50%;
    font-size: 12px;
    font-weight: 600;
    line-height: 22px;
    text-align: center;
  }
  /* The step to do next stands out; those done are ticked off. */
  ol > li.now {
    color: var(--_fg);
  }
  ol > li.now::before {
    border-color: var(--_accent);
    background: var(--_accent);
    color: var(--_accent-fg);
  }
  ol > li.done::before {
    content: '\\2713';
    border-color: var(--_tone-success);
    color: var(--_tone-success);
  }
  ol > li:last-child {
    padding-bottom: 0;
  }
  strong, label {
    display: block;
    margin: 0 0 4px;
    font-weight: 600;
  }
  .quiet, summary {
    color: var(--_muted);
    font-size: 12px;
  }
  details {
    margin-top: 6px;
  }
  summary {
    cursor: pointer;
  }
  textarea {
    display: block;
    box-sizing: border-box;
    width: 100%;
    margin: 6px 0 8px;
    padding: 8px;
    border: 1px solid var(--_border);
    border-radius: var(--_radius-small);
    background: var(--_bg);
    color: var(--_fg);
    font: 12px/1.45 var(--_mono);
    resize: vertical;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  button {
    min-height: 32px;
    padding: 6px 12px;
    border: 1px solid var(--_border);
    border-radius: var(--_radius-small);
    background: var(--_hover);
    color: var(--_fg);
    font: inherit;
    cursor: pointer;
  }
  button.primary {
    border-color: transparent;
    background: var(--_accent);
    color: var(--_accent-fg);
    font-weight: 600;
  }
  :focus-visible {
    outline: 2px solid var(--_accent);
    outline-offset: 2px;
  }
  .found {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: var(--_radius-small);
    background: color-mix(in srgb, var(--_tone-success) 14%, transparent);
    color: var(--_fg);
    font-weight: 600;
  }
  .warnings {
    margin: 8px 0 0;
    padding: 8px 10px 8px 26px;
    border-radius: var(--_radius-small);
    background: color-mix(in srgb, var(--_tone-warning, #b7791f) 16%, transparent);
  }
  .warnings.names {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding-left: 10px;
  }
  .problems p {
    margin: 0 0 6px;
  }
  .problems {
    margin: 8px 0 0;
    padding: 8px 10px;
    border-radius: var(--_radius-small);
    background: color-mix(in srgb, var(--_tone-error) 14%, transparent);
    color: var(--_fg);
  }
  .problems ul {
    margin: 0;
    padding-left: 16px;
  }
  .problems li + li {
    margin-top: 4px;
  }
  .mend {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 8px;
    margin-top: 8px;
  }
  /* What is copied repeats the list above: its beginning shows what it is, the rest is in the copy. */
  .mend q {
    display: -webkit-box;
    flex: 1 1 12em;
    overflow: hidden;
    color: var(--_muted);
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  ::slotted(*) {
    margin-top: 8px;
  }
  /* A finger needs more to hit. */
  @media (pointer: coarse) {
    button {
      min-height: 44px;
    }
  }
`;

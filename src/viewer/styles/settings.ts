import { css } from 'lit';

/** The panel of the settings: rows of a name and its control. */
export const settings = css`
  .settings {
    width: min(400px, 100%);
  }
  .set-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 10px 0;
    border-bottom: 1px solid var(--_border);
  }
  .set-row:last-child {
    padding-bottom: 0;
    border: 0;
  }
  .set-row small {
    display: block;
    margin-top: 2px;
    color: var(--_muted);
    font-size: var(--_text-small);
  }
  .set-row button {
    flex: none;
    min-height: var(--_small);
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--_fg);
    font: inherit;
    cursor: pointer;
  }
  .set-row button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  /* A switch: the knob moves to the right, onto the accent, when it is on. */
  .set-switch span {
    display: block;
    position: relative;
    width: 2.25rem;
    height: 1.25rem;
    border: 1px solid var(--_muted);
    border-radius: 1rem;
  }
  .set-switch span::after {
    content: '';
    position: absolute;
    top: 0.125rem;
    left: 0.125rem;
    width: 0.875rem;
    height: 0.875rem;
    border-radius: 50%;
    background: var(--_muted);
    transition: translate 0.12s;
  }
  .set-switch[aria-checked='true'] span {
    border-color: var(--_accent);
    background: var(--_accent);
  }
  .set-switch[aria-checked='true'] span::after {
    translate: 1rem 0;
    background: var(--_accent-fg);
  }
  /* One of three: joined buttons, the chosen one as a pressed tool of the toolbar. */
  .set-choice {
    display: flex;
    flex: none;
    border: 1px solid var(--_border);
    border-radius: var(--_radius-small);
  }
  .set-choice button {
    flex: 1;
    padding: 2px 12px;
    white-space: nowrap;
  }
  .set-choice button + button {
    border-left: 1px solid var(--_border);
  }
  .set-choice [aria-checked='true'] {
    background: var(--_accent-soft);
    color: var(--_accent);
    font-weight: var(--_bold);
  }
  /* A phone: the three stand on a line of their own, as high as a finger needs. */
  .narrow .set-look {
    flex-wrap: wrap;
    gap: 8px;
  }
  .narrow .set-choice {
    flex-basis: 100%;
  }
  .narrow .set-choice button {
    min-height: 40px;
  }
  .set-row .set-reset {
    padding: 2px 12px;
    border: 1px solid var(--_border);
    border-radius: var(--_radius-small);
    white-space: nowrap;
  }
`;

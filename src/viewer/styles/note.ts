import { css } from 'lit';

/** The short note at the bottom. */
export const note = css`
  /* ---------------------------------------------------------------- note */
  .note {
    position: absolute;
    z-index: 5;
    left: 50%;
    bottom: 20px;
    transform: translateX(-50%);
    max-width: 90%;
    padding: 9px 16px;
    border-radius: 999px;
    background: var(--_fg);
    color: var(--_bar-bg);
    font-weight: 500;
    box-shadow: var(--_shadow-panel);
    overflow-wrap: anywhere;
  }
  .note button {
    margin-left: 10px;
    padding: 2px 10px;
    border: 1px solid currentColor;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: 650;
    cursor: pointer;
  }
  .note[hidden] {
    display: none;
  }
`;

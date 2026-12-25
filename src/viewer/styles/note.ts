import { css } from 'lit';

/** The short note: a strip of its own below the grid, so that it lies over nothing. */
export const note = css`
  /* ---------------------------------------------------------------- note */
  .note {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 6px 10px;
    padding: 8px 16px;
    padding-bottom: max(8px, env(safe-area-inset-bottom));
    background: var(--_fg);
    color: var(--_bar-bg);
    font-weight: 500;
    overflow-wrap: anywhere;
  }
  .note button {
    flex: none;
    min-height: 32px;
    padding: 2px 14px;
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

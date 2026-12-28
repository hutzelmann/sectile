import { css } from 'lit';

/** The one note: a strip of its own below the grid, so that it lies over nothing. */
export const note = css`
  /* ---------------------------------------------------------------- note */
  .note {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 4px 12px;
    padding: 8px 16px;
    padding-bottom: max(8px, env(safe-area-inset-bottom));
    background: var(--_note);
    color: var(--_note-fg);
    overflow-wrap: anywhere;
  }
  .note span {
    min-width: 0;
  }
  .note button {
    flex: none;
    min-height: var(--_small);
    padding: 2px 12px;
    border: 1px solid currentColor;
    border-radius: var(--_radius-small);
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: var(--_bold);
    cursor: pointer;
  }
  /* The cross of a note that stays: drawn on the strip itself. */
  .note .close {
    display: grid;
    place-items: center;
    width: var(--_small);
    padding: 0;
    border-color: transparent;
  }
  .note :focus-visible {
    outline-color: currentColor;
  }
  .note[hidden] {
    display: none;
  }
`;

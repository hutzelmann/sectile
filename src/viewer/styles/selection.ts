import { css } from 'lit';

/** The popovers in their row, the selection panel, and reduced motion. */
export const selection = css`
  /* ---------------------------------------------------------------- selection bar */
  /*
   * Panels that pop out of the toolbar (selection, search options) stand in one row at the
   * top right of the grid: all the same distance below the toolbar, the same distance apart,
   * the same surface. The newest opens to the left of those already there.
   */
  .popovers {
    position: absolute;
    z-index: 6;
    top: 8px;
    right: 12px;
    left: 12px;
    display: flex;
    flex-direction: row-reverse;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 8px;
    pointer-events: none;
  }
  .popovers.beside-map {
    right: 88px;
  }
  .narrow .popovers.beside-map {
    right: 56px;
  }
  .popover {
    box-sizing: border-box;
    max-width: 100%;
    padding: 12px;
    border-radius: 8px;
    background: var(--_card);
    box-shadow: 0 0 0 1px var(--_card-border), var(--_shadow-panel);
    pointer-events: auto;
  }
  .selection {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: min(320px, 100%);
  }
  .selection-head {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .selection-count {
    flex: 1;
    color: var(--_muted);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .selection-range {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }
  .selection-text {
    flex: 1;
    min-width: 0;
    max-height: 4.6em;
    overflow-y: auto;
    padding: 5px 8px;
    border-radius: 6px;
    background: var(--_hover);
    font-family: var(--_mono);
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.45;
    overflow-wrap: anywhere;
    user-select: all;
  }
  .selection-links {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .relation {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 26px;
    padding: 0 10px 0 7px;
    border: 0;
    border-radius: 999px;
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .relation .icon {
    width: 14px;
    height: 14px;
  }
  .relation.to { background: var(--_link-to); }
  .relation.from { background: var(--_link-from); }
  .relation:hover {
    filter: brightness(1.12);
  }
  .selection-toggle {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 10px 0 8px;
    border: 0;
    border-radius: 999px;
    background: var(--_hover);
    color: var(--_fg);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .selection-toggle .icon {
    width: 14px;
    height: 14px;
  }
  .selection-toggle[aria-pressed='true'] {
    background: var(--_fg);
    color: var(--_bar-bg);
  }
  .selection-button {
    flex: none;
    height: 30px;
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: var(--_accent);
    color: var(--_accent-fg);
    font-weight: 600;
    cursor: pointer;
  }
  .selection-button:hover {
    filter: brightness(1.1);
  }
  .selection-clear {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--_muted);
    cursor: pointer;
  }
  .selection-clear:hover {
    background: var(--_hover);
    color: var(--_fg);
  }
  .selection-clear .icon {
    width: 16px;
    height: 16px;
  }
  .selection-clear span {
    display: none;
  }
  /* For a finger: the way to end the selection is said in a word, and both buttons are large enough to hit. */
  @media (pointer: coarse) {
    .selection-clear {
      min-width: 40px;
      width: auto;
      height: 40px;
      gap: 4px;
      padding: 0 8px;
      border-radius: var(--_radius-small);
      font: inherit;
      font-weight: 600;
    }
    .selection-clear span {
      display: inline;
    }
    .selection-button {
      min-height: 40px;
    }
  }

  /*
   * In a narrow viewer the selection has a strip of its own below the grid: there it lies over
   * no page, and the page beside the one just selected stays free for the next tap.
   */
  .selection.strip {
    flex: none;
    flex-direction: row;
    align-items: center;
    width: auto;
    gap: 8px;
    flex-wrap: wrap;
    padding: 8px 12px;
    padding-bottom: max(8px, env(safe-area-inset-bottom));
    border-top: 1px solid var(--_card-border);
    background: var(--_card);
  }
  .strip .selection-head,
  .strip .selection-range {
    display: contents;
  }
  .strip .selection-count {
    flex: none;
    order: 1;
    letter-spacing: 0;
    font-size: 12.5px;
    text-transform: none;
    color: var(--_fg);
  }
  .strip .selection-text {
    order: 2;
    max-height: none;
    overflow: auto hidden;
    white-space: nowrap;
  }
  .strip .selection-button {
    order: 3;
    min-height: 40px;
  }
  .strip .selection-clear {
    order: 4;
    min-width: 40px;
    width: auto;
    height: 40px;
    gap: 4px;
    padding: 0 8px;
    border-radius: var(--_radius-small);
    font: inherit;
    font-weight: 600;
  }
  .strip .selection-clear span {
    display: inline;
  }
  .strip .selection-links {
    order: 5;
    flex-basis: 100%;
  }

  @media (prefers-reduced-motion: reduce) {
    * {
      transition: none !important;
    }
  }
`;

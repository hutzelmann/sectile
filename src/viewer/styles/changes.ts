import { css } from 'lit';

/** The bar under the toolbar. */
export const changes = css`
  /* ---------------------------------------------------------------- changes */
  .changes {
    position: relative;
    z-index: 3;
    flex: none;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 8px;
    min-height: 38px;
    box-sizing: border-box;
    padding: 4px 12px 4px 16px;
    background: var(--_bar-bg);
    box-shadow: 0 1px 0 var(--_border);
    font-size: var(--_text-small);
  }
  .changes[hidden] {
    display: none;
  }
  .changes-note {
    color: var(--_muted);
  }
  .tally {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: var(--_bold);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .tally .dot {
    width: 9px;
    height: 9px;
    border-radius: 2px;
    background: var(--_change);
  }
  button.tally {
    height: var(--_small);
    padding: 0 8px;
    margin: 0 -8px;
    border: 0;
    border-radius: var(--_radius-small);
    background: transparent;
    cursor: pointer;
  }
  button.tally:hover, button.tally[aria-expanded='true'] {
    background: var(--_hover);
  }
  .changes .tool {
    width: var(--_small);
    height: var(--_small);
  }
  .changes-toggle, ::slotted(button), ::slotted(select) {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: var(--_small);
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: var(--_hover);
    color: var(--_fg);
    font: inherit;
    font-size: var(--_text-small);
    font-weight: var(--_bold);
    cursor: pointer;
  }
  .changes-toggle .icon {
    width: 14px;
    height: 14px;
  }
  .changes-toggle[aria-pressed='true'] {
    background: var(--_fg);
    color: var(--_bar-bg);
  }
  ::slotted(span) {
    color: var(--_muted);
    font-size: var(--_text-small);
    white-space: nowrap;
  }
`;

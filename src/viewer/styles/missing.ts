import { css } from 'lit';

/** The buttons that stand for what the PDF cannot give: dimmed, and working. */
export const missing = css`
  .tool.missing {
    position: relative;
    opacity: 0.75;
  }
  .tool.missing::after {
    content: '';
    position: absolute;
    inset: 3px;
    border: 1px dashed currentColor;
    border-radius: var(--_radius-small);
    opacity: 0.7;
  }
  .tool.missing:hover:not([aria-expanded='true']) {
    background: transparent;
    color: var(--_muted);
  }
  /* The panel takes what height the grid has and scrolls within it. */
  .popovers:has(> .structure-panel:not([hidden])) {
    bottom: 8px;
  }
  .structure-panel {
    width: min(460px, 100%);
    max-height: 100%;
  }
`;

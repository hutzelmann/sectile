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
  /* The button with words: it says what one gets, and stands out while that is missing. */
  .tool.worded, .tool[data-word] {
    width: auto;
    gap: 6px;
    padding: 0 10px;
    font: inherit;
    font-weight: var(--_bold);
    white-space: nowrap;
  }
  .tool.worded.call {
    border: 1px solid color-mix(in srgb, var(--_accent) 45%, transparent);
    background: var(--_accent-soft);
    color: var(--_accent);
  }
  .assist-dialog {
    /* It stands among the popovers, which let the pointer through. */
    pointer-events: auto;
    box-sizing: border-box;
    width: min(480px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    padding: 18px 20px;
    overflow-y: auto;
    border: 1px solid var(--_border);
    border-radius: var(--_radius);
    background: var(--_bar-bg);
    color: var(--_fg);
    font: 13px/1.45 var(--_font);
    box-shadow: var(--_shadow-panel);
  }
  .assist-dialog::backdrop {
    background: rgb(0 0 0 / 0.35);
  }
  .assist-dialog h2 {
    margin: 0 var(--_large) 8px 0;
    font-size: 18px;
    font-weight: var(--_bold);
  }
  /* Sections or tags: what the assistant is asked for. */
  .ask-kinds {
    display: inline-flex;
    margin: 0 0 10px;
    padding: 2px;
    border-radius: var(--_radius-small);
    background: var(--_hover);
  }
  .ask-kinds button {
    min-height: var(--_small);
    padding: 0 14px;
    border: 0;
    border-radius: calc(var(--_radius-small) - 2px);
    background: transparent;
    color: var(--_muted);
    font: inherit;
    font-weight: var(--_bold);
    cursor: pointer;
  }
  .ask-kinds button[aria-pressed='true'] {
    background: var(--_bar-bg);
    color: var(--_fg);
    box-shadow: 0 0 0 1px var(--_border);
  }
  .dialog-close {
    position: absolute;
    top: 8px;
    right: 8px;
    display: grid;
    place-items: center;
    width: var(--_large);
    height: var(--_large);
    padding: 0;
    border: 0;
    border-radius: var(--_radius-small);
    background: transparent;
    color: var(--_muted);
    cursor: pointer;
  }
  .dialog-close:hover {
    background: var(--_hover);
  }
  /* A sheet as high as the screen on a phone: the box for the answer has room above the keys. */
  @media (max-width: 520px) {
    .assist-dialog {
      width: 100vw;
      max-width: 100vw;
      height: 100dvh;
      max-height: 100dvh;
      margin: 0;
      border: 0;
      border-radius: 0;
    }
  }
  .info-others {
    display: block;
  }
`;

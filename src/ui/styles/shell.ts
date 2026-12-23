import { css } from 'lit';

/** The element itself. */
export const shell = css`
  :host {
    display: block;
    height: 100%;
    min-height: 240px;
    color: var(--_fg);
    background: var(--_bg);
    /* Text settings of the host page are inherited into the shadow tree: set them here. */
    font-weight: 400;
    font-style: normal;
    line-height: 1.35;
    letter-spacing: normal;
    word-spacing: normal;
    text-align: start;
    text-transform: none;
    text-indent: 0;
    white-space: normal;
    -webkit-font-smoothing: antialiased;
  }
  .root {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: inherit;
  }
  button, input {
    font: inherit;
    color: inherit;
  }
  :focus-visible {
    outline: 2px solid var(--_accent);
    outline-offset: 2px;
  }
`;

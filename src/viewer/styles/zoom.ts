import { css } from 'lit';

/** The zoom slider. */
export const zoom = css`
  /* ---------------------------------------------------------------- zoom */
  .zoom {
    display: flex;
    align-items: center;
    flex: 0 1 auto;
    min-width: 0;
    margin-left: 4px;
  }
  .zoom input {
    flex: 0 1 104px;
    min-width: 48px;
    width: 104px;
    margin: 0 2px;
    accent-color: var(--_accent);
  }
  .narrow .zoom input {
    display: none;
  }
`;

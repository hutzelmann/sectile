import { css } from 'lit';

/** The dialog, its header and the label of the slide. */
export const lightbox = css`
    dialog {
      /* It takes the focus on opening, so that the keys step. */
      outline: none;
      width: 100vw;
      height: 100vh;
      height: 100dvh;
      max-width: none;
      max-height: none;
      margin: 0;
      padding: 0;
      border: 0;
      background: var(--_lightbox-bg);
      color: var(--_lightbox-fg);
      overflow: hidden;
    }
    dialog[open] {
      display: flex;
      flex-direction: column;
    }
    dialog::backdrop {
      background: var(--_lightbox-bg);
    }
    header {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 12px 8px 20px;
      min-height: 52px;
      box-sizing: border-box;
    }
    .where {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: baseline;
      gap: 10px;
      white-space: nowrap;
    }
    .label {
      padding: 2px 8px;
      border-radius: 999px;
      background: rgb(255 255 255 / 0.14);
      font-size: var(--_text-small);
      font-weight: var(--_bold);
      font-variant-numeric: tabular-nums;
    }
    .steps, .among {
      flex: none;
      opacity: 0.7;
      font-variant-numeric: tabular-nums;
    }
    /* A page from outside the pages found: said as clearly as the place. */
    .among.outside {
      padding: 1px 8px;
      border: 1px solid rgb(255 255 255 / 0.45);
      border-radius: 999px;
      opacity: 1;
    }
    /* The place reads first; the card's number, where it differs, stands quietly after it. */
    .place {
      flex: none;
      font-weight: var(--_bold);
      font-variant-numeric: tabular-nums;
    }
    .place ~ .label {
      background: none;
      padding: 0;
      font-weight: 400;
      opacity: 0.7;
    }
`;

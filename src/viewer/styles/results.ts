import { css } from 'lit';

/** The line above the grid under a search, and the cards that the search did not find. */
export const results = css`
  /* ---------------------------------------------------------------- results */
  .results {
    position: relative;
    z-index: 2;
    flex: none;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 16px;
    min-height: 38px;
    box-sizing: border-box;
    padding: 4px 12px 4px 16px;
    background: var(--_bar-bg);
    box-shadow: 0 1px 0 var(--_border);
    font-size: 12.5px;
  }
  .narrow .results {
    gap: 4px 10px;
    padding: 4px 8px 4px 12px;
  }
  .results-count {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .others {
    display: inline-flex;
    align-items: center;
    white-space: nowrap;
  }
  .others-label {
    margin-right: 6px;
    color: var(--_muted);
  }
  .others button, .results-present {
    height: 28px;
    padding: 0 10px;
    border: 1px solid var(--_card-border);
    background: var(--_card);
    cursor: pointer;
    white-space: nowrap;
  }
  .others button:first-of-type {
    border-radius: var(--_radius-small) 0 0 var(--_radius-small);
  }
  .others button:last-of-type {
    margin-left: -1px;
    border-radius: 0 var(--_radius-small) var(--_radius-small) 0;
  }
  .others button:hover, .results-present:hover {
    background: var(--_hover);
  }
  /* The one in force: filled, and a tick, so that it is told without the colour too. */
  .others button[aria-pressed='true'] {
    position: relative;
    z-index: 1;
    border-color: var(--_accent);
    background: var(--_accent);
    color: var(--_accent-fg);
    font-weight: 600;
  }
  .others button[aria-pressed='true']::before {
    content: '✓ ';
  }
  .results-present {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
    border-radius: var(--_radius-small);
    font-weight: 600;
  }
  .results-present .icon {
    width: 15px;
    height: 15px;
  }
  @media (pointer: coarse) {
    .others button, .results-present {
      height: 40px;
    }
  }

  /* ---------------------------------------------------------------- not found */
  /*
   * A page the search did not find, kept in the overview: flat, its picture without colour and
   * dulled, its caption plain. The caption keeps the contrast of text, so that the page can be
   * picked by its number and title; the picture comes back when pointed at or focused.
   */
  .tile.dim, .stub.dim {
    background: color-mix(in srgb, var(--_card) 70%, transparent);
    box-shadow: 0 0 0 1px var(--_border);
  }
  /* Towards a grey of its own, not towards the ground: a white page must not look as before. */
  .tile.dim .thumb, .stub.dim .stub-picture {
    background: light-dark(#7d848e, #0d0f12);
  }
  .tile.dim .preview, .stub.dim .preview, .tile.dim .pin-edge, .stub.dim .pin-edge {
    filter: grayscale(1);
    opacity: 0.62;
    transition: opacity 0.12s ease;
  }
  .tile.dim:hover .preview, .tile.dim:focus-within .preview, .stub.dim:hover .preview, .stub.dim:focus-visible .preview {
    opacity: 0.95;
  }
  .tile.dim .caption, .stub.dim .caption {
    background: transparent;
  }
  .tile.dim .label, .tile.dim .title, .stub.dim .label, .stub.dim .title {
    color: var(--_muted);
    font-weight: 400;
  }
  .tile.dim .badge, .stub.dim .stub-count {
    filter: grayscale(1);
  }
  /* Selected or gone to, it shows its ring: the reader chose it. */
  .tile.dim.selected {
    box-shadow: 0 0 0 3px var(--_accent);
  }
`;

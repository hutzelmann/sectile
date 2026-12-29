import { css } from 'lit';

/** The cards that a search did not find and that the overview keeps. */
export const notFound = css`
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

import { css } from 'lit';

/** Cards. */
export const grid = css`
  /* ---------------------------------------------------------------- cards */
  .tile {
    flex: none;
    min-width: 0;
    display: flex;
    flex-direction: column;
    border-radius: var(--_card-radius);
    background: var(--_card);
    box-shadow: var(--_card-ring), var(--_shadow);
    overflow: hidden;
    transition: box-shadow 0.16s ease;
  }
  /* Pointed at: a deeper shadow, no lift. */
  .tile:hover {
    box-shadow: var(--_card-ring), var(--_shadow-raised);
  }
  .tile:focus-within {
    box-shadow: 0 0 0 2px var(--_accent), var(--_shadow-raised);
  }
  /* Where the keys stand: a ring of its own outside the card, in the colour of the text, so that it is told from a selected page and seen before the preview is drawn. */
  .tile:has(.thumb:focus-visible),
  /* While the grid itself has the focus, as after a PDF is opened by a key: the page the keys come in at. */
  .scroller[data-keys]:focus .tile:has(.thumb:not([tabindex='-1'])) {
    outline: 3px solid var(--_fg);
    outline-offset: 3px;
    z-index: 1;
  }
  /* Rows and cells that exist for assistive technology only: what they hold lies as if they were not there. */
  .as-row, .as-cell {
    display: contents;
  }
  /* Brought into view by the browser, a page keeps clear of the edge. */
  .thumb {
    scroll-margin: 48px 12px;
  }
  /* Selected: an accent ring and a tinted caption. The ring of a marked slide wins. */
  .tile.selected {
    box-shadow: 0 0 0 3px var(--_accent), var(--_shadow);
  }
  /*
   * The caption is the card's label strip, and its colour tells the card's state: neutral
   * when there is nothing to say, else a tint of the colour of the ring. --_state is that
   * colour; the later rule wins, in the order of the rings.
   */
  .tile.selected { --_state: var(--_accent); }
  .tile.link-to { --_state: var(--_link-to); }
  .tile.link-from { --_state: var(--_link-from); }
  .tile.marked { --_state: var(--_mark); }
  .tile.selected .caption, .tile.link-to .caption, .tile.link-from .caption, .tile.marked .caption {
    background: color-mix(in srgb, var(--_state) 15%, var(--_card));
    border-top-color: color-mix(in srgb, var(--_state) 40%, var(--_card));
  }
  .tile.link-to.link-from:not(.marked) .caption {
    background: linear-gradient(90deg,
      color-mix(in srgb, var(--_link-to) 15%, var(--_card)) 50%,
      color-mix(in srgb, var(--_link-from) 15%, var(--_card)) 50%);
  }
  .tile.selected .label, .tile.link-to .label, .tile.link-from .label, .tile.marked .label {
    color: var(--_state);
    font-weight: var(--_bold);
  }
  .tile {
    user-select: none;
    -webkit-user-select: none;
    /* A finger held on a page selects it: no callout of the browser over it. */
    -webkit-touch-callout: none;
  }
  /* Related to the selection: linked to (green) or linking here (violet). */
  .tile.link-to {
    box-shadow: 0 0 0 3px var(--_link-to), var(--_shadow);
  }
  .tile.link-from {
    box-shadow: 0 0 0 3px var(--_link-from), var(--_shadow);
  }
  .tile.link-to.link-from {
    box-shadow: 0 0 0 3px var(--_link-to), 0 0 0 6px var(--_link-from), var(--_shadow);
  }
  /* The same in the caption: an arrow away from the selection, or towards it. */
  .tag {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    color: #fff;
  }
  .tag .icon {
    width: 12px;
    height: 12px;
  }
  .tag.to { background: var(--_link-to); }
  .tag.from { background: var(--_link-from); }
  .small .tag { width: 14px; height: 14px; }
  .small .tag .icon { width: 10px; height: 10px; }
  .tile.marked {
    box-shadow: 0 0 0 3px var(--_mark), var(--_shadow-raised);
  }
  .thumb {
    display: block;
    flex: none;
    width: 100%;
    padding: 0;
    border: 0;
    background: #fff;
    cursor: zoom-in;
    overflow: hidden;
  }
  .thumb:focus-visible {
    outline: none;
  }
  .preview {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    opacity: 0;
    transition: opacity 0.18s;
  }
  .preview[data-ready] {
    opacity: 1;
  }
  .caption {
    flex: none;
    display: flex;
    align-items: center;
    gap: 7px;
    box-sizing: border-box;
    padding: 0 6px 0 9px;
    border-top: 1px solid var(--_border);
    background: var(--_caption);
    white-space: nowrap;
    overflow: hidden;
  }
  .small .caption {
    gap: 4px;
    padding: 0 4px 0 6px;
  }
  .label {
    flex: none;
    color: var(--_muted);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.01em;
  }
  .title {
    flex: 1;
    min-width: 0;
    font-size: var(--_text-small);
    font-weight: var(--_bold);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* A title the page before has too: there, and quiet. */
  .title.again {
    color: var(--_muted);
    font-weight: 400;
  }
  .small .title {
    font-size: 11px;
  }
  .small .label {
    font-size: 10px;
  }
  .grow {
    flex: 1;
  }
  .badge, .copy {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    cursor: pointer;
    transition: background-color 0.12s, color 0.12s, opacity 0.12s;
  }
  .badge {
    gap: 3px;
    height: 20px;
    padding: 0 7px 0 5px;
    border-radius: 999px;
    background: var(--_accent-soft);
    color: var(--_accent);
    font-size: 11px;
    font-weight: var(--_bold);
    font-variant-numeric: tabular-nums;
  }
  .badge .icon {
    width: 12px;
    height: 12px;
  }
  .badge:hover:not(:disabled) {
    background: var(--_accent);
    color: var(--_accent-fg);
  }
  .badge[aria-expanded='true'] {
    background: var(--_accent);
    color: var(--_accent-fg);
  }
  .badge:disabled {
    cursor: default;
  }
  .small .badge {
    height: 18px;
    padding: 0 5px;
  }
  .small .badge .icon {
    display: none;
  }
  /* Copy link: on the corner of the slide, shown when the card is pointed at or focused. Hidden, it
     takes no taps, so a tap on the corner opens the slide. A screen that can only be touched never
     points at a card: there the lightbox offers the link. */
  .tile {
    position: relative;
  }
  .copy {
    position: absolute;
    top: 6px;
    right: 6px;
    width: 26px;
    height: 26px;
    padding: 0;
    border-radius: var(--_radius-small);
    background: rgb(22 26 31 / 0.72);
    color: #fff;
    opacity: 0;
    pointer-events: none;
    backdrop-filter: blur(4px);
  }
  .copy .icon {
    width: 14px;
    height: 14px;
  }
  .copy:hover {
    background: var(--_accent);
    color: var(--_accent-fg);
  }
  .copy:focus-visible {
    opacity: 1;
    pointer-events: auto;
  }
  @media (any-hover: hover) {
    .tile:hover .copy {
      opacity: 1;
      pointer-events: auto;
    }
  }
  .small .copy {
    top: 3px;
    right: 3px;
    width: 20px;
    height: 20px;
  }
`;

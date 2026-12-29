import { css } from 'lit';

/** Frame tags. */
export const tags = css`
  /* ---------------------------------------------------------------- tags */
  /* The panel of tag chips behind the tag button: a group per axis, chips wrap. */
  .tags-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: min(460px, 100%);
    max-height: min(60vh, 520px);
    overflow-y: auto;
    font-size: var(--_text-small);
  }
  /* "Add tags" below the chips; quieter, below a line, where there are tags. */
  .tags-add .ways {
    margin: 6px 0 0;
  }
  .tags-add.calm {
    padding-top: 8px;
    border-top: 1px solid var(--_border);
  }
  .facet-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 4px;
  }
  .facet-axis {
    flex-basis: 100%;
    margin: 0 2px;
    color: var(--_muted);
    font-size: 11px;
    font-weight: var(--_bold);
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .facet {
    flex: none;
    display: inline-flex;
    align-items: center;
    height: var(--_small);
    border-radius: 999px;
    background: color-mix(in srgb, var(--_tag) 10%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--_tag) 35%, transparent);
  }
  .facet-main {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 100%;
    padding: 0 9px 0 8px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--_fg);
    font: inherit;
    cursor: pointer;
  }
  .facet-main:hover {
    background: color-mix(in srgb, var(--_tag) 14%, transparent);
  }
  .facet-dot {
    flex: none;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--_tag);
  }
  /* Room for the largest count the chip can show: the chip keeps its size as counts change. */
  .facet-count {
    min-width: calc(var(--_digits, 1) * 1ch);
    text-align: right;
    color: var(--_muted);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }
  /* No slide under the current query: dimmed, in its place. */
  .facet.none {
    opacity: 0.5;
  }
  /* In the query: pressed, the tag's colour around it; left out: crossed out too. */
  .facet.required, .facet.excluded {
    background: color-mix(in srgb, var(--_tag) 22%, transparent);
    box-shadow: inset 0 0 0 2px var(--_tag);
    opacity: 1;
  }
  .facet.excluded .facet-label {
    text-decoration: line-through;
    text-decoration-thickness: 2px;
  }

  /* The pin of a chip: on pointing and focus, always when pinned, and always on touch. */
  /* Hidden, the pin keeps its place: pointing at a chip changes no size. */
  .facet-pin {
    display: inline-flex;
    visibility: hidden;
    align-items: center;
    justify-content: center;
    width: var(--_small);
    height: var(--_small);
    margin: 0 0 0 -6px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--_muted);
    cursor: pointer;
  }
  .facet-pin .icon {
    width: 13px;
    height: 13px;
  }
  .facet:hover .facet-pin, .facet:focus-within .facet-pin, .facet.pinned .facet-pin, .narrow .facet-pin {
    visibility: visible;
  }
  @media (hover: none) {
    .facet-pin {
      visibility: visible;
    }
  }
  .facet-pin:hover {
    background: color-mix(in srgb, var(--_tag) 18%, transparent);
    color: var(--_fg);
  }
  .facet.pinned .facet-pin {
    background: var(--_tag);
    color: var(--_bar-bg);
  }
  /* Slides with a pinned tag: an edge along the bottom of the card, a segment per pinned tag.
     Marks have the left edge, changes the top, the selection a ring. */
  .pin-edge {
    position: absolute;
    z-index: 1;
    left: 0;
    right: 0;
    bottom: 0;
    height: 4px;
    display: flex;
    overflow: hidden;
    border-radius: 0 0 var(--_card-radius) var(--_card-radius);
    pointer-events: none;
  }
  .small .pin-edge {
    height: 3px;
  }
  .pin-edge i {
    flex: 1;
    background: var(--_tag);
  }

  /* The tags under the search box while a word with # is typed. */
  .tag-list {
    position: absolute;
    z-index: 6;
    top: calc(var(--_tool) + 4px);
    left: 0;
    min-width: 100%;
    width: max-content;
    max-width: min(360px, 90vw);
    max-height: 320px;
    overflow-y: auto;
    box-sizing: border-box;
    margin: 0;
    padding: 4px;
    list-style: none;
    border-radius: var(--_radius);
    background: var(--_card);
    box-shadow: 0 0 0 1px var(--_card-border), var(--_shadow-panel);
    font-size: 13px;
  }
  .tag-option {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: var(--_radius-small);
    cursor: pointer;
  }
  .tag-option:hover {
    background: var(--_hover);
  }
  .tag-option.active {
    background: color-mix(in srgb, var(--_tag) 16%, transparent);
    box-shadow: inset 3px 0 0 var(--_tag);
  }
  .tag-option-label {
    flex: 1;
  }
  .tag-option-key {
    color: var(--_muted);
    font-size: 11px;
  }
`;

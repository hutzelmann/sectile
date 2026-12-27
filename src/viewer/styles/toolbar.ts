import { css } from 'lit';

/** The toolbar and the search box with its options. */
export const toolbar = css`
  /* ---------------------------------------------------------------- toolbar */
  .bar {
    position: relative;
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: 52px;
    box-sizing: border-box;
    padding: 8px 12px;
    background: var(--_bar-bg);
    box-shadow: 0 1px 0 var(--_border), 0 2px 8px rgb(0 0 0 / 0.06);
    flex: none;
  }
  .narrow .bar {
    flex-wrap: wrap;
    padding: 6px 8px;
    row-gap: 2px;
  }
  .bar[data-tight] {
    flex-wrap: wrap;
    row-gap: 2px;
  }
  .bar[data-tight] .crumbs, .bar[data-tight] .where {
    order: 10;
    flex-basis: 100%;
    min-height: 26px;
  }
  .bar[data-tight] .search {
    flex: 1 1 150px;
    min-width: 150px;
  }
  .bar[data-tight] .zoom {
    flex: none;
  }
  .bar[data-tight] .zoom input, .bar[data-tight] .divider {
    display: none;
  }
  .tool {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    flex: none;
    border: 0;
    border-radius: var(--_radius-small);
    background: transparent;
    color: var(--_muted);
    cursor: pointer;
    text-decoration: none;
    transition: background-color 0.12s, color 0.12s;
  }
  /* A word beside an icon that says the same: shown where the bar has room for it on one row. */
  .narrow .tool.brief span, .bar[data-brief] .tool.brief span {
    display: none;
  }
  .narrow .tool.worded.brief, .bar[data-brief] .tool.worded.brief {
    width: 34px;
    padding: 0;
  }
  .tool:hover:not(:disabled) {
    background: var(--_hover);
    color: var(--_fg);
  }
  .tool:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .tool[aria-pressed='true'], .tool[aria-expanded='true'] {
    background: var(--_accent-soft);
    color: var(--_accent);
  }
  /* Links and buttons of the host page at the start of the toolbar look like its tools. */
  slot[name='toolbar-start']::slotted(a), slot[name='toolbar-start']::slotted(button) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    flex: none;
    box-sizing: border-box;
    padding: 0;
    border: 0;
    border-radius: var(--_radius-small);
    background: transparent;
    color: var(--_muted);
    font: inherit;
    cursor: pointer;
    text-decoration: none;
    transition: background-color 0.12s, color 0.12s;
  }
  slot[name='toolbar-start']::slotted(a:hover), slot[name='toolbar-start']::slotted(button:hover) {
    background: var(--_hover);
    color: var(--_fg);
  }
  slot[name='toolbar-start']::slotted(a:focus-visible), slot[name='toolbar-start']::slotted(button:focus-visible) {
    outline: 2px solid var(--_accent);
    outline-offset: 2px;
  }
  /* A toolbar button that carries a number, such as the selection. */
  .tool.counted {
    width: auto;
    gap: 5px;
    padding: 0 9px 0 8px;
    background: var(--_accent-soft);
    color: var(--_accent);
    font-size: 12px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }
  .tool.counted[aria-expanded='false'] {
    background: transparent;
    box-shadow: inset 0 0 0 1px var(--_accent);
  }
  .divider {
    flex: none;
    width: 1px;
    height: 20px;
    margin: 0 6px;
    background: var(--_border);
  }
  .narrow .divider {
    display: none;
  }
  /* The section in view with the button of the selection at its end, which takes its room from that section alone. */
  .where {
    flex: 1 1 120px;
    min-width: 0;
    display: flex;
    align-items: center;
  }
  .crumbs {
    flex: 1 1 120px;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 2px;
    margin: 0 8px 0 4px;
    overflow: hidden;
    white-space: nowrap;
  }
  /* It stands after the tools and takes the room they leave on their last row, never a row of its own: the heading is on the page. Every part of the path gives way and ends in dots; where not even a short word fits, it says nothing. */
  .narrow .crumbs {
    flex: 1 1 0;
    width: 0;
    min-height: 26px;
    margin: 0 2px;
    container-type: inline-size;
  }
  @container (max-width: 6em) {
    .narrow .crumb, .narrow .sep, .narrow .doc-title {
      display: none;
    }
  }
  .narrow .crumb, .narrow .crumb:last-of-type {
    flex: 0 1 auto;
    min-width: 1.5em;
    padding: 4px 3px;
  }
  .narrow .crumb:last-of-type {
    flex-shrink: 0.5;
  }
  .narrow .sep {
    flex: none;
  }
  .narrow .crumbs:has(.doc-title:empty) {
    display: none;
  }
  /* In a window as narrow as a small phone the buttons with words say it by the word alone, so that the tools keep to their rows. */
  @media (max-width: 380px) {
    .narrow .tool.worded:not(.brief) svg {
      display: none;
    }
  }
  .crumb {
    border: 0;
    background: transparent;
    padding: 4px 6px;
    border-radius: 6px;
    color: var(--_muted);
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 2em;
    flex: 0 1 auto;
  }
  .crumb:last-of-type {
    color: var(--_fg);
    font-weight: 600;
    flex-shrink: 0.3;
  }
  .crumb:hover {
    background: var(--_hover);
    color: var(--_fg);
  }
  .sep {
    color: var(--_muted);
    opacity: 0.6;
  }
  .doc-title {
    padding: 4px 6px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pending {
    flex: none;
    margin-left: 8px;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--_hover);
    color: var(--_muted);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  /* ---------------------------------------------------------------- search */
  /* The field keeps room for the typed words beside count, cross and options buttons; where
     the bar is short of room, the zoom slider gives way first (see .zoom). */
  .search {
    position: relative;
    flex: 0 1 300px;
    min-width: 250px;
  }
  /* It gives way to the tools beside it, down to the width its placeholder needs. */
  .narrow .search {
    flex: 1 1 160px;
    min-width: 160px;
  }
  .search > input {
    width: 100%;
    height: 34px;
    box-sizing: border-box;
    padding: 0 34px 0 34px;
    border: 0;
    border-radius: var(--_radius-small);
    background: var(--_hover);
    box-shadow: inset 0 0 0 1px transparent;
    transition: box-shadow 0.12s, background-color 0.12s;
  }
  .search > input::placeholder {
    color: var(--_muted);
  }
  .search > input:hover {
    box-shadow: inset 0 0 0 1px var(--_border);
  }
  .search > input:focus {
    outline: none;
    background: var(--_card);
    box-shadow: inset 0 0 0 2px var(--_accent);
  }
  .search > input::-webkit-search-cancel-button {
    display: none;
  }
  .search.has-status > input {
    padding-right: 124px;
  }
  .narrow .search.has-status > input {
    padding-right: 88px;
  }
  /* A filled field has a cross to empty it, left of the options button. */
  .search.filled > input {
    padding-right: 60px;
  }
  .search.filled.has-status > input {
    padding-right: 150px;
  }
  .narrow .search.filled.has-status > input {
    padding-right: 114px;
  }
  .search.filled .search-status {
    right: 62px;
  }
  .search-clear {
    position: absolute;
    right: 32px;
    top: 4px;
    width: 26px;
    height: 26px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--_muted);
    cursor: pointer;
  }
  .search-clear .icon {
    width: 14px;
    height: 14px;
  }
  .search-clear:hover {
    background: var(--_hover);
    color: var(--_fg);
  }
  .search-icon {
    position: absolute;
    left: 9px;
    top: 9px;
    display: inline-flex;
    color: var(--_muted);
    pointer-events: none;
  }
  .search-icon .icon {
    width: 16px;
    height: 16px;
  }
  .search-status {
    position: absolute;
    right: 36px;
    top: 0;
    line-height: 34px;
    font-size: 11px;
    color: var(--_muted);
    pointer-events: none;
    font-variant-numeric: tabular-nums;
  }
  .search-status:empty {
    display: none;
  }
  .search-options {
    position: absolute;
    right: 4px;
    top: 4px;
    width: 26px;
    height: 26px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--_muted);
    cursor: pointer;
  }
  .search-options .icon {
    width: 16px;
    height: 16px;
  }
  .search-options:hover, .search-options[aria-expanded='true'] {
    background: var(--_accent-soft);
    color: var(--_accent);
  }
  .search-panel {
    width: min(440px, 100%);
  }
  .switch {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--_border);
    cursor: pointer;
  }
  .switch input {
    flex: none;
    width: 16px;
    height: 16px;
    margin: 1px 0 0;
    accent-color: var(--_accent);
  }
  .syntax {
    margin-top: 12px;
    border-collapse: collapse;
    width: 100%;
    font-size: 12px;
  }
  .syntax caption {
    text-align: left;
    padding-bottom: 6px;
    color: var(--_muted);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .syntax th {
    text-align: left;
    font-weight: 400;
    white-space: nowrap;
    padding: 4px 14px 4px 0;
    vertical-align: top;
  }
  .syntax td {
    color: var(--_muted);
    padding: 4px 0;
  }
  /* For a finger the tools are larger to hit; a mouse keeps the compact bar. */
  @media (pointer: coarse) {
    .tool, .narrow .tool.worded.brief, .bar[data-brief] .tool.worded.brief,
    slot[name='toolbar-start']::slotted(a), slot[name='toolbar-start']::slotted(button) {
      width: 40px;
      height: 40px;
    }
    .tool.worded {
      width: auto;
    }
    .search > input {
      height: 40px;
    }
    .search-options, .search-clear {
      top: 4px;
      width: 32px;
      height: 32px;
    }
    .search-clear {
      right: 38px;
    }
    .search-icon {
      top: 12px;
    }
    .search-status {
      line-height: 40px;
    }
  }
`;

import { css } from 'lit';

/** The body of the grid: contents, scroller, map and messages. */
export const contents = css`
  /* ---------------------------------------------------------------- body */
  .body {
    position: relative;
    display: flex;
    flex: 1;
    min-height: 0;
  }
  .toc {
    flex: none;
    width: 296px;
    overflow-y: auto;
    background: var(--_bar-bg);
    box-shadow: 1px 0 0 var(--_border);
    z-index: 2;
  }
  .narrow .toc {
    position: absolute;
    z-index: 3;
    top: 0;
    bottom: 0;
    left: 0;
    width: min(310px, 86%);
    box-shadow: var(--_shadow-panel);
  }
  .toc ul {
    list-style: none;
    margin: 0;
    padding: 8px 0;
  }
  /* Below the entries, and in view while they are scrolled: what can be done with the sections. */
  .toc-foot {
    position: sticky;
    bottom: 0;
    padding: 6px 8px;
    background: var(--_bar-bg);
    box-shadow: 0 -1px 0 var(--_border);
  }
  /* Several feet, the viewer's and those of extensions, stand as one. */
  .toc-feet {
    position: sticky;
    bottom: 0;
  }
  .toc-feet .toc-foot {
    position: static;
  }
  .toc-foot:empty {
    display: none;
  }
  .toc-foot button {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    min-height: var(--_tool);
    padding: 0 8px;
    border: 0;
    border-radius: var(--_radius-small);
    background: transparent;
    color: var(--_muted);
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
  }
  .toc-foot button:hover { background: var(--_hover); color: var(--_fg); }
  .toc-entry {
    display: block;
    width: 100%;
    min-height: var(--_small);
    box-sizing: border-box;
    text-align: left;
    border: 0;
    /* The chapter's colour runs down the left edge of all its entries. */
    border-left: 4px solid transparent;
    background: transparent;
    padding: 5px 12px 5px 12px;
    color: var(--_muted);
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    transition: background-color 0.1s;
  }
  /*
   * A heading's entry: its title, cut short, and at its end the number of its slides or, for
   * readers, the page it starts on.
   */
  .toc-entry[data-count], .toc-entry[data-page] {
    display: flex;
    align-items: baseline;
    gap: 10px;
  }
  .toc-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .toc-entry[data-count]::after, .toc-entry[data-page]::after {
    content: attr(data-count);
    flex: none;
    color: var(--_muted);
    font-size: var(--_text-small);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }
  .toc-entry[data-page]::after {
    content: attr(data-page);
  }
  .toc-entry[data-count='0']::after {
    display: none;
  }
  .toc-entry.rank-1 {
    margin-top: 6px;
    padding-top: 7px;
    padding-bottom: 7px;
    color: var(--_fg);
    font-weight: var(--_bold);
  }
  li:first-child .toc-entry.rank-1 {
    margin-top: 0;
  }
  .toc-entry.rank-2 {
    color: var(--_fg);
  }
  /* A part: a label above its chapters, in the capitals of its divider, without a colour. */
  .toc-entry.rank-0 {
    margin-top: 10px;
    padding-bottom: 2px;
    font-size: 11px;
    font-weight: var(--_bold);
    letter-spacing: 0.09em;
    text-transform: uppercase;
  }
  .toc-entry.rank-0[data-count]::after, .toc-entry.rank-0[data-page]::after {
    letter-spacing: 0;
  }
  li:first-child .toc-entry.rank-0 {
    margin-top: 0;
  }
  /* The first chapter of a part stands close below its label. */
  li:has(> .toc-entry.rank-0) + li > .toc-entry.rank-1 {
    margin-top: 0;
  }
  .toc-entry.rank-3, .toc-entry.rank-4 {
    font-size: var(--_text-small);
  }
  /* A part of a page (an exercise on a sheet): no heading in the grid, but an entry here. */
  .toc-entry.part {
    display: flex;
    gap: 8px;
    font-size: var(--_text-small);
  }
  .part-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .part-page {
    flex: none;
    opacity: 0.7;
    font-variant-numeric: tabular-nums;
  }
  .toc-entry:hover {
    background: var(--_hover);
  }
  .toc-entry[aria-current] {
    background: var(--_accent-soft);
    color: var(--_accent);
    font-weight: var(--_bold);
  }
  .toc-entry.dim {
    opacity: 0.4;
  }
  .scroller {
    position: relative;
    flex: 1;
    min-width: 0;
    overflow-y: auto;
    overflow-x: hidden;
    /* The row keeps its width whether or not the grid scrolls: tiles that fill the row
       would otherwise refit, lose the scroll bar and refit back. */
    scrollbar-gutter: stable;
    overscroll-behavior: contain;
    outline: none;
  }
  .sheet {
    position: relative;
  }
  .band {
    position: absolute;
    left: 0;
    right: 0;
    box-sizing: border-box;
    /* A spine in the chapter's strong colour ties the stretch to its entries in the contents. */
    border-left: 4px solid transparent;
  }
  .map {
    flex: none;
    width: 76px;
  }
  .narrow .map {
    width: 44px;
  }
  .message {
    padding: 48px 16px;
    text-align: center;
    color: var(--_muted);
  }
  .message.error {
    color: var(--_fg);
  }
`;

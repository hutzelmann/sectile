import { css } from 'lit';

/*
 * Layout notes. Spacing follows steps of 4 px. Three text sizes carry the interface
 * (13 px body, 12 px secondary, 11 px for counts and labels); headings in the grid step up
 * from there. Heights of rows in the grid are fixed in viewer.ts, because the grid is laid
 * out by arithmetic; the styles here must stay within them.
 */
export const viewerStyles = css`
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
  .narrow .crumbs {
    order: 10;
    flex-basis: 100%;
    min-height: 26px;
    margin: 0 2px;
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
  .narrow .search {
    flex: 1 1 120px;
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
  /* ---------------------------------------------------------------- about this PDF */
  .info-panel {
    width: min(500px, 100%);
  }
  /* It takes focus on opening only to hand it on to its rows. */
  .info-panel:focus {
    outline: none;
  }
  .info-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--_border);
  }
  .info-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  .info-size {
    flex: none;
    color: var(--_muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .info-line {
    margin: 10px 0 0;
    font-variant-numeric: tabular-nums;
  }
  .info-table {
    width: 100%;
    margin-top: 4px;
    border-collapse: collapse;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .info-table th, .info-table td {
    padding: 5px 0 5px 14px;
    font-weight: 400;
    text-align: end;
    white-space: nowrap;
  }
  /* The first column takes the room the numbers leave, and cuts long titles short. */
  .info-table th:first-child {
    width: 100%;
    max-width: 0;
    padding-left: 8px;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: start;
    border-left: 4px solid transparent;
  }
  .info-table thead th {
    padding-top: 8px;
    color: var(--_muted);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .info-table tbody th, .info-table tbody td {
    border-top: 1px solid var(--_border);
  }
  .info-table tfoot th, .info-table tfoot td {
    border-top: 2px solid var(--_border);
    font-weight: 650;
  }
  /* A phone: the numbers move closer, so the titles keep a few words. */
  .narrow .info-table th, .narrow .info-table td {
    padding-left: 8px;
  }
  .narrow .info-table thead th {
    font-size: 10px;
    letter-spacing: 0.02em;
  }
  .narrow .info-table th:first-child {
    padding-left: 6px;
  }
  .info-table .outside th {
    color: var(--_muted);
  }
  /* The row of a part, above those of its chapters: its name as on its divider, sums in muted figures. */
  .info-table .part th, .info-table .part td {
    padding-top: 9px;
    color: var(--_muted);
  }
  .info-table .part .info-go {
    text-transform: inherit;
  }
  .info-table .part th {
    font-size: 11px;
    font-weight: 650;
    letter-spacing: 0.09em;
    text-transform: uppercase;
  }
  .info-table .none {
    opacity: 0.35;
  }
  .info-go {
    display: block;
    max-width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }
  .info-go:hover {
    color: var(--_accent);
  }
  code {
    font-family: var(--_mono);
    font-size: 11.5px;
    padding: 2px 5px;
    border-radius: 4px;
    background: var(--_hover);
  }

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
  .toc-entry {
    display: block;
    width: 100%;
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
    font-size: 12px;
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
    font-weight: 650;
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
    font-weight: 650;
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
    font-size: 12px;
  }
  /* A part of a page (an exercise on a sheet): no heading in the grid, but an entry here. */
  .toc-entry.part {
    display: flex;
    gap: 8px;
    font-size: 12px;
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
    font-weight: 600;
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

  /* ---------------------------------------------------------------- rows */
  .row {
    position: absolute;
    margin: 0;
  }
  .row.tiles {
    display: flex;
  }
  .row.break::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 5px;
    border-top: 1px dashed var(--_border);
  }
  .heading {
    display: flex;
    align-items: flex-end;
    box-sizing: border-box;
    padding-bottom: 10px;
    font-weight: 600;
  }
  .heading.rank-1 {
    padding-bottom: 14px;
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.015em;
  }
  /*
   * The divider of a part: its name in small capitals, muted, and a thin rule to the right
   * edge. It stands on the plain background between the bands of two chapters, near the
   * chapter it opens: the row leaves its space above the name.
   */
  .heading.rank-0 {
    align-items: center;
    padding-top: 18px;
    padding-bottom: 0;
    color: var(--_muted);
    font-size: 12px;
    font-weight: 650;
    letter-spacing: 0.09em;
    text-transform: uppercase;
  }
  .heading.rank-0::after {
    content: '';
    flex: 1;
    min-width: 12px;
    margin-left: 8px;
    border-top: 1px solid var(--_border);
  }
  .heading.rank-0 .heading-button {
    /* A button does not take the capitals of its heading by itself. */
    text-transform: inherit;
    flex: none;
    max-width: calc(100% - 20px);
  }
  .rank-0 .chevron .icon {
    width: 14px;
    height: 14px;
  }
  .heading.rank-2 {
    font-size: 17px;
    font-weight: 650;
    letter-spacing: -0.005em;
  }
  .heading.rank-3 {
    padding-bottom: 8px;
    font-size: 14px;
  }
  .heading.rank-4, .heading.rank-5, .heading.rank-6 {
    padding-bottom: 8px;
    font-size: 13px;
    color: var(--_muted);
  }
  .heading-button {
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    border: 0;
    background: transparent;
    margin-left: -6px;
    padding: 3px 8px 3px 2px;
    border-radius: var(--_radius-small);
    font-weight: inherit;
    font-size: inherit;
    letter-spacing: inherit;
    cursor: pointer;
    text-align: left;
    transition: background-color 0.12s;
  }
  .heading-button:hover {
    background: var(--_hover);
  }
  .heading-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* Number of slides in the section. Generated, so it is no part of the heading's text. */
  .heading-button::after {
    content: attr(data-count);
    flex: none;
    margin-left: 4px;
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--_hover);
    color: var(--_muted);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0;
    font-variant-numeric: tabular-nums;
  }
  .heading-button[data-count='0']::after {
    display: none;
  }
  /*
   * The tray of a group: a lighter surface behind its name and its slides. It uses the space
   * between tiles and never moves one. Corners and open ends are set per part.
   */
  .tray {
    position: absolute;
    top: 0;
    box-sizing: border-box;
    background: var(--_tray);
    pointer-events: none;
  }
  /* Joined across the space between rows to the part of the same group above. */
  .tray.joined::before {
    content: '';
    position: absolute;
    left: var(--_join-left);
    right: 0;
    bottom: 100%;
    height: var(--_join-height);
    background: var(--_tray);
  }
  /* The group that was jumped to: one line around its whole tray, in the colour of a marked slide. */
  .ring {
    position: absolute;
    left: 0;
    width: 100%;
    overflow: visible;
    pointer-events: none;
  }
  .ring path {
    fill: none;
    stroke: var(--_mark);
    stroke-width: 2px;
  }
  /* The name of a group: in the lane above its first tiles, not in a row of its own. */
  .group-name {
    position: absolute;
    top: 0;
    z-index: 1;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    margin: 0;
    padding: 0 3px;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
  }
  .group-name.small {
    font-size: 12px;
  }
  .group-name.rank-4, .group-name.rank-5, .group-name.rank-6 {
    color: var(--_muted);
  }
  .group-name .heading-button {
    gap: 3px;
    min-width: 0;
    margin-left: -3px;
    padding: 1px 6px 1px 0;
  }
  .group-name .heading-button::after {
    margin-left: 2px;
    padding: 0 6px;
    font-size: 10.5px;
  }
  .group-name.no-count .heading-button::after {
    display: none;
  }
  /* After a line break: the name again, set back. */
  .group-name.again {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--_muted);
    font-weight: 400;
  }
  .chevron {
    display: inline-flex;
    color: var(--_muted);
    transition: transform 0.14s ease;
  }
  .chevron.open {
    transform: rotate(90deg);
  }
  .rank-1 .chevron .icon {
    width: 20px;
    height: 20px;
  }
  .rank-3 .chevron .icon, .rank-4 .chevron .icon, .rank-5 .chevron .icon, .rank-6 .chevron .icon {
    width: 14px;
    height: 14px;
  }
  .group-name .chevron .icon {
    width: 12px;
    height: 12px;
  }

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
    font-weight: 650;
  }
  .tile {
    user-select: none;
    -webkit-user-select: none;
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
    font-size: 12.5px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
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
    font-weight: 650;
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
    border-radius: 6px;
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
  .ghost {
    /* Positioned, as tiles are: in a row with groups it stands on a tray, not under it. */
    position: relative;
    flex: none;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px;
    border: 1.5px dashed color-mix(in srgb, var(--_muted) 55%, transparent);
    border-radius: var(--_card-radius);
    color: var(--_muted);
    font-size: 12px;
    text-align: center;
    overflow: hidden;
  }
  /*
   * A folded group: one place in the row. A pile with one slide of the group on top, in full
   * colour like any tile, the edges of further sheets behind it, its pages and their number below.
   */
  .stub {
    position: relative;
    flex: none;
    min-width: 0;
    display: flex;
    flex-direction: column;
    border-radius: var(--_card-radius);
    background: var(--_card);
    /* The sheets behind are shadows, set per pile; they take no room. */
    box-shadow: var(--_card-ring), var(--_pile, 0 0 transparent), var(--_shadow);
    cursor: pointer;
    transition: box-shadow 0.16s ease;
  }
  /* Pointed at: as a card, a deeper shadow behind its sheets, no lift. */
  .stub:hover {
    box-shadow: var(--_card-ring), var(--_pile, 0 0 transparent), var(--_shadow-raised);
  }
  .stub-picture {
    position: relative;
    flex: none;
    background: #fff;
    overflow: hidden;
  }
  .stub .label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .stub-count {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 20px;
    padding: 0 7px 0 5px;
    border-radius: 999px;
    background: var(--_hover);
    color: var(--_muted);
    font-size: 11px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }
  .stub-count .icon {
    width: 12px;
    height: 12px;
  }
  .stub.small .stub-count {
    height: 18px;
    padding: 0 5px;
  }
  .stub.small .stub-count .icon {
    display: none;
  }
  /* The pile of a heading's own slides: no name above it, so it is a button itself. */
  button.stub {
    margin: 0;
    padding: 0;
    border: 0;
    color: inherit;
    font: inherit;
    text-align: inherit;
  }
  /*
   * Its folder: a surface in the hue of its chapter, as far beyond the pile as a tray reaches,
   * with a tab without text at its top left. The tab overlaps the top edge by a pixel, so it
   * joins the folder without a line.
   */
  .folder {
    --_folder: color-mix(in oklab, var(--_strong) 22%, var(--_card));
    --_folder-edge: color-mix(in oklab, var(--_strong) 45%, var(--_card));
    position: absolute;
    box-sizing: border-box;
    border-radius: 0 6px 6px 6px;
    background: var(--_folder);
    box-shadow: inset 0 0 0 1px var(--_folder-edge);
    pointer-events: none;
  }
  .folder::before {
    content: '';
    position: absolute;
    left: 0;
    bottom: calc(100% - 1px);
    width: 40%;
    height: calc(var(--_tab) + 1px);
    box-sizing: border-box;
    border-radius: 5px 5px 0 0;
    background: var(--_folder);
    box-shadow: inset 1px 1px 0 var(--_folder-edge), inset -1px 0 0 var(--_folder-edge);
  }
  /*
   * The folder of a section that lies in one: the same surface, as long as the section's piles
   * in a row, with corners set per part. Its tab is an element of its own that holds the name;
   * between two rows of one folder a join fills the space, with an edge on its sides only, and
   * covers the edges of the two parts it joins.
   */
  .folder.section::before {
    content: none;
  }
  .folder.section.joined::before {
    content: '';
    left: var(--_join-left);
    right: 0;
    bottom: calc(100% - 1px);
    width: auto;
    height: calc(var(--_join-height) + 2px);
    border-radius: 0;
    box-shadow: inset 1px 0 0 var(--_folder-edge), inset -1px 0 0 var(--_folder-edge);
  }
  /* The tab with the section's name: as wide as the name needs, joined to the folder below. */
  .folder-tab {
    --_folder: color-mix(in oklab, var(--_strong) 22%, var(--_card));
    --_folder-edge: color-mix(in oklab, var(--_strong) 45%, var(--_card));
    position: absolute;
    top: 0;
    z-index: 1;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    /* As wide as the name needs; the inline max-width keeps it on its folder. */
    width: max-content;
    margin: 0;
    padding: 0 4px 1px 3px;
    border-radius: 5px 5px 0 0;
    background: var(--_folder);
    box-shadow: inset 1px 1px 0 var(--_folder-edge), inset -1px 0 0 var(--_folder-edge);
    font-size: 13px;
    font-weight: 650;
    white-space: nowrap;
    overflow: hidden;
  }
  .folder-tab.small {
    font-size: 12px;
  }
  /* No negative margin here: it would take as much off the width the tab takes for its name. */
  .folder-tab .heading-button {
    gap: 3px;
    min-width: 0;
    margin-left: 0;
    padding: 0 3px 0 0;
  }
  .folder-tab .heading-button::after {
    margin-left: 2px;
    padding: 0 6px;
    font-size: 10.5px;
  }
  .folder-tab.no-count .heading-button::after {
    display: none;
  }
  .folder-tab .chevron .icon {
    width: 12px;
    height: 12px;
  }
  .folder-tab.again {
    display: block;
    color: var(--_muted);
    font-weight: 400;
    text-overflow: ellipsis;
  }
  /* A group's pile in a section's folder: its number where a slide shows its label, its name where a title. */
  .stub.in-folder .label {
    flex: none;
  }

  /* ---------------------------------------------------------------- tags */
  /* The panel of tag chips behind the tag button: a group per axis, chips wrap. */
  .tags-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: min(460px, 100%);
    max-height: min(60vh, 520px);
    overflow-y: auto;
    font-size: 12.5px;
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
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .facet {
    flex: none;
    display: inline-flex;
    align-items: center;
    height: 26px;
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
    width: 22px;
    height: 22px;
    margin: 0 2px 0 -4px;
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
    top: 38px;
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
    border-radius: 8px;
    background: var(--_card);
    box-shadow: 0 0 0 1px var(--_card-border), var(--_shadow-panel);
    font-size: 13px;
  }
  .tag-option {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 5px;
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
    font-size: 11.5px;
  }

  /* ---------------------------------------------------------------- changes */
  .changes {
    position: relative;
    z-index: 3;
    flex: none;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 8px;
    min-height: 38px;
    box-sizing: border-box;
    padding: 4px 12px 4px 16px;
    background: var(--_bar-bg);
    box-shadow: 0 1px 0 var(--_border);
    font-size: 12.5px;
  }
  .changes[hidden] {
    display: none;
  }
  .changes-summary {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px 12px;
    margin-right: 6px;
  }
  .changes-note {
    color: var(--_muted);
  }
  .tally {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .tally .dot {
    width: 9px;
    height: 9px;
    border-radius: 2px;
    background: var(--_change);
  }
  .tally.changed, .chip.changed, .tile[data-change='changed'] { --_change: var(--_change-changed); }
  .tally.added, .chip.added, .tile[data-change='added'] { --_change: var(--_change-added); }
  .tally.moved, .chip.moved, .tile[data-change='moved'] { --_change: var(--_change-moved); }
  .tally.removed { --_change: var(--_change-removed); }
  button.tally {
    height: 26px;
    padding: 0 8px;
    margin: 0 -8px;
    border: 0;
    border-radius: var(--_radius-small);
    background: transparent;
    cursor: pointer;
  }
  button.tally:hover, button.tally[aria-expanded='true'] {
    background: var(--_hover);
  }
  .changes .tool {
    width: 28px;
    height: 28px;
  }
  .changes-toggle, ::slotted(button), ::slotted(select) {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: var(--_hover);
    color: var(--_fg);
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .changes-toggle .icon {
    width: 14px;
    height: 14px;
  }
  .changes-toggle[aria-pressed='true'] {
    background: var(--_fg);
    color: var(--_bar-bg);
  }
  ::slotted(span) {
    color: var(--_muted);
    font-size: 12px;
    white-space: nowrap;
  }
  .removed-panel {
    position: absolute;
    top: calc(100% + 6px);
    left: 12px;
    z-index: 6;
    width: min(460px, calc(100vw - 24px));
    max-height: min(50vh, 420px);
    overflow-y: auto;
    box-sizing: border-box;
    padding: 6px;
    border-radius: var(--_radius);
    background: var(--_card);
    box-shadow: 0 0 0 1px var(--_card-border), var(--_shadow-panel);
  }
  .removed-panel ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .removed-panel li {
    display: flex;
    align-items: baseline;
    gap: 10px;
    padding: 5px 8px;
    border-left: 3px solid var(--_change-removed);
  }
  .removed-panel li + li {
    margin-top: 2px;
  }
  .removed-title {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .removed-after {
    flex: none;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--_muted);
    font-size: 12px;
  }
  button.removed-after {
    color: var(--_accent);
    cursor: pointer;
  }
  button.removed-after:hover {
    text-decoration: underline;
  }
  /* On a card: a strip along the top edge and a word in the caption. Rings mean other things. */
  .tile[data-change]::before {
    content: '';
    position: absolute;
    z-index: 1;
    top: 0;
    left: 0;
    right: 0;
    height: 4px;
    background: var(--_change);
    pointer-events: none;
  }
  .tile.small[data-change]::before {
    height: 3px;
  }
  .chip {
    flex: none;
    padding: 1px 6px 2px;
    border-radius: 999px;
    background: var(--_change);
    color: var(--_change-fg);
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  /* A small card has no room for the word: a dot in the same colour. */
  .small .chip {
    width: 8px;
    height: 8px;
    padding: 0;
    font-size: 0;
  }

  /* ---------------------------------------------------------------- marks */
  .tone-neutral { --_tone: var(--_tone-neutral); }
  .tone-info { --_tone: var(--_tone-info); }
  .tone-success { --_tone: var(--_tone-success); }
  .tone-warning { --_tone: var(--_tone-warning); }
  .tone-error { --_tone: var(--_tone-error); }
  /* On a card or pile: a strip down the left edge of the picture, a segment per kind. The
     change flags have the top edge. */
  .mark-strip {
    position: absolute;
    z-index: 1;
    top: 0;
    left: 0;
    width: 4px;
    display: flex;
    flex-direction: column;
    pointer-events: none;
  }
  .mark-strip i {
    flex: 1;
    background: var(--_tone);
  }
  .small .mark-strip {
    width: 3px;
  }
  /* A hatched kind: stripes over the picture, the slide is about to change. Strip, change flag
     and copy button stay on top; clicks go through to the picture. */
  .mark-hatch {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 8px;
    background: repeating-linear-gradient(135deg,
      color-mix(in srgb, var(--_tone) 20%, transparent) 0 9px,
      color-mix(in srgb, var(--_card) 55%, transparent) 9px 18px);
    pointer-events: none;
  }
  .mark-hatch-name {
    min-width: 0;
    max-width: 100%;
    padding: 2px 9px 3px;
    border-radius: 999px;
    background: var(--_tone);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    line-height: 14px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
  }
  /* The tag in the caption: outlined, where a change's word is filled. */
  .marktag {
    flex: none;
    min-width: 0;
    max-width: 50%;
    margin: 0;
    padding: 0 6px 1px;
    border: 1.5px solid var(--_tone);
    border-radius: 999px;
    background: color-mix(in srgb, var(--_tone) 12%, var(--_card));
    color: var(--_fg);
    font: inherit;
    font-size: 10.5px;
    font-weight: 650;
    line-height: 15px;
    cursor: pointer;
  }
  .marktag-text {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .marktag b {
    font-weight: 650;
    color: var(--_muted);
  }
  .marktag:hover {
    background: color-mix(in srgb, var(--_tone) 24%, var(--_card));
  }
  .marktag:focus-visible {
    outline: 2px solid var(--_accent);
    outline-offset: 1px;
  }
  /* A small card has no room for the word: a hollow ring in the tone, where a change is a dot. */
  .small .marktag {
    position: relative;
    width: 9px;
    height: 9px;
    padding: 0;
    border-width: 2px;
    background: transparent;
  }
  .small .marktag-text {
    display: none;
  }
  /* A larger target than the ring shows. */
  .small .marktag::after {
    content: '';
    position: absolute;
    inset: -7px;
  }
  /* The number of marks a pile, a folder or a folded heading holds. */
  .mark-count {
    flex: none;
    order: 2;
    display: inline-flex;
    align-items: center;
    gap: 2px;
    height: 18px;
    padding: 0 6px 0 4px;
    border: 1.5px solid var(--_tone);
    border-radius: 999px;
    box-sizing: border-box;
    color: var(--_fg);
    font-size: 11px;
    font-weight: 650;
    letter-spacing: 0;
    font-variant-numeric: tabular-nums;
  }
  .mark-count .icon {
    width: 11px;
    height: 11px;
    color: var(--_tone);
  }
  .heading-button::after {
    order: 1;
  }
  .stub.small .mark-count {
    height: 16px;
    padding: 0 4px;
  }
  .stub.small .mark-count .icon {
    display: none;
  }
  /* Changes and marks share the bar: two groups, apart by a line and the flag. */
  .bar-contents {
    display: contents;
  }
  .bar-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    min-width: 0;
    max-width: 100%;
  }
  /* The line keeps its place on a line of its own too, unseen, so the groups wrap alike either way. */
  .marks-group.grouped::before {
    content: '';
    align-self: stretch;
    width: 1px;
    margin: 2px 6px 2px 0;
    background: var(--_border);
  }
  .marks-group.grouped[data-wrapped]::before {
    background: transparent;
  }
  .marks-icon {
    display: inline-flex;
    color: var(--_muted);
  }
  .marks-icon .icon {
    width: 16px;
    height: 16px;
  }
  .tally.mark-kind {
    --_change: var(--_tone);
  }
  .tally.mark-kind .dot {
    border-radius: 50%;
    box-sizing: border-box;
    border: 2px solid var(--_tone);
    background: transparent;
  }
  .tally.mark-kind[aria-pressed='true'] .dot {
    background: var(--_tone);
  }
  .tally.mark-kind[aria-pressed='false'] {
    color: var(--_muted);
    font-weight: 500;
    text-decoration: line-through;
    text-decoration-color: var(--_border);
  }
  /* The list of a slide's marks, among the panels at the top right of the grid. */
  .mark-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: min(340px, 100%);
    padding: 10px;
  }
  .mark-list ul {
    margin: 0;
    padding: 0;
    list-style: none;
    max-height: 40vh;
    overflow-y: auto;
  }
  .mark-entry {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 8px;
    width: 100%;
    margin: 0;
    padding: 5px 8px;
    border: 0;
    border-radius: var(--_radius-small);
    background: transparent;
    color: var(--_fg);
    font: inherit;
    font-size: 12.5px;
    text-align: left;
    cursor: pointer;
  }
  .mark-entry:hover, .mark-entry:focus-visible {
    background: var(--_hover);
  }
  .mark-entry .dot {
    flex: none;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--_tone);
  }
  .mark-kind {
    font-weight: 650;
  }
  .mark-step {
    color: var(--_muted);
    font-size: 11.5px;
  }
  .mark-text {
    flex-basis: 100%;
    padding-left: 17px;
    color: var(--_fg);
    white-space: pre-line;
  }
  .mark-text:empty {
    display: none;
  }

  /* ---------------------------------------------------------------- note */
  .note {
    position: absolute;
    z-index: 5;
    left: 50%;
    bottom: 20px;
    transform: translateX(-50%);
    max-width: 90%;
    padding: 9px 16px;
    border-radius: 999px;
    background: var(--_fg);
    color: var(--_bar-bg);
    font-weight: 500;
    box-shadow: var(--_shadow-panel);
    overflow-wrap: anywhere;
  }
  .note[hidden] {
    display: none;
  }

  /* ---------------------------------------------------------------- selection bar */
  /*
   * Panels that pop out of the toolbar (selection, search options) stand in one row at the
   * top right of the grid: all the same distance below the toolbar, the same distance apart,
   * the same surface. The newest opens to the left of those already there.
   */
  .popovers {
    position: absolute;
    z-index: 6;
    top: 8px;
    right: 12px;
    left: 12px;
    display: flex;
    flex-direction: row-reverse;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 8px;
    pointer-events: none;
  }
  .popovers.beside-map {
    right: 88px;
  }
  .narrow .popovers.beside-map {
    right: 56px;
  }
  .popover {
    box-sizing: border-box;
    max-width: 100%;
    padding: 12px;
    border-radius: 8px;
    background: var(--_card);
    box-shadow: 0 0 0 1px var(--_card-border), var(--_shadow-panel);
    pointer-events: auto;
  }
  .selection {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: min(320px, 100%);
  }
  .selection-head {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .selection-count {
    flex: 1;
    color: var(--_muted);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .selection-range {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }
  .selection-text {
    flex: 1;
    min-width: 0;
    max-height: 4.6em;
    overflow-y: auto;
    padding: 5px 8px;
    border-radius: 6px;
    background: var(--_hover);
    font-family: var(--_mono);
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.45;
    overflow-wrap: anywhere;
    user-select: all;
  }
  .selection-links {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .relation {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 26px;
    padding: 0 10px 0 7px;
    border: 0;
    border-radius: 999px;
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .relation .icon {
    width: 14px;
    height: 14px;
  }
  .relation.to { background: var(--_link-to); }
  .relation.from { background: var(--_link-from); }
  .relation:hover {
    filter: brightness(1.12);
  }
  .selection-toggle {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 10px 0 8px;
    border: 0;
    border-radius: 999px;
    background: var(--_hover);
    color: var(--_fg);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .selection-toggle .icon {
    width: 14px;
    height: 14px;
  }
  .selection-toggle[aria-pressed='true'] {
    background: var(--_fg);
    color: var(--_bar-bg);
  }
  .selection-button {
    flex: none;
    height: 30px;
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: var(--_accent);
    color: var(--_accent-fg);
    font-weight: 600;
    cursor: pointer;
  }
  .selection-button:hover {
    filter: brightness(1.1);
  }
  .selection-clear {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--_muted);
    cursor: pointer;
  }
  .selection-clear:hover {
    background: var(--_hover);
    color: var(--_fg);
  }
  .selection-clear .icon {
    width: 16px;
    height: 16px;
  }

  @media (prefers-reduced-motion: reduce) {
    * {
      transition: none !important;
    }
  }
`;

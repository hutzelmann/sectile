import { css } from 'lit';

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
    line-height: 1.3;
    letter-spacing: normal;
    word-spacing: normal;
    text-align: start;
    text-transform: none;
    text-indent: 0;
    white-space: normal;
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

  /* ---- toolbar */
  .bar {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    background: var(--_bar-bg);
    border-bottom: 1px solid var(--_border);
    flex: none;
  }
  .narrow .bar {
    flex-wrap: wrap;
    padding: 4px 6px;
  }
  .tool {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    flex: none;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--_fg);
    cursor: pointer;
    text-decoration: none;
  }
  .tool:hover:not(:disabled) {
    background: var(--_hover);
  }
  .tool:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .tool[aria-pressed='true'], .tool[aria-expanded='true'] {
    background: var(--_hover);
    color: var(--_accent);
  }
  :focus-visible {
    outline: 2px solid var(--_accent);
    outline-offset: 1px;
  }
  .crumbs {
    flex: 1 1 120px;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 4px;
    overflow: hidden;
    white-space: nowrap;
  }
  .narrow .crumbs {
    order: 10;
    flex-basis: 100%;
    min-height: 24px;
  }
  .crumb {
    border: 0;
    background: transparent;
    padding: 2px 4px;
    border-radius: 4px;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 2em;
    flex: 0 1 auto;
  }
  .crumb:last-child {
    font-weight: 600;
    flex-shrink: 0.3;
  }
  .crumb:hover {
    background: var(--_hover);
  }
  .sep, .doc-title, .pending {
    color: var(--_muted);
  }
  .pending {
    flex: none;
    font-size: 12px;
    padding-left: 6px;
    font-variant-numeric: tabular-nums;
  }
  .doc-title {
    overflow: hidden;
    text-overflow: ellipsis;
    padding: 2px 4px;
  }
  .search {
    position: relative;
    flex: 0 1 240px;
    min-width: 110px;
  }
  .narrow .search {
    flex: 1 1 110px;
  }
  .search input {
    width: 100%;
    height: 32px;
    box-sizing: border-box;
    padding: 0 8px;
    border: 1px solid var(--_border);
    border-radius: 6px;
    background: var(--_bg);
  }
  .search-status {
    position: absolute;
    right: 28px;
    top: 0;
    line-height: 32px;
    font-size: 12px;
    color: var(--_muted);
    pointer-events: none;
    font-variant-numeric: tabular-nums;
    background: var(--_bg);
    padding-left: 4px;
  }
  .search-status:empty {
    display: none;
  }
  .zoom {
    display: flex;
    align-items: center;
    flex: none;
  }
  .zoom input {
    width: 110px;
    accent-color: var(--_accent);
  }
  .narrow .zoom input {
    display: none;
  }

  /* ---- body */
  .body {
    position: relative;
    display: flex;
    flex: 1;
    min-height: 0;
  }
  .toc {
    flex: none;
    width: 280px;
    overflow-y: auto;
    background: var(--_bar-bg);
    border-right: 1px solid var(--_border);
  }
  .narrow .toc {
    position: absolute;
    z-index: 3;
    top: 0;
    bottom: 0;
    left: 0;
    width: min(300px, 86%);
    box-shadow: 4px 0 16px rgb(0 0 0 / 0.25);
  }
  .toc ul {
    list-style: none;
    margin: 0;
    padding: 6px 0;
  }
  .toc-entry {
    display: block;
    width: 100%;
    box-sizing: border-box;
    text-align: left;
    border: 0;
    border-left: 3px solid transparent;
    background: transparent;
    padding: 5px 8px;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .toc-entry:hover {
    background: var(--_hover);
  }
  .toc-entry[aria-current] {
    border-left-color: var(--_accent);
    color: var(--_accent);
    font-weight: 600;
  }
  .toc-entry.dim {
    opacity: 0.45;
  }
  .scroller {
    position: relative;
    flex: 1;
    min-width: 0;
    overflow-y: auto;
    overflow-x: hidden;
    overscroll-behavior: contain;
    outline: none;
  }
  .sheet {
    position: relative;
  }
  .message {
    padding: 32px 16px;
    text-align: center;
    color: var(--_muted);
  }
  .message.error {
    color: var(--_fg);
  }

  /* ---- rows */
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
    top: 2px;
    border-top: 1px dashed var(--_border);
  }
  .heading {
    display: flex;
    align-items: flex-end;
    font-weight: 600;
    box-sizing: border-box;
    padding-bottom: 6px;
  }
  .heading.level-1 { font-size: 22px; }
  .heading.level-2 { font-size: 17px; }
  .heading.level-3 { font-size: 15px; }
  .heading.level-4, .heading.level-5, .heading.level-6 { font-size: 14px; color: var(--_muted); }
  .heading.level-1::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: 3px;
    border-bottom: 1px solid var(--_border);
  }
  .heading-button {
    display: flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    border: 0;
    background: transparent;
    padding: 2px 6px 2px 0;
    border-radius: 4px;
    font-weight: inherit;
    font-size: inherit;
    cursor: pointer;
    text-align: left;
  }
  .heading-button:hover {
    background: var(--_hover);
  }
  .heading-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chevron {
    display: inline-flex;
    color: var(--_muted);
    transition: transform 0.12s;
  }
  .chevron.open {
    transform: rotate(90deg);
  }

  /* ---- tiles */
  .tile {
    flex: none;
    min-width: 0;
  }
  .thumb {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    border-radius: 3px;
    background: #fff;
    box-shadow: var(--_tile-shadow);
    cursor: zoom-in;
    overflow: hidden;
  }
  .thumb:hover {
    outline: 2px solid var(--_accent);
  }
  .tile.marked .thumb {
    outline: 3px solid var(--_mark);
    outline-offset: 1px;
  }
  .preview {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    opacity: 0;
  }
  .preview[data-ready] {
    opacity: 1;
  }
  .caption {
    display: flex;
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
  }
  .label {
    flex: none;
    color: var(--_muted);
    font-variant-numeric: tabular-nums;
  }
  .title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .badge, .copy {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 18px;
    border: 0;
    cursor: pointer;
  }
  .badge {
    min-width: 20px;
    padding: 0 5px;
    border-radius: 9px;
    background: var(--_accent);
    color: var(--_accent-fg);
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .badge[aria-expanded='true'] {
    background: transparent;
    color: var(--_accent);
    box-shadow: inset 0 0 0 1px var(--_accent);
  }
  .badge:disabled {
    cursor: default;
  }
  .copy {
    width: 20px;
    padding: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--_muted);
    opacity: 0;
  }
  .copy .icon {
    width: 14px;
    height: 14px;
  }
  .tile:hover .copy, .copy:focus-visible {
    opacity: 1;
  }
  @media (hover: none) {
    .copy { opacity: 0.7; }
  }

  /* ---- note */
  .note {
    position: absolute;
    z-index: 5;
    left: 50%;
    bottom: 18px;
    transform: translateX(-50%);
    max-width: 90%;
    padding: 8px 14px;
    border-radius: 8px;
    background: var(--_fg);
    color: var(--_bg);
    box-shadow: 0 2px 12px rgb(0 0 0 / 0.3);
    overflow-wrap: anywhere;
  }
  .note[hidden] {
    display: none;
  }
`;

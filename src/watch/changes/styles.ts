/* The styles of the comparison, adopted into viewer and lightbox. */

export const changesStyles = `
  .changes-summary {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px 12px;
    margin-right: 6px;
  }
  .tally.changed, .chip.changed, .tile[data-change='changed'] { --_change: var(--_change-changed); }
  .tally.added, .chip.added, .tile[data-change='added'] { --_change: var(--_change-added); }
  .tally.moved, .chip.moved, .tile[data-change='moved'] { --_change: var(--_change-moved); }
  .tally.removed { --_change: var(--_change-removed); }
  /* The list of removed slides stands at the left of the row of popovers, under its button. */
  .popover.ext-panel.removed-panel {
    margin-right: auto;
    width: min(460px, 100%);
    max-height: min(50vh, 420px);
    overflow-y: auto;
    padding: 6px;
    border-radius: var(--_radius);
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
  /* The veil of the spotlight lies over the slide and under its links. */
  canvas.spot {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  canvas.spot:not([data-lit]) {
    display: none;
  }
  /* Before and after: a switch in the header, and a frame and a tag on the slide itself. */
  .versions {
    flex: none;
    display: inline-flex;
    margin-right: 6px;
    border-radius: 8px;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.25);
    overflow: hidden;
  }
  .versions button {
    height: 30px;
    padding: 0 12px;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .versions button:hover {
    background: rgb(255 255 255 / 0.16);
  }
  .versions button[aria-pressed='true'] {
    background: #f1f3f5;
    color: #16181c;
  }
  .versions button:focus-visible {
    outline: 2px solid var(--_accent);
    outline-offset: -2px;
  }
  .slide.after {
    box-shadow: 0 0 0 3px var(--_change-changed), 0 16px 48px rgb(0 0 0 / 0.6);
  }
  .slide.before {
    box-shadow: 0 0 0 3px var(--_change-removed), 0 16px 48px rgb(0 0 0 / 0.6);
  }
  .version {
    position: absolute;
    z-index: 1;
    top: 0;
    left: 0;
    box-sizing: border-box;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 3px 10px 4px;
    background: var(--_change-changed);
    color: var(--_change-fg);
    font-size: 12px;
    font-weight: 700;
    cursor: default;
  }
  .version.was {
    background: var(--_change-removed);
  }
`;

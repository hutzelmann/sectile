/* How editing looks: the line under the toolbar, the headings to work on, and the pencil on heading rows. */
export const editStyles = `
/* The line: it takes the width of the bar, and what happened last gives way first. */
.bar-group[data-testid="edit"] {
  flex: 999 1 0%;
  flex-wrap: nowrap;
}
.edit-what {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: var(--_bold);
}
/* What happened is read in full: it wraps, and where the line is narrow it has a row of its own. */
.edit-said {
  flex: 1;
  min-width: 0;
  color: var(--_muted);
}
@media (max-width: 600px) {
  .bar-group[data-testid="edit"] {
    flex-wrap: wrap;
  }
  .edit-said {
    order: 1;
    flex-basis: 100%;
  }
  /* Until something happened it says only that the PDF is not changed: not worth a row of its own, which the pages need. "Edit" says it in its tooltip. */
  .edit-said.hint {
    display: none;
  }
  .edit-done {
    margin-left: auto;
  }
  /* "Edit" pressed above says it: a pencil alone would look like one more button. */
  .edit-what {
    display: none;
  }
}
.edit-here, .edit-ask, .edit-undo, .edit-done {
  flex: none;
  min-height: var(--_small);
  padding: 0 12px;
  border: 1px solid var(--_border);
  border-radius: var(--_radius-small);
  background: var(--_card);
  cursor: pointer;
}
@media (max-width: 600px) {
  /* Five buttons in one row of a phone: closer together, closer sides, "Section" without "here" and "Tag" without its icon. */
  .bar-group[data-testid="edit"] {
    gap: 4px;
  }
  .edit-here, .edit-ask, .edit-undo, .edit-done, .bar-group[data-testid="edit"] .edit-tag {
    padding: 0 7px;
  }
  .edit-here span, .bar-group[data-testid="edit"] .edit-tag .icon {
    display: none;
  }
  /* A short word alone is still as wide as a finger. */
  .bar-group[data-testid="edit"] .edit-tag {
    min-width: 40px;
    justify-content: center;
  }

}
/* "Section here" and the button for its level are one: joined, with the menu below. */
.edit-ask {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.edit-ask:hover, .edit-ask[aria-expanded="true"] {
  background: var(--_hover);
}
.edit-split {
  position: relative;
  flex: none;
  display: inline-flex;
}
.edit-split .edit-here {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}
.edit-level {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 28px;
  min-height: var(--_small);
  padding: 0;
  border: 1px solid var(--_border);
  border-left: 0;
  border-radius: 0 var(--_radius-small) var(--_radius-small) 0;
  background: var(--_card);
  cursor: pointer;
}
.edit-level:hover, .edit-level[aria-expanded="true"] {
  background: var(--_hover);
}
.edit-menu.edit-drop {
  top: calc(100% + 6px);
  right: 0;
  box-sizing: border-box;
  width: min(300px, calc(100vw - 16px));
  max-width: none;
  color: var(--_fg);
}
.edit-levels-at {
  margin: 4px 10px;
  color: var(--_muted);
  font-size: 11px;
}
@media (max-width: 600px) {
  /* Under the whole line, as wide as it: the menu stays within the screen wherever its button stands. */
  .bar-group[data-testid="edit"] {
    position: relative;
  }
  .edit-split {
    position: static;
  }
  /* Wide enough for a finger. */
  .edit-level {
    width: 32px;
  }
  .edit-menu.edit-drop {
    left: 0;
    right: 0;
    width: auto;
  }
}
.edit-done {
  border-color: var(--_accent);
  background: var(--_accent);
  color: var(--_accent-fg);
  font-weight: var(--_bold);
}
.edit-undo[aria-disabled="true"] {
  color: var(--_muted);
  opacity: 0.6;
  cursor: default;
}
/* The headings to work on: as the entries of the contents, each with its handle in view. */
.edit-list {
  list-style: none;
  margin: 0;
  padding: 8px 0;
}
.edit-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 2px;
  box-sizing: border-box;
  padding-right: 4px;
  border-left: 4px solid transparent;
}
.edit-row.rank-1 {
  margin-top: 6px;
  font-weight: var(--_bold);
}
.edit-row:first-child {
  margin-top: 0;
}
.edit-row.rank-3, .edit-row.rank-4 {
  font-size: var(--_text-small);
}
.edit-entry {
  flex: 1;
  min-width: 0;
  min-height: var(--_small);
  padding: 0;
  border: 0;
  background: transparent;
  font-weight: inherit;
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.edit-row.rank-3 .edit-entry, .edit-row.rank-4 .edit-entry {
  color: var(--_muted);
}
.edit-name {
  flex: 1;
  min-width: 0;
  height: 26px;
  box-sizing: border-box;
  margin: 2px 0 2px -7px;
  padding: 0 6px;
  border: 1px solid var(--_accent);
  border-radius: var(--_radius-small);
  background: var(--_card);
  font-weight: inherit;
}
.edit-more {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: var(--_small);
  height: var(--_small);
  border: 0;
  border-radius: var(--_radius-small);
  background: transparent;
  color: var(--_muted);
  cursor: pointer;
}
.edit-keep {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: var(--_small);
  height: var(--_small);
  margin-left: 4px;
  border: 0;
  border-radius: var(--_radius-small);
  background: var(--_accent);
  color: var(--_accent-fg);
  cursor: pointer;
}
.edit-more:hover, .edit-more[aria-expanded="true"] {
  background: var(--_hover);
  color: var(--_fg);
}
.edit-menu {
  position: absolute;
  z-index: 5;
  top: 100%;
  right: 4px;
  width: max-content;
  max-width: min(260px, calc(100% - 8px));
  padding: 4px;
  border-radius: var(--_radius);
  background: var(--_card);
  box-shadow: var(--_shadow-panel), var(--_ring);
  font-size: 13px;
  font-weight: 400;
}
.edit-menu.up {
  top: auto;
  bottom: 100%;
}
.edit-menu button {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 0 12px;
  width: 100%;
  min-height: var(--_small);
  padding: 4px 10px;
  border: 0;
  border-radius: var(--_radius-small);
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.edit-menu button:hover, .edit-menu button:focus-visible {
  background: var(--_hover);
}
.edit-menu button.danger {
  color: var(--_tone-error);
}
.edit-menu button[aria-disabled="true"] {
  cursor: default;
}
.edit-menu button[aria-disabled="true"] > span {
  color: var(--_muted);
  opacity: 0.7;
}
.edit-menu kbd {
  font: inherit;
  font-size: 11px;
  color: var(--_muted);
}
/* Why not, or what it does: said in the menu, where touch has no tooltip. */
.edit-menu small {
  grid-column: 1 / -1;
  color: var(--_muted);
  font-size: 11px;
  white-space: normal;
}
@media (pointer: coarse) {
  /* No keys to name where a finger points. */
  .edit-menu kbd {
    display: none;
  }
}
/* On a heading row: a pencil after its name. */
.edit-at-heading {
  position: relative;
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 26px;
  margin-left: 2px;
  border: 0;
  border-radius: var(--_radius-small);
  background: transparent;
  color: var(--_muted);
  cursor: pointer;
  pointer-events: auto;
}
/* Its target is larger than it looks: as high and as wide as a small button. */
.edit-at-heading::after {
  content: '';
  position: absolute;
  inset: min(0px, calc((100% - var(--_small)) / 2));
}
.edit-at-heading:hover {
  background: var(--_hover);
  color: var(--_fg);
}
`;

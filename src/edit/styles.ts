/* How editing looks: the line under the toolbar, the headings to work on, and the handles on cards and heading rows. */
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
  font-weight: 650;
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
  .edit-undo {
    margin-left: auto;
  }
  /* "Edit" pressed above says it: a pencil alone would look like one more button. */
  .edit-what {
    display: none;
  }
}
.edit-ask, .edit-undo, .edit-done {
  flex: none;
  min-height: 28px;
  padding: 0 12px;
  border: 1px solid var(--_border);
  border-radius: 7px;
  background: var(--_card);
  cursor: pointer;
}
.edit-done {
  border-color: var(--_accent);
  background: var(--_accent);
  color: var(--_accent-fg);
  font-weight: 600;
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
  font-weight: 650;
}
.edit-row:first-child {
  margin-top: 0;
}
.edit-row.rank-3, .edit-row.rank-4 {
  font-size: 12px;
}
.edit-entry {
  flex: 1;
  min-width: 0;
  min-height: 30px;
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
  border-radius: 5px;
  background: var(--_card);
  font-weight: inherit;
}
.edit-more {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 30px;
  height: 28px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--_muted);
  cursor: pointer;
}
.edit-keep {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 30px;
  height: 26px;
  margin-left: 4px;
  border: 0;
  border-radius: 6px;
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
  border-radius: 8px;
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
  min-height: 32px;
  padding: 4px 10px;
  border: 0;
  border-radius: 5px;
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
  font-size: 11.5px;
  white-space: normal;
}
/* On a card: in the caption, after the title, which stays readable. */
.edit-start-here {
  position: relative;
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 20px;
  padding: 0 6px 0 4px;
  border: 1px solid var(--_border);
  border-radius: 10px;
  background: var(--_card);
  color: var(--_muted);
  font-size: 11px;
  cursor: pointer;
}
.small .edit-start-here {
  padding: 0 3px;
}
.edit-start-here:hover {
  border-color: var(--_accent);
  color: var(--_accent);
}
/* Its target is larger than it looks: 28 px, and 44 px for a finger. */
.edit-start-here::after {
  content: '';
  position: absolute;
  inset: -4px;
}
@media (pointer: coarse) {
  .edit-start-here {
    height: 32px;
    padding: 0 10px 0 8px;
    border-radius: 16px;
    font-size: 12px;
  }
  .edit-start-here::after {
    inset: -6px -4px;
  }
  .edit-at-heading {
    width: 36px;
    height: 32px;
  }
  .edit-more, .edit-keep {
    width: 44px;
    height: 40px;
  }
  .edit-entry {
    min-height: 40px;
  }
  .edit-menu button {
    min-height: 44px;
  }
  /* No keys to name where a finger points. */
  .edit-menu kbd {
    display: none;
  }
  .edit-undo, .edit-done {
    min-height: 36px;
  }
}
/* On a heading row: a pencil after its name. */
.edit-at-heading {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 26px;
  margin-left: 2px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--_muted);
  cursor: pointer;
  pointer-events: auto;
}
.edit-at-heading:hover {
  background: var(--_hover);
  color: var(--_fg);
}
`;

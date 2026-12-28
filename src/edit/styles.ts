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
  .edit-done {
    margin-left: auto;
  }
  /* "Edit" pressed above says it: a pencil alone would look like one more button. */
  .edit-what {
    display: none;
  }
}
.edit-ask, .edit-undo, .edit-done {
  flex: none;
  min-height: var(--_small);
  padding: 0 12px;
  border: 1px solid var(--_border);
  border-radius: var(--_radius-small);
  background: var(--_card);
  cursor: pointer;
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
  border-radius: 999px;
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
/* Their target is larger than they look: as high and as wide as a small button. */
.edit-start-here::after, .edit-at-heading::after {
  content: '';
  position: absolute;
  inset: min(0px, calc((100% - var(--_small)) / 2));
}
@media (pointer: coarse) {
  .edit-start-here {
    height: 32px;
    padding: 0 10px 0 8px;
    font-size: var(--_text-small);
  }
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
.edit-at-heading:hover {
  background: var(--_hover);
  color: var(--_fg);
}
`;

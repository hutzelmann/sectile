/* How tagging looks: "Tag" in the line with its field, the entry in the tag panel, and the dialog that asks an assistant. */
export const tagStyles = `
.edit-tagging {
  position: relative;
  flex: none;
}
.edit-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  padding: 0 12px;
  border: 1px solid var(--_border);
  border-radius: 7px;
  background: var(--_card);
  cursor: pointer;
}
.edit-tag[aria-expanded="true"] {
  border-color: var(--_accent);
}
/* The field: below "Tag", over the grid, which stays in reach beside it. */
.tag-field {
  position: absolute;
  z-index: 6;
  top: calc(100% + 8px);
  right: 0;
  box-sizing: border-box;
  width: min(320px, calc(100vw - 24px));
  padding: 10px;
  border-radius: 10px;
  background: var(--_card);
  color: var(--_fg);
  box-shadow: var(--_shadow-panel), var(--_ring);
  font-size: 13px;
  font-weight: 400;
}
.tag-for {
  margin: 0 0 8px;
  color: var(--_muted);
}
.tag-clear {
  margin-left: 6px;
  padding: 0 6px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--_accent);
  font: inherit;
  cursor: pointer;
}
.tag-clear:hover {
  background: var(--_hover);
}
.tag-how {
  display: block;
  font-size: 12px;
}
.tag-typed, .tag-name, .tag-wanted {
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  padding: 0 8px;
  border: 1px solid var(--_border);
  border-radius: 6px;
  background: var(--_bar-bg);
  color: inherit;
  font: inherit;
}
.tag-typed:focus-visible, .tag-name:focus-visible, .tag-wanted:focus-visible {
  outline: 2px solid var(--_accent);
  outline-offset: 0;
}
.tag-offers {
  list-style: none;
  max-height: min(40vh, 300px);
  margin: 6px 0 0;
  padding: 0;
  overflow-y: auto;
}
.tag-offer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  border-radius: 6px;
}
/* The entry that Enter takes. */
.tag-offer.active {
  background: var(--_hover);
}
.tag-pick {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 0 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.tag-pick:hover {
  background: var(--_hover);
}
/* Nothing to press: no page is selected, or the PDF holds the tag on all of them. */
.tag-pick[aria-disabled="true"] {
  cursor: default;
}
.tag-pick[aria-disabled="true"] .tag-label {
  color: var(--_muted);
}
.tag-pick small {
  margin-left: auto;
  color: var(--_muted);
  font-size: 12px;
  white-space: nowrap;
}
.tag-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tag-new .tag-label {
  color: var(--_accent);
  font-weight: 600;
}
/* The box says how many of the selected carry the tag: all, some, none. */
.tag-box {
  flex: none;
  position: relative;
  width: 14px;
  height: 14px;
  border: 1.5px solid var(--_tag, var(--_muted));
  border-radius: 4px;
}
.tag-pick[aria-checked="true"] .tag-box {
  background: var(--_tag);
}
.tag-pick[aria-checked="true"] .tag-box::after {
  content: '';
  position: absolute;
  left: 4px;
  top: 0.5px;
  width: 3.5px;
  height: 8px;
  border: solid var(--_card);
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.tag-pick[aria-checked="mixed"] .tag-box::after {
  content: '';
  position: absolute;
  left: 2.5px;
  right: 2.5px;
  top: 5.5px;
  height: 3px;
  border-radius: 1px;
  background: var(--_tag);
}
.tag-more {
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
.tag-more:hover, .tag-more[aria-expanded="true"] {
  background: var(--_hover);
  color: var(--_fg);
}
.tag-acts {
  flex-basis: 100%;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 2px 6px 8px 28px;
}
.tag-acts button, .tag-foot-row button, .tag-ask button {
  min-height: 28px;
  padding: 0 10px;
  border: 1px solid var(--_border);
  border-radius: 6px;
  background: var(--_card);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.tag-acts button:disabled {
  opacity: 0.55;
  cursor: default;
}
.tag-acts .danger {
  color: var(--_tone-error);
}
.tag-empty {
  padding: 8px 6px;
  color: var(--_muted);
}
.tag-problem, .tag-problems {
  margin: 8px 0 0;
  color: var(--_tone-error);
}
.tag-foot-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--_border);
}
/* The entry at the foot of the tag panel, and what the panel says without tags. */
.tags-none {
  margin: 0;
  color: var(--_muted);
}
.tags-foot:empty {
  display: none;
}
.tags-foot button {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 34px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--_muted);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.tags-foot button:hover {
  background: var(--_hover);
  color: var(--_fg);
}
/* The dialog that asks an assistant. */
dialog.tag-ask {
  box-sizing: border-box;
  width: min(520px, calc(100vw - 24px));
  height: fit-content;
  min-height: 0;
  max-height: calc(100dvh - 24px);
  margin: auto;
  padding: 18px 20px;
  overflow-y: auto;
  border: 1px solid var(--_border);
  border-radius: var(--_radius);
  background: var(--_bar-bg);
  color: var(--_fg);
  font: 13px/1.45 var(--_font);
  box-shadow: var(--_shadow-panel);
}
dialog.tag-ask[open] {
  display: block;
}
dialog.tag-ask::backdrop {
  background: rgb(0 0 0 / 0.35);
}
.tag-ask-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}
.tag-ask h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
}
.tag-ask p {
  margin: 0 0 10px;
}
.tag-ask .quiet {
  color: var(--_muted);
}
.tag-wanted-label {
  display: block;
  margin-bottom: 4px;
  font-weight: 600;
}
.tag-wanted-label .quiet {
  font-weight: 400;
}
.tag-ask fieldset {
  margin: 12px 0;
  padding: 8px 10px;
  border: 1px solid var(--_border);
  border-radius: 8px;
}
.tag-ask fieldset label {
  display: flex;
  gap: 6px;
  padding: 2px 0;
}
.tag-ask .recommended {
  margin-left: 4px;
  color: var(--_muted);
  font-size: 12px;
}
.tag-ask ol {
  margin: 0;
  padding-left: 20px;
}
.tag-ask ol > li {
  margin-bottom: 12px;
}
.tag-ask ol > li > strong, .tag-ask ol > li > label {
  display: block;
}
.tag-ask li.done > strong {
  color: var(--_muted);
}
.tag-ask-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 6px 0;
}
.tag-ask button.primary {
  border-color: var(--_accent);
  background: var(--_accent);
  color: var(--_accent-fg);
  font-weight: 600;
}
.tag-ask textarea {
  box-sizing: border-box;
  width: 100%;
  margin-top: 4px;
  padding: 6px 8px;
  border: 1px solid var(--_border);
  border-radius: 6px;
  background: var(--_card);
  color: inherit;
  font: 12px/1.4 ui-monospace, monospace;
  resize: vertical;
}
.tag-ask summary {
  color: var(--_muted);
  cursor: pointer;
}
.tag-fits {
  font-weight: 600;
}
.tag-warnings, .tag-problems {
  padding-left: 18px;
  list-style: disc;
}
.tag-warnings {
  color: var(--_muted);
}
@media (max-width: 600px) {
  /* The field takes the width of the line, under it. */
  .edit-tagging {
    position: static;
  }
  .bar-group[data-testid="edit"] {
    position: relative;
  }
  .tag-field {
    left: 0;
    right: 0;
    width: auto;
  }
  .tag-offers {
    max-height: 30vh;
  }
}
@media (pointer: coarse) {
  .edit-tag {
    min-height: 36px;
  }
  .tag-pick, .tag-typed, .tag-name {
    min-height: 44px;
  }
  .tag-clear {
    min-height: 36px;
    padding: 0 10px;
  }
  .tag-more {
    width: 44px;
    height: 44px;
  }
  .tag-acts button, .tag-foot-row button, .tag-ask button, .tags-foot button {
    min-height: 40px;
  }
}
`;

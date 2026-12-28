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
  min-height: var(--_small);
  padding: 0 12px;
  border: 1px solid var(--_border);
  border-radius: var(--_radius-small);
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
  border-radius: var(--_radius);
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
  min-height: var(--_small);
  margin-left: 6px;
  padding: 0 6px;
  border: 0;
  border-radius: var(--_radius-small);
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
  font-size: var(--_text-small);
}
.tag-typed, .tag-name, .tag-wanted {
  box-sizing: border-box;
  width: 100%;
  height: var(--_tool);
  padding: 0 8px;
  border: 1px solid var(--_border);
  border-radius: var(--_radius-small);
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
  border-radius: var(--_radius-small);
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
  min-height: var(--_small);
  padding: 0 6px;
  border: 0;
  border-radius: var(--_radius-small);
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
  font-size: var(--_text-small);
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
  font-weight: var(--_bold);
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
  width: var(--_small);
  height: var(--_small);
  border: 0;
  border-radius: var(--_radius-small);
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
.tag-acts button {
  min-height: var(--_small);
  padding: 0 10px;
  border: 1px solid var(--_border);
  border-radius: var(--_radius-small);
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
  min-height: var(--_tool);
  padding: 0 8px;
  border: 0;
  border-radius: var(--_radius-small);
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
/* The dialog that asks an assistant: its frame, title and cross are those of the dialog for sections. */
.tag-ask p {
  margin: 0 0 8px;
}
.tag-ask .quiet, .tag-ask summary {
  color: var(--_muted);
  font-size: var(--_text-small);
}
.tag-ask ol {
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
  counter-reset: step;
}
.tag-ask ol > li {
  position: relative;
  padding: 0 0 14px 36px;
  color: var(--_muted);
  counter-increment: step;
}
.tag-ask ol > li::before {
  content: counter(step);
  position: absolute;
  left: 0;
  top: -2px;
  box-sizing: border-box;
  width: 24px;
  height: 24px;
  border: 1px solid var(--_border);
  border-radius: 50%;
  font-size: var(--_text-small);
  font-weight: var(--_bold);
  line-height: 22px;
  text-align: center;
}
.tag-ask ol > li.now {
  color: var(--_fg);
}
.tag-ask ol > li.now::before {
  border-color: var(--_accent);
  background: var(--_accent);
  color: var(--_accent-fg);
}
.tag-ask ol > li.done::before {
  content: '\\2713';
  border-color: var(--_tone-success);
  color: var(--_tone-success);
}
.tag-ask ol > li:last-child {
  padding-bottom: 0;
}
.tag-ask ol > li > strong, .tag-ask ol > li > label {
  display: block;
  margin: 0 0 4px;
  font-weight: var(--_bold);
}
.tag-wanted-label {
  margin-top: 8px;
}
.tag-wanted-label .quiet {
  font-weight: 400;
}
.tag-ask fieldset {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 12px 0 8px;
  padding: 0;
  border: 0;
}
.tag-ask legend {
  margin-bottom: 4px;
  padding: 0;
  color: var(--_muted);
  font-size: 11px;
  font-weight: var(--_bold);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.tag-ask fieldset label {
  display: flex;
  align-items: baseline;
  gap: 6px;
  cursor: pointer;
}
.tag-ask fieldset input {
  margin: 0;
  accent-color: var(--_accent);
}
.tag-ask .recommended {
  margin-left: 4px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--_accent-soft);
  color: var(--_accent);
  font-size: 11px;
  font-weight: var(--_bold);
}
.tag-ask-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 6px 0;
}
.tag-ask ol button {
  min-height: var(--_small);
  padding: 2px 12px;
  border: 1px solid var(--_border);
  border-radius: var(--_radius-small);
  background: var(--_hover);
  color: var(--_fg);
  font: inherit;
  cursor: pointer;
}
.tag-ask ol button.primary {
  border-color: transparent;
  background: var(--_accent);
  color: var(--_accent-fg);
  font-weight: var(--_bold);
}
.tag-ask details {
  margin-top: 6px;
}
.tag-ask summary {
  cursor: pointer;
}
.tag-ask textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin: 6px 0 8px;
  padding: 8px;
  border: 1px solid var(--_border);
  border-radius: var(--_radius-small);
  background: var(--_bg);
  color: var(--_fg);
  font: var(--_text-small)/1.45 var(--_mono);
  resize: vertical;
}
/* What the answer gives, with the button that takes it, and what is wrong in it: as in the dialog for sections. */
.tag-found {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--_radius-small);
  background: color-mix(in srgb, var(--_tone-success) 14%, transparent);
  color: var(--_fg);
  font-weight: var(--_bold);
}
.tag-ask .tag-warnings, .tag-ask .tag-problems {
  margin: 8px 0 0;
  padding: 8px 10px;
  border-radius: var(--_radius-small);
  background: color-mix(in srgb, var(--_tone-warning, #b7791f) 16%, transparent);
  color: var(--_fg);
  list-style: disc inside;
}
.tag-ask .tag-problems {
  background: color-mix(in srgb, var(--_tone-error) 14%, transparent);
}
/* The field says how many pages are selected and clears them: the strip of the selection below a narrow grid would say it twice, and the grid needs the room. */
.root:has(.tag-field) .selection.strip {
  display: none;
}
@media (max-width: 600px) {
  /* The field is part of the line, below its buttons: the pages to select stay in view under it. */
  .edit-tagging {
    display: contents;
  }
  .tag-field {
    position: static;
    order: 2;
    flex: 1 0 100%;
    width: auto;
    margin: 2px 0 4px;
    box-shadow: var(--_ring);
  }
  .tag-offers {
    max-height: 22vh;
  }
}
`;

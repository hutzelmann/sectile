/*
 * How marks look, on cards and piles, in the bar, in their list and in the lightbox. One sheet
 * for both shadow roots: the card's tag and the lightbox's are told apart by where they stand.
 */
export const markStyles = `
/* On a card or pile: a strip down the left edge of the picture, a segment per kind. The
   change flags have the top edge. */
.mark-strip, .mark-hatch {
  height: var(--_image-height);
}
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
.caption .marktag {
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
.caption .marktag-text {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.caption .marktag b {
  font-weight: 650;
  color: var(--_muted);
}
.caption .marktag:hover {
  background: color-mix(in srgb, var(--_tone) 24%, var(--_card));
}
.caption .marktag:focus-visible {
  outline: 2px solid var(--_accent);
  outline-offset: 1px;
}
/* A small card has no room for the word: a hollow ring in the tone, where a change is a dot. */
.small .caption .marktag {
  position: relative;
  width: 9px;
  height: 9px;
  padding: 0;
  border-width: 2px;
  background: transparent;
}
.small .caption .marktag-text {
  display: none;
}
/* A larger target than the ring shows. */
.small .caption .marktag::after {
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
.mark-steps {
  display: inline-flex;
  align-self: center;
  gap: 3px;
}
.mark-steps i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  box-sizing: border-box;
  border: 1px solid rgb(255 255 255 / 0.45);
}
.mark-steps i.has {
  border-color: var(--_tone);
  background: var(--_tone);
}
.mark-steps i.current {
  outline: 1.5px solid var(--_lightbox-fg);
  outline-offset: 1px;
}
.marks {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}
header .marktag {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px 10px 3px;
  border: 1.5px solid var(--_tone);
  border-radius: 999px;
  background: color-mix(in srgb, var(--_tone) 28%, transparent);
  color: var(--_lightbox-fg);
  font: inherit;
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
}
header .marktag:focus-visible {
  outline: 2px solid var(--_lightbox-fg);
  outline-offset: 2px;
}
`;

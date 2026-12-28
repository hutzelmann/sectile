// The few helpers the page reaches its own markup with.

export const $ = (selector) => document.querySelector(selector);
export const byTest = (id) => $(`[data-testid="${id}"]`);
export const element = (tag, attributes = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
};

/**
 * A press beside something open closes it and does nothing else: the click it ends in goes no
 * further. Only a control that itself opens a panel or a menu acts, as in the viewer, which knows
 * them by the same (`OPENS` in src/viewer/panels.ts). `close` gets what was pressed, closes what
 * it has open if the press is beside it, and says whether it did.
 */
const OPENS = '[aria-haspopup], .bar [aria-expanded]';
const closers = [];
export const closesBeside = (close) => closers.push(close);
let closing = false;
document.addEventListener('pointerdown', (event) => {
  // The first of the path: what was pressed inside the viewer.
  closing = closers.map((close) => close(event.target)).includes(true) && !event.composedPath()[0].closest?.(OPENS);
}, true);
document.addEventListener('click', (event) => {
  // Not a click made by a key: that one has no press before it.
  if (closing && event.detail > 0) {
    event.preventDefault();
    event.stopPropagation();
  }
  closing = false;
}, true);

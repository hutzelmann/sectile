// The few helpers the page reaches its own markup with.

export const $ = (selector) => document.querySelector(selector);
export const byTest = (id) => $(`[data-testid="${id}"]`);
export const element = (tag, attributes = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
};

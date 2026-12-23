// The watch page's menus: a button, and what a menu is made of.

let menus = 0;
export const CARET = '<svg class="caret" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * A button that opens a menu. The menu is a popover in the top layer, so no bar clips it; a
 * click outside or Escape closes it. `fill(add)` builds the items each time it opens.
 * @param {{ slot?: string, testid: string, label: string, fill: (add: ReturnType<typeof menuParts>) => void }} options
 */
export function menuButton({ slot, testid, label, fill }) {
  const wrap = document.createElement('span');
  if (slot) wrap.slot = slot;
  wrap.className = 'sw-menu';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sw-menu-button';
  button.dataset.testid = testid;
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.id = `sw-menu-${++menus}`;
  menu.className = 'sw-menu-list';
  menu.popover = 'auto';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', label);
  menu.dataset.testid = `${testid}-menu`;
  // The browser toggles the menu: a click on the button never counts as a click outside.
  button.setAttribute('popovertarget', menu.id);
  wrap.append(button, menu);
  const items = () => [...menu.querySelectorAll('[role^="menuitem"]:not(:disabled)')];
  menu.addEventListener('beforetoggle', (event) => {
    if (event.newState === 'open') {
      menu.replaceChildren();
      fill(menuParts(menu));
    }
  });
  menu.addEventListener('toggle', (event) => {
    const open = event.newState === 'open';
    button.setAttribute('aria-expanded', String(open));
    if (!open) return;
    // Under the button, inside the window.
    const at = button.getBoundingClientRect();
    menu.style.top = `${Math.round(at.bottom + 4)}px`;
    menu.style.left = `${Math.round(Math.max(8, Math.min(at.left, window.innerWidth - menu.offsetWidth - 8)))}px`;
    menu.style.maxHeight = `${Math.max(160, window.innerHeight - at.bottom - 16)}px`;
    (menu.querySelector('[aria-checked="true"]:not(:disabled)') ?? items()[0])?.focus();
  });
  menu.addEventListener('keydown', (event) => {
    const all = items();
    const at = all.indexOf(document.activeElement);
    const to = event.key === 'ArrowDown' ? (at + 1) % all.length
      : event.key === 'ArrowUp' ? (at - 1 + all.length) % all.length
        : event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : null;
    if (to === null || all.length === 0) return;
    event.preventDefault();
    all[to].focus();
  });
  // Tabbing out of the menu closes it.
  menu.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget) && menu.matches(':popover-open')) menu.hidePopover();
  });
  window.addEventListener('resize', () => { if (menu.matches(':popover-open')) menu.hidePopover(); });
  return { wrap, button, menu };
}

/** What a menu is made of: items that close it when chosen, headings and separators. */
function menuParts(menu) {
  const add = (node) => { menu.append(node); return node; };
  const choose = (item, onChoose) => item.addEventListener('click', () => {
    menu.hidePopover();
    onChoose();
  });
  return {
    item({ role = 'menuitem', text, detail = '', hint = '', checked, disabled = false, value, onChoose }) {
      const item = document.createElement('button');
      item.type = 'button';
      item.setAttribute('role', role);
      if (checked !== undefined) item.setAttribute('aria-checked', String(checked));
      if (value !== undefined) item.dataset.value = value;
      item.disabled = disabled;
      const words = document.createElement('span');
      words.textContent = text;
      if (hint) {
        const small = document.createElement('span');
        small.className = 'hint';
        small.textContent = hint;
        words.append(small);
      }
      item.append(words);
      if (role === 'menuitemcheckbox') {
        const knob = document.createElement('span');
        knob.className = 'sw-switch';
        item.append(knob);
      } else if (detail) {
        const time = document.createElement('span');
        time.className = 'detail';
        time.textContent = detail;
        item.append(time);
      }
      choose(item, onChoose);
      return add(item);
    },
    heading(text) {
      const heading = document.createElement('div');
      heading.className = 'heading';
      heading.setAttribute('role', 'presentation');
      heading.textContent = text;
      return add(heading);
    },
    separator() {
      const line = document.createElement('div');
      line.setAttribute('role', 'separator');
      return add(line);
    },
  };
}

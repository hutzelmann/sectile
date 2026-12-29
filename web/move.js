// Arranging the PDFs of the list: a menu on every card, the same by dragging, and the name of
// a group. Whatever is done is said in the status line, and the focus stays with the PDF.
import { alone, begin, place, rename, shift, snapshot } from './arrange.js';
import { renameCard } from './byhand.js';
import { $, closesBeside, element } from './dom.js';
import { dragOver } from './drag.js';
import { blocks, canOpen, entryById, touch } from './state.js';
import { say } from './status.js';

/** Draws the list anew; set by the list, which this module is part of. */
let redraw = () => {};
/** Takes a PDF out of the list; set by the page. */
let remove = () => {};
/** Changes the sections added for a PDF; set by the page. Tells whether a PDF has such sections. */
let sections = { has: () => false, change: () => {} };
export function armMoves(draw, take, added) {
  redraw = draw;
  remove = take;
  sections = added;
}

const blockOf = (id) => blocks().find((block) => block.entries.some(({ entry }) => entry.id === id));
const groups = () => blocks().filter((block) => block.kind === 'lecture');

/** What can be done with a PDF, as the menu and the keyboard offer it. */
function choices(entry) {
  const block = blockOf(entry.id);
  const inGroup = block?.kind === 'lecture';
  const at = block.entries.findIndex((item) => item.entry === entry);
  const list = [];
  if (inGroup && at > 0) list.push({ id: 'earlier', words: 'Move towards the start', run: () => shift(entry.id, -1) });
  if (inGroup && at < block.entries.length - 1) list.push({ id: 'later', words: 'Move towards the end', run: () => shift(entry.id, 1) });
  for (const group of groups()) {
    if (!inGroup || group.key !== block.key) list.push({ id: `to:${group.key}`, words: `Move to “${group.name}”`, run: () => place(entry.id, group.key) });
  }
  if (inGroup) list.push({ id: 'alone', words: 'Take out of the group', run: () => alone(entry.id) });
  else list.push({ id: 'begin', words: 'Start a group with this PDF', run: () => begin(entry.id) });
  return list;
}

/** Where a PDF stands now, in words. */
function placeOf(id) {
  const block = blockOf(id);
  // Called as its card calls it: the file name stands there only where nothing better is known.
  const name = $(`#shelves li[data-id="${id}"] .label`)?.textContent || entryById(id).name;
  if (block?.kind !== 'lecture') return `${name} is on its own.`;
  const at = block.entries.findIndex(({ entry }) => entry.id === id);
  return `${name} is ${at + 1} of ${block.entries.length} in “${block.name}”.`;
}

/** Does it, draws the list, says where the PDF stands, and gives its button the focus again. */
function done(id, run) {
  const back = snapshot();
  run();
  // Order and groups are work of the reader that only a saved file keeps.
  touch();
  redraw();
  // Taken back as a whole: the arrangement as it was before.
  say(placeOf(id), () => {
    back();
    redraw();
    say('');
    $(`#shelves li[data-id="${id}"] [data-testid="move"]`)?.focus();
  }, false);
  const button = $(`#shelves li[data-id="${id}"] [data-testid="move"]`);
  button?.focus();
  // Clear of the note at the lower edge.
  button?.closest('li').scrollIntoView({ block: 'nearest' });
}

let openMenu = null;
function closeMenu(focus = false) {
  if (!openMenu) return;
  const { menu, button } = openMenu;
  openMenu = null;
  menu.remove();
  button.setAttribute('aria-expanded', 'false');
  if (focus) button.focus();
}

function showMenu(button, entry) {
  const was = openMenu?.button;
  closeMenu();
  if (was === button) return;
  const menu = element('div', { class: 'move-menu', role: 'menu', 'aria-label': `Move or remove ${entry.name}` });
  for (const { id, words, run } of choices(entry)) {
    const item = element('button', { type: 'button', role: 'menuitem', 'data-move': id }, words);
    item.addEventListener('click', () => { closeMenu(); done(entry.id, run); });
    menu.append(item);
  }
  // After the moves: Enter on the open menu still moves, as before.
  const name = element('button', { type: 'button', role: 'menuitem', 'data-testid': 'card-rename' }, 'Rename');
  name.addEventListener('click', () => { closeMenu(); renameCard(entry, redraw); });
  menu.append(name);
  if (sections.has(entry)) {
    const change = element('button', { type: 'button', role: 'menuitem', 'data-testid': 'card-change' }, 'Change or remove sections');
    change.addEventListener('click', () => { closeMenu(); sections.change(entry); });
    menu.append(change);
  }
  const out = element('button', { type: 'button', role: 'menuitem', class: 'removes', 'data-testid': 'remove', 'aria-label': `Remove ${entry.name}` }, 'Remove');
  out.addEventListener('click', () => { closeMenu(); remove(entry.id); });
  menu.append(out);
  menu.addEventListener('keydown', (event) => {
    const items = [...menu.children];
    const at = items.indexOf(document.activeElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
    if (event.key === 'Escape') closeMenu(true);
    else if (to !== undefined) items[(to + items.length) % items.length].focus();
    else return;
    event.preventDefault();
    event.stopPropagation();
  });
  button.after(menu);
  button.setAttribute('aria-expanded', 'true');
  openMenu = { menu, button };
  // It opens towards the middle of the card; where that would leave the window, to the other side.
  if (menu.getBoundingClientRect().left < 8) menu.classList.add('from-start');
  // All of it in view: on the last row of a phone its end would lie below the screen.
  menu.scrollIntoView({ block: 'nearest' });
  // Where the page ends before the menu does, or the note at the lower edge lies over it, it opens upwards.
  const note = $('#status');
  const edge = note.childElementCount > 0 ? note.getBoundingClientRect().top : window.innerHeight;
  if (menu.getBoundingClientRect().bottom > edge) {
    menu.classList.add('up');
    menu.scrollIntoView({ block: 'nearest' });
  }
  menu.firstElementChild.focus({ preventScroll: true });
}

// A press on the button of a card is left to that button: it closes its own menu, or opens another.
closesBeside((target) => Boolean(openMenu) && !openMenu.menu.contains(target) && !target.closest?.('.card-tool') && !closeMenu());
document.addEventListener('focusin', (event) => {
  if (openMenu && !openMenu.menu.contains(event.target) && event.target !== openMenu.button) closeMenu();
});

const DOTS = '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>';
const CROSS = '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';

/**
 * The one button in the corner of a card: a menu to move the PDF or remove it, or, for a PDF
 * that cannot be read, the cross that dismisses it.
 */
export function cardTool(entry) {
  const arrange = canOpen(entry);
  const words = arrange ? `Move or remove ${entry.name}` : `Remove ${entry.name}`;
  const button = element('button', {
    // The pointer learns here that a card can be dragged too.
    type: 'button', class: arrange ? 'card-tool' : 'card-tool remove', 'data-testid': arrange ? 'move' : 'remove', 'aria-label': words, title: arrange ? `${sections.has(entry) ? `Move ${entry.name}, change its sections or remove it` : words}. A card can be dragged too.` : words,
    ...(arrange ? { 'aria-haspopup': 'menu', 'aria-expanded': 'false' } : {}),
  });
  button.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${arrange ? DOTS : CROSS}</svg>`;
  if (arrange) button.addEventListener('click', () => showMenu(button, entry));
  return button;
}

/** The button that lets a group be called something else, in the place of its name. */
export function renameButton(block) {
  const button = element('button', { type: 'button', class: 'quiet rename', 'data-testid': 'lecture-rename', 'aria-label': `Rename “${block.name}”` }, 'Rename');
  button.addEventListener('click', () => {
    const heading = button.previousElementSibling;
    const input = element('input', { type: 'text', value: block.name, maxlength: '80', 'aria-label': 'Name of the group', 'data-testid': 'lecture-name' });
    const form = element('form', { class: 'rename-form' }, input, element('button', { type: 'submit', 'data-testid': 'lecture-name-save' }, 'Save'));
    const end = (key) => {
      redraw();
      $(`#shelves section[data-key="${CSS.escape(key)}"] [data-testid="lecture-rename"]`)?.focus();
    };
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const key = rename(block.key, input.value) ?? block.key;
      // A name the reader gave is work that only a saved file keeps.
      if (input.value.replace(/\s+/g, ' ').trim() !== block.name) touch();
      end(key);
      say(`The group is called “${blocks().find((one) => one.key === key)?.name}”.`);
    });
    form.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      end(block.key);
    });
    heading.hidden = true;
    button.hidden = true;
    heading.after(form);
    input.select();
  });
  return button;
}

// ---------------------------------------------------------------- dragging

const CARD = 'application/x-sectile-card';
const shelves = $('#shelves');
const carriesCard = (event) => event.dataTransfer?.types.includes(CARD) === true;
const unmark = () => shelves.querySelectorAll('.drop-before, .drop-into').forEach((one) => one.classList.remove('drop-before', 'drop-into'));

shelves.addEventListener('dragstart', (event) => {
  const item = event.target.closest?.('li[data-id]');
  if (!item) return;
  closeMenu();
  event.dataTransfer.setData(CARD, item.dataset.id);
  event.dataTransfer.effectAllowed = 'move';
  dragOver('card', unmark);
});
// Heard on the whole page: the mark is where the card is now, and nowhere once it is beside the list.
document.addEventListener('dragover', (event) => {
  if (!carriesCard(event)) return;
  unmark();
  dragOver('card', unmark);
  const section = event.target.closest?.('#shelves section');
  if (!section) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  const item = section.dataset.key ? event.target.closest('li[data-id]') : null;
  (item ?? section).classList.add(item ? 'drop-before' : 'drop-into');
});
shelves.addEventListener('drop', (event) => {
  if (!carriesCard(event)) return;
  const section = event.target.closest?.('section');
  const id = Number(event.dataTransfer.getData(CARD));
  if (!section || !entryById(id)) return;
  event.preventDefault();
  const before = event.target.closest('li[data-id]');
  const { key } = section.dataset;
  // Onto a group: into it, before the card it was dropped on. Onto the other PDFs: out of its group.
  if (key) done(id, () => place(id, key, before ? Number(before.dataset.id) : null));
  else if (blockOf(id)?.kind === 'lecture') done(id, () => alone(id));
});

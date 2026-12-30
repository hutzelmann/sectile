// Arranging the PDFs of the list: a menu on every card, the same by dragging, and the name of
// a group. Whatever is done is said in the status line, and the focus stays with the PDF.
import { begin, leave, place, rename, shift, snapshot } from './arrange.js';
import { renameCard } from './byhand.js';
import { $, closesBeside, element } from './dom.js';
import { dragOver } from './drag.js';
import { NEW_GROUP, blocks, canOpen, entryById, touch } from './state.js';
import { say, announce } from './status.js';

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
/** Every group, also one that holds no PDF yet. */
const groups = () => blocks(true).filter((block) => block.kind === 'lecture');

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
  if (inGroup) list.push({ id: 'alone', words: 'Take out of the group', run: () => leave(entry.id) });
  else list.push({ id: 'begin', words: 'Start a group with this PDF', run: () => begin(entry.id) });
  return list;
}

/** Where a PDF stands now, in words. */
function placeOf(id) {
  const block = blockOf(id);
  // In no group: by its file name, which says it without the heading it stands under.
  if (block?.kind !== 'lecture') return `${entryById(id).name} is on its own.`;
  // Called as its card calls it: the file name stands there only where nothing better is known.
  const name = $(`#shelves li[data-id="${id}"] .label`)?.textContent || entryById(id).name;
  const at = block.entries.findIndex(({ entry }) => entry.id === id);
  return `${name} is ${at + 1} of ${block.entries.length} in “${block.name}”.`;
}

/**
 * Changes the groups: does it, draws the list, says it in `words` and offers "Undo", which brings
 * the arrangement back as it was. The focus goes to what `focus` names, a selector, after both;
 * it gets what `run` returned, and nothing after "Undo".
 */
export function arrange(run, words, focus) {
  const back = snapshot();
  const result = run();
  // Order and groups are work of the reader that only a saved file keeps.
  touch();
  redraw();
  say(words(result), () => {
    back();
    redraw();
    say('');
    $(focus())?.focus();
  }, false);
  const to = $(focus(result));
  to?.focus();
  return to;
}

/** Moves a PDF: says where it stands then, and its button keeps the focus. */
function done(id, run) {
  // Clear of the note at the lower edge.
  arrange(run, () => placeOf(id), () => `#shelves li[data-id="${id}"] [data-testid="move"]`)?.closest('li').scrollIntoView({ block: 'nearest' });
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
    type: 'button', class: arrange ? 'card-tool' : 'card-tool remove', 'data-testid': arrange ? 'move' : 'remove', 'aria-label': words, title: arrange ? `${sections.has(entry) ? `Move ${entry.name}, change its sections or remove it` : words}` : words,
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
    // A group that has no name yet has none to type over.
    const input = element('input', { type: 'text', value: block.name === NEW_GROUP ? '' : block.name, placeholder: NEW_GROUP, maxlength: '80', 'aria-label': 'Name of the group', 'data-testid': 'lecture-name' });
    const form = element('form', { class: 'rename-form' }, input, element('button', { type: 'submit', 'data-testid': 'lecture-name-save' }, 'Rename'));
    const end = (key) => {
      redraw();
      $(`#shelves section[data-key="${CSS.escape(key)}"] [data-testid="lecture-rename"]`)?.focus();
    };
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const typed = input.value.replace(/\s+/g, ' ').trim();
      const key = rename(block.key, typed) ?? block.key;
      // A name the reader gave is work that only a saved file keeps; no file keeps a group without PDFs.
      if (typed && typed !== block.name && block.entries.length > 0) touch();
      end(key);
      // The name stands in its place: said for those who do not see it.
      announce(`The group is called “${groups().find((one) => one.key === key)?.name}”.`);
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

/**
 * What a group without a PDF shows in the place of its cards: that PDFs are dragged here, and a
 * way that needs no dragging, a list of the PDFs to tick.
 */
export function emptyField(block) {
  const pick = element('button', { type: 'button', 'data-testid': 'group-pick' }, 'Pick from the list');
  const field = element('div', { class: 'empty-group', 'data-testid': 'group-empty' }, element('p', {}, 'Drag PDFs here'), pick);
  pick.addEventListener('click', () => {
    const form = element('form', { class: 'pick', 'data-testid': 'group-picker', 'aria-label': `PDFs for “${block.name}”` });
    // The PDFs that are in no group first: they are the ones most likely meant. Each is called as its card calls it.
    const all = blocks().toSorted((a, b) => Number(a.kind === 'lecture') - Number(b.kind === 'lecture'));
    const boxes = all.flatMap((other) => other.entries.filter(({ entry }) => canOpen(entry)).map(({ entry, label }) => {
      const box = element('input', { type: 'checkbox', value: String(entry.id) });
      // Where it is now, where that is a group: ticking takes it out of there.
      form.append(element('label', { title: entry.name }, box, element('span', {}, label, ...(other.kind === 'lecture' ? [element('small', { class: 'meta' }, `in “${other.name}”`)] : []))));
      return box;
    }));
    const close = () => {
      redraw();
      $(`#shelves section[data-key="${CSS.escape(block.key)}"] [data-testid="group-pick"]`)?.focus();
    };
    const cancel = element('button', { type: 'button', class: 'quiet', 'data-testid': 'group-pick-cancel' }, 'Cancel');
    cancel.addEventListener('click', close);
    form.append(element('div', { class: 'actions' }, element('button', { type: 'submit', 'data-testid': 'group-pick-add' }, 'Add to group'), cancel));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const ids = boxes.filter((box) => box.checked).map((box) => Number(box.value));
      if (ids.length === 0) return close();
      arrange(() => ids.reduce((key, id) => place(id, key), block.key),
        (key) => `${ids.length === 1 ? '1 PDF is' : `${ids.length} PDFs are`} in “${groups().find((group) => group.key === key)?.name}”.`,
        (key) => `#shelves section[data-key="${CSS.escape(key ?? block.key)}"] :is([data-testid="lecture-open"], [data-testid="group-pick"])`);
    });
    form.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    });
    field.replaceChildren(form);
    boxes[0]?.focus();
  });
  return field;
}

// ---------------------------------------------------------------- dragging

const CARD = 'application/x-sectile-card';
const shelves = $('#shelves');
const carriesCard = (event) => event.dataTransfer?.types.includes(CARD) === true;
/** The PDF that is carried, by its id; null for a card of another window, which is none of this list. */
let carried = null;
const MARKS = ['lands', 'lands-before', 'lands-after'];
const unmark = () => shelves.querySelectorAll(MARKS.map((mark) => `.${mark}`).join()).forEach((one) => one.classList.remove(...MARKS));
/** Where the last `dragover` showed that the card would land: {@link landing}, or null. */
let shown = null;
/** Nothing is marked, and the list looks as it does at rest: the drag is over, as far as the page can tell. */
function settle() {
  unmark();
  shelves.classList.remove('dragging', 'from-group');
  shelves.querySelector('.dragged')?.classList.remove('dragged');
}
/** Every place the carried card can go shows, and the card is dimmed where it was. Said again with each `dragover`: the list may have been drawn anew. */
function show() {
  if (carried === null) return;
  shelves.classList.add('dragging');
  shelves.classList.toggle('from-group', blockOf(carried)?.kind === 'lecture');
  shelves.querySelector(`li[data-id="${carried}"]`)?.classList.add('dragged');
}

/**
 * Where the card that is carried would land under the pointer: the place it goes into (`zone`),
 * in a group the card and its side where a bar shows the gap (`bar`), and what puts it there.
 * Null where it cannot go.
 */
function landing(event) {
  const zone = event.target.closest?.('#shelves section, #shelves .new-group');
  const id = carried;
  if (!zone || id === null) return null;
  if (zone.matches('.new-group')) return { zone, run: () => begin(id) };
  const { key } = zone.dataset;
  // Onto the other PDFs: out of its group. A PDF that is in none is among them already.
  if (!key) return blockOf(id)?.kind === 'lecture' ? { zone, run: () => leave(id) } : null;
  const over = event.target.closest('li[data-id]');
  const box = over?.getBoundingClientRect();
  // The half of a card towards the end: after it. On a phone the cards stand one below the other.
  const column = matchMedia('(max-width: 480px)').matches;
  const after = over && (column ? event.clientY > box.top + box.height / 2 : event.clientX > box.left + box.width / 2);
  const before = after ? over.nextElementSibling : over;
  // A bar at the side of the card under the pointer; beside the cards, after the last one.
  const last = zone.querySelector('.cards li:last-child');
  const bar = over ? [over, after ? 'lands-after' : 'lands-before'] : last ? [last, 'lands-after'] : null;
  return { zone, bar, run: () => place(id, key, before ? Number(before.dataset.id) : null) };
}

shelves.addEventListener('dragstart', (event) => {
  const item = event.target.closest?.('li[data-id]');
  if (!item) return;
  closeMenu();
  event.dataTransfer.setData(CARD, item.dataset.id);
  event.dataTransfer.effectAllowed = 'move';
  carried = Number(item.dataset.id);
  shown = null;
  // Its end is heard at the card itself, which may be out of the page by then.
  item.addEventListener('dragend', () => { carried = null; }, { once: true });
  dragOver('card', settle);
  // After the browser took its picture of the card.
  requestAnimationFrame(show);
});
// Heard on the whole page: what is marked is where the card would land now, and nothing once it is beside the list.
document.addEventListener('dragover', (event) => {
  if (!carriesCard(event)) return;
  unmark();
  dragOver('card', settle);
  show();
  const to = shown = landing(event);
  if (!to) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  to.zone.classList.add('lands');
  to.bar?.[0].classList.add(to.bar[1]);
});
shelves.addEventListener('drop', (event) => {
  // Where the bar showed it. Firefox has been seen to name the list at the drop, with a card under the pointer.
  const to = carriesCard(event) ? shown : null;
  shown = null;
  if (!to || !entryById(carried)) return;
  event.preventDefault();
  const id = carried;
  carried = null;
  done(id, to.run);
});

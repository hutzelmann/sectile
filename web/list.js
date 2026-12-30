// The list: one card per PDF, by shelf, and the files that were not added.
import { formatSize, nameKey } from './sectile.js';
import { cardName, lectureNote, problemText, readyNote, reasonOf } from './collection.js';
import { $, byTest, element } from './dom.js';
import { dragged } from './drag.js';
import { pagesShown } from './headings.js';
import { arrange, cardTool, emptyField, renameButton } from './move.js';
import { begin, gather, ungroup } from './arrange.js';
import { blocks, canOpen, state } from './state.js';

/** The date a file was last changed, where the names alone do not tell two PDFs apart. */
function dateOf(entry) {
  const name = nameKey(entry.file.name);
  const clashes = entry.name !== entry.file.name ||
    state.entries.some((other) => other !== entry && nameKey(other.file.name) === name);
  return clashes ? new Date(entry.modified).toLocaleDateString() : null;
}

/** A small list with a tick: sections that are not in the PDF were added. */
const SECTIONS_MARK = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4h7M2 8h5M2 12h4M9 11l2 2 3.5-4.5"/></svg>';

/** What a card says of sections that are not in its PDF: added, or changed where the PDF has its own. */
const sectionsWords = (changed) => (changed ? 'Sections changed' : 'Sections added');

/** The lines of a card below its title: the file where the title does not name it, and one line of what it is. */
function cardLines(entry, { read, kind, marked, changed }, date) {
  const count = pagesShown(entry);
  const pages = count === null ? null : `${count} ${count === 1 ? 'page' : 'pages'}`;
  const facts = element('span', { class: 'facts' }, element('span', { class: 'meta' }, [kind, pages, date].filter(Boolean).join(' · ')));
  if (marked) {
    // Said only where the PDFs differ in it: a mark, with its words for the pointer; the name of the card says it too.
    const words = sectionsWords(changed);
    const mark = element('span', { class: 'added', 'data-testid': 'card-sections', title: words });
    mark.innerHTML = `${SECTIONS_MARK}<span>${words}</span>`;
    facts.append(mark);
  }
  return [
    // A title read from the PDF does not tell which file it is: the file name stands below it.
    ...(read ? [element('span', { class: 'file' }, entry.name)] : []),
    facts,
  ];
}

/** Whether the PDFs differ in having sections added: only then a card says so. */
function differ(all = blocks()) {
  const cards = all.flatMap((block) => block.entries).filter(({ entry }) => entry.problem === null);
  return cards.some((item) => item.sectioned) && cards.some((item) => !item.sectioned);
}

function fillCard(button, entry, label, said = {}) {
  const { read = false, kind = null, sectioned = false, changed = false, marked = sectioned && differ() } = said;
  const size = formatSize(entry.size);
  // A page in portrait stands in the frame with room around it; one in landscape fills its width.
  const cover = element('span', { class: entry.cover && entry.cover.height > entry.cover.width ? 'cover tall' : 'cover' });
  if (entry.cover) cover.append(entry.cover);
  const date = dateOf(entry);
  const name = [label, ...(read ? [entry.name] : []), ...(kind ? [kind] : [])].join(', ');
  button.setAttribute('aria-label', [cardName(name, pagesShown(entry), size), ...(sectioned ? [sectionsWords(changed).toLowerCase()] : []), ...(date === null ? [] : [date])].join(', '));
  // A long name is cut on the card: the whole of it is the tooltip, with the size of the file.
  button.title = `${entry.name} · ${size}`;
  button.replaceChildren(cover, element('span', { class: 'card-text' }, element('span', { class: 'label' }, label), ...cardLines(entry, { read, kind, marked, changed }, date)));
}

const GRIP = '<svg viewBox="0 0 14 16" fill="currentColor"><circle cx="4.5" cy="3" r="1.4"/><circle cx="9.5" cy="3" r="1.4"/><circle cx="4.5" cy="8" r="1.4"/><circle cx="9.5" cy="8" r="1.4"/><circle cx="4.5" cy="13" r="1.4"/><circle cx="9.5" cy="13" r="1.4"/></svg>';

/** A PDF that cannot be read: it says why, and is not a button. */
function problemCard(entry) {
  return element('div', { class: 'card problem', 'data-testid': 'card-problem', 'data-name': entry.name },
    element('span', { class: 'cover', 'aria-hidden': 'true' }, '!'),
    element('p', {}, element('strong', {}, entry.name), ` ${problemText(entry.problem)}`));
}

function cardOf({ entry, label, ...said }) {
  const item = element('li', { 'data-id': String(entry.id), draggable: 'true' });
  if (entry.problem) item.append(problemCard(entry));
  else {
    const button = element('button', { type: 'button', class: 'card', 'data-testid': 'card', 'data-name': entry.name });
    fillCard(button, entry, label, said);
    item.append(button);
  }
  // What can be done with the PDF belongs to its card: one small button in its corner, and a grip that says it can be dragged.
  const grip = element('span', { class: 'grip', 'aria-hidden': 'true', title: 'Drag to move' });
  grip.innerHTML = GRIP;
  item.append(cardTool(entry), grip);
  return item;
}

/** Draws one card anew, in place. */
export function updateCard(entry) {
  const item = $(`#shelves li[data-id="${entry.id}"]`);
  if (!item) return;
  const { label, ...said } = blocks().flatMap((block) => block.entries).find((other) => other.entry === entry);
  const card = item.querySelector('.card');
  // The same button is filled anew, so that the focus stays on it.
  if (!entry.problem) return fillCard(card, entry, label, said);
  const focused = item.contains(document.activeElement);
  card.replaceWith(problemCard(entry));
  // What cannot be read cannot be arranged: its button removes it.
  item.querySelector('.card-tool').replaceWith(cardTool(entry));
  if (focused) item.querySelector('.card-tool').focus();
}

function actionButton(testId, words, action, look = 'quiet') {
  // One strong button, to open; what else can be done with a group is as quiet as its "Rename".
  const button = element('button', { type: 'button', 'data-testid': testId, ...(look ? { class: look } : {}) }, words);
  button.addEventListener('click', action);
  return button;
}

const inGroup = (key, testId) => `#shelves section[data-key="${CSS.escape(key)}"] [data-testid="${testId}"]`;
const counted = (count) => (count === 1 ? '1 PDF' : `${count} PDFs`);

/** What a block of PDFs that are in no group suggests, as one button: to group them, or to add them to the group they continue. */
function suggestion(block, at) {
  const { sources, joins } = block.suggests;
  const into = joins && blocks().find((one) => one.key === joins)?.name;
  const words = !into ? `Group these ${sources.length} PDFs` : sources.length === 1 ? `Add to “${into}”` : `Add these ${sources.length} PDFs to “${into}”`;
  return actionButton('group-these', words, () => arrange(() => gather(block),
    (key) => `${counted(sources.length)} ${sources.length === 1 ? 'is' : 'are'} ${into ? 'added to' : 'now the group'} “${blocks().find((one) => one.key === key)?.name}”.`,
    (key) => (key ? inGroup(key, 'lecture-open') : `#shelves [data-block="${at}"] [data-testid="group-these"]`)), '');
}

/** The buttons of a block: what opens or dissolves a group, or makes one of the PDFs that stand together. */
function actionsOf(block, at, open, several) {
  if (block.kind === 'shelf') return block.suggests ? [suggestion(block, at)] : [];
  const first = block.entries[0]?.entry.id;
  const count = block.entries.length;
  // Dissolved, the focus is with its PDFs: on what would group them again, else on the first of them. After "Undo" on the group.
  const after = (gone) => (!gone ? `${inGroup(block.key, 'lecture-open')}, ${inGroup(block.key, 'group-remove')}`
    : [`#shelves section:has(li[data-id="${first}"]) [data-testid="group-these"]`, `#shelves li[data-id="${first}"] .card`, '[data-testid="group-new"]'].find((one) => $(one)));
  // A group without a PDF has nothing to open and nothing to set free.
  if (count === 0) return [actionButton('group-remove', 'Remove group', () => arrange(() => ungroup(block.key), () => `Removed the group “${block.name}”.`, after))];
  return [
    // One blue button on the page: where several groups can be opened, each is drawn as strong as the others, and none filled.
    actionButton('lecture-open', 'Open as one overview', () => open(block.key), several ? 'main' : 'primary'),
    actionButton('ungroup', 'Ungroup', () => arrange(() => ungroup(block.key),
      () => `“${block.name}” is ungrouped: its ${count === 1 ? 'PDF stands' : `${count} PDFs stand`} among the others.`, after)),
  ];
}

function blockOf(block, at, { alone, open, several, differs }) {
  const lecture = block.kind === 'lecture';
  const section = element('section', { 'data-testid': lecture ? 'lecture' : 'shelf', 'data-block': String(at) });
  if (lecture) Object.assign(section, { className: 'lecture' }).dataset.key = block.key;
  const actions = actionsOf(block, at, open, several);
  const head = [];
  if (!alone || block.key !== null || actions.length > 0) head.push(element('h2', {}, block.name));
  if (lecture) head.push(renameButton(block), element('p', { class: 'meta', 'data-testid': 'lecture-note' }, lectureNote(block, pagesShown)));
  if (actions.length > 0) head.push(element('div', { class: 'actions' }, ...actions));
  if (head.length > 0) section.append(element('div', { class: 'block-head' }, ...head));
  // A group without a PDF says how one gets into it, in the place of its cards.
  section.append(lecture && block.entries.length === 0 ? emptyField(block) : element(lecture ? 'ol' : 'ul', { class: 'cards' },
    ...block.entries.map((item) => cardOf({ ...item, marked: item.sectioned && differs }))));
  return section;
}

const PLUS = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>';

/** "New group", after the last group: an empty one, its name ready to be typed. A card dragged onto it begins one. */
function newGroup() {
  const button = element('button', { type: 'button', class: 'quiet new-group', 'data-testid': 'group-new' });
  button.innerHTML = `${PLUS}<span>New group</span>`;
  button.addEventListener('click', () => {
    const key = begin();
    drawShelves();
    $(inGroup(key, 'lecture-rename')).click();
    $(`#shelves section[data-key="${CSS.escape(key)}"]`).scrollIntoView({ block: 'nearest' });
  });
  return button;
}

/** Whether the reader has something open in the list: the menu of a card, a field for a name or the PDFs to pick. */
const openThere = () => $('#shelves .move-menu, #shelves .rename-form, #shelves .pick') !== null;
/** Whether they have, or carry a card. */
export const listHeld = () => openThere() || dragged() === 'card';

/** Draws the list anew and gives the focus back to what had it there. */
function drawKept() {
  const active = document.activeElement?.closest('#shelves') ? document.activeElement : null;
  const at = active && { id: active.closest('li')?.dataset.id, key: active.closest('section')?.dataset.key, test: active.dataset.testid };
  drawShelves();
  if (!at) return;
  const scope = at.id ? `#shelves li[data-id="${at.id}"]` : `#shelves section[data-key="${CSS.escape(at.key ?? '')}"]`;
  ($(`${scope} [data-testid="${at.test}"]`) ?? $(`${scope} button`))?.focus({ preventScroll: true });
}

/** What a press under way went down on; null while there is none. What is let go is to be what was pressed. */
let pressed = null;
let waits = false;
/**
 * Draws the list anew for what the page found out by itself: a first page was read, sections
 * came. While the reader has a menu or a name field open there it waits, since the menu would be
 * gone and the typed name with it, while a card is dragged, which would lose the place it is
 * carried to, and while a press is under way, which would end on something else; it follows when
 * that is closed or over. False while it waits.
 */
export function drawWhenFree(draw = drawKept) {
  waits = pressed !== null || listHeld();
  if (!waits) draw();
  return !waits;
}

/**
 * A first page was read: its card is drawn, and the line above the list told anew; with
 * `complete`, the list is drawn anew as a whole. The line and the list wait as above. A card
 * can make its row higher, which would move what is open below: it waits while something is
 * open there, and so does the card under a press. A card that is carried needs no card to wait.
 */
export function drawRead(entry, complete) {
  if (!openThere() && !$(`#shelves li[data-id="${entry.id}"]`)?.contains(pressed)) updateCard(entry);
  if (pressed || listHeld()) waits = true;
  else if (complete) drawKept();
  else drawShelves.after?.();
}

// Closed by a press or a key: once that is over, so that the button pressed is still the one let go.
// Heard on the way down: the click that closed a menu goes no further (move.js).
const over = () => setTimeout(() => { if (waits) drawWhenFree(); });
document.addEventListener('pointerdown', (event) => { if (event.button === 0) pressed = event.target; }, true);
// A press that becomes a drag is a press no longer: the card that is carried holds the list.
for (const type of ['pointerup', 'pointercancel', 'dragstart']) document.addEventListener(type, () => { pressed = null; over(); }, true);
for (const type of ['click', 'keyup', 'sectile-drag']) document.addEventListener(type, over, true);

/** Draws the blocks of the list; `open` opens the group of a key. */
export function drawShelves(open = drawShelves.open) {
  drawShelves.open = open;
  waits = false;
  const all = blocks(true);
  const groups = all.filter((block) => block.kind === 'lecture');
  const how = { alone: all.length === 1, open, several: groups.filter((block) => block.entries.length > 0).length > 1, differs: differ(all) };
  const drawn = all.map((block, at) => blockOf(block, at, how));
  // Groups are made of two PDFs or more. Where a card of a group is dragged and no other PDFs stand below, a place to take it out to.
  if (state.entries.filter(canOpen).length > 1) drawn.splice(groups.length, 0, newGroup());
  $('#shelves').replaceChildren(...drawn, element('section', { class: 'out', 'data-testid': 'take-out' }));
  drawReady();
  drawShelves.after?.();
}

/** The one PDF that can be opened, where no lecture stands for it; else null. */
export function onlyPdf() {
  const open = state.entries.filter((entry) => entry.probed && canOpen(entry));
  return state.entries.every((entry) => entry.probed) && open.length === 1 ? open[0] : null;
}

/** Says what is being read and when all is ready, and offers the one PDF there is to open. */
export function drawReady() {
  const total = state.entries.length;
  const read = state.entries.filter((entry) => entry.probed).length;
  const note = readyNote(total, read, state.entries.filter((entry) => entry.probed && entry.problem !== null).length);
  // Written only when it changes: it is announced.
  if ($('#ready').textContent !== note) $('#ready').textContent = note;
  const bar = $('#reading');
  bar.hidden = read === total;
  bar.max = total;
  bar.value = read;
  byTest('open-only').hidden = onlyPdf() === null;
}

export function drawRefused() {
  const section = $('#refused');
  section.hidden = state.refused.length === 0;
  section.querySelector('ul').replaceChildren(
    ...state.refused.map((one) =>
      element('li', {}, `${one.name} (${reasonOf(one)})`)));
}

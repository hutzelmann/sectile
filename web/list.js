// The list: one card per PDF, by shelf, and the files that were not added.
import { formatSize, nameKey } from './sectile.js';
import { cardName, lectureNote, problemText, readyNote, reasonOf } from './collection.js';
import { $, byTest, element } from './dom.js';
import { dragged } from './drag.js';
import { pagesShown } from './headings.js';
import { cardTool, renameButton } from './move.js';
import { setApart } from './arrange.js';
import { blocks, canOpen, state, touch } from './state.js';
import { say } from './status.js';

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
  // What can be done with the PDF belongs to its card: one small button in its corner.
  item.append(cardTool(entry));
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

/** A group was formed, or is shown as one or separately: drawn anew, the focus stays, and the line says `note` and nothing of before. */
function shownAs(focus, note = '') {
  // Work that only a saved file keeps.
  touch();
  drawShelves();
  say(note);
  $(focus)?.focus();
}

/** What a lecture's PDFs are once separated, or a shelf's once combined. */
function change(set, key, add, focus, note) {
  if (add) set.add(key);
  else set.delete(key);
  shownAs(focus, note);
}

function actionButton(testId, words, action, look = 'quiet') {
  // One strong button, to open; what else can be done with a group is as quiet as its "Rename".
  const button = element('button', { type: 'button', 'data-testid': testId, ...(look ? { class: look } : {}) }, words);
  button.addEventListener('click', action);
  return button;
}

/** What a block is made of: it stays the same when the block is combined or separated, and moves. */
const madeOf = (block) => (block.kind === 'lecture' && !block.shelf ? `lecture:${block.key}` : `shelf:${block.shelf?.key ?? block.key ?? ''}`);
const inBlock = (of, testId) => `#shelves [data-of="${CSS.escape(of)}"] [data-testid="${testId}"]`;

/** The buttons of a block: what opens, separates or combines its PDFs. */
function actionsOf(block, open, several) {
  const at = madeOf(block);
  if (block.kind === 'shelf') {
    if (!block.combines) return [];
    return [actionButton('lecture-combine', `Combine ${block.combines} PDFs into one overview`,
      () => change(state.joined, block.key, true, inBlock(at, 'lecture-open')), '')];
  }
  // A group the visitor arranged keeps its arrangement while it is shown as separate PDFs.
  const own = block.lecture.by === 'own';
  const apart = (is, focus, note) => () => { setApart(block.key, is); shownAs(focus, note); };
  if (!block.combined) {
    return [actionButton('lecture-combine', `Combine ${block.entries.length} PDFs into one overview`,
      own ? apart(false, inBlock(at, 'lecture-open')) : () => change(state.apart, block.key, false, inBlock(at, 'lecture-open')), '')];
  }
  // The heading stays over them: said, so that the group is not taken for gone or for unchanged.
  const note = `${block.entries.length} PDFs are shown separately: each opens alone. They stay together under their heading.`;
  // One combined by hand goes back to being its shelf; a proposed one is remembered as separated.
  const separate = own ? apart(true, inBlock(at, 'lecture-combine'), note) : () => (block.shelf
    ? change(state.joined, block.shelf.key, false, inBlock(at, 'lecture-combine'), note)
    : change(state.apart, block.key, true, inBlock(at, 'lecture-combine'), note));
  return [
    // One blue button on the page: where several groups can be opened, each is drawn as strong as the others, and none filled.
    actionButton('lecture-open', 'Open as one overview', () => open(block.key), several ? 'main' : 'primary'),
    // One PDF is not shown separately.
    ...(block.entries.length > 1 ? [actionButton('lecture-separate', 'Show separately', separate)] : []),
  ];
}

function blockOf(block, at, { alone, open, several, differs }) {
  const lecture = block.kind === 'lecture' && block.combined;
  const section = element('section', { 'data-testid': lecture ? 'lecture' : 'shelf', 'data-block': String(at), 'data-of': madeOf(block) });
  if (lecture) section.className = 'lecture';
  if (block.kind === 'lecture') section.dataset.key = block.key;
  const actions = actionsOf(block, open, several);
  const head = [];
  if (!alone || block.key !== null || actions.length > 0) head.push(element('h2', {}, block.name));
  if (block.kind === 'lecture') head.push(renameButton(block));
  if (block.kind === 'lecture') head.push(element('p', { class: 'meta', 'data-testid': 'lecture-note' }, lectureNote(block, pagesShown)));
  if (actions.length > 0) head.push(element('div', { class: 'actions' }, ...actions));
  if (head.length > 0) section.append(element('div', { class: 'block-head' }, ...head));
  section.append(element(lecture ? 'ol' : 'ul', { class: 'cards' },
    ...block.entries.map((item) => cardOf({ ...item, marked: item.sectioned && differs }))));
  return section;
}

/** Whether the reader has something open in the list, the menu of a card or a field for a name, or carries a card. */
export const listHeld = () => $('#shelves .move-menu, #shelves .rename-form') !== null || dragged() === 'card';

/** Draws the list anew and gives the focus back to what had it there. */
function drawKept() {
  const active = document.activeElement?.closest('#shelves') ? document.activeElement : null;
  const at = active && { id: active.closest('li')?.dataset.id, key: active.closest('section')?.dataset.key, test: active.dataset.testid };
  drawShelves();
  if (!at) return;
  const scope = at.id ? `#shelves li[data-id="${at.id}"]` : `#shelves section[data-key="${CSS.escape(at.key ?? '')}"]`;
  ($(`${scope} [data-testid="${at.test}"]`) ?? $(`${scope} button`))?.focus({ preventScroll: true });
}

let waits = false;
/**
 * Draws the list anew for what the page found out by itself: a first page was read, sections
 * came. While the reader has a menu or a name field open there it waits, since the menu would be
 * gone and the typed name with it, and while a card is dragged, which would lose the place it is
 * carried to; it follows when that is closed or over. False while it waits.
 */
export function drawWhenFree(draw = drawKept) {
  waits = listHeld();
  if (!waits) draw();
  return !waits;
}
// Closed by a press or a key: once that is over, so that the button pressed is still the one let go.
// Heard on the way down: the click that closed a menu goes no further (move.js).
for (const type of ['click', 'keyup', 'sectile-drag']) document.addEventListener(type, () => setTimeout(() => { if (waits) drawWhenFree(); }), true);

/** Draws the blocks of the list; `open` opens the lecture of a key. */
export function drawShelves(open = drawShelves.open) {
  drawShelves.open = open;
  waits = false;
  const all = blocks();
  const several = all.filter((block) => block.kind === 'lecture' && block.combined).length > 1;
  const how = { alone: all.length === 1, open, several, differs: differ(all) };
  $('#shelves').replaceChildren(...all.map((block, at) => blockOf(block, at, how)));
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

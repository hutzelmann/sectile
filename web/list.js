// The list: one card per PDF, by shelf, and the files that were not added.
import { formatSize, nameKey } from './sectile.js';
import { cardName, lectureNote, otherName, problemText, readyNote } from './collection.js';
import { $, byTest, element } from './dom.js';
import { cardTool, renameButton } from './move.js';
import { setApart } from './arrange.js';
import { blocks, canOpen, state } from './state.js';

/** The date a file was last changed, where the names alone do not tell two PDFs apart. */
function dateOf(entry) {
  const name = nameKey(entry.file.name);
  const clashes = entry.name !== entry.file.name ||
    state.entries.some((other) => other !== entry && nameKey(other.file.name) === name);
  return clashes ? new Date(entry.modified).toLocaleDateString() : null;
}

/** The lines of a card below its title: the file where the title does not name it, what it is and how large, and what was added. */
function cardLines(entry, { read, kind, sectioned }, size, date) {
  const pages = entry.pages === null ? '' : `${entry.pages} ${entry.pages === 1 ? 'page' : 'pages'} · `;
  const changed = date === null ? '' : ` · ${date}`;
  const what = kind ? `${kind} · ` : '';
  return [
    // A title read from the PDF does not tell which file it is: the file name stands below it.
    ...(read ? [element('span', { class: 'file' }, entry.name)] : []),
    element('span', { class: 'meta' }, `${what}${pages}${size}${changed}`),
    // Sections that are not in the PDF: added here, and gone with a reload unless saved.
    ...(sectioned ? [element('span', { class: 'added', 'data-testid': 'card-sections' }, 'Sections added')] : []),
  ];
}

function fillCard(button, entry, label, said = {}) {
  const { read = false, kind = null, sectioned = false } = said;
  const size = formatSize(entry.size);
  // A page in portrait stands in the frame with room around it; one in landscape fills its width.
  const cover = element('span', { class: entry.cover && entry.cover.height > entry.cover.width ? 'cover tall' : 'cover' });
  if (entry.cover) cover.append(entry.cover);
  const date = dateOf(entry);
  const name = [label, ...(read ? [entry.name] : []), ...(kind ? [kind] : [])].join(', ');
  button.setAttribute('aria-label', [cardName(name, entry.pages, size), ...(sectioned ? ['sections added'] : []), ...(date === null ? [] : [date])].join(', '));
  // A long name is cut on the card: the whole of it is the tooltip.
  button.title = entry.name;
  button.replaceChildren(cover, element('span', { class: 'card-text' }, element('span', { class: 'label' }, label), ...cardLines(entry, { read, kind, sectioned }, size, date)));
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

/** What a lecture's PDFs are once separated, or a shelf's once combined; drawn anew, the focus stays. */
function change(set, key, add, focus) {
  if (add) set.add(key);
  else set.delete(key);
  drawShelves();
  $(focus)?.focus();
}

function actionButton(testId, words, action, primary = false, quiet = !primary) {
  // One strong button, to open; what else can be done with a group is as quiet as its "Rename".
  const button = element('button', { type: 'button', 'data-testid': testId, ...(primary ? { class: 'primary' } : quiet ? { class: 'quiet' } : {}) }, words);
  button.addEventListener('click', action);
  return button;
}

/** What a block is made of: it stays the same when the block is combined or separated, and moves. */
const madeOf = (block) => (block.kind === 'lecture' && !block.shelf ? `lecture:${block.key}` : `shelf:${block.shelf?.key ?? block.key ?? ''}`);
const inBlock = (of, testId) => `#shelves [data-of="${CSS.escape(of)}"] [data-testid="${testId}"]`;

/** The buttons of a block: what opens, separates or combines its PDFs. */
function actionsOf(block, open) {
  const at = madeOf(block);
  if (block.kind === 'shelf') {
    if (!block.canCombine) return [];
    const count = block.entries.filter(({ entry }) => entry.cover && entry.cover.width > entry.cover.height).length;
    return [actionButton('lecture-combine', `Combine ${count} PDFs into one overview`,
      () => change(state.joined, block.key, true, inBlock(at, 'lecture-open')), false, false)];
  }
  // A group the visitor arranged keeps its arrangement while it is shown as separate PDFs.
  const own = block.lecture.by === 'own';
  const apart = (is, focus) => () => { setApart(block.key, is); drawShelves(); $(focus)?.focus(); };
  if (!block.combined) {
    return [actionButton('lecture-combine', `Combine ${block.entries.length} PDFs into one overview`,
      own ? apart(false, inBlock(at, 'lecture-open')) : () => change(state.apart, block.key, false, inBlock(at, 'lecture-open')), false, false)];
  }
  // One combined by hand goes back to being its shelf; a proposed one is remembered as separated.
  const separate = own ? apart(true, inBlock(at, 'lecture-combine')) : () => (block.shelf
    ? change(state.joined, block.shelf.key, false, inBlock(at, 'lecture-combine'))
    : change(state.apart, block.key, true, inBlock(at, 'lecture-combine')));
  return [
    actionButton('lecture-open', 'Open as one overview', () => open(block.key), true),
    actionButton('lecture-separate', 'Show separately', separate),
  ];
}

function blockOf(block, at, alone, open) {
  const lecture = block.kind === 'lecture' && block.combined;
  const section = element('section', { 'data-testid': lecture ? 'lecture' : 'shelf', 'data-block': String(at), 'data-of': madeOf(block) });
  if (lecture) section.className = 'lecture';
  if (block.kind === 'lecture') section.dataset.key = block.key;
  const actions = actionsOf(block, open);
  const head = [];
  if (!alone || block.key !== null || actions.length > 0) head.push(element('h2', {}, block.name));
  if (block.kind === 'lecture') head.push(renameButton(block));
  if (block.kind === 'lecture') head.push(element('p', { class: 'meta', 'data-testid': 'lecture-note' }, lectureNote(block)));
  if (actions.length > 0) head.push(element('div', { class: 'actions' }, ...actions));
  if (head.length > 0) section.append(element('div', { class: 'block-head' }, ...head));
  section.append(element(lecture ? 'ol' : 'ul', { class: 'cards' },
    ...block.entries.map(cardOf)));
  return section;
}

/** Draws the blocks of the list; `open` opens the lecture of a key. */
export function drawShelves(open = drawShelves.open) {
  drawShelves.open = open;
  const all = blocks();
  $('#shelves').replaceChildren(...all.map((block, at) => blockOf(block, at, all.length === 1, open)));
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

const REFUSALS = { 'not-pdf': 'not a PDF', duplicate: 'already open' };

export function drawRefused() {
  const section = $('#refused');
  section.hidden = state.refused.length === 0;
  section.querySelector('ul').replaceChildren(
    ...state.refused.map(({ name, reason, of }) =>
      element('li', {}, `${name} (${REFUSALS[reason]}${otherName(name, of) ? ` as ${of}` : ''})`)));
}

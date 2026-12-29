// A drag over the page, of a card or of files. What it marks is what its last `dragover` said,
// and this one place takes every mark away, however the drag ends: dropped, ended, or gone from
// the window. Two ends are heard that a browser cannot keep from the page: the end of the drag
// at the element that was dragged, also when it is no longer part of the page, and the first
// move of the pointer afterwards, which no browser sends while something is dragged. Not the
// time since the last `dragover`: under a hand that rests, a browser may send none.

/** After the drag was said to leave towards nothing: a `dragover` that follows shows that it is still there. */
const LEFT_MS = 80;

/** What is dragged over the page now: 'card', 'files', or null. */
let kind = null;
/** The drag began in the page: a card, or a picture or words of it. */
let own = false;
let timer = 0;
const clears = new Set();

export const dragged = () => kind;
export const ownDrag = () => own;

/** A `dragover` marked something, or took a mark away: `clear` removes whatever it marks. */
export function dragOver(what, clear) {
  kind = what;
  clears.add(clear);
}

function end() {
  clearTimeout(timer);
  for (const clear of clears) clear();
  clears.clear();
  // After those that hear the same event: they still ask where the drag began.
  setTimeout(() => { own = false; });
  if (kind === null) return;
  kind = null;
  // The list, which is not drawn anew under a card that is carried, follows now.
  document.dispatchEvent(new Event('sectile-drag'));
}

window.addEventListener('dragstart', (event) => {
  own = true;
  // Heard at the element itself: it may be out of the page when the drag ends.
  event.target.addEventListener?.('dragend', end, { once: true });
}, true);
for (const type of ['dragend', 'drop']) window.addEventListener(type, end, true);
for (const type of ['dragenter', 'dragover']) window.addEventListener(type, () => clearTimeout(timer), true);
window.addEventListener('dragleave', (event) => {
  if (event.relatedTarget) return;
  clearTimeout(timer);
  timer = setTimeout(end, LEFT_MS);
}, true);
// The pointer moves freely, or presses: nothing is dragged any more.
for (const type of ['pointermove', 'pointerdown']) window.addEventListener(type, () => { if (kind !== null || own) end(); }, true);

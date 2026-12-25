# Lay marks over a deck

A host page that knows something about slides, such as review items or ideas, lays it over the
deck as marks. Marks are an extension of the viewer, in `marks.js` beside `sectile.js`, where
[`sectile embed`](embedding.md) puts both (in a project with a build: `sectile/marks`):

```js
import './sectile/sectile.js'; // the paths from a page beside the folder "sectile"
import { marks } from './sectile/marks.js';

const viewer = document.querySelector('sectile-viewer');
const m = viewer.use(marks());
m.kinds = [
  { kind: 'open', name: 'open', tone: 'warning' },
  { kind: 'work', name: 'in work', tone: 'info' },
  { kind: 'later', name: 'later', tone: 'neutral', hidden: true },
];
m.marks = [
  { id: 'D-12', label: '2:14', kind: 'open', text: 'Figure too small' },
  { id: 'I-3', label: '2:14', kind: 'later', text: 'An example from the lab' },
  { id: 'D-13', label: '3:07', kind: 'open', step: 1, text: 'Second step too early' },
];
viewer.addEventListener('mark', (event) => {
  event.preventDefault();          // the host opens its item instead
  openItem(event.detail.id);
});
```

- A mark is `{ id, label, kind, text?, step? }`. `label` is a page label; `step`, 0-based as in
  `open(label, step)`, puts it on one overlay step instead of the whole slide. A slide may carry
  several marks. `id` and `text` are the host's; `text` is shown as plain text.
- `kinds` is the legend, most important kind first: `name` is the word on tags and in the
  bar (default: `kind`), `tone` one of `neutral`, `info`, `success`, `warning`, `error` (default
  `neutral`), `style` either `tag` (default) or `hatch` (any other value counts as `tag`). A kind
  without an entry is named by itself in the neutral tone. `hidden: true`
  switches a kind off the first time the viewer meets it; after that the reader's switch stands,
  also when the legend is set again.
- A marked card has a strip down its left edge, a segment per kind, and in its caption an
  outlined tag with the name of its most important kind and the number of further marks ("open
  +1"); a small card a ring in that tone. A card with a shown mark of a `hatch` kind is also
  striped in that tone over its picture, with the kind's name in capitals in the middle (a small
  card: the stripes only), to say the slide is about to change; of several hatched kinds the
  most important names it. A change against an earlier version keeps the top edge and its
  filled word, so both can be on one card. The map draws a marked slide in its tone, half and
  half with a change. A pile, the tab of a folder and a folded heading show how many marks they
  hold, with a flag.
- With one mark, the tag fires `mark`; with several, it opens their list, where each entry
  fires it (`Esc` closes the list). In the lightbox the marks of the slide are tags too; a mark
  on a step shows on that step only, and pips beside the step count show which steps hold marks.
  With every overlay step shown as a tile, a mark on a step is on that tile only.
- The bar under the toolbar holds the marks, after the changes of a comparison: a flag,
  a switch per kind with its count ("2 open", "12 later"), "Only marked", previous and next mark,
  "Select" (the slides with shown marks), and "3 not in this PDF" for marks whose label or step
  the PDF does not have. The two groups are named apart; where the row is too narrow for both,
  the marks start a line of their own. The toolbar button of the bar carries the number of
  shown marks, open or closed; with marks but none shown, the flag stands without a number and
  the button's name and tooltip end with "12 marks switched off". Elements with
  `slot="marks-start"` appear before the marks, those with `slot="marks-actions"` at the end of
  the bar. `barOpen` closes the bar for the host (see [embedding](embedding.md)). With `m.marks = []` the bar stays and says "No
  marks"; with `null` (the default) nothing of the marks is shown or loaded.
- Setting `marks`, `kinds` or `hidden` again replaces what is shown without
  rendering a preview again; zoom, place, selection, search, folds and the lightbox stay. Marks
  stay through `reload()` and are placed on the new version by label.

The object that `use` returns has the members `marks`, `kinds`, and:

- `only`: show only the slides that carry shown marks. The reader switches it with "Only marked".
- `hidden`: the kinds switched off, readable and writable.
- `unplaced` (read-only): the marks whose label is no page label of the PDF, or whose step its
  slide does not have; `null` until the labels are known.
- `in(range)`: the marks on the slides of a range text (`'1:01-2:06'`, as `selection` takes it),
  all kinds, in document order, those on a step after those on the slide. A page that wants the
  marks of the selection calls `m.in(event.detail.text)` in its `selectionchange` listener.

It fires two events on the viewer element:

| Event | Detail | When |
|---|---|---|
| `mark` | `{ id, label, step, kind, tone, text }` | The reader activated a mark. Unless it is cancelled (`preventDefault()`), the viewer goes to the slide and rings it. |
| `markkinds` | `{ hidden }` | The kinds of marks switched off changed, by the reader or the host. `hidden` lists them in the order of the legend. |

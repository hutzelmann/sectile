# Lay marks over pages

A page that embeds the viewer lays what it knows about pages, such as review items, over them
as marks. Marks are an extension of the viewer, in `marks.js` beside `sectile.js`, where
[`sectile embed`](embedding.md) puts both (with a bundler: `sectile/marks`):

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
  event.preventDefault();          // your page opens its item instead
  openItem(event.detail.id);
});
```

## What you set

| Member | Meaning |
|---|---|
| `marks` | A list of `{ id, label, kind, text?, step? }`. `null` (the default): nothing of the marks is shown. |
| `kinds` | The legend, most important kind first: `{ kind, name?, tone?, style?, hidden? }`. |
| `hidden` | The kinds switched off. |
| `only` | Show only the pages that carry shown marks. |
| `unplaced` (read only) | The marks whose label or step the PDF does not have; `null` until the labels are known. |
| `in(range)` | The marks on the pages of a range text, such as `event.detail.text` of `selectionchange`. |

- **A mark:** `label` is a page label. `step`, from 0, puts the mark on one step of a slide
  instead of the whole slide. `id` and `text` are yours; `text` is shown as plain text.
- **A kind:** `name` is the word shown (default: `kind`). `tone` is `neutral` (default), `info`,
  `success`, `warning` or `error`. `style: 'hatch'` also stripes the picture, to say the page is
  about to change. `hidden: true` switches the kind off until the visitor switches it on.

Setting them again renders no preview again. Marks stay through `reload()` and are placed on the
new version by label.

## Events

| Event | Detail | When |
|---|---|---|
| `mark` | `{ id, label, step, kind, tone, text }` | The visitor activated a mark. Unless it is cancelled (`preventDefault()`), the viewer goes to the page. |
| `markkinds` | `{ hidden }` | The kinds switched off changed. |

## What the visitor sees

- A marked card has a strip down its left edge and a tag with the name of its most important
  kind ("open +1"). The tag fires `mark`; with several marks it opens their list.
- The enlarged page, the map, piles and folded headings show the marks too.
- The bar under the toolbar has a switch per kind with its count, "Only marked", previous and
  next mark, "Select", and the number of marks that are not in this PDF.

Elements with `slot="marks-start"` and `slot="marks-actions"` appear at the start and the end of
the marks in the bar. The element's property `barOpen` opens and closes the bar.

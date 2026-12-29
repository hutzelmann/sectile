# Embed the element

```sh
node bin/sectile.mjs embed path/to/site
```

This writes the folder `path/to/site/sectile` and prints two lines for the `<body>` of a page:

```html
<script type="module" src="sectile/sectile.js"></script>
<sectile-viewer src="deck.pdf" deep-links style="height: 80vh"></sectile-viewer>
```

- The element needs a height. `src` is read relative to the page.
- Serve the site over HTTP, the folder from the same origin as the page. It does not work from
  `file://`. Python's `http.server` is enough to try it.
- `.js` must come as JavaScript and `.wasm` as `application/wasm`.
- A server that answers range requests lets the first pages show before a large PDF has
  arrived.
- Without `Cache-Control` from the server, the browser may keep a PDF you replaced: call
  `reload('slides.pdf?v=<hash>')` and set `cache-key` to the same hash.
- Run the command again to update the folder. It keeps files it did not write, and leaves a
  folder `sectile` alone that is not its own. `--json` prints one line for scripts.
- The folder also holds `marks.js` for [marks](marks.md), `edit.js` for
  [editing sections](#let-readers-correct-the-sections), `watch.js` for the
  [comparison of versions](watch.md#compare-with-an-earlier-version) and `LICENSES.txt`.

With a bundler: build sectile, run `npm pack`, install the file it writes and `import 'sectile'`.
Name the PDF.js worker script in `worker-src` (`pdfjs-dist/build/pdf.worker.min.mjs`).

## Attributes

| Attribute | Values | Meaning |
|---|---|---|
| `src` | URL | The PDF. |
| `file-name` | text | The file name, where the address has none (`blob:`). Default: the last part of `src`. |
| `deck-title` | text | The title of [several PDFs](groups.md#in-your-own-page) shown as one. |
| `cache-key` | text | Names the PDF's content, such as a hash. With it, previews and text of the pages are kept in the browser for later visits, until "clear site data" for your site: mind shared computers. Change it when the PDF changes. |
| `worker-src` | URL | The PDF.js worker. Default: `pdf.worker.js` beside the script. |
| `deep-links` | flag | [Links to pages](#links-to-pages) in the address. |
| `link-fragment` | `own` (default), `query` | `query`: your page keeps its own place in the fragment, and the viewer uses what follows the first `?`. |
| `zoom` | number | Card width in CSS pixels. Default: as on the last visit. |
| `minimap` | `on`, `off` | The map at the start. Without it: the reader's choice in the settings, else `on`. A viewer narrower than 640 px shows none. |
| `appearance` | `device`, `light`, `dark` | The colours of the viewer: those of the system, or light or dark whatever the system says. At the start; without it: the reader's choice in the settings, else `device`, which is the viewer as before: it follows the system. |
| `button-words` | `on`, `off` | `on`: the buttons of the toolbar show their words where all of them fit on one row; the search box gets narrower for them, the zoom slider goes, and the buttons stand closer. At the start; without it: the reader's choice in the settings, else `off`. |
| `talk-line` | `on`, `off` | `off`: a presentation does not say beside its "Leave" button which page of how many is shown. At the start; without it: the reader's choice in the settings, else `on`. |
| `leaf-bookmarks` | `auto` (default), `title`, `heading`, `part` | What [bookmarks without children](any-pdf.md#bookmarks) are. |
| `structure` | `auto` (default), `labels`, `pages` | `pages`: every page is a card, also where [pages share a label](any-pdf.md#pages-and-page-labels). |
| `overlays` | `collapse` (default), `expand` | One card per page, or one per step of a page that builds up. |
| `no-read-titles` | flag | Do not [read titles from the pages](any-pdf.md#titles-read-from-the-pages). |
| `toc-numbers` | `slides` (default), `pages` | Beside a heading in the contents: the number of its cards, or the page it starts on. |
| `unmatched` | `hide`, `headings`, `grey` | The pages a search does not find: left out; left out with every heading kept, and a placeholder in a section without a match (where the PDF has no headings, as `hide`); or kept in the overview greyed. Without it: as the reader chose last in the search panel, else `hide`. |
| `plain-previews` | flag | Do not sharpen and darken small previews. |
| `related-only` | flag | Show only the selected pages and those linked with them. |
| `missing-features` | `show` (default), `hide` | Whether the viewer offers to [add sections](sections.md) to a PDF without them. |
| `host-sections` | flag | Hide the "Sections" button: your page offers it. |
| `host-saves` | text | Your page keeps sections that were added: the sentence that says how. The dialog then has no "Save as file", and says this sentence instead. |
| `no-download` | flag | Hide the download button. |
| `no-settings` | flag | Hide the gear and the panel of the [settings](#settings-of-the-reader). |

## Properties

Each attribute is also a property in camel case (`cacheKey`). These are properties only. A page
is addressed by its [page label](any-pdf.md#pages-and-page-labels), such as `12` or `2:14`;
`model.frames[i].label` has the label of each card.

| Property | Meaning |
|---|---|
| `sources` | [Several PDFs](groups.md#in-your-own-page) shown as one; wins over `src`. |
| `outline` | Headings that replace the PDF's bookmarks, from a [sections file](sections.md#where-the-file-is-read). |
| `pageTags` | [Tags](tags.md#in-your-own-page) added to pages of the PDF: `[{ name, pages }]`, pages by position from 0; `null` for none. |
| `model` (read only) | Pages and headings, as in [the model](#use-the-model-without-the-viewer); `null` until `loaded`. |
| `current` (read only) | [The page shown](#the-page-shown) enlarged, or `null`. |
| `selection` | The selected pages as range text: `'0:02-0:05, 1:03'`. |
| `place` | The card at the top of the grid, `{ slide, fraction, offset }`. Set it before `src`, and the grid opens there. |
| `paused` | `true` puts the viewer to rest while your page hides it: it draws and reads nothing and keeps its layout, also without a box (`display: none`). Set it to `false` after you show it again; it stands as it was left. |
| `barOpen` | Whether the bar under the toolbar, where extensions such as marks put their controls, is open. |
| `sectionsOffer` (read only) | What the sections dialog offers: `'add'`, `'answer'`, `'change'` or `null`. |
| `previews`, `readings` (read only) | Counts of what was rendered and read, for diagnostics. |

## Methods

| Method | Does |
|---|---|
| `goTo(pageLabel)` | Scrolls to the page and marks it. `false` when there is none, or before `loaded`. |
| `open(pageLabel, step?)` | Enlarges the page, without firing `select`. Returns as `goTo`. |
| `close()` | Closes the enlarged page. |
| `search(query)` | Sets the search. The result comes with `filter`. |
| `setZoom(width \| { columns })` | A card width, or columns that fill the row. |
| `linksOf(pageLabel)` | `{ to, from }`: labels of the pages it links to, and of those that link to it. |
| `reload(url?)` | Loads the PDF again and keeps zoom, place, selection, search and the enlarged page. A page is found again by label and title, and `loaded` and `ready` fire again. Resolves to `false` when the new version cannot be read; the old one then stays. |
| `notify(text)` | Shows a short note. |
| `openSections(change?)` | Opens the sections dialog, with `change` at the steps for a new answer; `false` where it offers nothing. |
| `focus()` | Moves the keyboard focus into the grid. From there `Tab` goes to a page. |
| `use(extension)`, `unuse(extension)` | See [extensions](extensions.md). |

For a list of PDFs, `renderCover(url, width)` gives the first page as a canvas, and
`probeCover(url, width)` gives `{ cover, problem }`, with `problem` one of `password`, `damaged`
or `unreadable`.

## Events

| Event | Detail | When |
|---|---|---|
| `loaded` | `{ title, frames, pages, model }` | The cards are there; pictures and headings may follow. `frames` and `pages` are counts. |
| `ready` | as `loaded` | All headings are known. |
| `select` | `{ frameIndex, step, pageIndex, pageLabel, title, readTitle }` | The visitor opened a page. `preventDefault()` keeps it from being enlarged. Indices count from 0; `title` is from a bookmark, `readTitle` from the page. |
| `pagechange` | [the page shown](#the-page-shown), or `null` | Another page is shown enlarged, or none any more. |
| `largeview` | `{ open }` | The enlarged page opened or closed. |
| `selectionchange` | `{ labels, text, frames }` | The selection changed. `text` is the range text. On a touch screen a finger held on a page selects it, so the event comes from there too. |
| `filter` | `{ query, count, total, unmatched }` | The search result changed: cards found, of all cards, and what becomes of the others (`hide`, `headings` or `grey`). |
| `outlinechange` | `{ given }` | The headings changed; `given`: they come from `outline`. |
| `outlinecheck` | `{ share, off, shift }` | The titles of `outline` were looked for on their pages: the share found, the pages not found, a shift that would fit better. |
| `sectionsanswer` | `{ text, names, undone, removed }` | The visitor added sections from an assistant's answer: all that was pasted, and the PDFs that got sections. `removed`: the sections given for the PDFs of `names` were removed. `undone`: the last of either was undone. |
| `bartoggle` | `{ open }` | The visitor opened or closed the bar under the toolbar. |

If your page closes the bar with `barOpen`, stop writing it once `bartoggle` fires: the visitor
chose. Elements with `slot="toolbar-start"` appear at the start of the toolbar.

## Let readers correct the sections

Off unless your page asks for it. Editing is an extension in `edit.js` beside `sectile.js`
(with a bundler: `sectile/edit`); a viewer without it shows nothing of it.

```js
import { editing } from './sectile/edit.js';

const edit = viewer.use(editing());
viewer.addEventListener('sectionsedit', ({ detail }) => keep(detail.name, detail.text));
```

The reader then finds **Edit**, a pencil beside the table of contents,
([what it offers](sections.md#correct-a-heading-yourself)), for every PDF; "Change sections"
moves into the line of editing, as **Sections** under **With AI**, and **Remove sections** from the
dialog to below the table of contents. Where a PDF has no sections, **Add sections** first
offers both ways, [by hand and with AI](sections.md).
The tag button stands in every PDF, with **Add tags**, **By hand** or **With AI**, in its panel
([tags of the reader's own](tags.md#add-your-own-tags)); while they edit, a tap on a touch
screen selects a page.
The PDF is never changed, and the viewer keeps nothing: after every change and every
undo it fires `sectionsedit`, once for each PDF touched, and your page keeps what it says.

| Detail of `sectionsedit` | |
|---|---|
| `change` | `rename`, `level`, `remove`, `start`, `title`, `sections` (they were removed), `tags`, or `undo` |
| `name`, `pages` | the PDF: its file name and page count |
| `title` | what the PDF is called among several PDFs, where that was set; else `null` |
| `outline` | its sections now, as for the property `outline`; `null`: its own bookmarks |
| `tags` | the tags added to its pages now, as for the property `pageTags`; those the PDF brings are not among them |
| `text` | both as the text of a [sections file](sections.md#the-sections-file) for this PDF |
| `undoable` | how many changes can still be undone |

Give the kept `outline` and `tags` (or the block of `text`) back when the PDF is shown again.
One step may touch several PDFs, such as a tag on pages of two: each gets its event with the
same `undoable`. What
`editing()` returns has `active`, `start()`, `stop()` and `undo()`. With
`editing({ afterDone: () => 'Not saved yet.' })` the viewer says a note of yours when the reader
ends editing after a change; return `null` for none.

## The page shown

`pagechange` and the property `current` say which page is enlarged or presented:

```js
viewer.addEventListener('pagechange', ({ detail }) => {
  document.title = detail ? `${detail.title ?? detail.readTitle ?? `Page ${detail.number}`} · Handout` : 'Handout';
});
```

| Field | Meaning |
|---|---|
| `frameIndex`, `step`, `pageIndex`, `pageLabel`, `title`, `readTitle` | As in `select`. |
| `number` | The number the page's card shows. |
| `source` | The PDF it is in: `{ index, name, title, page }`. |
| `headings` | The titles of the headings above it, the outermost first. |
| `mode` | `large` or `presentation`. |

- It fires on every move, on a step within a page and on a switch of `mode`, also for `open()`
  and `close()`.
- It bubbles and cannot be cancelled.
- It fires again for the same page when its read title or headings arrive later. After
  `reload()` it fires only if number, title or headings changed.
- A card prefers `readTitle` to a placeholder `title` such as "Slide 3". `calledBy(title,
  readTitle)`, exported by `sectile.js`, names a page as its card does.

## Links to pages

With `deep-links` the viewer keeps the page and the selection in the address,
`#p=<label>&sel=<ranges>`, and offers "copy link".

- An address with `#p=` goes to that page and marks it. It does not enlarge it.
- `open()` from script does not write the address.
- The viewer rewrites the address in place and adds no step to the history.

To have Back close the enlarged page, add the step yourself:

```js
let step = false;
viewer.addEventListener('largeview', ({ detail }) => {
  if (detail.open) { history.pushState(null, ''); step = true; }
  else if (step) { step = false; history.back(); }   // closed another way: take the step back
});
addEventListener('popstate', () => {
  if (step) { step = false; viewer.close(); }
});
```

## Your own buttons and the words

Links and buttons in the slot `toolbar-start` look like the viewer's own: an icon, named by
`aria-label` and `title`. While the reader has words on the buttons and they fit, the element has
the attribute `data-words`. To follow, put your word in the button and show it then:

```css
.word { display: none; }
sectile-viewer[data-words] > a:has(.word) { width: auto; gap: 6px; padding: 0 10px; }
sectile-viewer[data-words] .word { display: inline; }
```

## Settings of the reader

The gear in the toolbar opens the reader's settings: the appearance, the line of a
presentation, the map and the words on the buttons.
`appearance`, `talk-line`, `minimap` and `button-words` are what the viewer starts with, before what the browser remembers; the reader can still switch each for the visit, so set `no-settings` with them for a fixed behaviour.

What the reader chose is kept in the `localStorage` of your site, under these keys. They hold
numbers and the words `light` and `dark`: no name, no text and nothing else of a PDF.
"Reset settings" in the panel removes them, and nothing an [extension](extensions.md) keeps
(`sectile.<id>.…`).

| Key | Holds |
|---|---|
| `sectile.appearance` | `light` or `dark`; absent for the colours of the device |
| `sectile.talk-line`, `sectile.minimap`, `sectile.button-words` | `1` or `0`: the three switches |
| `sectile.unmatched` | `hide`, `headings` or `grey`: what becomes of the pages a search does not find |
| `sectile.zoom`, `sectile.zoom-fills` | the card width in pixels, and whether whole columns filled the row |
| `sectile.selection`, `sectile.changes` | `1` or `0`: the selection panel and the bar under the toolbar are open |
| `sectile.click-hint` | `1`: a mouse was told that a double click enlarges |

## Colours

Colours follow the system's light or dark setting. Set them with CSS custom properties on the
element; use `light-dark()` for a value per setting.

| Property | For |
|---|---|
| `--sectile-bg`, `--sectile-bar-bg` | the background; toolbar and panels |
| `--sectile-card`, `--sectile-card-border`, `--sectile-caption`, `--sectile-tile-shadow`, `--sectile-radius` | a card: surface, line, caption, shadow, corners |
| `--sectile-tray` | the surface behind a subsection |
| `--sectile-fg`, `--sectile-muted`, `--sectile-border`, `--sectile-hover` | text, quiet text, hairlines, hover |
| `--sectile-accent`, `--sectile-accent-fg` | what can be acted on; text on it |
| `--sectile-note`, `--sectile-note-fg` | the note below the grid; text on it |
| `--sectile-mark` | the page gone to |
| `--sectile-link-to`, `--sectile-link-from` | pages linked with the selection |
| `--sectile-chapter-0` to `--sectile-chapter-5` | the chapter backgrounds |
| `--sectile-map-slide`, `--sectile-map-view` | the map: a page, the part in view |
| `--sectile-lightbox-bg`, `--sectile-lightbox-fg` | the enlarged page |
| `--sectile-font` | the typeface |
| `--sectile-tone-neutral`, `-info`, `-success`, `-warning`, `-error` | [marks](marks.md) |
| `--sectile-change-changed`, `-added`, `-moved`, `-removed` | the [comparison of versions](watch.md#compare-with-an-earlier-version) |
| `--sectile-tag-<key>`, such as `--sectile-tag-exam` | one [tag](tags.md) |

## Keys

The viewer takes a key only while the focus is inside it. In the grid the arrows, `Home`, `End`,
the page keys and `Tab` are its own while the focus is on a page or a heading
([what they do](keys.md#from-page-to-page)); it marks such a key as used (`defaultPrevented`),
and your page still hears it. With the focus elsewhere in the viewer, and for every key held
with Alt or Meta, these keys do what the browser or your page does with them. `Tab` passes all
pages as one stop, so what follows the viewer in your page is a few presses away.

## Screen readers

The pages are a grid (`role="grid"`) of rows and cells; a selected page is a selected cell,
and each row says which of all rows it is. Headings stay headings, each in a row of its own.
Only the rows near the part in view are in the page, so heading navigation does not see the
whole PDF. The table of contents lists all headings.

## Use the model without the viewer

`sectile/reader` reads a PDF's pages and headings through PDF.js, in a browser or in Node:

```js
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildModel, readRawDocument } from 'sectile/reader';

const doc = await getDocument({ data }).promise;
const model = buildModel(await readRawDocument(doc));
model.frames;   // cards: label, pages (the steps of a page), title, heading
model.headings; // level, title, parent, frames
```

`sectile/core` is the same without PDF.js: `buildModel` from plain data, layout and search.

`sectile/watch` compares two versions by their titles and text. It is experimental and may
change in a later version.

```js
import { extractFrameText } from 'sectile/reader';
import { diffSlides, slideSignatures, summarizeChanges } from 'sectile/watch';

const texts = async (doc, model) => Promise.all(model.frames.map((frame) => extractFrameText(doc, frame.pages)));
const diff = diffSlides(
  slideSignatures(oldModel.frames, await texts(oldDoc, oldModel)),
  slideSignatures(model.frames, await texts(doc, model)),
);
diff.status;                                             // per card: same, changed, added, moved
summarizeChanges(diff, model.frames, oldModel.frames);   // counts and page labels
```

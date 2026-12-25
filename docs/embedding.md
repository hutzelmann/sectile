# Embed the element

```sh
node bin/sectile.mjs embed path/to/site
```

This writes the folder `path/to/site/sectile` with all the viewer needs, licences included
(`LICENSES.txt`), and prints the two lines for a page of the site:

```html
<script type="module" src="sectile/sectile.js"></script>
<sectile-viewer src="deck.pdf" deep-links style="height: 80vh"></sectile-viewer>
```

The element needs a height. Run the command again after an update of sectile: it replaces the
files it wrote and keeps any others in the folder. A folder `sectile` that it did not write (it
has no `sectile-embed.json`) it leaves alone, and says so. `--json` prints one line with
`folder`, `files`, `bytes`, `updated`, `sectile` (its version), `viewer` (a hash of the files) and
`html` (the two lines).

The page may lie anywhere: the element finds its worker, decoders, fonts and character maps
beside `sectile.js`, and reads `src` relative to the page. A page at `/board/` can load
`/sectile/sectile.js` with `src="/files/slides.pdf"`. Serve the folder from the same origin as
the page, `.js` files as JavaScript (browsers refuse module scripts of another type) and `.wasm`
as `application/wasm` (PDF.js falls back to scripts if not). `marks.js`, for [marks](marks.md),
and `watch.js`, to [compare versions](watch.md#compare-with-an-earlier-version), are in the
folder too.
A static server such as Python's `http.server` does: it answers no range requests, so the
viewer waits for the whole PDF (fine on the same machine), and it sends no `Cache-Control`, so
after a rebuild the browser may keep the old PDF. Call `reload()` with an address that names the
build, such as `reload('slides.pdf?v=<hash>')`, and set `cache-key` to the same hash.

In a project with a bundler, build sectile, run `npm pack` in it, add the file that writes to
your project (`npm install ../sectile/sectile-0.2.0.tgz`) and `import 'sectile'`: it registers
the element and uses your copies of `lit`, `pdfjs-dist` and `minisearch`. Name the PDF.js worker script in `worker-src`
(`pdfjs-dist/build/pdf.worker.min.mjs`), or put a copy named `pdf.worker.js` beside the script.

| Attribute | Values | Meaning |
|---|---|---|
| `src` | URL | The PDF. |
| `file-name` | text | The PDF's file name, for an address that has none, such as a `blob:` address: it names a PDF without a title, and a download is saved under it. Default: the last part of `src`. |
| `leaf-bookmarks` | `auto` (default), `title`, `heading`, `part` | Bookmarks without children as tile titles, as headings, or as parts of the page they point at. `auto` takes `title` when there is about one such bookmark per slide, `part` when there are more (an exercise sheet with several problems on a page: the page's card names them and the contents list them), `heading` when there are few. |
| `structure` | `auto` (default), `labels`, `pages` | What the pages of the PDF are. `labels`: consecutive pages with one page label are the steps of one slide. `pages`: every page is a slide. `auto` is `labels`. As a property it also takes a function that reads the structure itself (`StructureReader` of `sectile/core`). |
| `missing-features` | `show` (default), `hide` | Whether what the PDF cannot give is shown as not available, with a way to supply it ([PDFs without sections](sections.md)). |
| `overlays` | `collapse` (default), `expand` | One tile per slide, or one per page. |
| `zoom` | number | Tile width in CSS pixels. Default: the level of the last visit, else columns that fill the row. A width at which whole columns fill the row keeps the row filled when its width changes; `setZoom({ columns })` likewise. |
| `toc-numbers` | `slides` (default), `pages` | What the table of contents shows beside each heading: the number of its slides, or the label of the page it starts on, as PDF readers do. A page written by `pack` uses `pages`. |
| `empty-sections` | `hide` (default), `keep` | What a search does with sections that hold no match: remove them, or keep their headings with a placeholder slide. |
| `minimap` | `on`, `off` | Show or hide the map. Default: as on the last visit, else on (off in a narrow viewer). |
| `plain-previews` | flag | Show small previews as rendered. By default they are sharpened and darkened a little, which makes their text easier to read but changes colours slightly. |
| `related-only` | flag | While slides are selected, show only them and the slides linked with them. The reader switches it with "Only these" in the selection bar. |
| `deep-links` | flag | Read `#p=<label>` and `sel=<ranges>` from the address, keep them up to date as the reader opens and selects slides, offer "copy link". |
| `link-fragment` | `own` (default), `query` | With `deep-links`: whose the fragment of the address is. `own`: the viewer's, `#p=2:14&sel=0:02-0:05`. `query`: for a host page that keeps its own place in the fragment; the viewer leaves everything up to the first `?` alone and reads and writes its part after it, `#deck/handout.pdf?p=2:14&sel=0:02-0:05`. The host's router has to pass over what follows the `?`, and to keep it when the host rewrites the fragment. |
| `cache-key` | text | Names the content of the PDF, such as a hash of its bytes. With a key, previews, the text and the links of the pages are kept in the browser (IndexedDB) and taken from there on a later visit with the same key: nothing is rendered or read twice. Without one nothing is kept. Change the key when the bytes change. |
| `deck-title` | text | The title of a lecture of several PDFs, given in the property [`sources`](lectures.md#in-your-own-page), which wins over `src`. |
| `no-read-titles` | flag | Do not name slides by the heading read from them (see [Any PDF](any-pdf.md#titles-read-from-the-slides)). |
| `worker-src` | URL | The PDF.js worker script. Default: `pdf.worker.js` beside the script. |
| `no-download` | flag | Hide the download button. |
| `host-sections` | flag | Your page offers the way to change sections itself: the quiet "Sections" button is not shown. The button that says sections are missing stays. |

| Event | Detail | When |
|---|---|---|
| `loaded` | `{ title, frames, pages, model }` | The slides are shown. Headings may still follow on a slow connection. |
| `ready` | `{ title, frames, pages, model }` | All headings are known. |
| `outlinechange` | `{ given }` | The headings come from another outline; `given` is true for one that was set. |
| `outlinecheck` | `{ share, off, shift }` | The titles of a set outline were looked for on their pages: the share found, the pages of those not found, and a shift of all page numbers that would fit better. |
| `sectionsanswer` | `{ text, names, undone }` | The reader pasted an assistant's answer in the dialog "Add sections" and had it shown: all that was pasted (it may hold sections for PDFs that are not shown), and the file names of the PDFs shown that got sections. `undone` is true when the reader took it back. |
| `select` | `{ frameIndex, step, pageIndex, pageLabel, title, readTitle }` | A slide was opened (double click, Enter, tap). Cancel it (`preventDefault()`) to keep the lightbox closed and do something else. |
| `pagechange` | [the page shown](#the-page-shown), or `null` | Another page is shown enlarged or presented, or none any more. |
| `filter` | `{ query, count, total }` | The search result changed. |
| `selectionchange` | `{ labels, text, frames }` | The set of selected slides changed. `text` is the range text. |
| `largeview` | `{ open }` | The large view opened or closed. The viewer never touches the history of your page; to have Back close the large view, push a step when it opens and call `close()` on `popstate`. |
| `bartoggle` | `{ open }` | The reader opened or closed the bar under the toolbar with its button. Not fired when the host writes `barOpen`. |

### The page shown

`pagechange` says which page the reader has before them, and the property `current` (read only)
gives the same at any time. Both are `null` while only the overview is shown: scrolling there
tells nothing. To keep the title of your page in step:

```js
viewer.addEventListener('pagechange', ({ detail }) => {
  document.title = detail ? `${detail.title ?? detail.readTitle ?? `Page ${detail.number}`} · Handout` : 'Handout';
});
```

A card prefers `readTitle` to a `title` that is only a placeholder, such as "Slide 3";
`calledBy(title, readTitle)` of `sectile/core` names a page as its card does.

| Field | Meaning |
|---|---|
| `frameIndex`, `step`, `pageIndex`, `pageLabel`, `title`, `readTitle` | As in `select`. `pageIndex` counts through all PDFs shown. |
| `number` | The number the page's card shows. |
| `source` | The PDF the page is in: `{ index, name, title, page }`, with its place among `sources`, its file name, its title and the page within it, from 0. |
| `headings` | The titles of the headings above the page, the outermost first. |
| `mode` | `large` (enlarged in your page) or `presentation` (on the full screen). |

It fires when a page is opened, on every move (keys, click, a swipe, a typed number, a link on
the page, `open()`), on a step within a slide, on a switch between `large` and `presentation`,
and with `null` when the page is closed, also by `close()` when your page goes back in its
history. It does not fire on a resize, a zoom or a redraw. It fires again for the same page when
something in the detail arrives later: the title read from the page, or headings that are still
being read. After `reload()` it fires only if something a reader sees of the page changed, such
as its number, title or headings; a page that merely stands at another index does not, while
`current` has the new index. A change of the picture alone is not noticed. Loading another PDF
closes the page and fires `null`. An element you remove from your page fires `null` on itself,
which no longer reaches `document`. The event cannot be cancelled; it bubbles and is composed.

Methods: `use(extension)` and `unuse(extension)` (see [extensions](extensions.md)), `goTo(pageLabel)`, `setZoom(width | { columns })`, `open(pageLabel, step?)`, `close()`,
`search(query)`, `focus()`. Property `model` (read only): the slides and headings shown, or `null`. Property `selection`: the selected slides as range text, readable and
writable (`viewer.selection = '0:02-0:05, 1:03'`). Property `outline`: headings and titles that
take the place of the PDF's bookmarks, as `outlineOf` gives them; `null` for the PDF's own. Property `place`: the slide at the top of the
grid, `{ slide, fraction, offset }`, readable and writable, also before the PDF is read: set it,
then `src`, and the grid opens there. Properties `previews` and `readings` count what was
rendered and read and what came from the store; `previews` also counts the previews carried
over the last `reload()` and how many of them were confirmed, replaced, or are still `waiting`. `linksOf(pageLabel)` gives `{ to, from }`: the
labels of the slides a slide links to and of those that link to it.

`reload(url?)` loads the PDF again and swaps the new version in: the old grid stays until the
new one's slides and headings are known, the previews of slides found again stand in until
each is checked against the new version (only changed ones are drawn anew), and zoom, place, selection, search, folded sections and an open lightbox are
kept (a slide is found again by label and title, else by its title, else by its label). It
resolves to `false` when the new version cannot be read; the old one then stays and a note says
so. Pass a `url` when your server would answer the same address from a cache. `loaded` and
`ready` fire again. `notify(text)` shows a short note. `sectionsOffer` says what the dialog for sections offers now (`'add'`, `'answer'`, `'change'` or `null`), and `openSections()` opens it. Property `barOpen`: whether that bar (what extensions put there) is open, readable and writable,
also before the PDF is read. The bar is drawn when it is open and has something to hold.
Writing it opens or closes the bar as its toolbar button does, but is not kept as the reader's
choice: the next visit starts from what the reader last chose with the button. A host that
closes the bar at first, say while it holds only switched-off kinds of marks, should stop
writing it once `bartoggle` tells that the reader chose. Elements with `slot="toolbar-start"`
appear at the start of the toolbar; links and buttons there look like its tools.

For a list of PDFs, the library has `renderCover(url, width)`, the first page as a canvas with
the page count, and `probeCover(url, width)`, which gives `{ cover, problem }`: `problem` says why
there is no cover, `password`, `damaged` or `unreadable`.

Beside the reader's keys and search syntax ([keys](keys.md)), a host page can rely on the
following.

Only the headings near the viewport are in the page, so heading navigation of a screen reader
does not see the whole document. The table of contents lists all headings. The name of a group
is a heading of its level and stands before its slides in the page; the name repeated after a
line break is not a heading.

Colours and spacing follow the system's light or dark setting and can be set with CSS custom
properties on the element: `--sectile-bg`, `--sectile-card`, `--sectile-card-border`, `--sectile-tray`, `--sectile-radius`, `--sectile-fg`, `--sectile-muted`, `--sectile-bar-bg`,
`--sectile-border`, `--sectile-accent`, `--sectile-accent-fg`, `--sectile-mark`, `--sectile-gap`,
`--sectile-font`, `--sectile-lightbox-bg`, `--sectile-map-slide`, `--sectile-map-view`, `--sectile-link-to`, `--sectile-link-from`, `--sectile-change-changed`,
`--sectile-change-added`, `--sectile-change-moved`, `--sectile-change-removed`, the tones of
marks `--sectile-tone-neutral`, `--sectile-tone-info`, `--sectile-tone-success`,
`--sectile-tone-warning`, `--sectile-tone-error`, and the
six chapter backgrounds `--sectile-chapter-0` to `--sectile-chapter-5`. Each frame tag has a
colour derived from its key (see [Frame tags](tags.md)); `--sectile-tag-<key>`, such as
`--sectile-tag-grapnel`, sets another one.

## Use the model without the viewer

`sectile/reader` reads a PDF's structure through PDF.js without any DOM, in a browser or in Node:

```js
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildModel, readRawDocument } from 'sectile/reader';

const doc = await getDocument({ data }).promise;
const model = buildModel(await readRawDocument(doc));
model.frames;   // slides: label, pages (overlay steps), title, heading
model.headings; // sections: level, title, parent, frames
```

Two versions of a deck can be compared the same way:

```js
import { extractFrameText } from 'sectile/reader';
import { diffSlides, slideSignatures, summarizeChanges } from 'sectile/watch';

const texts = async (doc, model) => Promise.all(model.frames.map((frame) => extractFrameText(doc, frame.pages)));
const diff = diffSlides(
  slideSignatures(oldModel.frames, await texts(oldDoc, oldModel)),
  slideSignatures(model.frames, await texts(doc, model)),
);
diff.status;                                             // per slide: same, changed, added, moved
summarizeChanges(diff, model.frames, oldModel.frames);   // counts and page labels
```

This compares titles and text. The comparison of pictures needs a browser.

`sectile/core` is the same without PDF.js: `buildModel` from plain data, layout, zoom arithmetic
and the search index.

# sectile

Shows a large PDF, such as a lecture deck, as a zoomable grid of small previews with the PDF's
sections as headings between them.

- Bookmark depth N becomes heading level N. Bookmarks of single slides become the titles of
  their tiles.
- Overlay steps of a slide (pages that share a page label) fold into one tile.
- Slides are named by their PDF page label (`2:14`), never by a running number.
- Zoom from an overview to one slide per row. Double-click a slide to enlarge it; links on it
  work.
- Select slides as you select files (click, Ctrl+click, Shift+click). The selection is shown as a
  page range such as `0:02-0:05, 1:03`, in a bar with a copy button and in the address, ready to
  paste into another program.
- Table of contents, collapsible sections, links to single slides (`#p=2:14`).
- Select a slide to see its relations: slides it links to and slides that link to it are marked
  in the grid and in the map. "Only these" hides everything else.
- Typo-tolerant search over titles and slide text that reduces the grid to the matches, with
  `OR`, `-exclusion` and `"exact phrases"`.
- Each chapter has its own background colour, in the grid, the table of contents and the map, so
  the size of a chapter shows at a glance.
- A map of the whole deck at the right edge: headings as bars, slides as boxes, the visible part
  framed. Click or drag in it to move. Under a search it keeps the whole deck and shades the
  slides that do not match.
- No build step per deck and no server code: a static folder with the PDF beside it.

Status: first version. See [what is untested](#what-is-untested).

## Put a deck on Moodle

```sh
npm install
npm run build
node bin/sectile.mjs pack slides.pdf            # writes slides-sectile.zip
node bin/sectile.mjs pack slides.pdf sheets.pdf -o week3.zip
```

In Moodle: add a **File** resource, upload the zip, unzip it there (select the zip, "Unzip",
then delete the zip), select `index.html` and choose "Set main file". Under *Appearance* set
*Display* to "Open". Students then get the viewer when they open the resource.

The first PDF becomes `deck.pdf` and is shown by default. Further PDFs keep their names and open
with `index.html?file=sheets.pdf`. Only PDFs in the same folder can be opened this way.

The same folder works on any web server that serves static files. It does not work from
`file://`.

## Embed the element

```html
<script type="module" src="sectile.js"></script>
<sectile-viewer src="deck.pdf" deep-links style="height: 80vh"></sectile-viewer>
```

Copy `sectile.js`, `pdf.worker.js` and the folders `wasm`, `standard_fonts` and `iccs` from
`dist/standalone/` beside your page. The element needs a height.

In a project with a bundler, `import 'sectile'` registers the element and uses your copies of
`lit`, `pdfjs-dist` and `minisearch`. Name the PDF.js worker script in `worker-src`
(`pdfjs-dist/build/pdf.worker.min.mjs`), or put a copy named `pdf.worker.js` beside the script.

| Attribute | Values | Meaning |
|---|---|---|
| `src` | URL | The PDF. |
| `leaf-bookmarks` | `auto` (default), `title`, `heading` | Bookmarks without children as tile titles or as headings. `auto` takes `title` when there is about one such bookmark per slide. |
| `overlays` | `collapse` (default), `expand` | One tile per slide, or one per page. |
| `zoom` | number | Tile width in CSS pixels. Default: the level of the last visit, else columns that fill the row. |
| `empty-sections` | `hide` (default), `keep` | What a search does with sections that hold no match: remove them, or keep their headings with a placeholder slide. |
| `minimap` | `on`, `off` | Show or hide the map. Default: as on the last visit, else on (off in a narrow viewer). |
| `plain-previews` | flag | Show small previews as rendered. By default they are sharpened and darkened a little, which makes their text easier to read but changes colours slightly. |
| `related-only` | flag | While slides are selected, show only them and the slides linked with them. The reader switches it with "Only these" in the selection bar. |
| `deep-links` | flag | Read `#p=<label>` from the address, keep it up to date, offer "copy link". |
| `worker-src` | URL | The PDF.js worker script. Default: `pdf.worker.js` beside the script. |
| `no-download` | flag | Hide the download button. |

| Event | Detail | When |
|---|---|---|
| `loaded` | `{ title, frames, pages, model }` | The slides are shown. Headings may still follow on a slow connection. |
| `ready` | `{ title, frames, pages, model }` | All headings are known. |
| `select` | `{ frameIndex, step, pageIndex, pageLabel, title }` | A slide was opened (double click, Enter, tap). Cancel it (`preventDefault()`) to keep the lightbox closed and do something else. |
| `filter` | `{ query, count, total }` | The search result changed. |
| `selectionchange` | `{ labels, text, frames }` | The set of selected slides changed. `text` is the range text. |

Methods: `goTo(pageLabel)`, `setZoom(width | { columns })`, `open(pageLabel, step?)`, `close()`,
`search(query)`, `focus()`. Property `selection`: the selected slides as range text, readable and
writable (`viewer.selection = '0:02-0:05, 1:03'`). `linksOf(pageLabel)` gives `{ to, from }`: the
labels of the slides a slide links to and of those that link to it.

Only the headings near the viewport are in the page, so heading navigation of a screen reader
does not see the whole document. The table of contents lists all headings.

Colours and spacing follow the system's light or dark setting and can be set with CSS custom
properties on the element: `--sectile-bg`, `--sectile-card`, `--sectile-card-border`, `--sectile-radius`, `--sectile-fg`, `--sectile-muted`, `--sectile-bar-bg`,
`--sectile-border`, `--sectile-accent`, `--sectile-accent-fg`, `--sectile-mark`, `--sectile-gap`,
`--sectile-font`, `--sectile-lightbox-bg`, `--sectile-map-slide`, `--sectile-map-view`, `--sectile-link-to`, `--sectile-link-from`, and the
six chapter backgrounds `--sectile-chapter-0` to `--sectile-chapter-5`.

Search syntax, also explained in the panel at the search box:

| Query | Finds |
|---|---|
| `rye bread` | slides with both words, in any order; small typos are fine |
| `rye OR wheat`, `rye \| wheat` | slides with one of them; `OR` joins the terms next to it |
| `-exam` | leaves out slides with this word (no typo tolerance) |
| `"rye bread"` | exactly these words, side by side |
| `rye OR wheat flour -"old version"` | (rye or wheat) and flour, without that phrase |

Mouse: click selects, Ctrl+click adds or removes, Shift+click extends, double click opens. A tap
with a finger opens. On a focused card: `Enter` opens, `Space` selects, `Shift+Space` extends;
`Ctrl+A` selects all slides shown, `Esc` clears the selection.

Keys: `+` `-` zoom, `/` search, `Esc` clear search. In the lightbox: `←` `→` step, `↑` `↓`
slide, `Home` `End`, `Esc` close. Ctrl+wheel and pinch zoom the grid.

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

`sectile/core` is the same without PDF.js: `buildModel` from plain data, layout, zoom arithmetic
and the search index.

## Develop

```sh
npm test            # unit tests (Vitest); generates the fixture PDFs first
npm run build       # type check, library in dist/lib, standalone folder in dist/standalone
npm run test:ui     # smoke tests in Chromium and Firefox (Playwright)
npm run serve       # http://127.0.0.1:4173/ with the fixture decks; ?file=sheet.pdf
node test/serve.mjs 4173 <folder>   # also serve the PDFs of a folder, read-only
node test/decks.mjs <file.pdf> ...  # how sectile reads real PDFs
node test/perf.mjs <url>            # loading and scrolling times
node test/serve.mjs 4180 --only test/lab node_modules/pdfjs-dist/build <folder with PDFs>
                                    # then /readability.html: ways of rendering previews, side by side
```

`test/moodle/` holds a local Moodle in podman and a script that checks the viewer inside it; see
its README.

Requirements, decisions and measurements live in OpenSpec: `openspec/changes/viewer-v1/`
(`proposal.md`, `design.md`, `specs/`, `tasks.md`).

Layout: `src/core` (model, layout, zoom, search; no DOM, no PDF.js), `src/pdf` (PDF.js adapter:
structure, text, previews), `src/ui` (Lit elements), `standalone/` (the page for Moodle),
`bin/sectile.mjs` (pack).

## What is untested

- Safari and real phones. The smoke tests run in Chromium and Firefox, including a phone-sized
  viewport with touch. Pinch zoom is written for touch events and Safari's gesture events but
  was not tried on a device.
- PDFs that need the JPEG 2000 or JBIG2 decoders, and PDFs with CJK fonts that are not embedded
  (the CMaps are not shipped).
- Moodle versions other than 5.0, and a Moodle behind a proxy that strips range requests. The
  viewer then still works but waits for the whole PDF.

## Licence

MIT, see `LICENSE`. The standalone folder includes PDF.js (Apache-2.0), Lit (BSD-3-Clause) and
MiniSearch (MIT).

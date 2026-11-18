# sectile

Shows a large PDF, such as a lecture deck, as a zoomable grid of small previews with the PDF's
sections as headings between them.

- Bookmark depth N becomes heading level N. Bookmarks of single slides become the titles of
  their tiles.
- Overlay steps of a slide (pages that share a page label) fold into one tile.
- Slides are named by their PDF page label (`2:14`), never by a running number.
- Zoom from an overview to one slide per row. Click a slide to enlarge it; links on it work.
- Table of contents, collapsible sections, links to single slides (`#p=2:14`).
- Typo-tolerant search over titles and slide text that reduces the grid to the matches.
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
| `deep-links` | flag | Read `#p=<label>` from the address, keep it up to date, offer "copy link". |
| `worker-src` | URL | The PDF.js worker script. Default: `pdf.worker.js` beside the script. |
| `no-download` | flag | Hide the download button. |

| Event | Detail | When |
|---|---|---|
| `ready` | `{ title, frames, pages, model }` | All headings are known. Slides are shown earlier. |
| `select` | `{ frameIndex, step, pageIndex, pageLabel, title }` | A slide was activated. Cancel it (`preventDefault()`) to keep the lightbox closed and do something else. |
| `filter` | `{ query, count, total }` | The search result changed. |

Methods: `goTo(pageLabel)`, `setZoom(width | { columns })`, `open(pageLabel, step?)`, `close()`,
`search(query)`.

Colours and spacing follow the system's light or dark setting and can be set with CSS custom
properties on the element: `--sectile-bg`, `--sectile-fg`, `--sectile-muted`, `--sectile-bar-bg`,
`--sectile-border`, `--sectile-accent`, `--sectile-accent-fg`, `--sectile-mark`, `--sectile-gap`,
`--sectile-font`, `--sectile-lightbox-bg`.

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

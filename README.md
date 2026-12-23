# sectile

Shows a large PDF, such as a lecture deck, as a zoomable grid of small previews with the PDF's
sections as headings between them.

- The bookmarks give the headings: the top ones are chapters, those below them sections, deeper
  ones subsections. Bookmarks of single slides become the titles of their tiles.
- Chapters may be wrapped in parts. A part is a heading without a number whose sub-headings are
  numbered as chapters ("1.", "12."); its chapters, and chapters beside it at the top, are
  chapters all the same, and their sections sections. A part is shown as a quiet divider above
  its first chapter: its name in small capitals with a thin rule, on the plain background. It
  is a heading: click it to fold the part. A deck looks the same with and without parts.
- Chapters and sections have a row of their own. A subsection with slides of
  its own and no sub-headings is a group: it takes no row. Its slides follow the ones before
  them in the same row, on a lighter surface under the group's name, and go on in the next row
  where the row ends, so a lecture with a few slides per concept leaves no places empty.
- Overlay steps of a slide (pages that share a page label) fold into one tile.
- Slides are named by their PDF page label (`2:14`), never by a running number.
- Zoom from an overview to one slide per row. Double-click a slide to enlarge it; links on it
  work. When whole columns fill the row, they keep filling it as the contents, the map or the
  window change its width, with as many columns as come closest to the chosen size. Large
  slides lose a column rather than shrink: two columns become one when the contents open.
- Present: the button in the corner of an enlarged slide, or `F`, shows the slide alone on the
  full screen, with the keys you know from PowerPoint. `Esc` leads back. A rebuild of the PDF does
  not end the presentation.
- Select slides as you select files (click, Ctrl+click, Shift+click). A button in the toolbar
  shows how many are selected; it opens a panel with the selection as a page range such as
  `0:02-0:05, 1:03` and a copy button, ready to paste into another program. The panel stays
  closed until you open it, and open until you hide it. The range is in the address too.
- Table of contents, collapsible sections, links to single slides (`#p=2:14`). The contents
  indent by what a heading is, so all chapters align, in a part or not; a part is a label
  above its chapters, and the bar at the top names it before the chapter. Each entry of the
  contents ends with the number of slides below its heading, the same number as beside the
  heading in the grid. A folded group
  is a pile in one place: one of its slides on top, with its pages and their number
  below. That slide is the group's first with a bookmark of its own, so an overview that a slide
  template inserts at the start of a section stays below, unless another slide shows clearly
  more picture, so a folded lecture shows its figures. A jump to a group rings it.
- "About this PDF" (ⓘ) gives the PDF's title and file size and a table with a row per chapter:
  its sections, subsections (of all depths), slides and pages, and the totals. In a deck with
  parts, each part has a muted row above its chapters with their sums; it does not count in the
  totals.
  Slides before the first chapter, or after the last, have a row of their own. A PDF with a
  single chapter gets a row per section instead, and so on down. A column shows only when it
  holds something: a handout, one page per slide, has no Pages. A PDF without bookmarks gets one
  line, "5 slides". Click a row to go to its chapter. The numbers are those of the whole PDF,
  whatever is searched or folded. The size is the length the server reports for the PDF (or,
  without one, that of the whole file once it is loaded), and the download button names it too:
  "Download PDF (20.5 MB)".
- One button folds more with each use: first the slides into piles, where they are, then all
  sections, then it opens everything and brings back the slide you were at. In the first step
  every group becomes its pile, and the slides a section or subsection holds itself
  become one pile without a name, before the piles of its groups. A section whose slides then
  all lie in piles has no row of its own: its piles lie side by side in one folder in the
  chapter's colour, with the section's name and number of slides on the folder's tab, and the
  folders of a chapter follow its own slides (such as its title slide, which stays open) in the
  same rows. A folder starts in the rest of a row when its piles fit there or at least two
  places are left, and goes on in the next row; where it does not go on below its own start,
  its name stands above it again, set back. A single place that cannot hold a section stays
  free. In a folder a group
  has no name above its pile: its caption names it, where a slide shows its title, and its
  tooltip gives its pages. Click a pile, or reach it with Tab and press Enter, to open it; the
  section then gets its heading row back. Its name on the tab opens the whole section. Its
  heading puts it back into its folder, beside what stands before it, as does folding again the
  one group you opened. Chapters keep their rows, and fold on their headings as before. A PDF whose bookmarks are all of depth 1 has the last two steps only.
  The button stops at the chapters: with all sections folded, the chapters' headings and the
  dividers of the parts remain. A part folds on its divider only, and opening everything opens
  it again.
- Select a slide to see its relations: slides it links to and slides that link to it are marked
  in the grid and in the map. "Only these" hides everything else.
- Typo-tolerant search over titles and slide text that reduces the grid to the matches, with
  `OR`, `-exclusion` and `"exact phrases"`.
- Frame tags, where the PDF carries them (see [Frame tags](#frame-tags)): `#exam` finds the
  slides tagged as exam tasks, `-#grapnel` leaves out the Grapnel walkthroughs. A tag button
  beside the search box opens the tag chips with live counts; a list of tags while typing `#`;
  pins that mark a tag's slides with a coloured edge without filtering the grid.
- Each chapter has its own background colour, in the grid, the table of contents and the map, so
  the size of a chapter shows at a glance. Where chapters are wrapped in parts (a heading without
  a number whose sub-headings are numbered "1.", "2.", …), the colours still go by chapter, across
  the parts; a part itself has no colour.
- A map of the whole deck at the right edge: headings as bars, slides as boxes, the visible part
  framed. Click or drag in it to move. Under a search it keeps the whole deck and shades the
  slides that do not match.
- Compare with an earlier version of the same PDF: slides that changed, are new or moved are
  flagged, removed ones listed, and a changed slide can be seen before and after.
- A page that embeds the viewer can lay marks of its own over slides (an open review item, an
  idea for later), name their kinds and colours, and learn which mark the reader activates.
- `sectile watch` shows a build folder, updates the page when a PDF is rebuilt and flags what
  the build changed.
- No build step per deck and no server code: a static folder with the PDF beside it.

Status: first version. See [what is untested](#what-is-untested).

## Try it in the browser

The web page opens PDFs from your own device, with a button or by dragging them onto it. Several
PDFs of a course are listed on shelves, as cards with their first page; one at a time is open in
the viewer, and the toolbar switches between them. The files stay on the device: nothing is
uploaded, and a reload forgets them, so you add them again. Its address is added here when the
page is published.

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

```sh
node bin/sectile.mjs pack crs-handout.pdf --keep-name \
  --back 'https://moodle.example.org/course/view.php?id=7' --back-label Course --json -o handout.zip
```

- `--keep-name` keeps the first PDF's name too, so students download `crs-handout.pdf`,
  and `index.html` opens it by default.
- `--back` puts a link at the start of the toolbar, an arrow named by `--back-label`: with
  *Display* "Open" the viewer fills the window, and this is the way back to the course.
- `--outside` (with `--outside-label`, default "Open in browser") names a link out for a page shown
  inside a frame. The Moodle app shows an HTML resource in a frame at most 768 pixels wide, where
  the link back would fail. A framed page shows no link back; with `--outside` it shows this link
  in its place, which opens outside the frame: from the app in the system browser, in a browser in
  a new tab. The resource's own `mod/resource/view.php?id=…` is a good address.
- Every packed PDF gets its SHA-256 as `cache-key`, so a student's second visit takes the
  previews and texts from the browser instead of rendering them again. A new PDF has a new key.
- `--json` prints one line for scripts that upload the zip: `zip`, `bytes`, `files`, `sha256`
  (of the zip), `pdf` (`name`, `sha256`, `bytes` of the first PDF), `pdfs`, `sectile` (version
  and commit, `.dirty` when `src`, `standalone` or `bin` have changes) and `viewer`, a hash of the
  viewer's files without PDF and settings: it changes exactly when a new viewer would be uploaded.

`pack` writes these settings into `index.html` as JSON (`<script id="sectile-pack">`). Such a page
is for reading: its table of contents gives the page each heading starts on, as PDF readers do,
not the number of its slides.

The same folder works on any web server that serves static files. It does not work from
`file://`.

## Watch a build folder

While you work on a deck, keep it open as an overview that follows your builds:

```sh
npm install
npm run build
node bin/sectile.mjs watch path/to/build-folder          # prints http://127.0.0.1:4178/
node bin/sectile.mjs watch deck.pdf --port 4300 --open   # one file
node bin/sectile.mjs watch build --base released         # also compare with released/<name>.pdf
```

The address shows the PDFs of the folder on shelves, one per course, as cards with their first
page. Each shelf is a tray, and trays stand side by side where they fit. A shelf holds the PDFs whose names share a prefix up to a `-` or `_`, or one whole name that another
continues after a space (`talk.pdf` and `talk with answers.pdf`): `crs-handout.pdf`,
`crs-sheets.pdf` and `crs-solutions.pdf` make the shelf "crs", and `crs-lab-sheets.pdf`
with `crs-lab-handout.pdf` the shelf "crs-lab". The rest of the name is the kind, and the card
says it ("Handout", "Instruction reference"). The shelf is named by the PDFs' Keywords (from
`\hypersetup{pdfkeywords=…}`), with Title and Subject beside it; without Keywords by the prefix.
Names that share nothing go on a last shelf, "Other PDFs". The list is named after the git
repository that holds the folder ("course · PDFs" in the tab), or else after the folder;
`--title <name>` names it yourself.

The shelves keep their order, alphabetical by prefix, and a build moves nothing: a card built
within the hour is tinted, and its shelf says "built 5 min ago". Within a shelf a PDF without a kind comes first, then
the kinds alphabetically; `--kinds sheets,handout,…` sets your own order, and `--kinds lecture`
stands for `presentation, handout, slides, notes, sheets, exercises, solutions`. A card is drawn as a pile of pages: the PDF with
the most pages in the folder 14 px thick, the others by the cube root of their share (for 1083,
502, 87 and 21 pages: 14, 11, 6 and 4 px), which also tells a presentation from its handout.
Under its kind a card says when the PDF was built, its pages, the size of its file and how
often it was rebuilt: "5 min ago · 1204 pages · 20.5 MB · 2 rebuilds".

Choose a PDF, or "Follow latest build" (`/?follow`), which shows whichever PDF was built last
and changes to the next one you build. On the page of a PDF the toolbar begins with the way
around the folder: the button with four cards leads back to the list, where the card of the PDF
you came from is shown and outlined for a moment; then the PDF shown, by course and kind
("CRS › Presentation"), a menu of the folder's PDFs by course with the switch "Follow
builds"; then how long ago it was built, or "Following builds". The tab names the PDF the same
way ("CRS Presentation"). When a PDF is rebuilt, the page takes the
new version without a blank screen and keeps zoom, place, selection, search and folded sections.
The slides keep their previews: each is checked against the new version in the background,
the ones in view first, and only those that changed are drawn anew ("checking 12" in the
search box while that runs).
A note says what the build did ("Rebuilt: 3 changed, 1 new"), and the slides are flagged:
a coloured strip and a word on the card, the same colours in the map, counts in a bar under the
toolbar with "Only changes", previous and next change, "Select" (the page range of all changed
slides, ready to copy) and the list of removed slides. Double-click a changed slide and press
`B` to see it before and after.

The bar reads as a sentence: "Changes [in the last build ▾]: 2 changed, 1 new …". The menu
says what the slides are measured against, each choice with its time:

- **in the last build** (default): what your last build changed. Before the first build of the
  session the bar says "none yet".
- **since you marked as seen**: "Mark as seen" at the end of the bar makes what you see the
  point of comparison, like "mark as read" in mail. The flags clear, and later builds add up
  until you mark again.
- **since the start of the session**: everything since `watch` was started.
- **since the build of 14:20**, …: an older build that is still kept.
- **against the base folder** (default with `--base`): the PDF of the same name in that folder.

The last line of the menu, "Forget earlier builds", forgets the earlier builds and the state
marked as seen: what you see becomes the start, and nothing counts as changed until the next
build. Your choice lasts through reloads in the same tab. Times are told roughly ("just now",
"5 min ago", "8h ago", "3d ago"); the exact time is in the tooltip.

With `--spotlight <program>` the lightbox dims what did not change on a changed slide, in
Before and in After, so the change stands out; `S` or "Spotlight" turns that off until the page is loaded again. Places that
only moved are lit half. sectile does not find these places itself: the program does, called as
`<program> regions <before.pdf> <page> <page> <after.pdf> <page> <page>` and answering in JSON
(see `sectile watch --help`). Any program with that interface works. An
embedding page can do the same without the server: set `viewer.spotlight` to a function that
returns the regions for a page pair.

The page keeps what it renders in the browser, under the SHA-256 of each PDF's bytes: first
pages, previews, texts and links. Back on the list, or back in a deck, nothing that did not change
is rendered again: on the reference folder the list takes 0.2 s instead of 3 s, and a deck of
1083 pages is searchable after 0.4 s instead of 4 s. A deck also opens where you left it in the
same tab. What is kept stays below 500 MB in the browser's profile; the PDFs used longest ago go
first, and "clear site data" for the page's address empties it.

This is a working view, not a history. The server keeps, for each PDF, the state at its start,
the last 8 builds (`--keep N`) and the state marked as seen, as copies in a temporary folder; older
builds fall out, and everything is deleted when the server stops. Your course repository's git
is the history. A rebuild that writes the same bytes is no build. A PDF is taken up once it has
not changed for half a second (`--quiet <ms>`) and ends like a PDF, so a file that is still being
written is never shown. A state that follows the one before within three seconds
(`--merge <seconds>`, 0: never) belongs to the same build and takes its place: the page loads it,
and the comparison never sees the one in between.

Slides are matched by their title and text, not by position or page label, so one inserted
slide does not flag all that follow; the page labels printed on slides are left out of the
comparison. Renumbered citations do not count either: a new reference early in the deck turns
`[41]` into `[42]` on every later slide and on the reference slides, which is no change of
those slides. A citation that gains a reference, `[41]` to `[41, 42]`, is a change, and so is
a number in brackets that hangs on a word, such as `key[0]`. Slides with equal text are compared by a small rendering, which finds a replaced
figure. When more than a third of the slides changed, the bar says "Most of this deck changed"
and cards and map carry no flags until you switch on "Only changes".

The server listens on 127.0.0.1 only, serves nothing but the viewer and the PDFs of the folder,
and never writes into the watched folder or the base folder. The copies take as much room as
the PDFs: a folder of 100 MB needs 100 MB at the start and more with every rebuilt deck.

### Recipes

The server knows PDFs, no authoring tool. A build that takes long between two states of its PDF
says when it is over, with a file it writes last (`--done`) or one that exists while it runs
(`--busy`). `{name}` stands for the PDF's name without `.pdf`, and the files are looked for from
the folder `watch` is run in. What lies in the watched folder when `watch` starts is shown anyway.

**latexmk** writes a whole PDF after each pass of the typesetter, and an early pass can differ
from the final one (TikZ pictures placed with `remember picture` jump, references are missing).
It writes its `.fdb_latexmk` last:

```sh
latexmk -pdf -auxdir=build/aux -outdir=build deck.tex
node bin/sectile.mjs watch build --done 'build/aux/{name}.fdb_latexmk'
```

A build that is killed leaves its PDF newer than that file; it is then not shown until the next
build ends.

**A build of several tools**, such as one that writes a PDF and then rewrites it to add
bookmarks, needs nothing when the steps follow each other within three seconds. With longer
gaps, mark the build yourself:

```sh
node bin/sectile.mjs watch build --busy .building
touch .building && ./build.sh; rm .building
```

## Embed the element

```html
<script type="module" src="sectile.js"></script>
<sectile-viewer src="deck.pdf" deep-links style="height: 80vh"></sectile-viewer>
```

Copy `sectile.js`, `pdf.worker.js` and the folders `wasm`, `standard_fonts` and `iccs` from
`dist/standalone/` beside your page. The element needs a height.

They need not lie beside the page: the element finds the worker and the folders beside
`sectile.js`, wherever that lies on the site, and reads `src` relative to the page. A page at
`/board/` can load `/deck/sectile.js` with `src="/files/slides.pdf"`. Serve them from the same
origin as the page, `sectile.js` and `pdf.worker.js` as JavaScript (browsers refuse module
scripts of another type) and `.wasm` as `application/wasm` (PDF.js falls back to scripts if
not). `index.html` and `page.js` are the standalone page's and are not needed; `watch.js` only to
compare versions (below).
A static server such as Python's `http.server` does: it answers no range requests, so the
viewer waits for the whole PDF (fine on the same machine), and it sends no `Cache-Control`, so
after a rebuild the browser may keep the old PDF. Call `reload()` with an address that names the
build, such as `reload('slides.pdf?v=<hash>')`, and set `cache-key` to the same hash.

In a project with a bundler, `import 'sectile'` registers the element and uses your copies of
`lit`, `pdfjs-dist` and `minisearch`. Name the PDF.js worker script in `worker-src`
(`pdfjs-dist/build/pdf.worker.min.mjs`), or put a copy named `pdf.worker.js` beside the script.

| Attribute | Values | Meaning |
|---|---|---|
| `src` | URL | The PDF. |
| `file-name` | text | The PDF's file name, for an address that has none, such as a `blob:` address: it names a PDF without a title, and a download is saved under it. Default: the last part of `src`. |
| `leaf-bookmarks` | `auto` (default), `title`, `heading`, `part` | Bookmarks without children as tile titles, as headings, or as parts of the page they point at. `auto` takes `title` when there is about one such bookmark per slide, `part` when there are more (an exercise sheet with several problems on a page: the page's card names them and the contents list them), `heading` when there are few. |
| `structure` | `auto` (default), `labels`, `pages` | What the pages of the PDF are. `labels`: consecutive pages with one page label are the steps of one slide. `pages`: every page is a slide. `auto` is `labels`. As a property it also takes a function that reads the structure itself (`StructureReader` of `sectile/core`). |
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
| `worker-src` | URL | The PDF.js worker script. Default: `pdf.worker.js` beside the script. |
| `no-download` | flag | Hide the download button. |

| Event | Detail | When |
|---|---|---|
| `loaded` | `{ title, frames, pages, model }` | The slides are shown. Headings may still follow on a slow connection. |
| `ready` | `{ title, frames, pages, model }` | All headings are known. |
| `select` | `{ frameIndex, step, pageIndex, pageLabel, title }` | A slide was opened (double click, Enter, tap). Cancel it (`preventDefault()`) to keep the lightbox closed and do something else. |
| `filter` | `{ query, count, total }` | The search result changed. |
| `selectionchange` | `{ labels, text, frames }` | The set of selected slides changed. `text` is the range text. |
| `bartoggle` | `{ open }` | The reader opened or closed the bar under the toolbar with its button. Not fired when the host writes `barOpen`. |

Methods: `goTo(pageLabel)`, `setZoom(width | { columns })`, `open(pageLabel, step?)`, `close()`,
`search(query)`, `focus()`. Property `selection`: the selected slides as range text, readable and
writable (`viewer.selection = '0:02-0:05, 1:03'`). Property `place`: the slide at the top of the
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
`ready` fire again. `notify(text)` shows a short note. Property `barOpen`: whether that bar (changes, and what extensions put there) is open, readable and writable,
also before the PDF is read. The bar is drawn when it is open and has something to hold.
Writing it opens or closes the bar as its toolbar button does, but is not kept as the reader's
choice: the next visit starts from what the reader last chose with the button. A host that
closes the bar at first, say while it holds only switched-off kinds of marks, should stop
writing it once `bartoggle` tells that the reader chose. Elements with `slot="toolbar-start"`
appear at the start of the toolbar; links and buttons there look like its tools.

For a list of PDFs, the library has `renderCover(url, width)`, the first page as a canvas with
the page count, and `probeCover(url, width)`, which gives `{ cover, problem }`: `problem` says why
there is no cover, `password`, `damaged` or `unreadable`.

### Compare with an earlier version

The comparison is an extension of the viewer, in `watch.js` beside `sectile.js`:

```js
import './sectile.js';
import { changes } from './watch.js';

const viewer = document.querySelector('sectile-viewer');
const compare = viewer.use(changes());
compare.base = 'slides-before.pdf';
```

The object that `use` returns has these members:

- `base`: the address of an earlier version of the same PDF, or `null`. The viewer loads it in
  the background, after the slides are shown, and flags what changed. Without it nothing is
  compared and nothing is loaded.
- `only`: show only the slides that changed, are new or moved. The reader switches it with
  "Only changes".
- `result` (read-only): the detail of the last `changes` event, or `null`.
- `baseCacheKey`: as `cache-key`, for the version in `base`, including the small pictures the
  comparison takes of its slides.
- `spotlight`: tells where a changed slide differs from its earlier version, for the lightbox
  to dim the rest; `null`: the button is not there.

`changes({ normalize })` takes a function that says what else in a slide's text is no change; it
replaces the masking of citation numbers. The extension fires `changes` on the viewer element:

| Event | Detail | When |
|---|---|---|
| `changes` | `{ counts, changed, added, moved, removed, base, complete, mostlyChanged }` | The comparison with `base` has a result. `changed`, `added`, `moved` are page labels; `removed` lists `{ label, title, after }` of the earlier version. It fires once for the comparison by text (`complete: false`) and again when the pictures are compared too. |

In the bar, elements with `slot="changes-start"` appear at the start, before the counts, and
those with `slot="changes-actions"` at the end.

### Lay marks over a deck

A host page that knows something about slides, such as review items or ideas, lays it over the
deck as marks. Marks are an extension of the viewer, in `marks.js` beside `sectile.js` (in a
project with a build: `sectile/marks`):

```js
import './sectile.js';
import { marks } from './marks.js';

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
  the bar. `barOpen` closes the bar for the host (see above). With `m.marks = []` the bar stays and says "No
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
colour derived from its key (see [Frame tags](#frame-tags)); `--sectile-tag-<key>`, such as
`--sectile-tag-grapnel`, sets another one.

Search syntax, also explained in the panel at the search box:

| Query | Finds |
|---|---|
| `rye bread` | slides with both words, in any order; small typos are fine |
| `rye OR wheat`, `rye \| wheat` | slides with one of them; `OR` joins the terms next to it |
| `-exam` | leaves out slides with this word (no typo tolerance) |
| `4:19` | exactly that slide; a page label is never matched loosely |
| `"rye bread"` | exactly these words, side by side |
| `rye OR wheat flour -"old version"` | (rye or wheat) and flour, without that phrase |
| `#exam`, `-#grapnel` | in a deck with tags: slides tagged `exam`; slides not tagged `grapnel` |

Mouse: click selects, Ctrl+click adds or removes, Shift+click extends, double click opens. A tap
with a finger opens. On a focused card: `Enter` opens, `Space` selects, `Shift+Space` extends;
`Ctrl+A` selects all slides shown, `Esc` clears the selection. With slides selected, the keys of
a file manager move the selection in the grid: `←` `→` to the slide before and after, `↑` `↓` to
the slide above and below, `Home` `End` to the first and last slide, `Page Up` `Page Down` by a
screenful of rows, `Ctrl+←` `Ctrl+→` to the first slide of the section before and after,
`Ctrl+↑` `Ctrl+↓` of the chapter. `Shift` with any of them extends the selection. `Enter` opens
the slide, `Ctrl+C` copies the selection as its range. Without a selection the arrows scroll.

Keys: `+` `-` zoom, `/` search, `Esc` clear search. Ctrl+wheel and pinch zoom the grid.

The text of the slide in the lightbox can be selected with the mouse or a long press and copied
as on any web page; `Ctrl+A` selects all of it. It is the text the PDF holds, laid invisibly over
the picture, so ligatures and formulas come out as the PDF has them. The earlier version of a
changed slide and the presented slide have no selectable text.

In the lightbox and while presenting, the same keys move:

| Key | |
|---|---|
| `→` `↓` `Page Down` `Space` `Enter` `N` | one step forward |
| `←` `↑` `Page Up` `Shift+Space` `Backspace` `P` | one step back |
| `Shift` with `→` `↓` / `←` `↑` | a whole slide forward / back |
| `Home` `End` | first and last slide |
| `2:14` `Enter` | to the slide with this page label |
| `F` | present on the full screen, and back |

`Esc` closes the lightbox; on a focused button or link, `Enter` and `Space` press it. `B` shows a
changed slide before and after, where the comparison is installed.

While presenting, a click steps forward too, and:

| Key | |
|---|---|
| `B` or `.`, `W` or `,` | black or white screen; the next key or click brings the slide back |
| `Esc` `F` | back to the enlarged slide; so does the button that shows when the mouse moves or on a tap |

Under a search, stepping goes through the slides found. On touch, swipe to step. `F5` reloads the
page, also when a clicker sends it. The button is missing where the browser does not allow
fullscreen: on an iPhone, and in a frame without `allow="fullscreen"`. A page that embeds sectile
in an `<iframe>` should set it.

## Frame tags

A PDF can say what kind of slide each slide is: an exam task, homework, a worked example, a
walkthrough in some tool. sectile reads this from the custom entry `/SectileTags` of the PDF's
document information, a JSON string in ASCII:

```json
{"version": 1,
 "tags":  {"exam": {"label": "Exam", "axis": "task", "description": "A task from a past exam"}},
 "pages": {"7:23": ["task", "exam"]}}
```

The entry is a text string in the Info dictionary, under the name `SectileTags`. Writing it as
ASCII, with every other character as `\uXXXX`, keeps it safe from the PDF's string encodings.
This is the whole format, version 1:

| Field | Value | Meaning |
|---|---|---|
| `version` | the number `1` | required |
| `tags` | object: key → object | the deck's tags, in the order they are listed |
| `tags.<key>.label` | string, optional | the name shown; without it the key |
| `tags.<key>.axis` | string, optional | the group of the tag in the tag panel |
| `tags.<key>.description` | string, optional | the chip's tooltip |
| `pages` | object: page label → array of keys | the tags of each slide; every step of a slide shares its label |

- A key names a tag in the search as `#key`, so it holds no spaces. Keys are compared in lower
  case and without surrounding spaces; of two entries that then agree, the first counts.
- Strings are trimmed; an empty one counts as absent.
- A key used in `pages` but not declared in `tags` is a tag whose label is its key, listed after
  the declared ones. A declared tag that no page uses is not listed. A key given twice for one
  page counts once, and a page's tags follow the order of the deck's tags.
- A value of the wrong shape is skipped: a page that is no array, a key that is no string, a
  `tags` entry that is no object (its tag keeps the key as label). A page label that the PDF
  does not have tags nothing.
- Other fields, such as the booleans `badge` and `internal` that a writer may add to a tag, are
  ignored, as are unknown fields of the record.
- A PDF without the entry, or with one that is no valid JSON, no object or of another version,
  is shown as before, without a word about it.

sectile only reads the record and works with any PDF that carries it.

In a deck with tags:

- `#key` in the search finds the slides with that tag, exactly; a key typed in part (`#ex`) finds
  the slides with a tag that begins with it. Tags never match slide text, and words never match
  tags. It combines with the rest: `#exam patching`, `#exam | #homework`, `#exam -#homework`,
  `-#grapnel`. To search for a word with `#` on the slides, put it in quotes: `"#include"`.
- Typing `#` opens a list of the tags with their counts; `↑` `↓` and `Enter` pick, `Esc` closes.
  On touch, `-#` with the list is the way to leave a tag out.
- The tag button beside the search box opens a panel with every tag, grouped by axis, and the
  number of slides it would give under the current query; the button shows how many tags are in
  the query or pinned. A click on a chip adds `#tag`, Alt+click `-#tag`, a click on a tag in the
  query removes it; on a focused chip `Enter` and `Alt+Enter` do the same. `Esc` or a click into
  the grid closes the panel.
- The pin on a chip marks every slide with that tag by an edge in the tag's colour along the
  bottom of its card, without hiding anything, so you see where the exam tasks sit in the
  chapters. Several tags can be pinned. Pins last while the deck is shown, also across a rebuild.
- Each tag has a colour derived from its key, the same in every deck, in a light and a dark
  variant; `--sectile-tag-<key>` sets another one.

`model.tags` lists the deck's tags and `frame.tags` the keys of each slide's tags, also in the
model without the viewer.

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

## Develop

```sh
npm test            # unit tests (Vitest); generates the fixture PDFs first
npm run build       # type check, library in dist/lib, standalone folder in dist/standalone,
                    # web page in dist/site
npm run test:ui     # smoke tests in Chromium and Firefox (Playwright)
npm run serve       # http://127.0.0.1:4173/ with the fixture decks; ?file=sheet.pdf
                    # http://127.0.0.1:4173/sectile/ is the web page (dist/site)
node test/serve.mjs 4173 <folder>   # also serve the PDFs of a folder, read-only
node test/decks.mjs <file.pdf> ...  # how sectile reads real PDFs
node test/perf.mjs <url>            # loading and scrolling times
node test/diff.mjs <old.pdf> <new.pdf> --list   # what sectile sees as changed between two PDFs
node test/serve.mjs 4180 --only test/lab node_modules/pdfjs-dist/build <folder with PDFs>
                                    # then /readability.html: ways of rendering previews, side by side
```

`test/moodle/` holds a local Moodle in podman and a script that checks the viewer inside it; see
its README.

Requirements, decisions and measurements live in OpenSpec: `openspec/changes/viewer-v1/`,
`openspec/changes/watch-and-changes/`, `openspec/changes/watch-shelves/`,
`openspec/changes/marks/`, `openspec/changes/bar-control/` and `openspec/changes/web-page/`
(`proposal.md`, `design.md`, `specs/`, `tasks.md`).

Layout: `src/core` (model, layout, zoom, search; no DOM, no PDF.js), `src/pdf` (PDF.js adapter:
structure, text, previews), `src/ui` (Lit elements), `standalone/` (the page for Moodle),
`bin/sectile.mjs` (pack), `bin/watch.mjs` and `src/watch/page/` (watch: server and page),
`web/` (the web page; `web/build.mjs` writes `dist/site/`). `.github/workflows/site.yml` tests
every push and publishes `dist/site/` from `main`.

## What is untested

- Safari and real phones. The smoke tests run in Chromium and Firefox, including a phone-sized
  viewport with touch. Pinch zoom is written for touch events and Safari's gesture events but
  was not tried on a device.
- PDFs that need the JPEG 2000 or JBIG2 decoders, and PDFs with CJK fonts that are not embedded
  (the CMaps are not shipped).
- Moodle versions other than 5.0, and a Moodle behind a proxy that strips range requests. The
  viewer then still works but waits for the whole PDF.
- The web page on real phones and tablets, and dragging into it from a real file manager.
- The workflow's deploy job, and its test job on a GitHub runner: there is no repository on
  GitHub yet.

## Licence

MIT, see `LICENSE`. The standalone folder includes PDF.js (Apache-2.0), Lit (BSD-3-Clause) and
MiniSearch (MIT).

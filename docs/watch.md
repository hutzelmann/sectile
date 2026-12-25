# Watch a build folder, and compare versions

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
embedding page can do the same without the server: set `spotlight` of the
[comparison](#compare-with-an-earlier-version) to a function that returns the regions for a page pair.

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

## Recipes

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

## Compare with an earlier version

The comparison is an extension of the viewer, in `watch.js` beside `sectile.js`, where
[`sectile embed`](embedding.md) puts both:

```js
import './sectile/sectile.js'; // the paths from a page beside the folder "sectile"
import { changes } from './sectile/watch.js';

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

Without the viewer, two versions can be compared by their text: see
[the model without the viewer](embedding.md#use-the-model-without-the-viewer).

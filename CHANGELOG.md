# Changelog

## 0.3.0

sectile no longer compares PDFs itself. To flag changed pages, `sectile watch` now needs the
program [difftych](https://github.com/hutzelmann/difftych), and the option `--spotlight` and
parts of `sectile/watch` are gone.

**Changed pages need difftych**

- `sectile watch` compares builds with difftych, a program of its own that you install, version
  0.2.0 or later; see [Changed pages need difftych](docs/watch.md#changed-pages-need-difftych).
  Without it the builds are followed, no page is flagged, and the bar says why.
- The new pages of a build show at once; the flags follow when difftych is done.
- Flags are truer: page numbers that moved on and renumbered lists do not count, split pages are
  found, and what only shifted on a page is not flagged. A page whose image was only stored anew
  counts as changed.
- Before and After dim what did not change, without a program of your own for it.
- In Before and After the label on a page is one short line. It tells moved content by page
  labels; difftych's other remarks are in its tooltip, without brackets.
- New options `--difftych <program>` and `--compare-limit <s>`; the environment variable
  `SECTILE_DIFFTYCH`.

**Gone, if you started `sectile watch` with `--spotlight`**

- The option `--spotlight <program>` now counts as unknown: leave it out, and install difftych.
  Your program is no longer called; the server's address `spotlight` is gone with it.

**Gone, if you embed the comparison** (experimental)

- `changes()` alone shows nothing: make a result with
  `difftych compare <before.pdf> <after.pdf>` and hand it over with `changes({ compare })`, see
  [Compare with an earlier version](docs/watch.md#compare-with-an-earlier-version).
- `changes({ normalize })` and the member `spotlight` of the extension are gone. difftych says
  itself what counts and what is dimmed.
- `sectile/watch` no longer exports `diffSlides`, `slideSignatures`, `normalizeText`,
  `maskCitations`, `labelTokens`, `textSimilarity`, `withVisualChanges`, `SIMILARITY_THRESHOLD`
  and `readSpotlight`, nor the types that went with them (`SlideSignature`, `SpotlightProvider`,
  `SpotlightRequest`). It exports `readResult` and `flagsOf`, which read a difftych result.
- `carryOver`, `pictureSignature`, `picturesDiffer`, `PICTURE_GRID` and `PICTURE_TOLERANCE` come
  from `sectile/core` only.
- In the event `changes`, `complete` is always true, and it fires once.

**Fixed**

- Web page: while PDFs are being read, a press is no longer lost and an open menu of a card no
  longer moves under the pointer. A card dragged lands where the bar showed it would.
- With a `cache-key`, as under `sectile watch`, a browser storage that never answers no longer
  keeps the pages from being shown: after a few seconds they are, without it.
- A very long run of spaces or other separators in a PDF, a file name or a sections file no
  longer freezes the page or `sectile pack`.

## 0.2.0

The first public version. sectile shows every page of a PDF at once, as a zoomable grid of page
previews under its chapter and section headings. It runs in the browser and uploads nothing.
Tested in Chromium and Firefox; Safari and real phones are not tested. `LICENSES.txt`, beside
the viewer's files, has the licences of everything shipped.

**Web page**

- Drag PDFs onto it: a list. Where their names say that they belong together, one press groups
  them; or make groups yourself, by dragging, a menu or a list to tick. Reorder, rename, ungroup
  and remove them; "Undo" takes it back. An AI assistant of your choice can say which PDFs
  belong together, from their names and first words alone.
- A shared link to the page shows a title, a sentence and a picture.
- "Save" writes names, groups, order, sections and tags to one file that goes in again with the
  PDFs. A dot says that something is not saved.

**Overview**

- The toolbar holds, from the left: the PDF and its table of contents (with "Edit" beside it
  where the page lets you edit), search and tags, the tools for the view, then "Download",
  "About this PDF" and "Settings". Its buttons are icons with names in their tooltips.
- Each chapter has its own colour in the grid, the table of contents and a map. A page built
  up in steps is one card, and counts as one page ("54 pages · 90 with all steps"). Several PDFs
  can be one overview.
- Zoom from the whole PDF to one page per row; fold pages into piles, then sections and chapters.
- Select pages with mouse, keys or a finger held on a page; copy their numbers, in an overview
  of several PDFs with the name of each PDF.
- The arrow keys go from page to page without changing the selection; `?` opens the keys, or on touch
  what a finger does. Assistive technology meets the pages as a grid of rows and cells.
- Links to single pages, links between pages made visible, and Chinese, Japanese and Korean
  text also in fonts that are not embedded.

**Search**

- Titles and text, tolerant of typos, with `OR`, `-word`, `"phrases"` and `#tag`.
- Pages that do not match are **Hidden**, **Hidden, headings stay**, or **Greyed, in their
  places**, chosen in the panel of the search box. Headings say how many of their pages were
  found, and the search box how many were found in all.

**Presenting**

- Enlarge a page or present it full screen, with the usual keys, a click or a swipe.
- A presentation during a search goes through the pages found. A talk that showed a greyed page
  in between goes on where it left off.
- Beside its "Leave" button a presentation says for a moment which page of how many is shown,
  and when it was the last.

**Sections**

- A PDF without bookmarks gets sections from an AI assistant of your choice: you copy a prompt
  and attach the PDF, which is sent to the assistant and may leave your device. sectile
  contacts no service itself.
- "Add sections" offers both ways: by hand, or with AI.
- **Edit** corrects headings where you see them: rename, move a level up or down, remove, or
  select a page and start one there with "Section here", or press `S` on it. The PDF is never changed, and "Undo" takes each step back.
- The button beside "Section here" chooses the level: part, chapter, section or below. Each
  says where it lands before it is pressed.
- Parts, the level above chapters, are made by hand: at a page, or from the menu of the chapter
  a part begins with. The sections file keeps them.
- Pages without bookmarks are named by the title read from the page.

**Tags**

- A PDF can mark pages with tags such as `#exam`, and you search for them.
- Where the page lets you edit, you add your own: the panel of the tag button offers **Add
  tags**, **By hand** or **With AI**. While editing, **With AI** opens a menu of **Sections**
  and **Tags**.

**Keeping**

- **Keep on this device**, off unless you switch it on, keeps the PDFs and your work on them in
  this browser until the next visit. It is no backup, and not for a shared computer. See
  [Keep on this device](docs/keep.md).

**Settings**

- A gear beside "About this PDF": the appearance (like the device, light or dark), the line
  while presenting, the map beside the pages (a viewer narrower than 640 px has none), and
  "Words on buttons".
- "Words on buttons" puts a word beside each button of the toolbar, where all of them fit on one
  row; else Settings says that there is no room.
- They are remembered in this browser, with the zoom and what becomes of pages that do not
  match, whether or not "Keep on this device" is on. They hold nothing of your PDFs; "Reset
  settings" removes them.

**Embedding and extensions**

- The element `<sectile-viewer>` for your own pages, with `editing()` (`sectile/edit`) to let
  readers correct sections and tags ([embedding](docs/embedding.md)).
- [Marks](docs/marks.md) on pages, and a contract for [extensions](docs/extensions.md).
  `sectile/core` and `sectile/reader` give the model of a PDF without the viewer.
- Attributes such as `appearance`, `minimap`, `talk-line` and `button-words` set what the viewer
  starts with; `no-settings` hides the gear and its panel. An extension's button can ask for the
  place beside the table of contents (`place: 'contents'`).
- Experimental: comparing two versions of a PDF in your own page (`sectile/watch`, `watch.js`).

**Command line**

- `sectile pack` makes a zip for a Moodle course, `sectile embed` a folder for your web site.
- `sectile watch` follows your builds and flags the pages a build changed. With `--port 0` it
  listens on a free port and prints it in the address.

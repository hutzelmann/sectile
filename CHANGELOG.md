# Changelog

## 0.2.0

The first public version. sectile shows every page of a PDF at once, as a zoomable grid of page
previews under its chapter and section headings. It runs in the browser and uploads nothing.
Tested in Chromium and Firefox; Safari and real phones are not tested. `LICENSES.txt`, beside
the viewer's files, has the licences of everything shipped.

**Web page**

- Drag PDFs onto it: a list, with those that belong together in a group named by what they say.
  Reorder, rename, combine, show separately and remove them; "Undo" takes removals back.
- "Save" writes names, groups, order, sections and tags to one file that goes in again with the
  PDFs. A dot says that something is not saved.

**Overview**

- Each chapter has its own colour in the grid, the table of contents and a map. A slide built
  up over several pages is one card. Several PDFs can be one overview.
- Zoom from the whole PDF to one page per row; fold pages into piles, then sections and chapters.
- Select pages with mouse, keys or a finger held on a page; copy them as a page range.
- The arrow keys go from page to page; `?` opens the keys, or on touch what a finger does.
- Links to single pages, links between pages made visible, and Chinese, Japanese and Korean
  text also in fonts that are not embedded.

**Search**

- Titles and text, tolerant of typos, with `OR`, `-word`, `"phrases"` and `#tag`.
- The other pages are **Hidden**, or **Greyed** in their places. Headings say how many of their
  pages were found.

**Presenting**

- Enlarge a page or present it full screen, with the usual keys, a click or a swipe.
- **Present these** shows only the pages found. A talk that showed a greyed page in between
  goes on where it left off.

**Sections**

- A PDF without bookmarks gets sections from an AI assistant of your choice: you copy a prompt
  and attach the PDF, which is sent to the assistant and may leave your device. sectile
  contacts no service itself.
- **Edit** corrects headings where you see them: rename, move a level up or down, remove, start
  one at a page. The PDF is never changed, and "Undo" takes each step back.
- Pages without bookmarks are named by the title read from the page.

**Tags**

- A PDF can mark pages with tags such as `#exam`. You can add your own, by hand or from an
  assistant's answer, and search for them.

**Keeping**

- **Keep on this device**, off unless you switch it on, keeps the PDFs and your work on them in
  this browser until the next visit. It is no backup, and not for a shared computer. See
  [Keep on this device](docs/keep.md).

**Embedding and extensions**

- The element `<sectile-viewer>` for your own pages, with `editing()` (`sectile/edit`) to let
  readers correct sections and tags ([embedding](docs/embedding.md)).
- [Marks](docs/marks.md) on pages, and a contract for [extensions](docs/extensions.md).
  `sectile/core` and `sectile/reader` give the model of a PDF without the viewer.
- Experimental: comparing two versions of a PDF in your own page (`sectile/watch`, `watch.js`).

**Command line**

- `sectile pack` makes a zip for a Moodle course, `sectile embed` a folder for your web site.
- `sectile watch` follows your builds and flags the pages a build changed.

### If your page embeds an earlier build of 0.2.0

- The arrow keys now move the focus and leave the selection; before, with a page selected, they
  selected the next one. `Space` selects, `Shift` with a key extends. The viewer takes these
  keys only while the focus is on a page or a heading of its grid; an extension is still asked
  first, and keys with Alt or Meta are left alone.
- Buttons an extension draws on a page or heading are Tab stops of that page or heading. The
  pages are a grid of rows and cells for assistive technology.
- `selectionchange` now also comes from touch devices, where a finger held on a page selects it.
  Where a finger points, the viewer says so once per browser in a note.
- A viewer narrower than 640 px shows the selection in a strip below the pages and has no button
  for it in the toolbar.

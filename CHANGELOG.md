# Changelog

## Unreleased

- The assistant for tags is where one looks for it: the panel of the tag button offers **Add
  tags**, **By hand** or **With AI**. In the line of editing one button, **With AI**, opens a
  menu of **Sections** and **Tags**.
- The buttons of the toolbar are icons, at every width; their names are in the tooltips. "Words
  on buttons" in the settings (attribute `button-words`) puts a word beside each, where all of
  them fit on one row: the search box gets narrower for them, the zoom slider goes, and the
  buttons stand closer. Where they still have no room, Settings says so.
- The toolbar has a new order: the PDF, its contents and "Edit" at the left, then search and
  tags, the tools for the view, and "Download", "About this PDF" and "Settings" at the right.
  An extension's button can ask for the place beside the contents (`place: 'contents'`).
- `sectile watch --port 0` listens on a port that is free and prints it in the address.
- A shared link to the web page shows a title, a sentence and a picture.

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
- "Save" writes names, groups, order, sections and tags to one file that goes in again with the
  PDFs. A dot says that something is not saved.

**Overview**

- Each chapter has its own colour in the grid, the table of contents and a map. A page built
  up in steps is one card, and counts as one page ("54 pages · 90 with all steps"). Several PDFs can be one overview.
- Zoom from the whole PDF to one page per row; fold pages into piles, then sections and chapters.
- Select pages with mouse, keys or a finger held on a page; copy their numbers, in an overview
  of several PDFs with the name of each PDF.
- The arrow keys go from page to page; `?` opens the keys, or on touch what a finger does.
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

- A PDF can mark pages with tags such as `#exam`. You can add your own, by hand or from an
  assistant's answer, and search for them.

**Keeping**

- **Keep on this device**, off unless you switch it on, keeps the PDFs and your work on them in
  this browser until the next visit. It is no backup, and not for a shared computer. See
  [Keep on this device](docs/keep.md).

**Settings**

- A gear beside "About this PDF": the appearance (like the device, light or dark), the line
  while presenting, and the map beside the pages; a viewer narrower than 640 px has no map.
- They are remembered in this browser, with the zoom and "Hidden" or "Greyed", whether or not
  "Keep on this device" is on. They hold nothing of your PDFs; "Reset settings" removes them.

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
- A viewer narrower than 640 px shows the selection in a strip below the pages and has no button
  for it in the toolbar.
- The toolbar has a gear, "Settings", and no "Map" button: the map is switched there. `no-settings`
  hides the gear and its panel. `minimap`, `talk-line` and `appearance`, where your page sets
  them, are what the viewer starts with; the reader can still switch them, unless `no-settings`
  is set too. Without `appearance` and without a
  choice of the reader the viewer follows the `color-scheme` of your page, as before.
- "Copy" in an overview of several PDFs gives "Networks: 3, 7 · Storage: 2"; the `selection`
  property and `selectionchange` keep the range form.
- The viewer says "page" for every kind of PDF. `cardWord` is no longer exported.

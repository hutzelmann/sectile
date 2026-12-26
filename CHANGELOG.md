# Changelog

## Unreleased

- Tags of your own, on the web page: **Add tags** behind the tag button begins editing; select
  pages, then **Tag** in the line under the toolbar (or `T`) puts a tag on them. Tags in use
  come first in its list and Enter takes the first, so "ex" never stands beside "Example". A tag
  is renamed or removed from all pages there, tags the PDF brings are held, and the one "Undo"
  takes every step back. "Save" keeps them in the sections file as lines `tag example: 4, 9-11`.
  **Ask an assistant…** gives a prompt for tags you name, or for a few the assistant proposes;
  its answer only adds tags and may miss pages ([tags](docs/tags.md#add-your-own-tags)).
- For pages that embed the element: the property `pageTags` (and `pageTags` of an entry of
  `sources`) gives a PDF tags from outside, without any extension. With `editing()` installed
  the tag button stands in every PDF, `sectionsedit` tells `tags` and `change: 'tags'`, and a
  tap selects while the reader edits. The extension contract grew by `tags`, `tapSelects()` and
  `tags` in `viewer.restructure()`. A sections file beside a PDF of a packed or static page
  tags its pages too.
- Sections are corrected where you see them, on the web page: **Edit** at the foot of the table
  of contents, for one PDF and for several shown as one. While editing, every heading has a "…"
  menu (rename, one level up, one level down, remove), a double click or F2 renames in place,
  and a page has "+ Section" beside its title. A line under the toolbar says "Editing" and what
  was done, with the one "Undo" (also Ctrl+Z) and "Done". The PDF is never changed; the changes
  are saved with "Save" like an answer's sections. "Rename" in the "…" menu of a PDF in the
  list says what it is called. "Change sections" at that foot moved into editing, as "Ask an
  assistant".
- For pages that embed the element, editing is an extension that is off unless installed:
  `editing()` from `edit.js` (`sectile/edit`), with the event `sectionsedit`
  ([embedding](docs/embedding.md#let-readers-correct-the-sections)). The extension contract grew
  by `contents`, `bar.always`, `viewer.contents()`, `viewer.restructure()` and more about each
  PDF in `deck.sources`; `openSections(true)` opens the dialog at the steps for a new answer.
- The footer of the web page says where the name comes from and links to the code, to a new
  problem report that names the build, and to what is new; the commit is in the tooltip.
- The dialog for sections from an AI assistant says plainly that the PDFs, or the text in the
  prompt, are sent to the assistant and may leave your device.
- The prompt for several PDFs asks for a title that tells each PDF from the others: where the
  first page of a PDF is the title page of the whole course, its title is the name of its own
  part from the next page. Before, such a PDF could get the course's title and stand above its
  own chapter. An answer that still does so is pointed out in the dialog.
- The list of the web page is calmer. One bar on the line of "Your PDFs" holds "Remove all",
  "Add PDFs" and one "Save"; nothing stands below the PDFs any more. "Save" shows with a dot that
  names, groups, order or added sections are not saved, and the browser asks before the page is
  left or reloaded with them; never for PDFs that were only added, never after saving. What an
  assistant's answer brought is one line at the lower edge with "Undo", then "Redo", and a cross;
  it stays until it is closed. A card has one line of facts, the size of the file is in its
  tooltip, and a PDF of a group has no number before a title that tells it apart.
- Sections that were added can be changed or removed wherever they show: "Change sections" at
  the foot of the table of contents, for one PDF and for several shown as one, and on the web
  page above the list and in the "…" menu of a PDF. A new answer replaces the sections of the
  PDFs it names and leaves the others. The event `sectionsanswer` says with `removed` that
  sections were removed.
- The prompt for an assistant keeps the numbers a PDF prints: a chapter whose divider reads
  "Chapter 3.1 Knots" is called so in the answer, also where the sections below have no number.
  Before, the numbers were dropped unless every level had them. Nothing is numbered that the PDF
  does not number.
- A file name finds its sections however its letters are spelled: macOS writes "ü" as u and a
  combining mark, most texts as one character.
- The element tells which page is shown enlarged or presented: the event `pagechange` and the
  property `current` ([embedding](docs/embedding.md#the-page-shown)).

## 0.2.0

The first public version.

**See every page of a PDF at once**

- A PDF as a zoomable grid of page previews, with its bookmarks as headings. Each chapter has its
  own colour in the grid, the table of contents and a map at the right edge. A slide built up
  over several pages is one card.
- Several PDFs, such as one per chapter, as one overview.
- Folding of pages into piles, then of sections and chapters.
- Search in titles and text, tolerant of typos, with `OR`, `-word` and `"phrases"`.
- An enlarged page and a full-screen presentation with the keys you know.
- Selection of pages, copied as a page range; links to single pages; the links between pages
  made visible.
- A PDF without sections can get them: a prompt for an AI assistant, and a sections file that
  takes its answer. sectile contacts no service itself. Pages without bookmarks are named by the
  title read from the page.
- Chinese, Japanese and Korean text in fonts that are not embedded is shown and found: PDF.js's
  character maps are shipped and read only for a PDF that needs them.
- The licences of sectile and of everything shipped with it are in one file, `LICENSES.txt`,
  beside the viewer's files: on the web page, in a packed zip, in the folder `sectile embed`
  writes, and in `dist/standalone/` of the npm package.

**Ways to use it**

- A web page that lists your PDFs and groups those that belong together. The files are not
  uploaded.
- A zip for a Moodle course (`sectile pack`).
- A folder with the viewer for your own web site (`sectile embed`).
- `sectile watch`, which follows your builds and flags the pages a build changed.
- The element `<sectile-viewer>` for your own pages, with marks on pages and an interface for
  extensions. `sectile/core` and `sectile/reader` give the model of a PDF without the viewer.
- Experimental, may change in a later version: the interface for comparing two versions of a PDF
  in your own page (`sectile/watch`, `watch.js`).

Tested in Chromium and Firefox. Safari and real phones are not tested.

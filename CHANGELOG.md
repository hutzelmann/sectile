# Changelog

## Unreleased

- A host page can follow the page shown: the element fires `pagechange` whenever another page is
  shown enlarged or presented, or none any more, and has the same as the property `current`;
  extensions read `viewer.current` ([embedding](docs/embedding.md#the-page-shown)).

## 0.2.0

The first public version.

**See a whole lecture at once**

- A large PDF as a zoomable grid of page previews, with its bookmarks as headings. Chapters have
  their own colour in the grid, the table of contents and a map at the right edge. A slide built
  up over several pages is one card.
- A lecture in one PDF per chapter as one overview, with exams and sheets kept apart.
- Folding of slides into piles, then sections and chapters.
- Search in titles and slide text, tolerant of typos, with `OR`, `-word` and `"phrases"`.
- A large view and a full-screen presentation with the keys you know.
- Selection of slides, copied as a page range; links to single slides; the links between slides
  made visible.
- A PDF without sections can get them: a prompt for an AI assistant, and a sections file that
  takes its answer. sectile contacts no service itself. Slides without bookmarks are named by the
  title read from the page.
- Chinese, Japanese and Korean text in fonts that are not embedded is shown and found: PDF.js's
  character maps are shipped, in the folder `cmaps` beside `sectile.js`, and read only for a PDF
  that needs them.
- The licences of sectile and of everything shipped with it are in one file, `LICENSES.txt`,
  which goes with the web page, a packed deck, an embedded viewer and the npm package.

**Ways to use it**

- A web page that shows your PDFs on shelves. The files are not uploaded.
- A zip for a Moodle course (`sectile pack`).
- A folder with the viewer for your own web site (`sectile embed`).
- `sectile watch`, which follows your builds, flags the slides a build changed and compares two
  versions of a deck.
- The element `<sectile-viewer>` for your own pages, with marks on slides and an interface for
  extensions; `sectile/core` and `sectile/reader` give the model of a PDF without the viewer.

Tested in Chromium and Firefox. Safari and real phones are not tested.

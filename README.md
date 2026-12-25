# sectile

See a whole lecture at once. sectile shows a large PDF as a zoomable grid of page previews, with
the PDF's bookmarks as headings between them, so that you find the slide you mean without
scrolling through hundreds of pages.

![The pages of a PDF as a grid of previews under chapter and section headings](docs/images/overview.jpg)

It works with any PDF and runs in the browser: your files are not uploaded anywhere.

## Try it

**[Open the web page](https://hutzelmann.github.io/sectile/)** and drag your PDFs onto it, or
pick them with the button. They are listed as cards with their first page, those of one lecture
together; you open one PDF or a whole lecture from there, and the toolbar switches between them. The files stay on your
device: a reload forgets them, so you add them again.

## What you get

- **Overview.** Zoom from the whole deck to one slide per row. Chapters have their own colour, in
  the grid, the table of contents and a map at the right edge. A slide built up over several
  pages is one card.
- **Folding.** Fold slides into piles, then sections and chapters, and open them again.
- **Search** in titles and slide text, tolerant of typos, with `OR`, `-word` and `"phrases"`.
- **Enlarge and present.** Double-click a slide; `F` presents it on the full screen with the
  keys you know from PowerPoint.
- **Select slides** as you select files, and copy them as a page range such as `0:02-0:05`.
- **Links** to single slides in packed and embedded decks (the web page addresses nothing on
  purpose: your files are only in your browser), and the links between slides made visible.
- **For Moodle:** pack a deck into a zip that students open in the course.
- **While you write:** `sectile watch` follows your builds and flags the slides a build changed.
- **For your own pages:** an element `<sectile-viewer>` with [marks](docs/marks.md) and
  [extensions](docs/extensions.md).

## Install

The command line and the files for your own web page are built from the source. You need
Node 22.13 or newer.

```sh
git clone https://github.com/hutzelmann/sectile.git
cd sectile
npm ci
npm run build
```

## Quick start

**Keep a deck open while you work on it.** This prints an address, `http://127.0.0.1:4178/`, that
updates when the PDF is rebuilt:

```sh
node bin/sectile.mjs watch path/to/slides.pdf
```

**Give a deck to students on Moodle.** This writes `slides-sectile.zip` beside the PDF;
[how to add it to a course](docs/moodle.md):

```sh
node bin/sectile.mjs pack path/to/slides.pdf
```

**Put the viewer on a web page.** This writes the folder `sectile` into your site, with all
the viewer needs; run it again to update it:

```sh
node bin/sectile.mjs embed path/to/site
```

Put these two lines into a page there, your PDF beside it, and serve the site over HTTP
([details](docs/embedding.md)):

```html
<script type="module" src="sectile/sectile.js"></script>
<sectile-viewer src="deck.pdf" deep-links style="height: 80vh"></sectile-viewer>
```

## Documentation

| | |
|---|---|
| [What the viewer does](docs/viewer.md) | grid, folding, contents, map and the rest in detail, and what is untested |
| [A lecture in several PDFs](docs/lectures.md) | one overview of all chapters; exams stay apart |
| [Keys, mouse and search](docs/keys.md) | |
| [Any PDF](docs/any-pdf.md) | what bookmarks and page labels give |
| [PDFs without sections](docs/sections.md) | let an AI assistant work them out; the sections file |
| [Put a deck on Moodle](docs/moodle.md) | |
| [Watch a build folder](docs/watch.md) | and compare two versions of a deck |
| [Embed the element](docs/embedding.md) | attributes, events, methods, colours; the model without the viewer |
| [Lay marks over a deck](docs/marks.md) | review items and ideas on slides |
| [Write an extension](docs/extensions.md) | |
| [Frame tags](docs/tags.md) | `#exam` finds the slides of past exams, where the PDF says so |

## Status

A first version, tested in Chromium and Firefox. Safari and real phones are not tested; see
[what is untested](docs/viewer.md#what-is-untested).

To help, see [CONTRIBUTING](https://github.com/hutzelmann/sectile/blob/main/CONTRIBUTING.md).

## Licence

MIT, see `LICENSE`. The built viewer includes PDF.js (Apache-2.0), Lit (BSD-3-Clause),
MiniSearch (MIT) and PDF.js's decoders, fonts and character maps. `LICENSES.txt`, which goes
wherever the built viewer goes, has all their licences.

# sectile

See every page of a PDF at once. sectile shows a PDF as a zoomable grid of page previews under
its chapter and section headings, so that you find the page you mean without scrolling through
hundreds of them.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/overview-dark.jpg">
  <img src="docs/images/overview.jpg" width="1000" alt="sectile showing a PDF about baking bread: page previews in rows under a chapter heading, two section headings and their subsections; the next chapter begins in another colour">
</picture>

It works with any PDF and runs in the browser: your files are not uploaded anywhere.

## What it is for

- **Lecture slides.** Group the PDFs of all chapters into one overview of the whole course. A page
  built up in several steps is one card, and you present straight from the overview.
- **A thesis or another long document.** Its chapters and sections stand as headings between
  the pages; you search the text and jump to the place.
- **A set of exams,** or of other short PDFs: put them into a group, and they open as one
  overview with one search through all.
- **A report or handbook without bookmarks.** An AI assistant of your choice works out its
  sections: you give it a prompt you copy and the PDF, which is sent to it and may leave your
  device.

## Try it

**[Open the web page](https://hutzelmann.github.io/sectile/)** and drag your PDFs onto it. The
files stay on your device; a reload forgets them, unless you switch on
[Keep on this device](docs/keep.md).

- **Zoom** from the whole PDF to one page per row. Each chapter has its own colour.
- **Fold** the pages of each section into a pile, then sections and chapters.
- **Search** titles and text, tolerant of typos, with `OR`, `-word` and `"phrases"`.
- **Enlarge** a page with a double click; `F` presents it on the full screen.
- **Select** pages as you select files, and copy them as a page range such as `0:02-0:05`.

## Install

The command line is built from the source, with Node 22.13 or newer.

```sh
git clone https://github.com/hutzelmann/sectile.git
cd sectile
npm ci
npm run build
```

## Quick start

**Give a PDF to a course on Moodle.** This writes `slides-sectile.zip`;
[how to add it to a course](docs/moodle.md):

```sh
node bin/sectile.mjs pack path/to/slides.pdf
```

**Put the viewer on a web page.** This writes the folder `sectile` into your site:

```sh
node bin/sectile.mjs embed path/to/site
```

Put these two lines into a page there, with your PDF beside it as `deck.pdf`, and serve the site
over HTTP ([details](docs/embedding.md)):

```html
<script type="module" src="sectile/sectile.js"></script>
<sectile-viewer src="deck.pdf" deep-links style="height: 80vh"></sectile-viewer>
```

**Keep a PDF open while you build it.** This prints an address whose page follows your builds
and, with the program [difftych](docs/watch.md#changed-pages-need-difftych), flags the pages each
build changed ([details](docs/watch.md)):

```sh
node bin/sectile.mjs watch path/to/slides.pdf
```

## Documentation

| For readers | |
|---|---|
| [What the viewer does](docs/viewer.md) | and what is untested |
| [Keys, mouse and search](docs/keys.md) | |
| [Several PDFs as one overview](docs/groups.md) | groups on the web page |
| [Keep on this device](docs/keep.md) | the web page offers your PDFs again at the next visit |
| [Any PDF](docs/any-pdf.md) | what bookmarks and page labels give |
| [PDFs without sections](docs/sections.md) | sections from an AI assistant; the sections file |
| [Tags](docs/tags.md) | `#exam` finds the pages a PDF marks as exam tasks |

| For authors and web sites | |
|---|---|
| [Put a PDF on Moodle](docs/moodle.md) | `sectile pack` |
| [Watch a build folder](docs/watch.md) | `sectile watch` |
| [Embed the element](docs/embedding.md) | `sectile embed`; attributes, methods, events, colours |
| [Lay marks over pages](docs/marks.md) | such as review items |
| [Write an extension](docs/extensions.md) | |

To help, see [CONTRIBUTING](https://github.com/hutzelmann/sectile/blob/main/CONTRIBUTING.md).

## Licence

MIT, see `LICENSE`. The built viewer includes PDF.js (Apache-2.0), Lit (BSD-3-Clause) and
MiniSearch (MIT); `LICENSES.txt` beside its files has all licences.

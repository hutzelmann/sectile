# Put a deck on Moodle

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

A [sections file](sections.md) beside a PDF (`slides.sections.txt`, or `sections.txt`) is
packed along, so students see the sections of a PDF that has none.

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

# Put a PDF on Moodle

```sh
node bin/sectile.mjs pack slides.pdf            # writes slides-sectile.zip
node bin/sectile.mjs pack slides.pdf sheets.pdf -o week3.zip
```

In Moodle:

1. Add a **File** resource and upload the zip.
2. Unzip it there: select the zip, "Unzip", then delete the zip.
3. Select `index.html` and choose "Set main file".
4. Under *Appearance* set *Display* to "Open".

## What is in the zip

- The first PDF becomes `deck.pdf` and is shown by default. Further PDFs keep their names and
  open with `index.html?file=sheets.pdf`.
- A [sections file](sections.md#the-sections-file) beside a PDF (`slides.sections.txt`, or
  `sections.txt`) is packed along.
- Each PDF gets a `cache-key`, so previews and text of its pages stay in the visitor's browser
  until "clear site data" for the site: mind shared computers.

The same folder works on any web server, but not from `file://`.

## Options

| Option | Does |
|---|---|
| `-o <file.zip>` | Where the zip is written. Default: `<name>-sectile.zip` beside the first PDF. |
| `--keep-name` | The first PDF keeps its name too, so a download is called by it. |
| `--back <url>`, `--back-label <text>` | A link at the start of the toolbar, such as back to the course. |
| `--outside <url>`, `--outside-label <text>` | A link that takes the place of the link back while the page is inside a frame, and opens outside it. The Moodle app shows the resource in a narrow frame; the resource's own `mod/resource/view.php?id=…` is a good address. |
| `--json` | Prints one line for scripts: `zip`, `bytes`, `files`, `sha256`, `pdf`, `pdfs`, `sectile` (the version) and `viewer`, a hash that changes exactly when the viewer's files do. |

## What Moodle does

Measured on Moodle 5.0 with default settings.

- **A new upload reaches everybody who opens the resource.** A tab that was kept open may show
  the old files for up to 6 hours.
- **Every file needs the login.** When the session has expired, log in again and reload.
- **Display "Open" is the tested mode.**

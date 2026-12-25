# standalone-viewer Specification

## Purpose

Delivers the viewer as a static folder that a lecturer uploads to Moodle or any web server, so
students open a deck in the browser without installing anything.

## Requirements

### Requirement: Static folder with one deck
The standalone viewer SHALL consist of static files only: a page, the script bundle and the PDF
beside it. Opening the page from a web server SHALL show the PDF named `deck.pdf` in the same
folder. It SHALL need no server-side code and no build step for the deck.

#### Scenario: Folder on a web server
- **WHEN** the folder with `index.html`, the bundle and `deck.pdf` is served by a static web
  server and the page is opened
- **THEN** the grid of `deck.pdf` is shown

### Requirement: Works when served by Moodle
The folder, uploaded as a zip to a Moodle File resource with `index.html` as main file, SHALL show
the deck for an enrolled user. Because Moodle serves `.mjs` files as plain text, which browsers
refuse to run, every script in the folder SHALL have the extension `.js`.

#### Scenario: Moodle File resource
- **WHEN** an enrolled user opens the File resource in a local Moodle instance
- **THEN** the grid of the deck is shown and slides open enlarged
- Check: `test/moodle/viewer-check.mjs`

#### Scenario: No .mjs files
- **WHEN** the packed zip is listed
- **THEN** no file name ends in `.mjs`

### Requirement: Choosing another file in the same folder
The page SHALL accept a `file` query parameter that names another PDF in the same folder. A value
that contains a path separator, a scheme or a host, or that does not end in `.pdf`, SHALL be
refused with a message, and nothing SHALL be loaded from it.

#### Scenario: Second deck in the folder
- **WHEN** the page is opened with `?file=handout.pdf` and that file lies beside `index.html`
- **THEN** the grid of `handout.pdf` is shown

#### Scenario: Remote address refused
- **WHEN** the page is opened with `?file=https://example.org/x.pdf`
- **THEN** a message says the file name is not allowed and no request goes to that address

#### Scenario: Path refused
- **WHEN** the page is opened with `?file=../secret.pdf`
- **THEN** a message says the file name is not allowed

### Requirement: Element usable on other pages
The script that defines the viewer element SHALL do nothing but define it, so that another page
can load the same script and place the element itself. The standalone page's own behaviour SHALL
live in a separate script.

#### Scenario: Host page with two viewers
- **WHEN** a page loads the script and holds two viewer elements with different PDFs and settings
- **THEN** both show their PDF, no third viewer appears, and the styles of the page do not change
  the viewers

### Requirement: Title and download
The page title SHALL be the title from the PDF metadata, or the file name when there is none. The
toolbar SHALL offer the PDF for download.

#### Scenario: Deck with a metadata title
- **WHEN** the PDF has the title "Fixture Deck"
- **THEN** the browser tab is named "Fixture Deck"

#### Scenario: Download
- **WHEN** the reader activates "Download PDF"
- **THEN** the browser downloads the PDF that is shown

### Requirement: Pack command
The command `sectile pack <pdf>` SHALL write a zip that holds the standalone page, the bundle and
the given PDF as `deck.pdf`, ready for upload. Further PDFs given SHALL be added under their own
names. It SHALL NOT change the given PDFs, SHALL refuse a file that is not a PDF or whose name
the `file` parameter would refuse, and SHALL refuse an output path that is one of the PDFs.

#### Scenario: Packing a deck
- **WHEN** `sectile pack slides.pdf` runs
- **THEN** a zip exists that, unpacked and served, shows `slides.pdf` in the viewer

#### Scenario: Packing two decks
- **WHEN** `sectile pack slides.pdf sheets.pdf` runs
- **THEN** the unpacked folder shows `slides.pdf` by default and `sheets.pdf` with `?file=sheets.pdf`

#### Scenario: Output is an input
- **WHEN** `sectile pack slides.pdf -o slides.pdf` runs
- **THEN** the command fails and `slides.pdf` is unchanged

#### Scenario: Not a PDF
- **WHEN** `sectile pack notes.txt` runs
- **THEN** the command fails with a message and writes no zip

### Requirement: Supported browsers
The viewer SHALL work in the current versions of Firefox, Chrome and Safari, on desktop and on
phones.

#### Scenario: Phone
- **WHEN** the page is opened in a current phone browser
- **THEN** the grid is shown, pinch changes the zoom and a tap opens a slide

### Requirement: Element under a sub-path of another site
The element SHALL work when its script lies under any path of a site and the page that embeds it
lies elsewhere on that site: the files it loads besides its script SHALL be found beside the
script, and the PDF SHALL be found relative to the embedding page. It SHALL need no file of the
standalone page other than the script, the worker and the decoder folders.

#### Scenario: Script under /sub/deck/
- **WHEN** a page at `/host/board.html` loads `/sub/deck/sectile.js` and holds
  `<sectile-viewer src="../sub/deck/deck.pdf">` without `deep-links`
- **THEN** the slides and their headings are shown, the worker is requested from
  `/sub/deck/pdf.worker.js`, no request goes to `index.html`, `page.js` or `watch.js`, and the
  address of the page does not change while the reader selects and moves

#### Scenario: Reload with a new address
- **WHEN** that page calls `reload('../sub/deck/deck-v2.pdf?v=2')`
- **THEN** the new version is shown and zoom, place and selection are kept

### Requirement: A way out of a frame
A packed page SHALL show no link back while it is shown inside a frame. When the pack names a link
out, a page inside a frame SHALL show that link at the start of the toolbar, named by its label, and
following it SHALL open its address outside the frame. A page that is not inside a frame SHALL not
show the link out.

#### Scenario: Framed
- **WHEN** a page packed with a link back and a link out is shown in a frame of another page
- **THEN** the toolbar starts with the link out, which names its address and opens outside the
  frame, and shows no link back

#### Scenario: Not framed
- **WHEN** the same page is opened on its own
- **THEN** the toolbar starts with the link back and shows no link out

#### Scenario: Address refused
- **WHEN** `sectile pack` is given a link out that is not an http or https address
- **THEN** the command fails and writes no zip

### Requirement: A command that embeds the viewer into a web site
The command line SHALL write, into a folder of a web site that is given to it, one folder
`sectile` with everything the element and its extensions load at run time and the licences, and
SHALL print the two lines that show a PDF in a page of that site. It SHALL offer the same report
as one line of JSON.

#### Scenario: A page with the printed lines
- **WHEN** a page holds the printed lines and a PDF lies beside it
- **THEN** the slides are shown, and the viewer's files are fetched from the folder

### Requirement: Only its own folder is replaced
Run again, the command SHALL replace the files it wrote before and SHALL keep others. A folder
`sectile` that holds something and was not written by it SHALL stay unchanged, and the command
SHALL fail and say so.

#### Scenario: A folder of somebody else
- **WHEN** the site has a folder `sectile` with a file of its own and no mark of the command
- **THEN** the command fails, says that the folder is left as it is, and changes nothing

### Requirement: All licences in one file
The web page, the standalone folder, a packed deck, an embedded viewer and the package SHALL
hold one file, `LICENSES.txt`, with the licence of sectile and of everything shipped with it.
The bundled script SHALL name that file at its top.

#### Scenario: A packed deck
- **WHEN** a deck is packed
- **THEN** the zip holds `LICENSES.txt`, and it names PDF.js, Lit, MiniSearch and the decoders

### Requirement: A file name given by the host
The element SHALL accept a file name for its PDF from the host page. Where it would name the PDF
by the last part of its address (a PDF without a title), it SHALL use that name instead, and a
download SHALL be saved under it. Without a given name the element SHALL behave as before.

#### Scenario: PDF without a title from an address without a name
- **WHEN** a host shows a PDF without a metadata title from an address that ends in no file
  name, and gives the file name `notes.pdf`
- **THEN** "About this PDF" names the PDF `notes.pdf`

#### Scenario: Download under the given name
- **WHEN** the same host leaves the download button on and the reader activates it
- **THEN** the browser saves the file as `notes.pdf`

#### Scenario: No name given
- **WHEN** a host gives no file name
- **THEN** the PDF is named and downloaded as before

### Requirement: Why a PDF has no cover
The library SHALL offer a host page the first page of a PDF together with the reason when there
is none: the PDF needs a password, the PDF is damaged, or it cannot be read for another reason.
The existing cover function SHALL keep its result.

#### Scenario: Readable PDF
- **WHEN** a host asks for the cover of a readable PDF
- **THEN** it gets the picture and the page count, and no reason

#### Scenario: Protected PDF
- **WHEN** a host asks for the cover of a PDF that needs a password
- **THEN** it gets no picture and the reason "password"

#### Scenario: Damaged PDF
- **WHEN** a host asks for the cover of a PDF cut off in the middle
- **THEN** it gets no picture and the reason "damaged"

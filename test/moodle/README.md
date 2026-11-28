# Local Moodle testbed

A throwaway Moodle in rootless podman, used to check how Moodle serves a sectile
standalone folder that was uploaded as a zip into a "File" resource.

## Run

```sh
test/moodle/up.sh                        # start; installs on first run (~1 min), then ~1 s
test/moodle/upload.sh viewer.zip [name]  # create or replace a File resource in course SECTILE
test/moodle/down.sh                      # stop, keep data
test/moodle/down.sh --purge              # remove containers, volumes and config.php
```

`upload.sh` prints `view=<.../mod/resource/view.php?id=N>` and
`pluginfile=<.../pluginfile.php/<contextid>/mod_resource/content/<revision>/index.html>`
on stdout (diagnostics on stderr). The zip must have `index.html` at its top
level. Uploading again under the same name replaces the files of the existing
resource and increments its revision, as editing the resource in Moodle does.

| What | Value |
| --- | --- |
| URL | <http://localhost:8088> (bound to 127.0.0.1 only) |
| Admin | `admin` / `Sectile-test1!` |
| Student | `student` / `Sectile-test1!`, enrolled in course `SECTILE` |
| Moodle | 5.0.12 (`MOODLE_500_STABLE`), PHP 8.3, PostgreSQL 17 |
| Pod / containers | `sectile-moodle` / `sectile-moodle-web`, `sectile-moodle-db` |
| Volumes | `sectile-moodle-pgdata` (database), `sectile-moodle-data` (moodledata) |
| Source checkout | `../.moodle-testbed/moodle-MOODLE_500_STABLE` (next to the sectile repo, mounted read-only) |

`up.sh` generates `config.php` in the source checkout. Overrides:
`SECTILE_MOODLE_PORT`, `SECTILE_MOODLE_BRANCH`, `SECTILE_MOODLE_TESTBED`. Port and
branch are fixed when the pod is created, so run `down.sh --purge` before
changing them. Only `MOODLE_500_STABLE` is tested; for 5.1+ (web root in
`public/`) `up.sh` sets the document root but stops if `vendor/` is missing.

## Files

- `lib.sh` — shared names and helpers.
- `setup.php` — creates course and student (run by `up.sh`).
- `upload.php` — creates the resource through Moodle's API (run by `upload.sh`).
- `probe/` — reproduces the findings below:
  - `probe/build-zip.sh` builds a probe zip (small test page, real pdf.js files
    under `.mjs` and `.js` names, a 1.3 MB PDF) and prints its path.
  - `probe/headers.sh <zip> <pluginfile URL>` logs in as the student with curl
    and prints the response headers per file plus Range request results.
  - `node test/moodle/probe/browser.mjs [view URL]` opens the resource in
    headless Chromium as the student. Set `PROBE_CHROMIUM` to a Chromium
    executable if the Playwright browser build is not installed.

```sh
zip="$(test/moodle/probe/build-zip.sh)"
test/moodle/upload.sh "$zip" "sectile probe"
test/moodle/probe/headers.sh "$zip" http://localhost:8088/pluginfile.php/13/mod_resource/content/1/index.html
```

## Check the viewer in Moodle

```sh
npm run build
node bin/sectile.mjs pack slides.pdf -o /tmp/viewer.zip
test/moodle/upload.sh /tmp/viewer.zip "viewer"         # prints view=<URL>
node test/moodle/viewer-check.mjs <view URL> [chromium|firefox] [screenshot.png]
```

`viewer-check.mjs` logs in as the student, opens the resource and checks grid, previews, range
requests, the size on the download button and in "About this PDF", lightbox, address, search, deep link after reload and, with `SECTILE_SECOND=name.pdf`,
a second file. `SECTILE_THROTTLE=20` limits the line to 20 Mbit/s with 40 ms latency (Chromium
only) and prints the loading times recorded in `openspec/changes/viewer-v1/design.md`.
`SECTILE_QUERY` sets the search words; the default is only an example.

## Findings

Measured on Moodle 5.0.12 with default settings, as `student`, with curl and
headless Chromium (Playwright build 1248). Firefox and Safari were not run.

**A sectile folder works in a Moodle File resource if every script file is
named `.js`. Files named `.mjs` do not load.**

### What breaks

1. **`.mjs` is served as `text/plain; charset=utf-8`.** Moodle does not know the
   extension and falls back to content sniffing. Browsers refuse it for module
   scripts, so `import './x.mjs'`, `new Worker('x.mjs', {type: 'module'})` and
   pdf.js's `pdf.mjs` / `pdf.worker.mjs` all fail:
   `Failed to load module script: Expected a JavaScript-or-Wasm module script
   but the server responded with a MIME type of "text/plain"`. The same files
   renamed to `.js` work, including the module worker.
2. **`.wasm` is served as `application/octet-stream`.**
   `WebAssembly.compileStreaming` / `instantiateStreaming` fail with
   `Incorrect response MIME type. Expected 'application/wasm'`. Fetching the
   bytes and calling `WebAssembly.compile(arrayBuffer)` works. Whether pdf.js's
   own wasm decoders (openjpeg, jbig2, qcms) load was not exercised: the test
   PDF needs none of them.
3. **`.svg` is served with `Content-Disposition: attachment`.** It still
   displays as `<img src>`, but navigating to it downloads it.

### What works

- **Entry point.** `view.php?id=N` answers `303` with
  `Location: http://localhost:8088/pluginfile.php/13/mod_resource/content/1/index.html`
  (`pluginfile.php/<contextid>/mod_resource/content/<revision>/<path>`), for
  the student and for the admin. The HTML is served byte-identical and not
  framed. Relative URLs (`./app.js`, `./deck.pdf`, `./sub/data.json`,
  `new URL('./worker.js', import.meta.url)`) resolve next to it and load.
- **Module worker from `.js`**: starts and answers. pdf.js 6.5.438 with
  `build/pdf.js` + `build/pdf.worker.js` runs a real worker, renders a page
  and extracts its text.
- **Range requests on the PDF**:

  ```
  Range: bytes=0-1023         -> HTTP/1.1 206 Partial content
                                 Accept-Ranges: bytes
                                 Content-Length: 1024
                                 Content-Range: bytes 0-1023/1367312
                                 Content-Type: application/pdf
  Range: bytes=700000-765535  -> 206, Content-Range: bytes 700000-765535/1367312, Content-Length: 65536
  Range: bytes=-1024          -> 206, Content-Range: bytes 1366288-1367311/1367312
  Range: bytes=99999999-      -> 200 with the whole file (not 416)
  ```

  Returned bytes match the file. The full response has `Content-Length: 1367312`
  and `Accept-Ranges: bytes`, and is not gzip-compressed. pdf.js with
  `rangeChunkSize: 65536, disableAutoFetch: true, disableStream: true` made one
  full request, which it aborted, and then 14 range requests, all `206`. One
  64 KiB range took 11–15 ms here.
- **No security headers at all** on any file: no `Content-Security-Policy`, no
  `X-Frame-Options`, no `X-Content-Type-Options`, no sandbox, no CORS or
  cross-origin isolation headers.

### Headers per file type

| File | Content-Type | Content-Disposition | Accept-Ranges |
| --- | --- | --- | --- |
| `.html` | `text/html;charset=UTF-8` | inline | bytes |
| `.js` | `application/x-javascript` | inline | bytes |
| `.mjs` | `text/plain; charset=utf-8` | inline | none |
| `.css` | `text/css;charset=UTF-8` | inline | bytes |
| `.json` | `application/json` | inline | bytes |
| `.pdf` | `application/pdf` | inline | bytes |
| `.wasm`, `.bcmap`, `.pfb`, `.ttf` | `application/octet-stream` | inline | bytes |
| `.svg` | `image/svg+xml` | attachment | bytes |
| `.map`, `.ftl`, `.txt` | `text/plain; charset=utf-8` | inline | none |

Every response also carries `Content-Length`, `Last-Modified`, an `Etag` (the
content hash) and:

```
Cache-Control: private, max-age=21600, no-transform
Expires: <now + 6 h>
Pragma:
```

`If-None-Match` and `If-Modified-Since` give `304`. HTML, JS and CSS are
gzip-compressed on request (`Vary: Accept-Encoding`); large ones then come
chunked without `Content-Length`.

### Things to keep in mind

- **Files are cached for 6 hours and the revision does not help within one
  URL.** The revision in the path is ignored by the server:
  `.../content/1/index.html` returns the current files after a re-upload. A
  student who follows `view.php` gets the new revision URL, so the new files;
  a student who bookmarked or kept open an old pluginfile URL may see cached
  old files for up to 6 hours.
- **All files need the login session.** Without it every pluginfile URL answers
  `303` to `/login/index.php`. A `fetch()` after the session expired therefore
  receives the login page's HTML with status 200 instead of the PDF or script.
- **Display modes.** Moodle has Automatic (0), Embed (1), In frame (2), New
  window (3), Force download (4), Open (5), In pop-up (6). This site's default
  offers 0, 1, 4, 5, 6; "In frame" and "New window" are disabled.
  `upload.php` sets Open (5), which is the plain redirect described above. The
  other modes were not tested.
- A missing file answers `404` with a full Moodle HTML error page.

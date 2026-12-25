# Local Moodle testbed

A throwaway Moodle in rootless podman, to check how Moodle serves a folder that `sectile pack`
wrote and that was uploaded as a zip into a File resource. What a user of Moodle needs to know
is in [docs/moodle.md](../../docs/moodle.md#what-moodle-does).

## Run

```sh
test/moodle/up.sh                        # start; installs on first run (~1 min), then ~1 s
test/moodle/upload.sh viewer.zip [name]  # create or replace a File resource in course SECTILE
test/moodle/down.sh                      # stop, keep data
test/moodle/down.sh --purge              # remove containers, volumes and config.php
```

| What | Value |
| --- | --- |
| URL | <http://localhost:8088> (bound to 127.0.0.1 only) |
| Admin | `admin` / `Sectile-test1!` |
| Student | `student` / `Sectile-test1!`, enrolled in course `SECTILE` |
| Moodle | 5.0.12 (`MOODLE_500_STABLE`), PHP 8.3, PostgreSQL 17 |
| Pod / containers | `sectile-moodle` / `sectile-moodle-web`, `sectile-moodle-db` |
| Volumes | `sectile-moodle-pgdata` (database), `sectile-moodle-data` (moodledata) |
| Source checkout | `../.moodle-testbed/moodle-MOODLE_500_STABLE` (next to the sectile repo, mounted read-only) |

- `upload.sh` prints `view=<.../mod/resource/view.php?id=N>` and
  `pluginfile=<.../pluginfile.php/<contextid>/mod_resource/content/<revision>/index.html>` on
  stdout, diagnostics on stderr. The zip must have `index.html` at its top level. It sets
  *Display* to "Open". Uploading again under the same name replaces the files and increments
  the revision, as editing the resource in Moodle does.
- `up.sh` generates `config.php` in the source checkout. Overrides: `SECTILE_MOODLE_PORT`,
  `SECTILE_MOODLE_BRANCH`, `SECTILE_MOODLE_TESTBED`. Port and branch are fixed when the pod is
  created, so run `down.sh --purge` before changing them.
- Only `MOODLE_500_STABLE` is tested. For 5.1 and later (web root in `public/`) `up.sh` sets the
  document root but stops if `vendor/` is missing.

## Check the viewer in Moodle

```sh
npm run build
node bin/sectile.mjs pack slides.pdf -o /tmp/viewer.zip
test/moodle/upload.sh /tmp/viewer.zip "viewer"         # prints view=<URL>
node test/moodle/viewer-check.mjs <view URL> [chromium|firefox] [screenshot.png]
```

`viewer-check.mjs` logs in as the student, opens the resource and checks grid, previews, range
requests, the size on the download button and in "About this PDF", the enlarged page, the
address, search and a deep link after reload.

| Variable | Does |
|---|---|
| `SECTILE_SECOND=name.pdf` | Also checks a second file. |
| `SECTILE_THROTTLE=20` | Limits the line to 20 Mbit/s with 40 ms latency (Chromium only) and prints loading times. |
| `SECTILE_QUERY` | The search words; the default is only an example. |

## Probe how Moodle serves files

```sh
zip="$(test/moodle/probe/build-zip.sh)"   # a test page, pdf.js under .mjs and .js names, a PDF
test/moodle/upload.sh "$zip" "sectile probe"
test/moodle/probe/headers.sh "$zip" <pluginfile URL>   # headers per file, range requests, as the student
node test/moodle/probe/browser.mjs [view URL]          # the same page in headless Chromium
```

Set `PROBE_CHROMIUM` to a Chromium executable if the Playwright browser is not installed.
`lib.sh` holds shared names, `setup.php` creates course and student, `upload.php` creates the
resource through Moodle's API.

## What the viewer has to respect

Found with the probe on Moodle 5.0.12, default settings, in Chromium:

- **Every script must be named `.js`.** Moodle serves `.mjs` as `text/plain`, which browsers
  refuse for module scripts and module workers. `.js` comes as `application/x-javascript` and
  works, the module worker included.
- **`.wasm` comes as `application/octet-stream`.** `WebAssembly.compileStreaming` fails;
  compiling the fetched bytes works. Whether PDF.js's own decoders load there was not tried.
- **`.svg` comes with `Content-Disposition: attachment`.** It shows as `<img src>`, but going to
  its address downloads it.
- **Without a session every file answers `303` to the login page.** A `fetch()` after the
  session expired gets the login page's HTML with status 200 instead of the PDF or script.
- **The revision in the address is ignored:** `.../content/1/index.html` returns the current
  files. With `Cache-Control: private, max-age=21600`, an old address may show cached files for
  up to 6 hours.
- Range requests on the PDF answer `206`. A range past the end answers `200` with the whole
  file, not `416`.
- Relative addresses resolve beside `index.html`, which is served unchanged and not framed. No
  `Content-Security-Policy`, `X-Frame-Options` or cross-origin isolation headers are set.
- A missing file answers `404` with a Moodle HTML page.

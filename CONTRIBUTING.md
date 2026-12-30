# Contributing to sectile

The rules for the code are in [AGENTS.md](AGENTS.md): layout, size limits, what may import
what, commits, and what must not go into this repository. They hold for people and coding
agents alike.

## Setup

Node 22.13 or newer.

```sh
npm ci
npx playwright install chromium firefox   # once, for the smoke tests
```

## Tiers

The browser tests take minutes, so they run in tiers. Each tier runs `npm run check` and the
unit tests first, then builds if a source has changed since the last build.

| Command | When | What runs in the browsers |
|---|---|---|
| `npm run test:change` | while working | the spec files of the areas the changed files belong to, in Chromium |
| `npm run test:merge` | before a merge; GitHub on a pull request and on main | every spec file in Chromium, and in Firefox those where the browsers can differ |
| `npm run test:full` | before a release; GitHub once a week | every spec file in both browsers |

A change is done when `npm run test:merge` passes; [AGENTS.md](AGENTS.md#commands) says what
`check` covers. `npm run test:ui` is the browser part of `test:full` alone, and takes
spec files and `--project` after `--`.

- Changed is what differs from where the branch left `main`, committed or not;
  `node scripts/tiers.mjs change --since <commit>` takes another start, and `--list` only says
  what would run and why.
- `test/tiers.json` holds the areas: for each, its sources and the spec files that test them.
  A file that no area names may break anything and runs the tier `merge`. Enter a source only
  where a mistake in it shows in the spec files of its area.
- A new spec file belongs to an area, or `npm run check` fails. It runs in Firefox before a
  merge unless `chromiumOnly` lists it: list it where it tests what sectile computes, and not
  where it tests keys, focus, layout, storage, files or the full screen.
- What follows `--` goes to Playwright: `npm run test:merge -- --workers=4`. A second run beside
  another needs its own port: `SECTILE_PORT=4190 npm run test:change`.

## difftych in the tests

`sectile watch` compares with [difftych](docs/watch.md#changed-pages-need-difftych). The tests
need none: `test/fixtures/difftych.mjs` stands in for it and prints results recorded in
`test/fixtures/difftych/`. After a change of a fixture or of the version of difftych, empty that
folder and run `npm run record` with difftych installed: it records what the tests meet.

With difftych installed (or named in `SECTILE_DIFFTYCH`), `test/unit/recorded.test.ts` holds
the recorded results to what it writes, and `test/smoke/real-watch.spec.ts` runs it; without it
both are skipped, unless `SECTILE_DIFFTYCH_REQUIRED=1`.

## Looking at it

After `npm ci`, make the fixture PDFs and the built files once: `npm run fixtures`, then
`npm run build`.

```sh
npm run serve       # http://127.0.0.1:4173/ with the fixture PDFs; ?file=sheet.pdf
                    # http://127.0.0.1:4173/sectile/ is the web page (dist/site)
node test/serve.mjs 4173 <folder>   # also serve the PDFs of a folder, read-only
node test/decks.mjs <file.pdf> ...  # how sectile reads real PDFs
node test/perf.mjs <url>            # loading and scrolling times
node test/diff.mjs <old.pdf> <new.pdf> --list   # what sectile sees as changed between two PDFs
node test/serve.mjs 4180 --only test/lab node_modules/pdfjs-dist/build <folder with PDFs>
                                    # then /readability.html: ways of rendering previews, side by side
```

`test/moodle/` holds a local Moodle in podman; see [its README](test/moodle/README.md).

## The picture in the README

`npm run picture`, after a build, takes `docs/images/overview.jpg` and `overview-dark.jpg` anew.
Run it when the interface changes.

## How a change goes through OpenSpec

What sectile does is written down in `openspec/specs/`, one folder per capability. A change of
that behaviour is planned before it is built, in `openspec/changes/<name>/`:

- `proposal.md`: why, and what changes, with what is out of scope
- `design.md`: how, where that needs saying
- `specs/`: the requirements and scenarios that are added, changed or removed
- `tasks.md`: the steps, each ending with `npm run test:merge` passing

When a change is built, its requirements move into `openspec/specs/` and its folder is deleted:
the specs say what sectile does, and the plan is not kept in the repository. The
[OpenSpec](https://github.com/Fission-AI/OpenSpec) tool helps with the first; where it moves a
finished change to `openspec/changes/archive/`, git ignores that folder.
A fix that only brings the code back to what a spec says needs a test, not a change.

## Words in the interface

What the interface and the documentation show uses these words, and no others for the same
thing. Names in the code, attributes, events and the specs keep theirs.

| Word | For | Not |
|---|---|---|
| page | what a card shows, and what is presented | slide |
| step | one of the PDF pages that a page built up in steps consists of | |
| PDF | a file | deck, document, lecture |
| group | PDFs that belong together and open as one overview | lecture, course |
| overview | the grid of one PDF or of one group | |
| chapter, section | the first and the second level of headings | bookmark, outline |
| sections | the headings of a PDF as a whole, as in "Add sections" | structure |
| table of contents | the panel that lists them | TOC |
| pile | the pages of a section folded onto one card | stack |
| sections file | the text file that holds names, groups and sections | |

- Nobody is addressed as a lecturer or a student: the PDF may be a thesis, a handbook or exams.
- The interface says "you", and never "I", "me" or "we". The one exception is what the visitor
  copies to say it themselves: the prompt and the sentences for the assistant.
- A button is a plain verb, with its object where its place does not say it: "Add PDFs", "Save",
  "Show separately".
- A reload forgets everything, unless "Keep on this device" is on. No paragraph says so: "Save"
  shows that something is not saved, and the browser asks before the page is left with it.
- "Save" is a file, and nothing else is called so. What the browser holds is "kept".
- Never "upload" for reading a file, and never that files stay "through sectile": they stay on
  the device.

`test/unit/web-wording.test.ts` holds the web page and the viewer to some of this.

## Tests

Tests use PDFs that `test/fixtures/` generates. Never add a PDF, text or a title from real
teaching material, also not from a bug report: build a fixture that shows the same thing.

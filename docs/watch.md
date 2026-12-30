# Watch a build folder

For people who build their PDFs themselves: an overview that follows your builds and flags what
each build changed.

```sh
node bin/sectile.mjs watch path/to/build-folder          # prints http://127.0.0.1:4178/
node bin/sectile.mjs watch deck.pdf --port 4300 --open   # one file
node bin/sectile.mjs watch build --base released         # also compare with released/<name>.pdf
```

Build sectile first, see [Install](../README.md#install). To flag what changed, `watch` also
needs the program [difftych](#changed-pages-need-difftych).

## Changed pages need difftych

[difftych](https://github.com/hutzelmann/difftych) compares two PDFs, page by page. It is a
program of its own, and its project tests it on Linux, macOS and Windows. `sectile watch` is
tested on Linux only, also together with difftych.

Its [release](https://github.com/hutzelmann/difftych/releases/tag/v0.3.0) has built programs.
Run the commands for your system in an empty folder:

| System | File | Needs |
|---|---|---|
| Linux, x86-64 | `difftych-x86_64-linux.tar.gz` | glibc 2.31 or newer, not Alpine |
| Linux, ARM64 | `difftych-aarch64-linux.tar.gz` | the same |
| macOS, Apple silicon | `difftych-aarch64-macos.tar.gz` | macOS 11 or newer |
| macOS, Intel | `difftych-x86_64-macos.tar.gz` | macOS 11 or newer |
| Windows, x86-64 | `difftych-x86_64-windows.zip` | Windows 10, Windows Server 2016 or newer |
| Windows, ARM64 | `difftych-aarch64-windows.zip` | Windows 11 |

For the other processor put the name of its file into the commands.

**Linux**

```sh
curl -fLO https://github.com/hutzelmann/difftych/releases/download/v0.3.0/difftych-x86_64-linux.tar.gz
curl -fLO https://github.com/hutzelmann/difftych/releases/download/v0.3.0/SHA256SUMS
sha256sum --ignore-missing -c SHA256SUMS && tar -xzf difftych-x86_64-linux.tar.gz &&
  install -D difftych-x86_64-linux/difftych ~/.local/bin/difftych
```

**macOS**, which may lack `sha256sum`; `shasum -a 256` takes its place:

```sh
curl -fLO https://github.com/hutzelmann/difftych/releases/download/v0.3.0/difftych-aarch64-macos.tar.gz
curl -fLO https://github.com/hutzelmann/difftych/releases/download/v0.3.0/SHA256SUMS
shasum -a 256 --ignore-missing -c SHA256SUMS && tar -xzf difftych-aarch64-macos.tar.gz &&
  mkdir -p ~/.local/bin && install difftych-aarch64-macos/difftych ~/.local/bin/difftych
```

On Linux and macOS, `~/.local/bin` must be in your `PATH`.

**Windows**, in PowerShell:

```powershell
curl.exe -fLO https://github.com/hutzelmann/difftych/releases/download/v0.3.0/difftych-x86_64-windows.zip
curl.exe -fLO https://github.com/hutzelmann/difftych/releases/download/v0.3.0/SHA256SUMS
if ((-split (Get-Content -Raw SHA256SUMS)) -contains (Get-FileHash difftych-x86_64-windows.zip).Hash) {
  Expand-Archive difftych-x86_64-windows.zip -DestinationPath $HOME -Force
} else { Write-Error "The checksum does not match." }
```

Then add the folder `difftych-x86_64-windows` in your home folder to your `Path`.
Windows Server 2016 and Windows 10 before version 1803 have no `curl.exe`; there fetch both
files with a browser.

The checksum tells whether the file arrived whole, not who made it. The programs are not
signed: one fetched with a browser is stopped at first by macOS and may be by Windows, see
[difftych's notes](https://github.com/hutzelmann/difftych/tree/v0.3.0#when-macos-or-windows-stops-the-program).

If no built program suits your system, build it from source with [Rust](https://rustup.rs)
1.92 or newer:

```sh
cargo install --git https://github.com/hutzelmann/difftych --tag v0.3.0 --locked difftych-cli
```

`watch` takes, in this order, the program that `--difftych <program>` names, the one the
environment variable `SECTILE_DIFFTYCH` names, or `difftych` in `PATH`. It needs version 0.2.0
or later and says on the terminal whether it compares.

Without difftych, `watch` still follows your builds and shows the new pages. No page is flagged,
and the bar says so.

## The list of the folder

The address lists the PDFs of the folder on shelves, as cards with their first page.

- **A shelf** holds the PDFs whose names share a prefix up to a `-` or `_`: `crs-handout.pdf`
  and `crs-sheets.pdf` make the shelf "crs". The rest of the name is the kind ("Handout").
- **Its name** is the Keywords of its PDFs (in LaTeX: `\hypersetup{pdfkeywords=…}`), else the
  prefix.
- Shelves and kinds stand alphabetically, and a build moves nothing. A card built within the
  hour is tinted.

Choose a PDF, or "Follow latest build", which always shows the PDF built last.

## A PDF and its rebuilds

When the PDF is rebuilt, the page takes the new version and keeps zoom, place, selection, search
and folded sections. The new pages show at once; when difftych is done, a note says what the
build did ("Rebuilt: 3 changed, 1 new"), and the pages are flagged on their cards and in the map.
A bar under the toolbar has the counts, "Only changes", previous and next change, and "Select",
the range of all changed pages.

Double-click a changed page and press `B` to see it before and after. What did not change is
dimmed, what only shifted is half lit; `S` turns that off and on.

The toolbar begins with the way back to the list and a menu of the folder's PDFs.

## Changed since when

The menu in the bar says what the pages are measured against:

| Choice | Measures against |
|---|---|
| **in the last build** (default) | the build before |
| **since you marked as seen** | the state when you pressed "Mark as seen"; later builds add up |
| **since the start of the session** | the state when `watch` was started |
| **since the build of 14:20**, … | an older build that is still kept |
| **against the base folder** (default with `--base`) | the PDF of the same name in that folder |

## What counts as a change

- Pages are matched by what is on them, not by position or label: one inserted page does not
  flag all that follow, and a page that was split is found.
- Page numbers that moved on, renumbered citations and the numbers of a list that counted on
  behind an added or removed item do not count. On a changed page they are told as
  "renumbered".
- A page on which content only shifted, pushed down or come from the page before, is not
  flagged.
- Drawings and images are compared exactly: a page whose image was only stored anew, in another
  size or quality, counts as changed.
- A page built up in steps is changed when one of its steps is, or when a step came or went.
- When more than a third of the pages changed, flags show only under "Only changes".

## What is a build

- A PDF is taken up once it is complete and has not changed for half a second (`--quiet`).
- States within three seconds of each other are one build (`--merge`).
- A build that takes longer between two states of its PDF needs `--done` or `--busy`, see
  [recipes](#recipes).

## What is kept

The server keeps earlier builds as copies in a temporary folder, the last 8 per PDF (`--keep`),
and deletes them when it stops. They take as much room as the PDFs. It listens on 127.0.0.1
only and never writes into the watched folder or the base folder.

## Options

| Option | Does | Default |
|---|---|---|
| `--port N` | the port to listen on; 0: one that is free, named in the printed address | 4178 |
| `--open` | opens the page in the browser | |
| `--base <folder>` | also compares with the PDFs of the same name in this folder | |
| `--keep N` | builds kept per PDF | 8 |
| `--quiet <ms>` | how long a PDF must be unchanged before it is taken up | 500 |
| `--merge <s>` | states within this time are one build; 0: every state counts | 3 |
| `--done <file>` | a file the build writes last | |
| `--busy <file>` | a file that exists while a build runs | |
| `--difftych <program>` | the program that compares two builds; without it changed pages are not flagged | `SECTILE_DIFFTYCH`, else `difftych` in `PATH` |
| `--compare-limit <s>` | the most seconds one comparison may take | 60 |
| `--spotlight <program>` | a program that says instead of difftych where two pages differ, for the dimming in Before and After. Its interface: `sectile watch --help` | |
| `--kinds <list>` | the order of the kinds on a shelf, comma-separated; `lecture` is a ready list | alphabetical |
| `--title <name>` | the name of the list | the git repository, else the folder |

In `--done` and `--busy`, `{name}` stands for the PDF's name without `.pdf`. The files are looked
for from the folder `watch` is run in.

## Recipes

**latexmk** writes a whole PDF after each pass, and an early pass can differ from the final one.
It writes its `.fdb_latexmk` last:

```sh
latexmk -pdf -auxdir=build/aux -outdir=build deck.tex
node bin/sectile.mjs watch build --done 'build/aux/{name}.fdb_latexmk'
```

After a build that was killed, the PDF is not shown until the next build ends.

**A build of several tools** with gaps of more than three seconds between its steps:

```sh
node bin/sectile.mjs watch build --busy .building
touch .building && ./build.sh; rm .building
```

## Compare with an earlier version

This interface is experimental and may change in a later version.

In your own page, the comparison is an extension of the viewer, in `watch.js` beside
`sectile.js`, where [`sectile embed`](embedding.md) puts both:

```js
import './sectile/sectile.js'; // the paths from a page beside the folder "sectile"
import { changes } from './sectile/watch.js';

const viewer = document.querySelector('sectile-viewer');
const compare = viewer.use(changes());
compare.base = 'slides-before.pdf';
```

Without more, the viewer compares the text and a small picture of each page itself.
`changes({ compare })` takes a function that returns what `difftych compare` (0.2.0 or later)
wrote of the version in `base` and the PDF shown, and flags from that:

```js
const compare = viewer.use(changes({
  // Made beforehand: difftych compare slides-before.pdf slides.pdf > slides.changes.json
  compare: () => fetch('slides.changes.json').then((answer) => answer.json()),
}));
compare.base = 'slides-before.pdf'; // still needed: for Before and After
```

| Member | Meaning |
|---|---|
| `base` | The address of an earlier version of the same PDF, or `null`: nothing is compared. |
| `baseCacheKey` | As `cache-key`, for the version in `base`. |
| `only` | Show only the pages that changed, are new or moved. |
| `result` (read only) | The detail of the last `changes` event, or `null`. |
| `spotlight` | A function that returns where a pair of pages differs, to dim the rest; `null`: what a difftych result says, else no button. |

`changes({ normalize })` takes a function from a page's text to the text that is compared. It
replaces the masking of citation numbers. It has no effect with `compare`.

| Event | Detail | When |
|---|---|---|
| `changes` | `{ counts, changed, added, moved, removed, base, complete, mostlyChanged }` | The comparison has a result: page labels, and for `removed` `{ label, title, after }`. It fires for the text (`complete: false`) and again when the pictures are compared too; with `compare`, once. |

Elements with `slot="changes-start"` and `slot="changes-actions"` appear at the start and the end
of the bar. Several PDFs shown as one are not compared. Without the viewer, see
[the model](embedding.md#use-the-model-without-the-viewer).

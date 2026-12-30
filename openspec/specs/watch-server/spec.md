# watch-server Specification

## Purpose

Keeps the viewer open on a build folder while the lecturer works: the page follows each rebuild
and shows what it changed, against a state the reader chooses. A working view, not a history.

## Requirements

### Requirement: Watch command
`sectile watch <folder-or-pdf>` SHALL serve the viewer and the PDFs of that folder on a local
address, print that address, and stop cleanly on an interrupt. Given a folder, the address SHALL
list its PDFs, sorted, each a link to its view. Given one PDF, the address SHALL show that PDF.

#### Scenario: Folder
- **WHEN** the command runs on a folder with `deck.pdf`, `small.pdf` and `notes.txt`
- **THEN** the page lists `deck.pdf` and `small.pdf` with links

#### Scenario: Stop
- **WHEN** the process gets an interrupt
- **THEN** it exits with code 0 and its temporary folder is gone

### Requirement: Local and read-only
The server SHALL listen on the loopback address only and SHALL answer only requests addressed to
it by that address. With the port 0 it SHALL listen on a port that is free and name it in the address it
prints, so that servers started side by side never meet. It SHALL serve the viewer's files, PDFs with plain names from the watched
folder, the kept states and, when given, PDFs of the same names from the base folder, and nothing
else. It SHALL support range requests. It SHALL NOT write into the watched folder or the base
folder. The file rule of the page SHALL stay as strict as on a static host.

#### Scenario: Path tricks
- **WHEN** a request names `notes.txt`, `..%2Fbuild%2Fdeck.pdf` or a state of another file through
  an encoded path
- **THEN** the answer is 404

#### Scenario: Nothing written
- **WHEN** the server has followed several rebuilds and a pin
- **THEN** the watched folder holds the files it held before

### Requirement: A build is announced when it is whole
The server SHALL announce a rebuilt PDF to open pages only when the file has not changed for half
a second and starts and ends like a PDF. A file with the bytes of the current state SHALL be no
build: nothing is kept and nothing announced.

#### Scenario: Half-written file
- **WHEN** the first half of a PDF lies in the folder for more than a second
- **THEN** the current state stays what it was

#### Scenario: Same bytes
- **WHEN** a build writes the PDF anew with the bytes it had
- **THEN** no build is counted and the page does not reload

### Requirement: Spotlight program
With `--spotlight <program>`, the server SHALL answer the page's question where a page of the
state shown differs from a page of the state compared with, by calling the program as
`<program> regions <before.pdf> <page> <page> <after.pdf> <page> <page>` on its copies of the
two states and passing on its JSON answer. It SHALL remember answers for the same bytes and
pages. Without the option the page SHALL NOT offer the spotlight.

#### Scenario: Asked twice
- **WHEN** the reader opens the same changed slide twice
- **THEN** the program runs once

### Requirement: Resetting the earlier states
The menu of what to compare with SHALL end with "Forget earlier builds", which forgets the
earlier states of the PDF shown: its builds and the state marked as seen are deleted, and the
current state becomes the start. The PDF shown SHALL stay as it is, and until the next build
nothing SHALL count as changed. Other pages that show the same PDF SHALL learn of it.

#### Scenario: Forgetting after several builds
- **WHEN** a PDF has a start state, five builds and a state marked as seen, and the reader
  chooses "Forget earlier builds"
- **THEN** only the current state is kept, the bar reads "Changes in the last build" with
  "none yet", and the next build is compared with that state

### Requirement: A pass is not a build
The server SHALL accept the name of a file that the build writes last (`--done`, with `{name}`
for the PDF's name without `.pdf`). While a PDF is newer than that file, the server SHALL NOT
take it up as a build, however whole it is. Without `--done` the server SHALL NOT look for any
file of a build tool. For what lies in the folder when the server starts, this SHALL NOT apply.

#### Scenario: latexmk with two passes
- **WHEN** the server runs with `--done '{name}.fdb_latexmk'`, latexmk writes the PDF after its
  first pass, runs a second pass and then writes its `.fdb_latexmk`
- **THEN** one build is announced, with the PDF of the second pass

#### Scenario: No such file
- **WHEN** a PDF is rewritten for which no such file exists
- **THEN** it is taken up once it is whole, as without the option

#### Scenario: No fallback
- **WHEN** a file `deck.fdb_latexmk` older than `deck.pdf` lies beside it and `--done` is not given
- **THEN** `deck.pdf` is taken up after the quiet time

### Requirement: Bounded set of earlier states
For each PDF the server SHALL keep the state at its start, the last builds (8 unless set with
`--keep`) and one state that the reader pinned, as copies in a temporary folder of its own. Older
builds SHALL be dropped. The start state and the pinned state SHALL NOT be dropped; pinning
another state SHALL release the one pinned before. All copies SHALL be deleted when the server
stops.

#### Scenario: Ring is full
- **WHEN** the server keeps 3 builds, state 2 is pinned and builds 4 to 7 arrive
- **THEN** the kept states are 0, 2, 5, 6 and 7, and state 3 is gone from the address and the disk

#### Scenario: Pin moves
- **WHEN** the reader then pins the current state
- **THEN** the kept states are 0, 5, 6 and 7

### Requirement: Following a rebuild
A page of the server that shows a PDF SHALL take the new version when a build is announced,
without moving the grid or taking focus, and SHALL say in a short note when it was rebuilt and
how many slides changed against what the reader compares with. The new pages SHALL show before
they are compared; the flags and the counts follow when difftych is done.

#### Scenario: Rebuild
- **WHEN** the watched `deck.pdf` is replaced by its second version while `2:07` is in view
- **THEN** `2:07` stands where it stood, and then a note reads "Rebuilt: 2 changed, 1 new, 1 moved,
  1 removed" with the time of the build, and `2:06` is flagged

### Requirement: Comparing builds with difftych
The server SHALL compare two states of a PDF with the program difftych, version 0.2.0 or
later: the one `--difftych <program>` names, else the one the environment variable
`SECTILE_DIFFTYCH` names, else `difftych` in `PATH`; on Windows that is `difftych.exe` in a
folder of `PATH`, never one that only lies in the current folder. A named path that is no file SHALL keep
the server from starting. It SHALL ask for the version once at the start and SHALL say on the
terminal whether it compares.

It SHALL compare only when a page asks, on its own copies of the two states (or the file of the
base folder), one pair at a time, and SHALL answer with the bytes difftych wrote. It SHALL keep
the last 32 answers by the bytes compared, and keep no failure. A comparison SHALL end when a
newer build of its PDF is taken up, when nobody waits for it, when the server stops, and at its
limit (`--compare-limit <s>`, default 60). A failed comparison SHALL be told once per PDF on
the terminal and SHALL NOT hold back the pages.

#### Scenario: Asked twice
- **WHEN** two pages ask for the same two states
- **THEN** difftych runs once and both get its answer

#### Scenario: A newer build
- **WHEN** a build arrives while the states before it are compared
- **THEN** that run ends and the request is answered as superseded

#### Scenario: Another result format
- **WHEN** difftych writes a result of a format version other than 1
- **THEN** the comparison counts as failed, and the terminal says which versions meet, once

### Requirement: Watching without difftych
Without a difftych it can use, the server SHALL follow builds as with it and its pages SHALL
show each new build. No page SHALL be flagged and nothing compared. The bar SHALL say once, in
place of the menu of what to compare with, that changed pages are not flagged and why, with a
link "How to get it"; "Mark as seen" SHALL NOT be offered, and the note after a build SHALL be
"Rebuilt".

#### Scenario: Without difftych
- **WHEN** difftych is not installed and the watched PDF is rebuilt
- **THEN** the page shows the new pages without a flag and the sentence stands once

### Requirement: Choosing what to compare with
The changes bar SHALL begin with the word "Changes" and a menu that completes the sentence with
what the slides are compared with: "in the last build" (the default), "since you marked as
seen", "since the start of the session", "since the build of <time>" for an older build that is
still kept, and with a base folder "against the base folder", which is then the default. Each
choice SHALL show the time of its state. A button "Mark as seen" SHALL make the state shown the
one later builds are compared with and switch to "since you marked as seen". The choice SHALL
last through reloads of the page in the same tab. Changing it SHALL NOT load the PDF shown
again. While there is nothing to compare with, the bar SHALL say so in words.

#### Scenario: Before the first rebuild
- **WHEN** the page opens and nothing was rebuilt yet
- **THEN** the bar reads "Changes in the last build" and "none yet: they show after your next
  build", and no slide is flagged

#### Scenario: Switching
- **WHEN** the reader switches from the last build to the start of the session
- **THEN** the menu reads "since the start of the session", the flags follow, and the PDF shown
  is not requested again

#### Scenario: Mark as seen
- **WHEN** the reader presses "Mark as seen"
- **THEN** the menu reads "since you marked as seen", nothing is flagged, and the next build is
  compared with that state

#### Scenario: Kept over a reload
- **WHEN** the reader marked as seen and reloads the page
- **THEN** the menu still reads "since you marked as seen"

#### Scenario: Older builds
- **WHEN** the start, build 2 marked as seen, and builds 5, 6 and 7 are kept, and 7 is shown
- **THEN** the menu offers "in the last build" (6), "since you marked as seen" (2), "since the
  start of the session" (0) and "since the build of <time>" for build 5

#### Scenario: Base folder
- **WHEN** the server was started with a base folder that holds the first version of the deck
- **THEN** the menu reads "against the base folder" from the start

### Requirement: Choosing the PDF shown
When a folder is watched, the toolbar of a viewer page SHALL name the PDF shown by course and
kind, "CRS › Presentation", in a button that opens a menu of the folder's PDFs by shelf, in
the order of the list, each with its kind and the time since its build. The menu SHALL begin
with a switch "Follow builds". When it is on, the page shows the PDF built last and changes to
another PDF of the folder once that one is built and the building has been quiet for a moment;
its address is `?follow`. Beside the button the toolbar SHALL say "Following builds" while
following, and otherwise how long ago the PDF shown was built. The list SHALL offer the same
following as "Follow latest build".

#### Scenario: Cards with the first page
- **WHEN** the list of a watched folder is open
- **THEN** each PDF shows on a card with a picture of its first page, its kind or name, the
  time since its build and its number of pages; all cards are the same size whatever the page
  format: a landscape page shows whole, an upright page shows its top part

#### Scenario: Menu by shelf
- **WHEN** the folder holds the `crs-*` fixtures and `deck.pdf`, and `crs-presentation.pdf` is
  shown
- **THEN** the button reads "CRS › Presentation"; its menu offers the switch "Follow builds",
  then the groups "CRS", "CRS-Lab" and "Other PDFs"; "CRS" offers "Presentation", "Handout",
  "Sheets" and "Glossary terms", each with the time since its build, and "Presentation" is
  marked as the PDF shown

#### Scenario: Following the latest build
- **WHEN** the reader turns on "Follow builds" while `small.pdf` is shown, and `deck.pdf` is
  built
- **THEN** the toolbar says "Following builds", and the page changes to `deck.pdf`

#### Scenario: Not following
- **WHEN** a PDF is shown without following
- **THEN** the toolbar says "Built" and how long ago, with the exact time on hover

#### Scenario: One watched file
- **WHEN** a single PDF is watched
- **THEN** the toolbar offers no menu of PDFs

### Requirement: Nothing of this on a static host
A standalone page that was not served by the watch server SHALL NOT ask for any address of the
watch server nor load the watch script.

#### Scenario: Static folder
- **WHEN** the standalone page is opened from a static server
- **THEN** it requests the page, its scripts and the PDF, and nothing under the server's prefix

### Requirement: Keys by the bytes of a state
The watch page SHALL name the content of the PDF shown and of the state compared with by a
fingerprint of their bytes, given by the server, so that the same bytes are not rendered twice
and a build that changes the bytes is rendered anew.

#### Scenario: Rebuilt
- **WHEN** `deck.pdf` is rebuilt with other bytes while it is shown
- **THEN** the viewer's key changes to the fingerprint of the new bytes, and the key of the state
  compared with to that of the old bytes

### Requirement: Coming back to a PDF
When the reader comes back to a PDF in the same tab, the grid SHALL show the place it showed
when they left it, unless the address names a slide. The viewer SHALL offer that place as the
property `place`, to read and to set.

#### Scenario: Back from the list
- **WHEN** the reader scrolled `deck.pdf` so that `2:07` is at the top, went to the list and
  opened `deck.pdf` again
- **THEN** `2:07` is at the top of the grid

#### Scenario: Another tab
- **WHEN** the reader opens `deck.pdf` in a new tab
- **THEN** the grid starts at the top

### Requirement: Cards give the file size
The line under a card of the list SHALL give the size of the PDF's file, after its number of
pages and in the format of the viewer: "5 min ago · 1204 pages · 20.5 MB · 2 rebuilds". After a
build the size SHALL be that of the new build.

#### Scenario: Card of a deck
- **WHEN** the list of the fixture folder is open
- **THEN** the card of `deck.pdf` reads the time since its build, "90 pages" and its size in kB,
  in that order

#### Scenario: Rebuilt
- **WHEN** `deck.pdf` is replaced by a larger build while the list is open
- **THEN** its card gives the new size

### Requirement: Following waits for a presentation
While a presentation runs, the page SHALL NOT change to another PDF because of "Follow builds". It
SHALL change after the presentation has ended.

#### Scenario: Another PDF built during a talk
- **WHEN** "Follow builds" is on, `small.pdf` is presented and `deck.pdf` is built
- **THEN** the presentation goes on, and after leaving it the page changes to `deck.pdf`

### Requirement: The server knows PDFs, no authoring tool
A PDF SHALL be taken up when it is whole and has not changed for a quiet time (`--quiet <ms>`,
default 500). The server SHALL accept the name of a file that exists while a build runs
(`--busy`, with `{name}`); while it exists no PDF SHALL be taken up. For what lies in the folder when
the server starts, this SHALL NOT apply.

#### Scenario: A busy file
- **WHEN** the server runs with `--busy .building`, that file exists and a PDF changes
- **THEN** the PDF is taken up only after the file is gone

### Requirement: States close together are one build
A state that arrives within a merge time after the state before it was taken up
(`--merge <seconds>`, default 3) SHALL take the place of that state. It SHALL NOT count as a
further build, and the state it replaced SHALL NOT be offered to compare with.

#### Scenario: A PDF rewritten by a second tool
- **WHEN** a build writes a whole PDF and another program rewrites it one second later, with no
  option given
- **THEN** the page ends on the second file, one build is counted, and "the last build" compares
  the second file with the state before the build

#### Scenario: Builds far apart
- **WHEN** two states of a PDF arrive ten seconds apart
- **THEN** two builds are counted

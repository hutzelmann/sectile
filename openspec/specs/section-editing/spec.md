# section-editing Specification

## Purpose

Lets the reader correct the headings where they see them: names, levels, a heading removed, a
part, a chapter, a section or a heading below started at a page, with one "Undo". It is an extension that a page installs; the PDF is
never changed, and the page is told of every change. The same state of editing holds the tags
the reader adds (see `reader-tags`).

## Requirements

### Requirement: Editing is installed by the page
Editing sections SHALL be an extension that a page installs on a viewer. A viewer on which it
is not installed SHALL show nothing of it: no button, no entry of a menu, no piece on a card or
a heading; no key SHALL act on headings, and no event of it SHALL be fired. The viewer's script
SHALL hold no code of it.

#### Scenario: Not installed
- **WHEN** a PDF with headings is shown in a viewer without the extension
- **THEN** the toolbar holds no "Edit", a double-click and F2 on an entry rename
  nothing, and the foot of the table of contents is as without the extension

#### Scenario: Installed later
- **WHEN** the extension is installed after the PDF is read
- **THEN** "Edit" stands at the end of the toolbar

### Requirement: Reading is the normal state
With the extension installed, the toolbar SHALL hold one button "Edit" at its end, with a
pencil and the word, for every PDF shown; the table of contents SHALL hold no "Edit". In a
viewer narrower than 640 px it SHALL end the tools; the name of the section in view SHALL follow
it in the room the row leaves, its parts ending in dots, and SHALL give way where that is too
little for a short word: it never takes a row of its own, and "Edit" never stands on a row alone.
In a window up to 380 px wide the buttons with words SHALL show the word without the icon; in every narrow viewer "Paste the answer" SHALL read "Paste answer" without its icon and keep its full name for a screen reader. Until it is pressed the viewer SHALL behave as for reading: a double-click, F2
and a right-click on a heading SHALL do nothing of editing, and no handle SHALL show on
headings or cards. Every PDF and every overview SHALL open in reading.

#### Scenario: Reading
- **WHEN** a PDF with headings is opened and its table of contents is open
- **THEN** its entries have no "…", its cards no button of editing, no line shows under the toolbar,
  "Edit" in the toolbar is not pressed, and the foot of the table of contents holds nothing of
  editing

#### Scenario: Opened again
- **WHEN** editing was on, the reader goes to another PDF and back
- **THEN** the PDF is shown for reading

### Requirement: Editing begins and ends in one place
"Edit" SHALL begin editing, of sections and of tags alike. While editing it SHALL be drawn and
named as pressed, and pressed again it SHALL end editing. Where the PDF has headings and the
viewer is at least 640 px wide, beginning SHALL open the table of contents, where the headings
to work on stand; in a narrower viewer, where it would lie over the pages, it SHALL stay as it
is. While editing, a line under the toolbar SHALL say "Editing" (not in a window up to 600 px wide,
where "Edit" pressed above says it and its buttons keep one row) and, until something was changed, that
the PDF itself is not changed (not in a window up to 600 px wide either: there what the line says has a row of
its own, which shows once something happened); it SHALL hold "Tag", "Section here" with the button for its level joined to it (where headings can be changed), "Sections with AI" (or "Tags with AI", see `missing-structure`), "Done" and "Undo", in
this order (the button that acts before the one that undoes, as everywhere), also while the table of contents is closed. In a window up to 600 px wide
"Section here" SHALL read "Section", "Tag" SHALL show without its icon and the buttons SHALL stand closer, so that they keep one row of 390 px; the button for the level SHALL be at least 32 px wide there. "Done" SHALL stand nowhere else and SHALL
end editing; Escape SHALL end it while no name is typed and no menu or tag field is open. A table of contents
that editing opened (with "Edit", with the pencil of a heading, or for the name of a new section) SHALL close when
editing ends; one that was open before SHALL stay open. The toolbar SHALL
show no other button of the mode. "Done" and "Edit" pressed again SHALL leave every change as
it is: they save nothing and discard nothing. The enlarged page and the presentation SHALL be
the same in both states.

#### Scenario: Edit and Done
- **WHEN** the reader presses "Edit", renames a heading and presses "Done"
- **THEN** the heading keeps its new name, the handles and the line are gone, and "Edit" has
  the focus

#### Scenario: Edit pressed again
- **WHEN** the reader presses "Edit", removes a heading and presses "Edit" again
- **THEN** "Edit" is not pressed, the line and the handles are gone, and the heading stays
  removed

#### Scenario: The contents open
- **WHEN** the table of contents is closed in a viewer 1000 px wide and the reader presses "Edit"
- **THEN** the table of contents is open, with a "…" on every entry, and "Edit" is pressed

#### Scenario: Contents closed
- **WHEN** editing is on and the reader closes the table of contents
- **THEN** the line with "Done" is still in view

#### Scenario: Escape
- **WHEN** editing is on, no name is typed, and the reader presses Escape
- **THEN** editing has ended and the table of contents is still open

#### Scenario: Escape while typing
- **WHEN** a name is being typed and the reader presses Escape
- **THEN** the name is as before and editing is still on

### Requirement: While editing, every action is in view
While editing, every heading in the table of contents SHALL have a "…" button that opens a
menu with "Rename", "One level up", "One level down" and "Remove heading". On a chapter of the
one PDF shown the menu SHALL also hold "Start a part here" (see "Parts are made, renamed and
removed by hand"). The button SHALL be
there without hovering and SHALL be reachable with the keyboard and by touch; the menu SHALL
move with the arrow keys and close with Escape, with the focus back on its button. An action
that is not possible SHALL be drawn as not available and SHALL say why. Every heading between
the page previews SHALL have a small button that opens the table of contents at its entry.
No card SHALL carry a button of editing: the title of a page keeps its width. The button at a
heading keeps its size and SHALL take the finger on 40 px around it.

#### Scenario: The menu by keyboard
- **WHEN** the reader tabs to the "…" of a heading, presses Enter, moves to "One level down"
  with the arrow key and presses Enter
- **THEN** the heading stands one level deeper, and its "…" has the focus

#### Scenario: Touch
- **WHEN** editing is on in a window 390 px wide with touch and no hover
- **THEN** every entry shows its "…", a tap opens the menu, and the menu lies within the screen

#### Scenario: Not possible
- **WHEN** the menu of the first heading of the first level is opened
- **THEN** "One level up" and "One level down" are drawn as not available, each with its reason
  written in the menu

#### Scenario: A heading with one before it
- **WHEN** the menu of the second section of a chapter is opened
- **THEN** "One level down" is available

### Requirement: Rename in place
While editing, "Rename", a double-click on a heading in the table of contents and F2 on it
SHALL put a text field in the place of its name, holding the name, selected. Enter SHALL keep
what was typed and Escape SHALL leave the name as it was; leaving the field SHALL keep it.
A button with a tick beside the field SHALL keep it too. An empty name SHALL change nothing. The entries around it SHALL NOT move while it is typed.
The tooltip of an entry SHALL name the double-click and F2 only where the pointer is not a
finger; a finger renames through "…".

#### Scenario: F2 and Enter
- **WHEN** the reader presses F2 on the heading "Layers", types "The layer model" and presses Enter
- **THEN** the table of contents and the heading between the pages read "The layer model", and
  the entry has the focus

#### Scenario: Empty
- **WHEN** the reader empties the field and presses Enter
- **THEN** the heading is called as before

### Requirement: One level up, one level down
"One level up" and "One level down" SHALL move a heading by one level together with everything
below it. One level down SHALL put it below the heading before it on its level, and SHALL NOT
be available where no heading stands there. One level up SHALL put it beside the heading it was
under, and what followed it there SHALL lie below it. No level SHALL be skipped, and no page
SHALL change its place. A chapter of a part SHALL NOT move up: beside its part it would take the
chapters after it as its sections; the menu SHALL say so.

#### Scenario: A chapter that stood as a section
- **WHEN** "Rigging" stands below "Networks" with two sections of its own, and the reader
  chooses "One level up" on it
- **THEN** "Rigging" is a chapter after "Networks", its two sections are sections, and every
  page is where it was

#### Scenario: Down
- **WHEN** the reader chooses "One level down" on the chapter "Rigging", which follows "Networks"
- **THEN** "Rigging" is a section of "Networks"

### Requirement: A change by hand keeps what each heading is
A rename, a move of level, a removal and a section started by hand SHALL NOT make a part of a
heading or a chapter of a part by the numbers in the names: the outline made of the list SHALL
say of every heading whether it is a part, and the model SHALL take that in the place of the
rule of the numbers. A heading that is renamed SHALL keep its rank, and so SHALL every other
heading. A heading that is moved a level and one that is started as a chapter or below SHALL be
no part; a part is made only where the reader starts one (see "Parts are made, renamed and
removed by hand"). The text of
a sections file made of such an outline SHALL say it in a line `parts:`, and only where the
names read alone would give another rank to some heading; read again, it SHALL give the same
ranks.

#### Scenario: A chapter without its number
- **WHEN** the reader renames the chapter "0. Organization", above sections numbered "1." and
  "2.", to "Getting organised"
- **THEN** "Getting organised" is a chapter, its sections are sections, and the PDF has no part

#### Scenario: A part with a number
- **WHEN** the reader renames the part "Part I · Basics" of the fixture of parts to "1. Basics"
- **THEN** "1. Basics" is a part and its chapters are chapters

#### Scenario: Saved, kept and brought back
- **WHEN** the reader renames the chapter "0. Organization" to "Getting organised", saves and
  adds the file again with the PDF, or reloads the page with "Keep on this device" on
- **THEN** the file holds `parts: -`, and "Getting organised" is a chapter over its sections

#### Scenario: No line without need
- **WHEN** the reader renames the part "Part I · Basics" to "Part I · Foundations" and saves
- **THEN** the file holds no line `parts:`

#### Scenario: A part moved down
- **WHEN** the reader chooses "One level down" on "Part II · Practice", which follows "Part I · Basics"
- **THEN** "Part II · Practice" is a chapter of "Part I · Basics" and its chapters are sections

### Requirement: Remove a heading
"Remove heading" SHALL take the heading away and keep its pages: they SHALL join what stands
before them. The headings below it SHALL go below the heading before it on its level, and where
none stands there SHALL move up one level. The chapters of a removed part SHALL stay chapters:
they SHALL join the part before it, and SHALL stand outside any part where a chapter or nothing
stands there; the menu SHALL say before that its chapters stay. A PDF SHALL lose no page by it. The last heading of a
PDF SHALL NOT be removable this way, and the menu SHALL say that "Remove sections" takes all
away.

#### Scenario: A section in the middle
- **WHEN** the reader removes the second of three sections of a chapter
- **THEN** the chapter has two sections, and the pages of the removed one are the last pages of
  the first

#### Scenario: The first chapter
- **WHEN** the reader removes the first chapter of a PDF
- **THEN** its pages stand before the first heading, and its sections are chapters

#### Scenario: A part
- **WHEN** the reader removes the second of two parts, and then the first
- **THEN** the chapters of the second are chapters of the first, and then all are chapters
  outside any part; no section became a chapter and no chapter a section

### Requirement: Start a section at a page
A section SHALL start as a tag is set: the reader selects a page, then presses "Section here"
in the line of editing, which stands beside "Tag" wherever headings can be changed (also in a
PDF without any heading; not in one whose bookmarks name several parts of one page). Of
several pages selected the first SHALL count. With no page selected the line SHALL say to
select a page first, and at a page that begins a section already it SHALL say so; neither
changes anything. Once the section is started no page SHALL be selected, so that the next one
starts at another page. While editing, the key `S` on a page SHALL start a section at that page,
the one the keys stand on, whether or not anything is selected, and SHALL leave the selection
as it is; "Section here" SHALL name the key in its tooltip, and the table of keys SHALL list it.
`S` is the letter of the word, as `T` is for tags; it is no key of the viewer or of a browser,
and in a field it is typed.

"Section here" SHALL put a heading before that page, on the level of the
heading the page stood under. It SHALL hold the pages from there to the next heading of its
level or above. Where the page stands directly under a heading before the first of that
heading's sub-headings, the new heading SHALL be a sub-heading of it, so that it keeps the
sub-headings it has; where it stands directly in a part, the new heading SHALL be a chapter of
that part. The line SHALL say what began, with the word of its level ("A chapter begins at page
5. Type its name."). The table of contents SHALL open with the new heading's name ready to be typed
over: the page's title, or "New" with the word of its level ("New chapter"). In a viewer narrower than 640 px, where the table of
contents lies over the pages, it SHALL close once that name is given, with Enter or the tick, so
that the pages are free for the next section; in a wider one it SHALL stay. In a PDF without any heading it SHALL start the first
section, on the first level; the pages before it SHALL stand before the first heading. In an
overview of several PDFs, where that first section would be the only heading of its PDF and so
give the PDF its name, the PDF SHALL keep the name it shows and the section SHALL stand below
it; taking the section back SHALL take that back too. What is saved SHALL say the PDF's name
beside that section, so that it looks the same after "Done", with further sections, and after
the saved file is brought back. A PDF whose one chapter came with its own bookmarks or with an
answer SHALL be shown under that chapter's name as before, said once.

#### Scenario: Nothing selected
- **WHEN** the reader edits, has no page selected and presses "Section here"
- **THEN** the line says "Select a page first: the section starts there.", and no heading is added

#### Scenario: A page that begins a section
- **WHEN** the reader selects a page at which a section begins and presses "Section here"
- **THEN** the line says that a section begins at that page already, and no heading is added

#### Scenario: By a key
- **WHEN** the reader edits, has page 1 selected, moves to page 5 with the keys and presses `S`
- **THEN** a section begins at page 5 with its name ready to be typed, and page 1 is still selected

#### Scenario: On a phone
- **WHEN** the reader edits in a window 390 px wide, taps a page and then "Section"
- **THEN** "Tag", "Section" with the button for its level, "Sections with AI", "Done" and "Undo" stand in one row, the page
  was selected and not enlarged, and the name of the new section is ready to be typed; after Enter
  or a tap on the tick the table of contents is closed, and that tap selects no page

#### Scenario: Done closes what editing opened
- **WHEN** the table of contents is closed, the reader presses "Edit" and then "Done"
- **THEN** the table of contents is closed again; had it been open before "Edit", it stays open

#### Scenario: Before the first section of a chapter
- **WHEN** a chapter has two pages and then two sections, and the reader starts a section at
  its second page
- **THEN** the chapter has three sections, the new one first with that one page

#### Scenario: In the middle of a section
- **WHEN** the reader starts a section at the fourth of six pages of the section "Layers"
- **THEN** "Layers" holds three pages, a new section after it holds three, and its name field
  has the focus

#### Scenario: The first section of a PDF without any
- **WHEN** a PDF of five pages has no heading, and the reader presses "Edit", selects its
  third page, presses "Section here" and types a name
- **THEN** the PDF has that one chapter from its third page on, and the foot of the table of
  contents offers "Remove sections"

#### Scenario: The first section in an overview of several
- **WHEN** an overview shows two PDFs without sections, and the reader selects page 11 of the
  first with Space, presses Enter on "Section here" and types "Risks"
- **THEN** the name field had the focus at once, the first PDF keeps its heading with "Risks"
  below it from page 11 on, and two times "Undo" leave both PDFs as they were

#### Scenario: Saved and brought back
- **WHEN** the reader saves after that, reloads the page and adds the two PDFs with the saved
  file, then starts a second section at page 5 of the first PDF and removes it again
- **THEN** the saved file holds the title of the first PDF and "11 Risks", and the first PDF
  shows its name with "Risks" below it each time, with the second section beside it meanwhile

#### Scenario: One chapter from an answer
- **WHEN** an answer gives the first of two PDFs the one chapter "Risks" from page 11 on, and
  the overview of both is opened
- **THEN** the first PDF is headed "Risks", once, and renaming that chapter renames the PDF

#### Scenario: A second chapter by hand
- **WHEN** the reader then moves "Borders" one level up, or starts a section before "Risks"
- **THEN** the first PDF is still headed "Risks", with both chapters below it, the second PDF is
  called as before, and "Undo" brings back the one heading "Risks"

### Requirement: The level of a new heading can be chosen
Joined to "Section here", which keeps its one press and its key, a small button SHALL open a
menu of the levels the new heading can have at the first selected page: "Part", "Chapter",
"Section" and "Subsection" always, and deeper ones ("Sub-subsection", then "Level 5 heading")
only where the page allows them. The words SHALL say what the heading will be, and the same
words SHALL stand in the line and in the name a new heading gets. The menu SHALL be headed by
the page ("Starts at page 12"), and each level SHALL say below its word where it lands and what
it holds: the heading it lies in, its pages, and the headings it takes below it ("In “Flour”,
pages 12–19, over “Types” and “Rye”"). The level "Section here" takes SHALL carry its key. A
level that cannot be SHALL be drawn as not available and SHALL say why in the menu, and a press
on it SHALL do nothing: a level that would skip one ("No chapter stands above this page."), the
level of a heading that begins at the page ("“Flour” begins at this page."), the first page of
a PDF among several, a PDF whose headings cannot be changed. Where a heading begins at the
page, a heading SHALL be possible above it, which then takes it, and directly below it, as its
first sub-heading on the same page; "Section here" itself SHALL say there, as before, that a
section begins at that page already. A heading started above deeper ones SHALL hold what
follows up to the next heading of its level or above; what would then skip a level SHALL move
up just as far as it must, and nothing else SHALL change its level. With no page selected the
menu SHALL hold one line that says to select a page first.

The button SHALL have an accessible name, SHALL say that it opens a menu and whether it is
open, and SHALL follow "Section here" in the order of the Tab key. The menu SHALL behave as the
"…" menus: the arrow keys, Home and End move in it, Escape closes it with the focus back on
what opened it, Tab leaves and closes it, and a press beside it closes it. When it opens, the
focus SHALL stand on the level "Section here" takes, else on the first that can be. While
editing, `Shift` `S` on a page SHALL open it for that page, the one the keys stand on, whether
or not anything is selected, and SHALL leave the selection as it is; Escape SHALL then give the
page the focus back. The table of keys SHALL list it. In a window up to 600 px wide the menu
SHALL lie under the line and within the screen.

#### Scenario: A PDF without headings
- **WHEN** the reader edits a PDF of 36 pages without headings, selects page 3 and opens the menu
- **THEN** it reads "Starts at page 3", "Part" and "Chapter" each say "Pages 3–36", "Chapter"
  carries the key, and "Section" and "Subsection" are not available: "No chapter stands above
  this page.", "No section stands above this page."

#### Scenario: In a section
- **WHEN** page 9 lies in the subsection "Routes" of the section "Layers" of the chapter "Networks"
- **THEN** the menu offers "Chapter", "Section: In “Networks”…", "Subsection: In “Layers”…" and
  "Sub-subsection: In “Routes”…", and "Subsection" carries the key

#### Scenario: Above deeper headings
- **WHEN** the reader starts a chapter at a page of a section that is followed by a subsection
  and a section of the same chapter
- **THEN** the menu said before "over" both, both are sections of the new chapter, and "Undo"
  twice (the name, then the heading) brings back what was

#### Scenario: Where a heading begins
- **WHEN** the chapter "Networks" begins at the selected page
- **THEN** "Chapter" says "“Networks” begins at this page." and is not available, "Part" and
  "Section" are, and "Section here" says "A section begins at page 3 already."

#### Scenario: Nothing selected
- **WHEN** the reader opens the menu with no page selected
- **THEN** it holds "Select a page first" and "The heading starts there." and nothing to press

#### Scenario: By keyboard
- **WHEN** the reader moves to page 3 with the keys, presses `Shift` `S`, the up arrow and Escape
- **THEN** the menu opened with the focus on "Chapter", moved to "Part", and closed with the
  focus on page 3; pressed again with Enter, a chapter begins there and no page is selected

#### Scenario: On a phone
- **WHEN** the reader edits in a window 390 px wide, taps a page, the button and "Chapter"
- **THEN** the line kept one row, the menu lay within the screen, and the name of the new
  chapter is ready to be typed

### Requirement: Parts are made, renamed and removed by hand
A part is the level above chapters. "Part" in the menu of levels SHALL start one at the
selected page, and the "…" menu of a chapter of the one PDF shown SHALL hold "Start a part
here", which starts one at the page where that chapter begins; the menu of no other heading
SHALL hold it. A part SHALL take the chapters from its page up to the next part, or to the end,
and both entries SHALL name them before the press ("Pages 23–36, over “Passages” and
“Backups”"). The chapters before the first part SHALL stay chapters outside any part; no part
SHALL be made up for them. Every chapter SHALL keep its colour, its sections and its pages. In
a part, "Part" SHALL start a second one that takes the chapters from there on. Where the page
lies in a chapter, the part SHALL end that chapter as a new chapter would, and the pages up to
the next chapter SHALL lie in the part, so that a PDF can be worked through page by page; where
that chapter goes on with a section after the page, no part SHALL start, and the menu SHALL say
so and name the chapter and that section, since the section would lose its chapter. Where a
part begins at the page already, none SHALL start. Outside any chapter (in a PDF without
headings, before the first chapter, directly in a part) a part SHALL start and hold the pages
until chapters are started in it. A chapter SHALL be startable on the page where its part
begins. The chapters SHALL need no numbers in their names: the outline says of every heading
whether it is a part, and the sections file says it in its line `parts:` where the names alone
would say otherwise; the saved file added again and the list kept on the device SHALL bring
the parts back as they were. A part SHALL be renamed and removed as any heading (see "Remove a
heading"), and every step SHALL be taken back with "Undo". Among several PDFs shown as one each
PDF is the first level and takes the colour: no part and no chapter SHALL be started there,
"Part" and "Chapter" in the menu SHALL say so, and the other levels SHALL be named as they show
there (the first level of a PDF is a section); a part a PDF holds SHALL be one again where the
PDF is shown alone.

#### Scenario: From the menu of a chapter
- **WHEN** a PDF has the chapters "Networks", "Storage", "Passages" and "Backups", none with a
  number, and the reader chooses "Start a part here" on "Passages" and types "At sea"
- **THEN** the entry said "over “Passages” and “Backups”" before, "At sea" is a part over these
  two, "Networks" and "Storage" are chapters outside any part, and the menu of a section holds
  no such entry

#### Scenario: A second part
- **WHEN** the reader then starts a part at "Networks"
- **THEN** it takes "Networks" and "Storage", up to "At sea"

#### Scenario: Page by page
- **WHEN** in a PDF without headings the reader starts a part at page 1, chapters at pages 3 and
  13, and a part at page 23
- **THEN** the second part begins at page 23 and ends the chapter that began at page 13

#### Scenario: A chapter that goes on
- **WHEN** the selected page lies in the chapter "Networks" before its section "Layers"
- **THEN** "Part" is not available and says "The chapter “Networks” goes on with “Layers”: a
  part starts where a chapter starts."

#### Scenario: Part and chapter on one page
- **WHEN** the reader starts a part at page 10 and selects page 10 again
- **THEN** "Chapter" is available and says "In" that part, and started, the part and its first
  chapter begin at page 10

#### Scenario: Saved, kept and brought back
- **WHEN** parts were made over chapters without numbers, and the reader saves and adds the
  file again with the PDF, or reloads the page with "Keep on this device" on
- **THEN** the file holds a line `parts:` with the pages of the parts, the same parts stand
  over the same chapters, and a heading started then is counted from them

#### Scenario: Several PDFs
- **WHEN** an overview of two PDFs is edited and the reader opens the menu at the second page
  of the first
- **THEN** "Part" and "Chapter" say "Among several PDFs each PDF is the first level.", and
  "Section" starts a heading below the heading of that PDF

### Requirement: The heading of a PDF in a joined overview
In an overview of several PDFs, renaming the heading of a PDF SHALL change what that PDF is
called. Its level SHALL NOT be changeable, and its menu SHALL NOT hold "One level up" and
"One level down". Where one heading holds every page of the PDF but
leading ones, "Remove heading" on the PDF's heading SHALL give the PDF the name of that heading,
so that one heading stands where two stood, and the menu SHALL say before what the PDF is
then called. Elsewhere the menu of a PDF's heading SHALL NOT hold "Remove heading". A move of
level, a removal or a section started by hand that makes a PDF gain or lose the one heading that
holds it SHALL leave the PDF called as it is shown.

#### Scenario: A PDF called like the course
- **WHEN** a PDF of an overview is headed "Offshore Sailings in Practice" with the one chapter
  "Networks" below it, and the reader removes the heading of the PDF
- **THEN** the PDF is headed "Networks", the sections of that chapter stand directly below it,
  and the other PDFs are as before

#### Scenario: Several chapters
- **WHEN** the menu of the heading of a PDF with three chapters is opened
- **THEN** it holds "Rename" alone

#### Scenario: Renamed
- **WHEN** the reader renames the heading of the second PDF to "Storage"
- **THEN** the overview reads "Storage" there, and the page around the viewer is told the PDF's
  title

### Requirement: Each change shows at once, and the reader stays
A change SHALL show in the table of contents and between the pages at once. The pages in view
SHALL stay in view, in one PDF and in an overview of several, and no PDF SHALL be opened again
for it. While editing, the line under the toolbar SHALL say what was done, in the place of its
hint and announced to assistive technology, and SHALL be read in full in a window 390 px wide.

#### Scenario: In an overview
- **WHEN** the reader has scrolled to the third PDF of an overview and renames a section there
- **THEN** the same pages are in view, with the new name above them, and no loading state showed

### Requirement: Undo
While editing, "Undo" in the line under the toolbar SHALL take back the last change, and again
the one before; no other "Undo" SHALL show in the viewer at that time. Ctrl+Z, or Cmd+Z, SHALL
do the same while no text is typed, in editing and after "Done", where the viewer's note SHALL
say what was taken back, as the state that is there again and not as the change that went. After "Done" and "Edit" again, "Undo" in the line SHALL still take
back the changes made before. Showing another PDF SHALL forget what could be taken back.
Sections that the dialog adds, replaces or removes while editing SHALL be one step of the same
"Undo": the line SHALL say what the dialog did, the viewer SHALL show no note with a second
"Undo" for it, and the changes made before it SHALL still be taken back after it.

#### Scenario: An answer while editing
- **WHEN** the reader renames a heading, and "Sections with AI" in the line replaces the sections
- **THEN** the line says what was added and no longer the renaming, exactly one "Undo" is in
  view, and it brings the renamed heading back, and pressed again the old name

#### Scenario: Two changes back
- **WHEN** the reader renames a heading, removes another, and presses Ctrl+Z twice
- **THEN** both headings are as they were at first

#### Scenario: After Done
- **WHEN** the reader renames a heading, presses "Done", and presses Ctrl+Z
- **THEN** the heading has its old name, and a note says what was taken back

### Requirement: The PDF is not changed, and its own bookmarks come back
A change SHALL never alter the PDF. A PDF whose headings come from its own bookmarks SHALL be
editable all the same; its headings are then sections that were added. After the first
such change the line SHALL say that the PDF file stays as it is, and SHALL name the button
below the table of contents that brings back what it had. For one PDF that button SHALL read
"Restore the PDF’s own sections", in the place of "Remove sections", and SHALL do so; for
several PDFs it SHALL read "Remove sections…" and open the dialog, which removes them. A PDF
that had no sections has nothing to bring back: its line SHALL NOT say so, and its button SHALL
read "Remove sections".

#### Scenario: Own bookmarks
- **WHEN** the reader renames a heading of a PDF that shows its own bookmarks
- **THEN** the line says that the PDF file stays as it is and that "Restore the PDF’s own
  sections" below the table of contents brings back what it had; after a press on that button
  the heading has the name the PDF gives it

#### Scenario: Several PDFs
- **WHEN** the reader moves a heading of an overview of several PDFs, each with its own bookmarks
- **THEN** the line names "Remove sections…", and that button opens the dialog that offers to
  remove the added sections

### Requirement: The page is told of every change
After every change and every undo the element SHALL fire one event for each PDF it touched that names the PDF by file
name and page count and gives its title and its sections as they are now, as an outline and as
the text of a sections file, and how many changes can still be taken back.

#### Scenario: Told
- **WHEN** the reader renames a heading of `talk.pdf`
- **THEN** one event is fired whose text holds `file: talk.pdf` and the new name

### Requirement: The changes keep an outline valid
The pure logic SHALL offer the changes on the list of a PDF's entries, usable without a
user interface: a heading renamed, moved a level, removed, and started at a page on a level or
as a part, with the levels a page allows and what a heading started there would hold. After each, levels SHALL start at the first and never skip one, page numbers
SHALL never go down, and every heading SHALL have a name. A change that would break this SHALL
be refused with a reason, and the list SHALL be unchanged. The outline made of the list SHALL,
read again, give the same headings over the same pages, with the same titles of the pages.

#### Scenario: Read again
- **WHEN** the entries of a PDF with chapters, sections and page titles are made into an
  outline, written as a sections file and read
- **THEN** headings, their levels, their pages and the titles of the pages are the same

#### Scenario: Refused
- **WHEN** "one level down" is asked for a heading with no heading before it on its level
- **THEN** the list is unchanged and a reason is given

### Requirement: Where sections cannot be edited
"Edit" SHALL stand for every PDF shown. A PDF without any heading SHALL be editable: its first
section is started at a page, and "Add sections" stays in the toolbar as the way to an
assistant's answer. In a PDF whose bookmarks name several parts of one page, editing SHALL hold
the line with "Tag", "Tags with AI", "Done" and "Undo", for its tags (see `reader-tags`),
and nothing that changes headings.

#### Scenario: No headings
- **WHEN** a PDF without sections is shown with the extension installed
- **THEN** the toolbar offers "Add sections" as before, and "Edit"; after "Edit" the line holds
  "Section here", and the tag panel offered "Add tags"

#### Scenario: Several parts of one page
- **WHEN** "Edit" is pressed for a PDF whose bookmarks name several parts of one page
- **THEN** the line shows with "Tag" and without "Section here", and no heading has a "…"

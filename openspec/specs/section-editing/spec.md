# section-editing Specification

## Purpose

Lets the reader correct the headings where they see them: names, levels, a heading removed, a
section started at a page, with one "Undo". It is an extension that a page installs; the PDF is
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
- **THEN** the table of contents holds no "Edit", a double-click and F2 on an entry rename
  nothing, and the foot of the table of contents is as without this change

#### Scenario: Installed later
- **WHEN** the extension is installed after the PDF is read
- **THEN** "Edit" stands at the foot of the table of contents

### Requirement: Reading is the normal state
With the extension installed, the foot of the table of contents SHALL hold one button "Edit",
with a pencil. Until it is pressed the viewer SHALL behave as for reading: a double-click, F2
and a right-click on a heading SHALL do nothing of editing, and no handle SHALL show on
headings or cards. Every PDF and every overview SHALL open in reading.

#### Scenario: Reading
- **WHEN** a PDF with headings is opened and its table of contents is open
- **THEN** its entries have no "…", its cards no "+ Section", no line shows under the toolbar,
  and "Edit" is the one entry at the foot

#### Scenario: Opened again
- **WHEN** editing was on, the reader goes to another PDF and back
- **THEN** the PDF is shown for reading

### Requirement: Editing begins and ends in one place
"Edit" SHALL begin editing. While editing, a line under the toolbar SHALL say "Editing" and,
until something was changed, that the PDF itself is not changed; it SHALL hold "Undo" and
"Done", also while the table of contents is closed. "Done" SHALL stand nowhere else and SHALL
end editing; Escape SHALL end it while no name is typed and no menu or tag field is open. The toolbar SHALL
show no button of the mode. "Done" SHALL leave every change as it is: it saves nothing and
discards nothing. The enlarged page and the presentation SHALL be the same in both states.

#### Scenario: Edit and Done
- **WHEN** the reader presses "Edit", renames a heading and presses "Done"
- **THEN** the heading keeps its new name, the handles and the line are gone, and "Edit" has
  the focus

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
menu with "Rename", "One level up", "One level down" and "Remove heading". The button SHALL be
there without hovering and SHALL be reachable with the keyboard and by touch; the menu SHALL
move with the arrow keys and close with Escape, with the focus back on its button. An action
that is not possible SHALL be drawn as not available and SHALL say why. Every heading between
the page previews SHALL have a small button that opens the table of contents at its entry.
Every card of a page that does not begin a section SHALL have a button "+ Section" in its
caption (not in a PDF without any heading, where editing is begun for tags alone), which SHALL NOT cover the picture and whose target SHALL be at least 24 px, and 44 px
high where the pointer is a finger.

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
SHALL change its place.

#### Scenario: A chapter that stood as a section
- **WHEN** "Rigging" stands below "Networks" with two sections of its own, and the reader
  chooses "One level up" on it
- **THEN** "Rigging" is a chapter after "Networks", its two sections are sections, and every
  page is where it was

#### Scenario: Down
- **WHEN** the reader chooses "One level down" on the chapter "Rigging", which follows "Networks"
- **THEN** "Rigging" is a section of "Networks"

### Requirement: Remove a heading
"Remove heading" SHALL take the heading away and keep its pages: they SHALL join what stands
before them. The headings below it SHALL go below the heading before it on its level, and where
none stands there SHALL move up one level. A PDF SHALL lose no page by it. The last heading of a
PDF SHALL NOT be removable this way, and the menu SHALL say that "Remove sections" takes all
away.

#### Scenario: A section in the middle
- **WHEN** the reader removes the second of three sections of a chapter
- **THEN** the chapter has two sections, and the pages of the removed one are the last pages of
  the first

#### Scenario: The first chapter
- **WHEN** the reader removes the first chapter of a PDF
- **THEN** its pages stand before the first heading, and its sections are chapters

### Requirement: Start a section at a page
"+ Section" on a page SHALL put a heading before that page, on the level of the
heading the page stood under. It SHALL hold the pages from there to the next heading of its
level or above. Where the page stands directly under a heading before the first of that
heading's sub-headings, the new heading SHALL be a sub-heading of it, so that it keeps the
sub-headings it has. The table of contents SHALL open with the new heading's name ready to be typed
over: the page's title, or "New section".

#### Scenario: Before the first section of a chapter
- **WHEN** a chapter has two pages and then two sections, and the reader starts a section at
  its second page
- **THEN** the chapter has three sections, the new one first with that one page

#### Scenario: In the middle of a section
- **WHEN** the reader starts a section at the fourth of six pages of the section "Layers"
- **THEN** "Layers" holds three pages, a new section after it holds three, and its name field
  has the focus

### Requirement: The heading of a PDF in a joined overview
In an overview of several PDFs, renaming the heading of a PDF SHALL change what that PDF is
called. Its level SHALL NOT be changeable, and its menu SHALL NOT hold "One level up" and
"One level down". Where one heading holds every page of the PDF but
leading ones, "Remove heading" on the PDF's heading SHALL give the PDF the name of that heading,
so that one heading stands where two stood, and the menu SHALL say before what the PDF is
then called. Elsewhere the menu of a PDF's heading SHALL NOT hold "Remove heading".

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

#### Scenario: Two changes back
- **WHEN** the reader renames a heading, removes another, and presses Ctrl+Z twice
- **THEN** both headings are as they were at first

#### Scenario: After Done
- **WHEN** the reader renames a heading, presses "Done", and presses Ctrl+Z
- **THEN** the heading has its old name, and a note says what was taken back

### Requirement: The PDF is not changed, and its own bookmarks come back
A change SHALL never alter the PDF. A PDF whose headings come from its own bookmarks SHALL be
editable all the same; its headings are then sections that were added. After the first
such change the line SHALL say that the PDF is not changed and that "Remove sections" brings its own
bookmarks back, and "Remove sections" SHALL do so.

#### Scenario: Own bookmarks
- **WHEN** the reader renames a heading of a PDF that shows its own bookmarks
- **THEN** the line says that the PDF is not changed and how its bookmarks come back; after
  "Remove sections" the heading has the name the PDF gives it

### Requirement: The page is told of every change
After every change and every undo the element SHALL fire one event for each PDF it touched that names the PDF by file
name and page count and gives its title and its sections as they are now, as an outline and as
the text of a sections file, and how many changes can still be taken back.

#### Scenario: Told
- **WHEN** the reader renames a heading of `talk.pdf`
- **THEN** one event is fired whose text holds `file: talk.pdf` and the new name

### Requirement: The changes keep an outline valid
The pure logic SHALL offer the four changes on the list of a PDF's entries, usable without a
user interface. After each, levels SHALL start at the first and never skip one, page numbers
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

### Requirement: Where editing is not offered
"Edit" SHALL NOT be offered for a PDF without any heading, for which "Add sections" stays the
way, nor for a PDF whose bookmarks name several parts of one page. Editing SHALL still begin
there through "Add tags" or "Edit tags" of the tag panel (see `reader-tags`): it then holds the
line with "Tag", "Undo" and "Done", and nothing that changes headings.

#### Scenario: No headings
- **WHEN** a PDF without sections is shown with the extension installed
- **THEN** the toolbar offers "Add sections" as before, and nothing offers "Edit"; the tag panel
  offers "Add tags"

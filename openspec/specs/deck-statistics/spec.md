# deck-statistics Specification

## Purpose

Tells the reader how big a PDF is: its file size, and how many chapters, sections, subsections,
slides and pages it holds, in total and per chapter.

## Requirements

### Requirement: About this PDF
Once a PDF is shown, the toolbar SHALL offer a button "About this PDF" before the download
button. It SHALL open a popover with the statistics of the PDF, in the row where the other
panels of the toolbar open, and close it again. Escape and a click into the grid SHALL close it
too.

#### Scenario: Opening and closing
- **WHEN** the reader activates "About this PDF" on the fixture deck
- **THEN** the popover opens beside any other open panel, and the button is marked as expanded
- **AND** activating the button again, pressing Escape, or clicking a slide closes it

### Requirement: Keys in "About this PDF"
"About this PDF" SHALL hold a part "Keys", closed at first, with the one table of keys of the
viewer: those of the search, the presentation, the pages (arrows, Home and End, the page keys,
Ctrl and Shift with them, Space, Ctrl+A, Ctrl+C, Enter), the headings, the zoom, Escape, the
mouse, and the enlarged page; and the rows an extension adds, such as those of editing: F2,
T, Ctrl+Z, Space on a page before "Section here", and Escape, which ends editing. The row of the
headings SHALL say that it is about the headings among the pages.
The key `?` SHALL open the panel with that part open and the focus on it, unless a text field
has the focus. Where the device's pointer is a finger the part SHALL be called "By touch" and
SHALL hold only what a finger can do (tap, press and hold, swipe, pinch) and no keys, in the
grid and in the two large views: beside the enlarged page a tap closes it; in a presentation a
tap goes on, a swipe to the right goes back, and a finger that rests shows the button that
leaves. No other panel SHALL hold a table of keys.

#### Scenario: The key
- **WHEN** the grid has the focus and the reader presses `?`; and when the search field has it
- **THEN** "About this PDF" opens with "Keys" open and focused; in the field the key is typed

#### Scenario: Keys
- **WHEN** the part is open with a mouse
- **THEN** it names `?`, Home, End, Page Up, Ctrl, Space, Escape, `F` and `/`

#### Scenario: By touch
- **WHEN** the part is opened on a touch device
- **THEN** it is called "By touch", its rows are Tap, Press and hold, Swipe and Pinch, they say
  what each does in the presentation too, and no key shows

#### Scenario: Keys of editing
- **WHEN** the reader edits and opens the table with `?` from a page
- **THEN** it says that Space selects a page, where "Section here" then starts a section, and that
  Escape ends editing, and both do so; Escape first closes the table and gives the focus back to the page

#### Scenario: Keys of an extension
- **WHEN** an extension gives a row of keys
- **THEN** the table holds it, with its keys drawn as keys

#### Scenario: Before the PDF is read
- **WHEN** the PDF is still loading
- **THEN** the button cannot be activated

### Requirement: Head of the popover
The head of the popover SHALL name the PDF by the title of its metadata, or else by its file
name, and give its file size. While the headings are still being read, the head SHALL say so
with the share read, as the toolbar does.

#### Scenario: Deck with a title
- **WHEN** the popover is open on the fixture deck
- **THEN** its head reads "Fixture Deck" and the size of the PDF

#### Scenario: Headings still being read
- **WHEN** the popover is open while the headings of a large PDF are still being read
- **THEN** the head says "reading sections" with a percentage, the totals of slides and pages
  are already complete, and the rows of chapters are added as their headings are read

### Requirement: One row per chapter
The table SHALL have one row per chapter, in reading order, each marked in its chapter's
colour, whether the chapter stands at the top of the outline or in a part. Slides under none of
them SHALL form a row of their own: "Before the first chapter" first, and "After the last
chapter" (or "Outside the chapters" when some lie between chapters) after the last chapter. A
last row SHALL hold the totals and name the number of rows of chapters, such as "4 chapters".
The totals SHALL count every slide and page.

#### Scenario: Fixture deck
- **WHEN** the popover is open on the fixture deck
- **THEN** the rows read "Before the first chapter", "0. Organization", "1. Introduction",
  "2. Tidal Modelling", "3. Cartography", then "4 chapters"
- **AND** "Before the first chapter" holds 2 slides, each chapter 13 slides, and the totals 54
  slides

#### Scenario: Closing slide
- **WHEN** the outline ends with a bookmark of depth 1 without children, after the last chapter
- **THEN** its slide is counted in a row "After the last chapter" before the totals

#### Scenario: Deck with parts
- **WHEN** the popover is open on the fixture of parts
- **THEN** the rows of chapters read "0. Organization", "1. Principles", "2. Methods",
  "3. Tools", "4. Cases" and "5. Wrap-Up", with 5, 9, 5, 5, 3 and 3 slides, each in its own
  colour
- **AND** "Before the first chapter" holds 2 slides, and the last row reads "6 chapters" with
  32 slides

### Requirement: A single top-level heading
When the PDF has exactly one heading at the level of the rows, its children SHALL become the
rows instead, and so on down. The slides of the heading itself SHALL go into the first row,
"Before the first section" (or subsection), so the totals still count every slide. Row and
totals SHALL be named by the level of the rows.

#### Scenario: One chapter
- **WHEN** the popover is open on the fixture of groups, whose only chapter is "1. Principles"
- **THEN** the rows read "Before the first section" with 1 slide, "1.1 Docking Principles",
  "1.2 Case Studies", "1.3 Summary", then "3 sections" with 32 slides

#### Scenario: One chapter of one section
- **WHEN** the popover is open on the small fixture, whose only chapter holds only "1.1 Scope"
- **THEN** the rows read "Before the first subsection" with 2 slides, "Frame c", "Frame d", then
  "2 subsections" with 5 slides and 7 pages

### Requirement: Columns that hold something
The table SHALL have the columns Sections (sections by rank), Subsections (subsections by rank,
of all depths together), Pages and "With all steps", each counting what lies below a row's heading:
Pages counts a page that builds up in steps once, "With all steps" the pages of the file. A
column SHALL appear only when a row has something in it. "With all steps" SHALL appear only when the PDF
has more pages than cards. Both counts are said in these words wherever they stand side by side, and the word "slide" is said nowhere. The head of Subsections SHALL read "Subsec.". A cell with nothing
SHALL show a light dash.

#### Scenario: Presentation
- **WHEN** the popover is open on the fixture deck
- **THEN** the columns are Sections, Subsections, Pages and "With all steps"
- **AND** the head of Subsections reads "Subsec.", and "Subsections" on hover and for assistive
  technology
- **AND** "1. Introduction" reads 3, 2, 13, 22, "0. Organization" reads 3, a dash, 13, 22, and
  the totals read 12, 2, 54, 90

#### Scenario: Handout
- **WHEN** the popover is open on the handout of the fixture course, which has one page per slide
- **THEN** there is no column "With all steps"

#### Scenario: No subsections
- **WHEN** the popover is open on the fixture of chapters and sections without groups
- **THEN** the columns are Sections, Pages and "With all steps": no Subsections, and the last since that
  fixture has overlay steps

#### Scenario: Deck with parts
- **WHEN** the popover is open on the fixture of parts
- **THEN** the columns are Sections, Subsections and Pages
- **AND** "1. Principles" reads 2, 2, 9, "0. Organization" reads 2, a dash, 5, and the totals
  read 10, 2, 32

### Requirement: A row goes to its chapter
Activating a row of a heading SHALL scroll the grid to that heading, as an entry of the table of
contents does. The popover SHALL stay open, except in a narrow viewer, where it closes.

#### Scenario: Walking through the chapters
- **WHEN** the reader activates "2. Tidal Modelling" in the popover
- **THEN** the grid scrolls so that this heading is at the top, and the popover stays open

#### Scenario: Narrow viewer
- **WHEN** the reader activates a row in a viewer 390 pixels wide
- **THEN** the grid scrolls to that heading and the popover closes

#### Scenario: Keyboard
- **WHEN** the reader moves through the popover with Tab
- **THEN** each row of a heading can be reached and activated with Enter; the other rows cannot
  be reached

### Requirement: A PDF without headings
For a PDF without headings the popover SHALL show its head and one line with the number of
pages, and where pages build up in steps the number with all steps ("54 pages · 90 with all steps"), without a table.

#### Scenario: Plain PDF
- **WHEN** the popover is open on the plain fixture of five pages without outline
- **THEN** it reads "5 pages" below its head, and holds no table

### Requirement: The whole PDF
The numbers SHALL describe the whole PDF. A search, showing only related slides, showing only
changes, or folding sections SHALL NOT change them.

#### Scenario: Under a search
- **WHEN** the reader searches for "Keelboat" on the fixture deck and opens the popover
- **THEN** the totals read 54 slides and 90 pages

#### Scenario: Folded
- **WHEN** all sections of the fixture deck are collapsed
- **THEN** the popover shows the same numbers as before

### Requirement: File size
The file size SHALL be the length the server reports for the PDF. It SHALL be written in
decimal units: whole kilobytes, at least 1 kB, and megabytes with one decimal place once the
kilobytes would reach 1000.
The download button SHALL carry the size in its name and tooltip. When the server reports no
length, the size SHALL follow once the whole PDF is loaded, and be left out until then.

#### Scenario: Large deck
- **WHEN** the server reports 20474319 bytes
- **THEN** the size reads "20.5 MB" and the download button is named "Download PDF (20.5 MB)"

#### Scenario: Small PDF
- **WHEN** the server reports 50333 bytes
- **THEN** the size reads "50 kB"

#### Scenario: No length reported
- **WHEN** the server sends the PDF in chunks without a length
- **THEN** the download button is named "Download PDF" until the PDF is loaded, and then gives
  the size of the whole file

#### Scenario: New version
- **WHEN** the PDF is reloaded and the new version is larger
- **THEN** the head of the popover and the download button give the new size

### Requirement: Rows of parts
In a deck with parts the table SHALL show a row for each part above the rows of its chapters,
with the part's name in the muted text colour and without a chapter's colour. The row SHALL
hold the sums of the part's chapters in every column. The rows of chapters that lie in no part
SHALL stand where they stand in the outline. A deck without parts SHALL show no such row.

#### Scenario: Sums of a part
- **WHEN** the popover is open on the fixture of parts
- **THEN** the rows read "Before the first chapter", "0. Organization", "Part I · Basics",
  "1. Principles", "2. Methods", "Part II · Practice", "3. Tools", "4. Cases", "5. Wrap-Up",
  then "6 chapters"
- **AND** "Part I · Basics" reads 4, 2, 14 and "Part II · Practice" reads 3, a dash, 8

#### Scenario: Deck without parts
- **WHEN** the popover is open on the fixture deck
- **THEN** every row but the first and the last is the row of a chapter

### Requirement: A row of a part is no chapter
The row of a part SHALL NOT count in the totals or in the number of chapters. Activating it
SHALL scroll the grid to the part's divider, as the row of a chapter goes to its chapter.

#### Scenario: Not in the totals
- **WHEN** the popover is open on the fixture of parts
- **THEN** the totals read 10 sections, 2 subsections and 32 slides

#### Scenario: Going to a part
- **WHEN** the reader activates "Part II · Practice" in the popover
- **THEN** the divider "Part II · Practice" is at the top of the grid, and the popover stays open

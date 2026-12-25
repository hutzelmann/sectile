# watch-index Specification

## Purpose

The list of a watched folder: the PDFs grouped into one shelf per course, each shelf in a fixed
place, each document named by its kind, so that a folder of many courses reads at a glance.

## Requirements

### Requirement: Shelves from file names
The list SHALL group the PDFs of the folder into shelves. A PDF SHALL join the shelf of the
longest prefix of its name, ending before a `-` or `_`, that another PDF of the folder shares:
the other PDF's name without ".pdf" equals the prefix or starts with it and a separator. The
rest of the name SHALL be the PDF's kind.

#### Scenario: Courses
- **WHEN** the folder holds `crs-presentation.pdf`, `crs-handout.pdf`, `crs-sheets.pdf`,
  `crs-glossary-terms.pdf`, `crs-lab-sheets.pdf`, `crs-lab-solutions.pdf` and `deck.pdf`
- **THEN** the shelf "crs" holds presentation, handout, sheets and glossary-terms, the shelf
  "crs-lab" holds sheets and solutions, and the shelf "Other PDFs" holds `deck.pdf`

#### Scenario: A file named like its shelf
- **WHEN** the folder holds `deck.pdf` and `deck-v2.pdf`
- **THEN** both are on the shelf "deck"; `deck.pdf` has no kind and comes first

### Requirement: PDFs that share no prefix
A PDF that shares no prefix SHALL join the shelf of its name without the last part. A PDF whose
name has no separator and shares nothing SHALL join a last shelf "Other PDFs". When that shelf
is the only one, it SHALL have no heading.

#### Scenario: Alone with a separator
- **WHEN** `crs-lab-solutions.pdf` is the only PDF whose name starts with `crs-lab`, and no
  other PDF starts with `crs`
- **THEN** it is on the shelf "crs-lab" with the kind "solutions"

#### Scenario: Nothing to group
- **WHEN** the folder holds only `deck.pdf` and `small.pdf`
- **THEN** the list shows both on one shelf without a heading

### Requirement: A fixed order
Shelves SHALL be ordered by their prefix, alphabetically, with "Other PDFs" last. A build SHALL
NOT move a shelf or a card. A card built within the last hour SHALL be tinted, and the heading of
its shelf SHALL say how long ago the newest of its PDFs was built.

#### Scenario: A build moves nothing
- **WHEN** `crs-sheets.pdf` is built while the list is open
- **THEN** shelves and cards keep their order, the sheets card is tinted, and the heading of
  "crs" reads "built just now"

### Requirement: Trays
Each shelf SHALL stand on a tray: a soft background behind its heading and its cards. Trays SHALL
stand side by side where the width allows, in the order of the shelves, each as wide as its
cards. A tray wider than the window SHALL wrap its cards. Cards SHALL have one width throughout.
Title and Subject that do not fit in the heading SHALL be cut, and show whole on hover.

#### Scenario: Side by side
- **WHEN** the list of the course fixtures is open in a window 1400 px wide
- **THEN** the trays "CRS" and "CRS-Lab" stand side by side, and "Other PDFs" stands below them

#### Scenario: Narrow window
- **WHEN** the window is 600 px wide
- **THEN** the trays stand one below the other, and the cards of "CRS" wrap inside their tray

### Requirement: Shelf headings from the documents
A shelf's heading SHALL name it by the Keywords of its PDFs when they hold one short word
without commas or semicolons. Below it, the heading SHALL show their Title and Subject. Where
the PDFs of a shelf disagree, the value most of them carry SHALL be used. Without these fields
the heading SHALL be the prefix. The fields SHALL be known without opening the PDFs in the page.

#### Scenario: Keywords
- **WHEN** the PDFs of the shelf "crs" carry the Keywords "CRS", the Title "Fixture Course" and
  the Subject "B.Sc. Fixtures"
- **THEN** the heading reads "CRS" with "Fixture Course · B.Sc. Fixtures" below it

#### Scenario: No fields
- **WHEN** the PDFs of a shelf carry no Keywords
- **THEN** the heading reads the prefix

#### Scenario: A list of keywords
- **WHEN** the Keywords read "security, networks"
- **THEN** the heading reads the prefix

### Requirement: Kinds in a fixed order
Within a shelf, a PDF without a kind SHALL come first, then the other kinds alphabetically.
`sectile watch --kinds <list>` SHALL put the kinds of a comma-separated list first, in its order;
`--kinds lecture` SHALL stand for presentation, handout, slides, notes, sheets, exercises,
solutions. A card SHALL be captioned with its kind, with spaces for separators and a capital
first letter, and with the file name where it has no kind. The file name SHALL show on hover.

#### Scenario: Default order
- **WHEN** the shelf "crs" is shown and no `--kinds` was given
- **THEN** its cards read "Glossary terms", "Handout", "Presentation", "Sheets"

#### Scenario: Own order
- **WHEN** the server was started with `--kinds sheets,handout`
- **THEN** the shelf "crs" reads "Sheets", "Handout", "Glossary terms", "Presentation"

#### Scenario: The lecture order
- **WHEN** the server was started with `--kinds lecture`
- **THEN** the shelf "crs" reads "Presentation", "Handout", "Sheets", "Glossary terms"

### Requirement: The list's name
The list SHALL be named after the git repository that holds the watched folder, or else after
the folder, unless `sectile watch --title <name>` names it. The browser tab SHALL read
"<name> · PDFs" and the heading "<name>", with the folder's path beside it. A path inside the
home folder SHALL be written from `~`, with the whole path on hover.

#### Scenario: Repository
- **WHEN** the watched folder `build` lies in a repository folder `course`
- **THEN** the tab reads "course · PDFs" and the heading "course"

#### Scenario: Home folder
- **WHEN** the watched folder is `course/build` inside the home folder
- **THEN** the path beside the heading reads `~/course/build`, and its tooltip the whole path

#### Scenario: Own name
- **WHEN** the server was started with `--title "Winter term"`
- **THEN** the tab reads "Winter term · PDFs"

#### Scenario: No repository
- **WHEN** the watched folder `build` lies in no repository
- **THEN** the tab reads "build · PDFs"

### Requirement: Home from a PDF
A viewer page of a watched folder SHALL have a link at the start of its toolbar that leads to
the list. On the list, the card of the PDF it came from SHALL scroll into view and be outlined
for a moment; reloading the list SHALL NOT do it again. A page of a single watched PDF SHALL
have no such link.

#### Scenario: Home
- **WHEN** the reader follows the link on the page of `crs-lab-solutions.pdf` in a window that
  shows only the first shelf
- **THEN** the list shows, scrolled so that the card of `crs-lab-solutions.pdf` is in view, and
  that card is outlined

#### Scenario: Single PDF
- **WHEN** a single PDF is watched
- **THEN** its page has no link to a list

### Requirement: Tabs of the PDFs
A viewer page of a watched folder SHALL name its tab by the shelf and the kind of its PDF. A PDF
without a kind or on the shelf "Other PDFs" SHALL keep the PDF's title, or its file name.

#### Scenario: Kind
- **WHEN** `crs-presentation.pdf` is shown
- **THEN** the tab reads "CRS Presentation"

#### Scenario: Other PDFs
- **WHEN** `deck.pdf` is shown from the shelf "Other PDFs"
- **THEN** the tab reads "Fixture Deck"

### Requirement: Piles by page count
Each card SHALL be drawn as a pile of pages. The PDF with the most pages in the folder SHALL
have a pile 14 px thick; another PDF a pile thick by the cube root of its share of those pages,
at least 1 px; a PDF of one page none. Cards SHALL keep the same size whatever their pile. PDFs
whose first pages look alike, such as a presentation and its handout, SHALL keep a card each.

#### Scenario: Depths
- **WHEN** the folder's largest PDF is a presentation of 112 pages, and its shelf shows it with a
  handout of 67 pages and sheets of 4
- **THEN** the piles are 14, 12 and 5 px thick, and all cards are as high as each other

### Requirement: A whole name continued after a space
Where the whole name of one PDF, without ".pdf", is continued in another's name after a space,
that whole name SHALL be the shelf of both and SHALL NOT be cut further, ahead of the prefix
rule of "Shelves from file names". Of several such names the shortest counts. The rest of the
longer name, without a leading `-` or `_`, SHALL be its kind. A copy numbered like "name (2)"
is not such a continuation.

#### Scenario: A name continued after a space
- **WHEN** the folder holds `20240101 Test XYZ_Lab-Work.pdf` and
  `20240101 Test XYZ_Lab-Work with answers.pdf`
- **THEN** both are on the shelf "20240101 Test XYZ_Lab-Work"; the second has the kind
  "with answers"

#### Scenario: A numbered copy
- **WHEN** the folder holds `crs-handout.pdf`, `crs-handout (2).pdf` and `crs-sheets.pdf`
- **THEN** all three are on the shelf "crs"

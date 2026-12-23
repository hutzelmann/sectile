# lecture-overview Specification

## Purpose

Shows the PDFs of one lecture, such as one per chapter, as one overview, and leaves other PDFs
of the same folder, such as exams, alone.

## Requirements

### Requirement: Proposing lectures from names and page format
The pure logic SHALL propose which PDFs of a collection form a lecture, from each PDF's name,
page count and first page's size. Only PDFs whose first page is wider than high are
considered. PDFs form a lecture when their names differ in a running number after the same
text, or at their start, and at least two PDFs do. The order SHALL be that of the number.

#### Scenario: Chapters and exams
- **WHEN** a collection holds four landscape PDFs named `Offshore-Sailings-1-Networks.pdf` to
  `Offshore-Sailings-4-Backups.pdf` and two portrait PDFs named `Exam-2025-Winter.pdf` and
  `Exam-2026-Summer.pdf`
- **THEN** the four are proposed as one lecture titled "Offshore Sailings" in the order 1 to
  4, and the two exams are single

#### Scenario: Order by number
- **WHEN** landscape PDFs are named `lecture1.pdf`, `lecture2.pdf` and `lecture10.pdf`
- **THEN** the lecture's order is 1, 2, 10

#### Scenario: A number that all share
- **WHEN** two landscape PDFs are named `talk-2026-intro.pdf` and `talk-2026-outlook.pdf`
- **THEN** no lecture is proposed

#### Scenario: Leading numbers
- **WHEN** landscape PDFs are named `01 Networks.pdf`, `02 Storage.pdf` and `03 Passages.pdf`
- **THEN** they are proposed as one lecture without a title, and the PDFs are titled
  "Networks", "Storage" and "Passages"

#### Scenario: Another page format of the same orientation
- **WHEN** one PDF of such a group has pages of 4:3 and the others of 16:9
- **THEN** it belongs to the lecture

### Requirement: A sections file names a lecture
A sections file with blocks for at least two PDFs of the collection SHALL make these PDFs a
lecture, whatever their names and page format. The order of the blocks SHALL be the order of
the PDFs, the file's title the lecture's title and each block's title the title of its PDF.
For these PDFs it SHALL win over the proposal from names.

#### Scenario: Order and titles from the file
- **WHEN** a sections file has blocks for `b.pdf` titled "First" and `a.pdf` titled "Second"
  under the title "Course", and both PDFs are in the collection
- **THEN** the lecture "Course" holds `b.pdf` as "First" and then `a.pdf` as "Second"

#### Scenario: A PDF of the file is missing
- **WHEN** the file has three blocks and two of their PDFs are in the collection
- **THEN** the two form the lecture and one PDF is reported as missing

### Requirement: Lectures in the list of the web page
The web page SHALL show a proposed lecture as one block with its title, the count of its PDFs
and pages, its PDFs in order, and a control that opens it as one overview. A PDF's card in the
block SHALL open that PDF alone. PDFs that belong to no lecture SHALL stay in their shelves.
Lectures, separated or not, SHALL stand above the other shelves; lectures among themselves and
shelves among themselves SHALL keep the order of the list.
A card of a lecture SHALL say its number and title, or, where the viewer heads the PDF with other
words, those words: never a number alone.

#### Scenario: Chapters and exams added
- **WHEN** the four chapter PDFs and the two exams are added
- **THEN** the list shows one lecture block "Offshore Sailings" with four cards and a shelf
  with the two exams below it

#### Scenario: Exactly one lecture added to the empty page
- **WHEN** only the four chapter PDFs are added to the empty page
- **THEN** the lecture opens as one overview, and Back leads to the list

### Requirement: Separating and combining
The visitor SHALL be able to separate a lecture with one action and to combine it again with
one action. A shelf of two or more landscape PDFs that was not proposed SHALL offer to combine
them. The web page SHALL not store the choice.

#### Scenario: Separate
- **WHEN** "Separate" is chosen on a lecture
- **THEN** its PDFs stand as a shelf above the other shelves under the same title, and the shelf
  offers to combine them

#### Scenario: Combine again
- **WHEN** "Combine" is chosen on that shelf
- **THEN** the lecture block is shown again

### Requirement: Several PDFs in the element
The element SHALL take a list of PDFs in the property `sources` and show them as one deck. A
single PDF given by `src` SHALL behave as before, including the names of its slides.

#### Scenario: One deck
- **WHEN** `sources` holds PDFs of 16 and 13 slides
- **THEN** the grid shows 29 slides, the first PDF's first

#### Scenario: One PDF cannot be opened
- **WHEN** the second of three PDFs cannot be opened
- **THEN** the slides of the first and third are shown and a note names the second

### Requirement: Each PDF is a chapter
In a deck of several PDFs every PDF SHALL have one heading of the first level, and its own
headings SHALL stand one level deeper than when it is shown alone. A PDF whose outline is one
top heading over its slides that says the same as the PDF's title, without case, numbers and
punctuation, SHALL not get a second heading above it.

Where headings so made would not tell the PDFs apart (the same words, or a program's default
title), the titles read from their first pages SHALL head them if those differ, else what their
file names have of their own, with its word ("Chapter 1").

#### Scenario: One title for all
- **WHEN** `Course_Chapter1.pdf` and `Course_Chapter2.pdf` both carry the PDF title "PowerPoint
  Presentation" and the same first page
- **THEN** their headings read "Chapter 1" and "Chapter 2"

#### Scenario: Chapters
- **WHEN** a PDF titled "Storage" with the sections "Disks" and "File systems" is the second
  of a lecture
- **THEN** the contents shows "Storage" at the first level and "Disks" and "File systems"
  below it

#### Scenario: Slides before the first section
- **WHEN** the PDF begins with a title slide and an agenda before "Disks"
- **THEN** both stand directly under "Storage"

#### Scenario: One section keeps its name
- **WHEN** the PDF titled "Networks" has a title slide, an agenda and the one section
  "Rigging"
- **THEN** "Rigging" stands below "Networks"

#### Scenario: One heading that repeats the title
- **WHEN** the PDF titled "Networks" has its slides below the one top heading "2. NETWORKS"
- **THEN** the contents shows "Networks" once, with that heading's sections below it

#### Scenario: A PDF without headings
- **WHEN** a PDF of a lecture has no outline
- **THEN** all its slides stand under its one heading

### Requirement: Slide names in a deck of several PDFs
In a deck of several PDFs the name of a slide SHALL be the key of its PDF, a slash, and the
slide's name within that PDF. The card SHALL show the slide's label as the PDF prints it. A label
typed in the large view or the presentation SHALL mean the slide with that label in the PDF
looked at.

#### Scenario: Address
- **WHEN** the lecture is open and the address ends in `#p=2/7`
- **THEN** the slide labelled 7 of the PDF with the key 2 is shown

#### Scenario: The same label twice
- **WHEN** two PDFs both have a slide labelled 3
- **THEN** their names are `1/3` and `2/3` and both cards show 3

### Requirement: One search, contents, map and run through a lecture
Search, contents, map, selection, the large view and presenting SHALL cover all PDFs of the
deck.

#### Scenario: Search
- **WHEN** a word stands on one slide of each of three PDFs and is searched
- **THEN** the three slides are shown under the headings of their PDFs

#### Scenario: Across the border
- **WHEN** the large view shows the last slide of the first PDF and "next" is pressed
- **THEN** it shows the first slide of the second PDF

### Requirement: What is kept stays per PDF
Kept previews and facts SHALL be stored under the cache key of the PDF they belong to and the
page within it, so that a PDF shown alone and in a lecture uses the same.

#### Scenario: Alone, then in a lecture
- **WHEN** a PDF was shown alone with a cache key and is then shown in a lecture with the
  same cache key
- **THEN** its previews come from the store

### Requirement: Loading several PDFs
The element SHALL open the PDFs of a deck with one PDF.js worker, at most four at a time, and
SHALL say how many are open while it loads. The pixels of previews SHALL have one bound for
the deck.

#### Scenario: Progress
- **WHEN** seven PDFs are loading and three are open
- **THEN** the loading state says that PDF 3 of 7 is open

### Requirement: Downloading from a lecture
In a deck of several PDFs the download control SHALL offer each PDF as it is. No merged PDF is
made.

#### Scenario: The list
- **WHEN** the download control of a lecture of four PDFs is used
- **THEN** it lists four downloads named as the files

### Requirement: Missing sections in a lecture
In a deck of several PDFs the viewer SHALL mention missing sections only when no PDF has
headings of its own, SHALL keep contents and folding usable, on the PDFs, and SHALL offer to
copy the prompt that asks for a sections file for all of them.

#### Scenario: No PDF has sections
- **WHEN** a lecture of two PDFs without outline is open
- **THEN** "About this PDF" says how sections are added and offers the prompt with both file
  names, and the contents button is not dimmed

### Requirement: No comparison of a lecture
The comparison with an earlier version SHALL offer nothing in a deck of several PDFs.

#### Scenario: A base is set
- **WHEN** a lecture is open and a base version is set
- **THEN** no changes bar and no flag is shown

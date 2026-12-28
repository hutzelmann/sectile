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
A card of a lecture SHALL say its title, or, where the viewer heads the PDF with other words,
those words. The order of the cards says where a PDF stands: a card SHALL say its number before
its title only where the titles of the group are missing or alike, and never a number alone.
A lecture SHALL never open by itself: files that are exactly one lecture stand in the list as
it, and the control that opens it has the focus once all of them are read.
Under its title a lecture SHALL say the count of its PDFs and of their pages (counted as on the cards), with "1 PDF" for
one; where it is called by its count alone ("7 PDFs"), the count SHALL NOT be said a second time.
A group of one PDF SHALL NOT offer to be shown separately.

#### Scenario: Chapters and exams added
- **WHEN** the four chapter PDFs and the two exams are added
- **THEN** the list shows one lecture block "Offshore Sailings" with four cards and a shelf
  with the two exams below it

#### Scenario: Exactly one lecture added to the empty page
- **WHEN** only the four chapter PDFs are added to the empty page
- **THEN** the list shows the lecture and says that all 4 PDFs are ready, nothing opens by
  itself, and Enter on the focused control opens the lecture as one overview

#### Scenario: Called by its count
- **WHEN** a lecture of two PDFs with 29 pages has no name but "2 PDFs"
- **THEN** the line under its title reads "29 pages"

### Requirement: Separating and combining
The visitor SHALL be able to separate a lecture with one action and to combine it again with
one action. A shelf with two or more landscape PDFs that was not proposed SHALL offer to combine
its PDFs: the button SHALL say how many PDFs it combines, and SHALL combine exactly the PDFs it
stands above that can be opened, also those in portrait. A group SHALL NOT be called by the
heading "Other PDFs" of the PDFs that share nothing, and a name that nobody gave (read from the
PDFs or from what their names share) SHALL NOT be given to a second group: that one is called
by the count of its PDFs. The choice SHALL count as work that only a saved file keeps: "Save" SHALL write it, and
the sections file added again SHALL show the group as it was saved, as one or separately.
"Show separately" SHALL say what it did, as the heading stays over the PDFs: that they are
shown separately, each opening alone, and that they stay together under their heading. The
status line SHALL NOT say so any longer once they are combined again.

#### Scenario: Separate
- **WHEN** "Show separately" is chosen on a lecture of four PDFs
- **THEN** its PDFs stand as a shelf above the other shelves under the same title, the shelf
  offers to combine them, and the status line says "4 PDFs are shown separately: each opens
  alone. They stay together under their heading."

#### Scenario: Combine again
- **WHEN** "Combine" is chosen on that shelf
- **THEN** the lecture block is shown again and the status line is empty

#### Scenario: Combine what stands under the button
- **WHEN** two landscape PDFs and one in portrait that share nothing stand under "Other PDFs"
- **THEN** the button reads "Combine 3 PDFs into one overview", it combines the three, and the
  group is called "3 PDFs", not "Other PDFs"

#### Scenario: A second group from the same names
- **WHEN** a group combined by hand is called "set" after what its names share, the visitor
  arranges it, and two more PDFs of such names are added
- **THEN** the second group is called "2 PDFs", not "set" again

#### Scenario: Saved and added again
- **WHEN** a group is shown separately, the reader presses "Save", reloads, and adds the PDFs
  with the file
- **THEN** the group stands under its heading as separate PDFs and offers to combine them

### Requirement: Several PDFs in the element
The element SHALL take a list of PDFs in the property `sources` and show them as one deck. A
single PDF given by `src` SHALL behave as before, including the names of its slides.

#### Scenario: One deck
- **WHEN** `sources` holds PDFs of 16 and 13 slides
- **THEN** the grid shows 29 slides, the first PDF's first

#### Scenario: One PDF cannot be opened
- **WHEN** the second of three PDFs cannot be opened
- **THEN** the slides of the first and third are shown and a note names the second

### Requirement: Several PDFs called otherwise
Where the element shows several PDFs and is given another `deck-title`, or `sources` with the
same addresses and keys but other names, titles or outlines, it SHALL show the same pages
under the new headings without loading a PDF and without drawing a preview again. The reader
SHALL keep place, zoom, search and selection, and `loaded` and `ready` SHALL fire.

#### Scenario: Another title of the whole
- **WHEN** an overview of four PDFs is read through and `deckTitle` is set to another text
- **THEN** the model has the new title, `ready` fires, and `previews.rendered` is as before

### Requirement: The element at rest
The element SHALL have a property `paused`. While it is true the element draws no preview,
reads no text, starts nothing new, and keeps its layout and its place also where it has no box,
as under `display: none`. Set to false after the element is shown again, it SHALL stand as it
was left and go on with what it had begun. A page that never sets it notices nothing.

#### Scenario: Hidden and shown
- **WHEN** a page sets `paused`, hides the element with `display: none`, resizes the window,
  shows the element and sets `paused` to false
- **THEN** the grid stands at the same slide, and no preview that was made is made again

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
In a deck of several PDFs the viewer SHALL offer sections where at least one PDF shows none
below its own heading, SHALL keep contents and folding usable, on the PDFs, and SHALL offer to
copy the prompt that asks for a sections file for all of them. A PDF that has its sections
SHALL keep them: the prompt asks for its header lines only.

#### Scenario: No PDF has sections
- **WHEN** a lecture of two PDFs without outline is open
- **THEN** "About this PDF" says how sections are added and offers the prompt with both file
  names, and the contents button is not dimmed

#### Scenario: One PDF has sections, one has none
- **WHEN** a lecture of one PDF with sections and one without is open
- **THEN** the toolbar offers "Add sections", and the prompt asks for the sections of the second
  PDF and for the header lines alone of the first; the second step says to attach both, "also
  those that have sections: the assistant says what each is called"

### Requirement: No comparison of a lecture
The comparison with an earlier version SHALL offer nothing in a deck of several PDFs.

#### Scenario: A base is set
- **WHEN** a lecture is open and a base version is set
- **THEN** no changes bar and no flag is shown

### Requirement: The visitor arranges the PDFs of the list
The visitor SHALL be able to change the order of the PDFs within a group, to move a PDF into
another group, to take it out of its group, and to begin a group with a PDF. Every one of these
SHALL be possible from a menu on the card, with the keyboard and by touch, and equally by
dragging the card: onto a card of a group it goes before that card, onto a group to its end,
onto the other PDFs out of its group. Dragging a card SHALL NOT be taken for dragging a file
into the page. What was done SHALL be said in the status line, which calls the PDF as its card
does and not by its file name where the card shows another, and the focus SHALL stay with
the PDF moved. The order of a group SHALL be the order of its chapters in the overview, with
its PDFs numbered from 1 as they stand.

A group SHALL stay, with what it is called, as long as one PDF is left in it, and the menu of
every other PDF SHALL offer to move that PDF into it; a group left without a PDF SHALL be
gone. What the visitor arranged SHALL stay when more
PDFs are added and when the visitor comes back from the viewer; a PDF that the names put beside
those of an arranged group SHALL join it at its end, and a PDF taken out SHALL NOT be put back
by its name. Of the visitor's arrangement and a sections file that names several PDFs, the
later one SHALL hold for those PDFs. A reload SHALL forget the arrangement, as it forgets the
PDFs, unless the list is kept on this device.

#### Scenario: Reordered by keyboard
- **WHEN** the visitor opens the menu of the second of four PDFs of a group with Enter and
  chooses "Move towards the start"
- **THEN** it stands first, the status line says with the name on its card ("Storage is 1 of 4
  in “Offshore Sailings”.") where it stands, its menu
  button has the focus, and the overview opened afterwards numbers it 1

#### Scenario: Dragged into a group
- **WHEN** the visitor drags the card of a PDF that is in no group onto the first card of a group
- **THEN** it is the first PDF of that group, and the page shows no veil for dropped files

#### Scenario: Taken out
- **WHEN** the visitor takes one of two PDFs out of a group they called "Harbour talk"
- **THEN** the other PDF stays under "Harbour talk" and can be opened from there, and the menu
  of the PDF taken out offers "Move to “Harbour talk”"

#### Scenario: The last PDF taken out
- **WHEN** the visitor takes the one PDF of a group out of it
- **THEN** the group is gone

#### Scenario: A move taken back
- **WHEN** the visitor takes a PDF out of a group and chooses "Undo" in the status line
- **THEN** the arrangement is as before, the PDF is called as before, and its menu button has
  the focus

#### Scenario: Moved back
- **WHEN** the visitor takes a PDF out of its group and moves it back through its menu
- **THEN** it is called in the group as it was called there before, not by its file name

#### Scenario: More chapters later
- **WHEN** the visitor has put the second chapter before the first and then adds the third
- **THEN** the group holds the second, the first and the third, in this order

### Requirement: The visitor names a group
The name of a group SHALL be changeable in its place in the list, without the layout below it
moving. The name typed SHALL be the title of the overview and SHALL hold until the page is
loaded anew; it SHALL NOT be written into the address or the history.

#### Scenario: Renamed
- **WHEN** the visitor presses "Rename", types "Distributed Systems" and presses Enter
- **THEN** the group is called "Distributed Systems" in the list and in the overview opened
  from it, and the button "Rename" has the focus

### Requirement: The toolbar names what is open and leads to everything else
Where the web page holds two PDFs or more, the toolbar of the viewer SHALL hold a button whose
text is the name of what is open, with an arrow. It SHALL open a list of everything there is: a
group as a whole, with the count of its PDFs, above its PDFs, each with its number and the
count of its sections; the PDFs of no group below. What is open SHALL be marked. At its foot it
SHALL offer one thing, the way to the list: "All PDFs: arrange and save". Sections and tags of
what is shown are changed with "Edit" in the toolbar. The button that leads back to the list
SHALL carry its words "All PDFs" beside its icon in a window at least 1000 px wide. It SHALL work with the keyboard (Enter or the arrow down opens
it, the arrows move, Escape closes it and returns the focus), SHALL close with a press beside
it, and SHALL hold long names and its foot within a screen 320 px wide.

#### Scenario: A PDF of a group is open
- **WHEN** the second PDF of a group of four is open and the visitor presses the button
- **THEN** the list shows the group with "4 PDFs", its four PDFs below it with the second
  marked, and at the foot "All PDFs: arrange and save" alone

### Requirement: A group is called by what its PDFs say
A group SHALL be called, in this order of what there is: what the visitor typed; the title a
sections file gives it; a title read from its PDFs; what their file names share; and failing
all, the count of its PDFs ("7 PDFs"), never a made-up word. A group of one PDF SHALL be
called, failing all else, as that PDF is called in it, and never "1 PDF". A title read from the PDFs SHALL
be, in this order: a name in quotation marks after a word such as "Lecture" that the first
pages share; the largest line that the first pages share; the first-page title of a PDF that
opens the group (numbered 0, or called an introduction); a title in the metadata that all
share and that no program wrote. A person, an institution, a date, a term, an address and a
part such as "Chapter 1" SHALL NOT be a title. A word for a part at the end of what the file
names share SHALL be left out. The same name SHALL stand in the list, in the toolbar and in
the overview. The name SHALL be settled when the first pages are read, with the proposal of
the group, so that nothing moves under the pointer afterwards. An answer pasted in an open
overview that calls its PDFs or the whole otherwise (the line `title:` before the first PDF
names the group) SHALL show there at once: the headings of the PDFs and the name in the toolbar
follow it, not only when the overview is opened again.

#### Scenario: A line all first pages share
- **WHEN** three PDFs named `c1.pdf` to `c3.pdf` each show "Offshore Sailings in Practice" as
  the largest shared line of their first page
- **THEN** the group is called "Offshore Sailings in Practice"

#### Scenario: Nothing says a title
- **WHEN** two PDFs share nothing on their first pages, have program titles in their metadata
  and names that share only a number
- **THEN** the group is called "2 PDFs"

#### Scenario: An answer in the open overview
- **WHEN** the overview of two PDFs called "Module" is open and an answer pasted there gives the
  whole and each PDF a title
- **THEN** the PDFs are headed by their new titles and the button of the toolbar reads the new
  name of the group, without leaving the overview

#### Scenario: Typed wins
- **WHEN** the visitor renames a group whose PDFs share a title
- **THEN** the group keeps the typed name

### Requirement: One tag of a name across the PDFs of an overview
In an overview of several PDFs, tags of the same key SHALL be one tag, whether a PDF brings
them or they were given for its pages: one chip, one count, one colour, and `#tag` SHALL find
its pages in all PDFs. A change of tags made in the overview SHALL be kept per PDF, so that
each PDF opened alone shows its own.

#### Scenario: Two PDFs
- **WHEN** the first PDF has "example" on one page and the second on two
- **THEN** the overview has one chip "example" with the count 3

#### Scenario: A selection across two PDFs
- **WHEN** the reader selects the last page of the first PDF and the first of the second, and
  puts "exercise" on them
- **THEN** each PDF, opened alone, shows "exercise" on its one page, and one "Undo" takes both
  away

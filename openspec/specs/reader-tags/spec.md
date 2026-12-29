# reader-tags Specification

## Purpose

Lets the reader put tags of their own on pages: by hand while editing, kept as lines of the
sections file, and proposed by an AI assistant through a prompt of its own. Showing tags given
from outside the PDF is part of the viewer; making them belongs to the editing extension (see
`section-editing`). The tags a PDF brings (see `frame-tags`) stay.

## Requirements

### Requirement: Tags for pages by position
A PDF SHALL be able to get tags that are not in it: each a name and the pages that carry it, by
their position in the PDF. The viewer SHALL take them as a property of the element and of each
PDF of a list, SHALL show them as it shows the tags a PDF brings (button, panel, counts,
colours, pins, `#tag` in the search), and SHALL keep the reader's place, pins and query when
they are given anew. A slide of several pages SHALL carry a tag where one of its pages does.
A PDF without headings and without page labels SHALL be taggable like any other.

#### Scenario: No headings, no labels
- **WHEN** a PDF without bookmarks and without page labels is given the tag "Example" for its
  second and fourth page
- **THEN** the tag button shows, its panel holds "Example" with the count 2, and `#example`
  finds these two pages

#### Scenario: Steps
- **WHEN** a tag names the second of the three pages of one slide
- **THEN** that slide carries the tag, once

#### Scenario: Given anew
- **WHEN** the reader has scrolled to the last chapter with "Example" pinned, and the tags are
  given again with one page more
- **THEN** the same pages are in view, the pin holds, and no PDF was opened again

### Requirement: Name and key
The name of a tag SHALL be kept on one line, without a `#` before it, without colon and quote,
at most 40 characters long. Its key SHALL be the name in lower case with a hyphen for every
space. Two names with the same key SHALL be one tag, under the name that came first. A name of
which nothing is left SHALL be no tag.

#### Scenario: A name of two words
- **WHEN** the reader names a tag "Worked example"
- **THEN** its chip reads "Worked example" and `#worked-example` finds its pages

#### Scenario: The same name in other letters
- **WHEN** a tag "Example" exists and the reader types "example" for other pages
- **THEN** there is one tag "Example", on the pages of both

### Requirement: A line per tag in the sections file
The sections file SHALL hold each tag of a PDF as one line in the block of that PDF: the word
`tag`, the name, a colon, and the page numbers counted from 1, rising, separated by commas,
with three or more pages in a row written as a range. The lines SHALL stand after the header
lines and before the entries. Reading SHALL also take a colon after `tag`, spaces or semicolons
between numbers and a dash in a range; the name SHALL end at the last colon. A line that names
no pages SHALL be skipped. A file without such lines SHALL be read and written as before, and a
block SHALL be valid with tags and no entry.

#### Scenario: Written
- **WHEN** a PDF of 30 pages has "Example" on its pages 4, 9, 10 and 11 and no sections
- **THEN** its block is `file:`, `pages: 30` and `tag Example: 4, 9-11`

#### Scenario: Written and read again
- **WHEN** a file with tags and sections is written and read
- **THEN** the tags, their names and pages, and the sections are the same

#### Scenario: A file of today
- **WHEN** a sections file without a tag line is read and written again
- **THEN** the text is the same as before this change

#### Scenario: A page the PDF does not have
- **WHEN** a tag line names page 31 of a PDF of 30 pages
- **THEN** that page tags nothing, the other pages of the line are tagged, and the problem is
  named with its line

### Requirement: The PDF's own tags stay
The tags a PDF brings in its record SHALL stay as they are, first and under their names. Tags
given for pages SHALL add to them: one of the same key SHALL be the same tag on more pages.
Nothing given for pages SHALL take a tag of the record away from a page.

#### Scenario: The same key
- **WHEN** the tagged fixture is given "exam" for its first page
- **THEN** the chip "Exam" counts one page more, and stands where it stood

### Requirement: Tagging belongs to editing
Making and changing tags SHALL be part of the editing extension and of its editing state. A
viewer on which it is not installed SHALL show nothing of it and hold no code of it. While
editing, the line under the toolbar SHALL hold one button "Tag" that opens the tag field; no
button for tags SHALL be drawn on the cards.

#### Scenario: Not installed
- **WHEN** a PDF with tags given for its pages is shown in a viewer without the extension
- **THEN** its tags show and filter, and nothing offers to change them

#### Scenario: Reading
- **WHEN** the extension is installed and editing is not on
- **THEN** no "Tag" is in view, and a click, a tap and every key do what they do without it

### Requirement: The tag field
The tag field SHALL say how many pages are selected, or that pages are to be selected, and how
several are selected: by Ctrl+click or Space and by Shift+click, or, where the pointer is a finger, by a
tap, with the word that a page is enlarged after "Done". Beside the count it SHALL offer
"Clear", which selects none. It
SHALL list every tag shown with the number of its pages, and before each a box that says
whether all, some or none of the selected pages carry it. A press on the box SHALL put the tag
on all selected pages, or take it from all where all carry it. A text field SHALL narrow the
list as a name is typed: tags in use whose name holds what was typed come first, those that
begin with it before the others, and the offer to add a new tag of that name SHALL stand last.
It SHALL NOT be offered where a tag of that key exists, in whatever capitals. Enter SHALL take
the first entry: a tag in use where one matches, the new tag only where none does. The field
SHALL stay open while the reader selects other pages. It
SHALL be usable by pointer, by keyboard and by touch: `T` opens it while editing, the arrow
keys move in the list, Space presses the box of the entry they are on while no name is typed,
Escape closes it with the focus on "Tag". It SHALL close by "Tag", the button that opened it,
and by Escape, and SHALL hold no button "Close" of its own. In a window up to 600 px wide the field SHALL be
part of the line, below its buttons and as wide as it, so that the pages to select stay in view
under it; where the table of contents lies over the pages (a viewer narrower than 640 px), it
SHALL close when the field opens.

#### Scenario: Three pages, a new tag
- **WHEN** no tag exists, and the reader selects three pages, presses "Tag", types "example"
  and presses Enter
- **THEN** the three pages carry "example", the tag button shows, and the line says "Tagged 3
  pages “example”."

#### Scenario: A beginning of a name in use
- **WHEN** "example" and "exercise" exist, and the reader types "ex" and presses Enter
- **THEN** the pages carry "example"; no tag "ex" exists; 'Add “ex”' stood last in the list

#### Scenario: Other capitals
- **WHEN** "Example" exists and the reader types "EXAMPLE"
- **THEN** the list holds "Example" and no offer to add"

#### Scenario: Some of them
- **WHEN** two pages are selected of which one carries "example"
- **THEN** its box shows "some"; a press puts the tag on both, and a second press takes it
  from both

#### Scenario: Nothing selected
- **WHEN** the tag field is opened without a selection
- **THEN** it says "Select pages to tag them." and "Ctrl+click or Space adds a page,
  Shift+click a range.", lists the tags, and no box can be pressed

#### Scenario: A narrow window
- **WHEN** the field is opened in a window 390 px wide while the table of contents is open
- **THEN** the table of contents is closed, and the field stands in the line, above the pages

#### Scenario: Keyboard only
- **WHEN** the reader selects pages with Space and Shift+arrow, presses `T`, moves to
  "exercise" with the arrow key and presses Space
- **THEN** the pages carry "exercise", and Escape puts the focus on "Tag"

### Requirement: Rename a tag, remove it from all pages
Every tag of the list that the reader made SHALL have a button "…" that opens a menu with
"Rename" and "Remove from all pages". Opening the menu SHALL put the focus on its first item;
the arrow keys, Home and End SHALL move in it, and Escape SHALL close it alone, with the focus
back on "…". Renaming SHALL change the name on every page of every PDF shown; a name whose key
another tag has SHALL make one tag of the two, and the line SHALL say so. An empty name SHALL
change nothing. A search that asks for a tag SHALL follow it: renamed, the search SHALL ask for
the new name; removed from all pages, where the PDF does not bring it, the search SHALL ask for
it no longer, so that the grid is not left empty.

#### Scenario: The menu by keyboard
- **WHEN** the reader presses Enter on the "…" of the tag "Example", then the arrow down, and
  then Escape
- **THEN** "Rename" had the focus, then "Remove from all pages"; after Escape the menu is gone,
  "…" has the focus, the tag field is still open and the tag is on its pages

#### Scenario: Renamed
- **WHEN** the reader renames "example" to "worked example"
- **THEN** the chip, the count and `#worked-example` are those of the same pages, and
  `#example` finds nothing as a tag

#### Scenario: Searched for meanwhile
- **WHEN** the search holds `#example`, and the reader renames "example" to "proof" and then
  removes "proof" from all pages
- **THEN** the search holds `#proof` with the same pages shown, and then nothing, with every
  page shown

#### Scenario: Two become one
- **WHEN** the reader renames "sample" to "example", which exists
- **THEN** one tag "example" holds the pages of both, and the line says that they were joined

#### Scenario: Removed
- **WHEN** the reader removes "example" from all pages, and no other tag exists
- **THEN** no page carries it, and "Undo" brings it back on the same pages

### Requirement: Tags of the PDF are held
In the tag field a tag that the PDF brings SHALL be marked "from the PDF". It SHALL be
addable to more pages, and those pages SHALL be removable again. Its box SHALL NOT take it from
a page on which the PDF puts it, and SHALL say why. A tag that only the PDF brings SHALL have
no menu. One that the reader put on more pages SHALL keep its name, and "Remove from all pages"
SHALL take it from those pages alone; the line SHALL say that it stays where the PDF brings it.

#### Scenario: Held
- **WHEN** a page that the PDF tags "exam" is selected
- **THEN** the box of "exam" is ticked and cannot be pressed, and says that the tag comes from
  the PDF

### Requirement: A second way into editing
While the extension is installed, the tag button SHALL stand beside the search box in every
PDF, also in one without tags, whose panel SHALL say "No tags yet." Below the chips the panel
SHALL offer "Add tags" in two ways, drawn as the two ways to sections are (see
`missing-structure`), each with one sentence: "By hand" (select pages, then type a tag for them)
and "With AI" (an assistant the reader chooses proposes tags; the PDF, or text from it, is sent
there). Where the PDF has tags already they SHALL stand quieter. "By hand" SHALL begin editing
with the tag field open, "With AI" SHALL begin editing with the dialog for tags open; either
SHALL close the panel. Both SHALL be offered in every PDF, also in one without headings. A
viewer without the extension SHALL offer neither.

#### Scenario: A PDF without headings
- **WHEN** a PDF without bookmarks is shown with the extension installed
- **THEN** the tag button is there, its panel says "No tags yet." and offers "Add tags" with "By
  hand" and "With AI"; the toolbar offers "Add sections" as before

#### Scenario: A PDF with tags
- **WHEN** a PDF with tags is shown with the extension installed
- **THEN** its tag panel offers the same two ways below the chips, quieter

#### Scenario: Straight to the assistant
- **WHEN** the reader opens the tag panel and presses "With AI"
- **THEN** the panel is closed and the dialog "Add tags with an assistant" is open

### Requirement: A tap selects while editing
While editing, a tap with a finger on a page SHALL select it, and a tap on a selected page
SHALL deselect it. Outside editing a tap SHALL enlarge the page unless pages are selected,
which a long press does there (see capability slide-grid).

#### Scenario: Phone
- **WHEN** editing is on in a window 390 px wide with touch, and the reader taps three pages
  and then "Tag"
- **THEN** the field says "3 pages selected" and lies within the screen

#### Scenario: Done
- **WHEN** the reader presses "Done" and taps a page
- **THEN** the page is enlarged

### Requirement: A selection made for tagging ends with editing
Where the tag field was open since editing began, the end of editing SHALL leave no page
selected: the pages were selected to tag them, and reading begins with none. A selection made
while editing without the tag field SHALL stay.

#### Scenario: Tagged, then Done
- **WHEN** the reader selects the first and the third page, tags them and presses "Done"
- **THEN** both carry the tag and no page is selected

#### Scenario: Without the tag field
- **WHEN** the reader presses "Edit", selects the second page and presses "Done"
- **THEN** the second page is still selected

### Requirement: What is tagged shows while editing
While editing, every card SHALL carry the edge of its tags, as for pinned tags. After "Done"
only the tags the reader pinned SHALL draw one.

#### Scenario: Ticked
- **WHEN** the reader puts "example" on three pages while editing
- **THEN** these three cards show its edge at once

### Requirement: Undo, one history with the sections
Each change of tags SHALL be one step. While editing, the line under the toolbar SHALL say
what was done, and its "Undo" SHALL be the only "Undo" in view: no note with a second one
SHALL be drawn. Ctrl+Z, or Cmd+Z, and "Undo" SHALL take back the last step, be it of tags or of
sections, and after "Done" as the editing extension settles it for sections. A step that
touches several PDFs SHALL be taken back as one.

#### Scenario: One Undo
- **WHEN** the reader tags three pages while editing
- **THEN** the line says "Tagged 3 pages “example”.", and exactly one control named "Undo" is
  in view

#### Scenario: Tag, then rename a heading, then two back
- **WHEN** the reader tags a page, renames a heading, and presses Ctrl+Z twice
- **THEN** the heading has its old name, and the page carries no tag

### Requirement: The page is told
After every change of tags and every undo the element SHALL fire, for each PDF touched, the
event of the editing extension, with that PDF's tags as a list and inside the text of its
sections file, and the same count of steps that can be taken back in all of them.

#### Scenario: Told
- **WHEN** the reader puts "example" on page 4 of `talk.pdf`
- **THEN** one event is fired whose text holds `file: talk.pdf` and `tag example: 4`

### Requirement: A prompt of its own asks an assistant for tags
The prompt for tags SHALL be apart from the prompt for sections and SHALL NOT change it. It
SHALL name each PDF with its page count and, where known, its chapters and the tags in use. It
SHALL ask for the tags the reader named, and for no others; where the reader named none, for 2
to 6 that the assistant proposes. It SHALL say that a tag is a kind of page and not a topic,
that it lies under more than one chapter, has at least 2 pages and at most half of all, and
is given only for what a page shows; it SHALL forbid tags for importance, difficulty and
relevance for an exam; and it SHALL say that no tag is a good answer where no kind of page comes
back. It SHALL ask for an answer of header lines and tag lines in the form of the sections file.

#### Scenario: Tags named
- **WHEN** the reader asks for "example, exercise"
- **THEN** the prompt holds both names, asks for no others, and asks to say which were not found

#### Scenario: Proposed
- **WHEN** the reader names none
- **THEN** the prompt asks for 2 to 6 tags and says what makes one, and that none is an answer

#### Scenario: The prompt for sections
- **WHEN** the prompt for sections of the same PDF is made
- **THEN** it is the text it was before this change

### Requirement: The dialog says what is sent
The dialog for tags SHALL be titled "Add tags with an assistant". It SHALL have the frame of the dialog for
sections: the title, a cross that closes it, Escape and a press beside it, and the switch
"Sections | Tags" that leads to the other one where sections can be asked for (see
`missing-structure`). "With AI" in the tag panel and "Tags" under "With AI" in the line of
editing SHALL open it; the tag field itself SHALL hold no way to it. What the answer gives
and the button that takes it, "Use these tags", SHALL stand in one box as in the dialog for
sections, and what is wrong in the answer in boxes of the same look. Its introduction SHALL say in few words that an AI assistant writes them, that
the PDF is not changed, and that an answer adds tags and takes none away; the three steps say
how. The tags wanted and what the assistant gets SHALL be chosen in the first step, where the
prompt is made of them. Where the
reader chooses to attach the PDF, it SHALL say that the PDF is sent to the assistant and may
leave the device; where the prompt carries words of the pages, that these are sent with it. It
SHALL NOT say that sectile contacts no service or that nothing leaves through sectile. Its
sentences about what is sent SHALL be those of the sections dialog.

#### Scenario: Opened from the line
- **WHEN** the reader presses "With AI" in the line and then "Tags"
- **THEN** the dialog "Add tags with an assistant" opens with "Tags" pressed and reads "An AI assistant writes them. The PDF is not
  changed. An answer adds tags and takes none away."; its first step holds the field for the
  tags wanted and "Attach the PDF yourself", chosen

#### Scenario: Attaching
- **WHEN** the dialog is open with "Attach the PDF yourself" chosen
- **THEN** its second step reads "Attach the PDF there too. It is sent to the assistant and may
  leave your device.", and no sentence of the dialog says that sectile contacts no service

#### Scenario: First words
- **WHEN** "Only the first words of every page, in the prompt" is chosen
- **THEN** the second step says not to attach the PDF, and that the text in the prompt is sent
  to the assistant and may leave the device

### Requirement: The answer adds tags and touches nothing else
A pasted answer SHALL be checked as it is pasted. A page the PDF does not have, another page
count and a text without a line of the format SHALL take nothing and give a sentence to send
back. Header lines without a tag line SHALL be read as the answer that there are no tags. A tag
on more than half the pages, and one called like a heading, SHALL be said and SHALL NOT stop
the answer. What fits SHALL be added: pages to tags of the same key, new tags after those
there; no page SHALL lose a tag, and no section SHALL change. It SHALL be one step: the line
SHALL say how many tags on how many pages came, and "Undo" SHALL take it back. The dialog SHALL
say, where the answer is pasted, that an answer may miss pages and that the reader can add them
by hand. An answer that names another PDF and is taken all the same SHALL give a warning that
names both, so that an answer written for another PDF is seen as one. What was pasted SHALL
stay in the dialog when it is closed without adding, as it does for sections, until its tags
are added or another PDF is shown.

#### Scenario: Closed and opened again
- **WHEN** the reader pastes an answer, closes the dialog with Escape and opens it again
- **THEN** the answer is in its box and its tags are offered; after "Use these tags" the box is empty

#### Scenario: Added
- **WHEN** a PDF has "example" by hand on page 4 and added sections, and an answer gives
  "example" for pages 9 to 11 and "exercise" for page 15
- **THEN** "example" is on 4 and 9 to 11, "exercise" on 15, and the sections are as before

#### Scenario: Undo
- **WHEN** the reader presses "Undo"
- **THEN** "example" is on page 4 alone and "exercise" is gone

#### Scenario: May miss pages
- **WHEN** the dialog is open
- **THEN** it says in one sentence that an answer may miss pages, which can be tagged by hand

#### Scenario: Written for another PDF
- **WHEN** the answer for the one PDF shown, `talk.pdf`, names `other.pdf`
- **THEN** its tags are offered, and the dialog says "The answer names other.pdf. It is taken
  for talk.pdf."

#### Scenario: None of the PDFs asked about
- **WHEN** several PDFs are asked about and the answer names only `harbour.pdf`, which is none
  of them
- **THEN** the dialog says "The answer names harbour.pdf: that is none of the PDFs asked about."
  and adds nothing

#### Scenario: No tags
- **WHEN** the answer holds the header lines of the PDF and no tag line
- **THEN** the dialog says that the answer gives no tags, asks for nothing to be mended, and
  nothing changes

#### Scenario: Too wide
- **WHEN** an answer puts "content" on 25 of 30 pages
- **THEN** it is taken, and the dialog says that the tag will find little

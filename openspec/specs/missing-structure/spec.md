# missing-structure Specification

## Purpose

Says what a PDF lacks, such as sections, and lets a reader add it: with a prompt for an AI
assistant and a text pasted back, or from a sections file.

## Requirements

### Requirement: What a PDF gives and what it lacks
The viewer SHALL know, for the PDF shown, which of four things the PDF holds: sections
(bookmarks that form headings), steps (neighbouring pages with one page label), links between
its pages, and tags (the record `SectileTags`). Sections SHALL count as missing when the
outline is read to its end and gives no heading; that includes a PDF without bookmarks and a
PDF with one bookmark per page on one level. This knowledge SHALL be available without a user
interface.

#### Scenario: One bookmark per page
- **WHEN** a PDF of 12 pages has 12 bookmarks on one level and no page labels
- **THEN** sections, steps and tags are missing

#### Scenario: Bookmarks on two levels
- **WHEN** a PDF has 3 bookmarks with 10 bookmarks below them
- **THEN** sections are not missing

#### Scenario: Few bookmarks on one level
- **WHEN** a PDF of 14 pages has 5 bookmarks and they are read as headings
- **THEN** sections are not missing

### Requirement: A missing feature stands in its place and explains itself
Where sections are missing, the controls for the table of contents and for folding SHALL stand
in their usual places in the toolbar, drawn as not available. Each SHALL be reachable with the
keyboard, SHALL have an accessible name that says what it is and that the PDF does not offer
it, and SHALL open the dialog with the steps when it is pressed. Beside the contents control a
button "Add sections", in the accent colour, SHALL say what the reader gets, and SHALL open
the same dialog; in reading there SHALL be no other way to it with other words. While a copied prompt
waits for its answer the button SHALL be "Paste the answer", with an icon of its own. Its words
show where the reader switched them on (see `navigation`). Where sections can be changed or
removed (given from outside the PDF, or looking wrong) it SHALL step back to a quiet "Sections";
where nothing is missing it SHALL not be shown. The controls SHALL appear once the outline is
read to its end. A feature that needs nothing from the PDF SHALL never be drawn as not available.

#### Scenario: A PDF without sections
- **WHEN** a PDF with one bookmark per page on one level is shown
- **THEN** the contents control and the fold control are in the toolbar, marked as missing, the
  button "Add sections" stands beside them, and the Tab key reaches all three

#### Scenario: Pressed
- **WHEN** the reader presses the contents control of such a PDF, or focuses it and presses Enter
- **THEN** the dialog "Add sections with an assistant" opens, the focus is on its first step, and no table of
  contents opens (where sections can be made by hand, the dialog "Add sections" with both ways, see below)

#### Scenario: A PDF with sections
- **WHEN** a PDF with headings is shown
- **THEN** both controls work as before, nothing is marked as missing and there is no button
  "Add sections"

#### Scenario: Nothing else is dimmed
- **WHEN** a PDF without sections, steps and tags is shown
- **THEN** search, zoom, the map, "About this PDF" and download look and work as for any PDF,
  and the toolbar holds no control for steps or tags

### Requirement: One dialog leads to sections
One dialog SHALL say, in plain words, what the PDF lacks and what the reader gets with
sections, and SHALL hold the steps to them. It SHALL name the bookmarks the PDF has ("a
bookmark for every slide, all on one level", or none). It SHALL be a dialog over the viewer,
as high as the screen on a phone. Escape, its close button and a press beside it SHALL close it
and return the focus to the control that opened it; what was typed SHALL stay. "About this PDF"
SHALL say nothing about sections. Other things a PDF can carry (steps, links, tags) are
information about the PDF: "About this PDF" SHALL list them once, in a part that is closed at
first. Where an extension asks an assistant for tags too (see `reader-tags`), the dialog SHALL
hold a switch "Sections | Tags" below its title, with "Sections" pressed: "Tags" SHALL close it
and open the dialog for tags, which has the same frame, title place and cross, and whose switch
leads back.

#### Scenario: Flat bookmarks
- **WHEN** the dialog is open for a PDF with one bookmark per page on one level
- **THEN** it says that the PDF has no sections and has a bookmark for every slide on one
  level, and names the table of contents, colours per chapter and folding; the box for the
  answer is in view without scrolling

#### Scenario: Escape
- **WHEN** the dialog was opened from the fold control and the reader presses Escape
- **THEN** the dialog is gone and the fold control has the focus

#### Scenario: From sections to tags and back
- **WHEN** editing is installed, the dialog for sections is open, and the reader presses
  "Tags" and then "Sections"
- **THEN** the dialog for tags is open with "Tags" pressed and the dialog for sections closed,
  and then the dialog for sections is open again; the first is titled "Add tags with an
  assistant", the second "Add sections with an assistant"

#### Scenario: Only tags are missing
- **WHEN** a PDF has sections and steps but no tags
- **THEN** no control in the toolbar is marked as missing, there is no button "Add sections",
  and "About this PDF" names tags among what else a PDF can carry

### Requirement: Two ways to sections, by hand and with an assistant
Where the PDF shown, or one of several PDFs shown as one, has no sections, no copied prompt
waits for its answer, and an extension says that sections can be made by hand here, the dialog
SHALL NOT show the prompt first. Titled "Add sections", it SHALL say in one or two sentences
that there are no sections and what they give, and then offer two buttons of one rank, alike in
size and look, each with one sentence that says what it takes: "By hand" (select a page, start a
chapter or section there, type its name; good for a few headings) and "With AI" (the reader
gives a prompt to an assistant of their choice and pastes its answer; the PDF, or text from it,
is sent there; good for many pages). The switch "Sections | Tags" SHALL NOT show beside them.
"By hand" SHALL close the dialog and let the extension begin; "With AI" SHALL show the steps as
they are, with a button "Back" above them that leads to the two ways again. The focus SHALL
stand on the first way when the dialog opens, on the step to do after "With AI", and on "With
AI" after "Back". "Add sections" and the controls that stand in for the table of contents and
for folding SHALL open the dialog so. It SHALL show the steps at once, without "Back", where
that choice was made or does not arise: where no extension offers the way by hand; while a
copied prompt waits for its answer ("Paste the answer"); when the page or an extension opens it
to change sections, as "Sections" under "With AI" in the line of editing does; and wherever sections
are shown (the result, a new answer, bookmarks that look wrong), where the way by hand is
"Edit" in the toolbar. The viewer SHALL know of that way only through the contract for
extensions.

#### Scenario: Both ways
- **WHEN** a PDF without sections is shown on a page that installs editing, and the reader
  presses "Add sections"
- **THEN** the dialog "Add sections" says that the PDF has no sections and what they give, and
  holds "By hand" and "With AI" with their sentences, alike in size and look, and no prompt

#### Scenario: By hand
- **WHEN** the reader presses "By hand"
- **THEN** the dialog is closed, editing has begun, its line says to select a page and press
  "Section here", and the keys stand on the first page

#### Scenario: With AI and back
- **WHEN** the reader presses "With AI" and then "Back"
- **THEN** the steps showed, titled "Add sections with an assistant", with the focus on "Copy
  the prompt", and then the two ways again with the focus on "With AI"

#### Scenario: The choice was made
- **WHEN** a prompt was copied and the dialog is opened with "Paste the answer", or the dialog
  is opened with "Sections" under "With AI" in the line of editing of a PDF without sections
- **THEN** it shows the steps, and neither the two ways nor "Back"

#### Scenario: Without editing
- **WHEN** the same PDF is shown in a viewer without an extension that makes sections by hand
- **THEN** "Add sections" opens the steps at once

#### Scenario: Several PDFs
- **WHEN** an overview of two PDFs without sections is shown with editing installed and the
  reader presses "Add sections"
- **THEN** the dialog says that these PDFs have no sections and offers both ways

#### Scenario: On a phone
- **WHEN** the dialog is opened in a window 390 px wide
- **THEN** both ways are in view, one below the other

### Requirement: Calm
The viewer SHALL NOT open the panel by itself and SHALL NOT show a count or a badge for what
is missing. It SHALL draw at most the two controls of the toolbar as missing, whatever the PDF
lacks; in a narrow viewer only the contents control, and none where "Add sections" or "Paste
the answer" stands, which leads to the same dialog. A host SHALL be able to switch all of it
off with `missing-features="hide"`.

#### Scenario: Opening a PDF without anything
- **WHEN** a PDF without bookmarks, labels, links and tags is opened
- **THEN** no panel is open, no note is shown, and two controls are marked as missing

#### Scenario: Switched off
- **WHEN** the host sets `missing-features="hide"` and the PDF has no sections
- **THEN** the toolbar holds no contents control and no fold control, and "About this PDF" has
  no line about sections

### Requirement: Three steps, the next one standing out
Before its steps the dialog SHALL say in few words that an AI assistant writes the sections
and that the PDF is not changed; how it goes is said by the steps alone.
The dialog SHALL lead in three numbered steps: copy the prompt, paste it into the assistant
the reader uses, paste the answer here. The step to do next SHALL stand out and steps done SHALL
be ticked off. Copying SHALL be confirmed on its button and SHALL move the emphasis on. The
second step SHALL say plainly whether the PDF goes to the assistant, and that what goes to it,
the PDF or the text in the prompt, may leave the device. On coming back to the window with the
dialog open, the box for the answer SHALL have the focus. The same steps SHALL serve one PDF,
several PDFs shown as one, and the PDFs in the list of the web page.

The prompt SHALL be generated for the PDFs asked about. It SHALL name each file, its page count
and its bookmarks, say that a page number is the position of a page in the file and not a
printed number, describe the structure wanted and the form of the answer, give the header
lines to copy, and end with a check. It SHALL tell the assistant to change no PDF and to
install nothing. It SHALL be readable before it is copied. The viewer SHALL NOT contact any
service: the one action SHALL copy the prompt to the clipboard.

#### Scenario: Generated
- **WHEN** the dialog is open for `talk.pdf` with 12 pages and 12 bookmarks on one level
- **THEN** the prompt holds the lines `file: talk.pdf` and `pages: 12`, says "12 bookmarks on
  one level", and says that the last page of `talk.pdf` is 12

#### Scenario: Copied
- **WHEN** the reader presses "Copy prompt"
- **THEN** the clipboard holds exactly the prompt, the page made no request, the button says
  "Copied", the second step stands out, and after closing the dialog the button in the toolbar
  says "Paste the answer"

### Requirement: The reader decides what the prompt carries
At first the prompt SHALL hold no text of the pages: the reader gives the PDF to the
assistant. The reader SHALL be able to choose instead that the prompt carries the titles of
the slides, where the PDF has them or they are read from the slides (a slide without one by
its number alone), or the first words of every slide. Neither SHALL be chosen
in advance: giving the PDF SHALL stand first, be chosen, and be marked as recommended. The
whole prompt SHALL be shown as it will be copied. Where it carries titles or words, a sentence
SHALL say what of the PDF it contains and how much; where the PDF is given, the choice says it
and no sentence is added.

#### Scenario: At first
- **WHEN** the panel opens
- **THEN** the prompt holds the file name and no title or text of a slide, and no sentence
  about what it carries stands under the choices

#### Scenario: Titles added
- **WHEN** the reader chooses "Only the page titles" on a PDF of 12 slides with a bookmark each
- **THEN** the prompt ends with 12 lines of page number and title and says that the assistant
  does not get the PDF, and the sentence says that it contains the titles of 12 slides

#### Scenario: No titles to add
- **WHEN** the PDF has no bookmarks, and titles are read from fewer than half of its slides or
  reading them is switched off
- **THEN** "Only the page titles" is not offered

### Requirement: Sections from a pasted text
The reader SHALL be able to paste the answer and have its sections shown in place of the PDF's
bookmarks. What is pasted SHALL be checked at once, without a further press: the dialog SHALL
say what was found ("4 chapters, 4 sections for 36 pages") and offer "Use these sections", which
closes the dialog with the sections in view and the table of contents open. A few entries on
one level SHALL be taken as headings, each over its pages up to the next; one entry for nearly
every page SHALL be refused, and in a PDF of fewer than 8 pages that the answer names, only one
entry for every page. An answer that seems cut off (it ends inside its code block, or
its last entry lies in the first half of a long PDF) SHALL be said and SHALL NOT stop it. The PDF SHALL NOT be changed. A text with a problem (no entry, a page the
PDF does not have, a page number that goes down, no section at all, a later version) SHALL
change nothing and SHALL be kept; each problem SHALL be named with its line beside the box,
with a button "Copy for the assistant" and, under it, the sentence it copies to send back,
on two lines at most and whole in its tooltip. Of an answer for
several PDFs, what fits SHALL be offered and what does not SHALL be named by PDF. One press
SHALL take back what was shown. The note, or the line of editing, SHALL say what the answer
did: "4 chapters added." where the PDF had no sections, and "4 chapters replaced the sections."
where it had some, its own or added ones ("… added to 2 PDFs.", "… replaced the sections of 2
PDFs." for several). What looks wrong in the result (one chapter that holds nearly
everything, a chapter per slide, a heading without slides, many slides missing from the list)
SHALL be said and SHALL NOT stop it. An answer that names another PDF and is taken all the same
SHALL be said with both names ("The answer names … It is taken for …."), so that an answer
written for another PDF is seen as one.

#### Scenario: Shown at once
- **WHEN** the reader pastes a text with 4 chapters for a PDF with flat bookmarks
- **THEN** the dialog says "4 chapters, 4 sections for 36 pages" and offers "Add these
  sections"; pressed, the dialog closes, the table of contents is open and lists 4 chapters,
  and the grid shows their headings

#### Scenario: Tasks on one level
- **WHEN** the pasted text for a PDF of 36 pages holds three entries, all on one level
- **THEN** they are three headings, each over its pages up to the next

#### Scenario: Cut off
- **WHEN** the last entry of the pasted text for a PDF of 36 pages is page 11
- **THEN** the dialog says that the answer may be cut off, and still offers what there is

#### Scenario: A page that does not exist
- **WHEN** line 9 of the pasted text names page 40 and the PDF has 36 pages
- **THEN** nothing can be shown, the dialog says "Line 9: page 40, but the PDF has 36 pages.",
  and the text is still in the box

#### Scenario: Mend
- **WHEN** the pasted text was made for another number of pages
- **THEN** the dialog says so, shows a sentence for the assistant and copies it on a press

#### Scenario: Replaced
- **WHEN** a PDF shows sections and an answer with two chapters is taken for it; and when its
  sections were removed before, so that it shows none
- **THEN** it says "2 chapters replaced the sections."; and "2 chapters added."

#### Scenario: Undo
- **WHEN** the reader presses "Undo" in the note that says what was added
- **THEN** the PDF is as before, and the dialog still holds the text

#### Scenario: Written for another PDF
- **WHEN** the pasted text names `other.pdf`, fits the one PDF shown, `talk.pdf`, and is taken
- **THEN** the dialog says "The answer names other.pdf. It is taken for talk.pdf." and offers
  the sections

#### Scenario: None of the PDFs asked about
- **WHEN** several PDFs are asked about and the pasted text also names `harbour.pdf`, which is
  none of them
- **THEN** the dialog warns "The answer names harbour.pdf: that is none of the PDFs asked about."

#### Scenario: Sections for a PDF that has its own
- **WHEN** several PDFs are asked about, one of them has sections of its own, and the answer
  holds entries for it
- **THEN** the dialog warns that it has sections of its own and that those of the answer are
  not taken for it

#### Scenario: Asked again after an answer
- **WHEN** an answer was added and the reader asks to change the sections
- **THEN** the steps begin anew: nothing is ticked, the button reads "Copy prompt" and the box
  is empty; after "Undo" of that answer the box holds it again

#### Scenario: A wrapper
- **WHEN** the pasted text has one top entry that holds all others
- **THEN** it is shown, and the dialog says that one chapter holds nearly every slide

### Requirement: Back to the PDF as it is, and nothing kept
With sections from a text shown, one action SHALL bring the PDF's own bookmarks back. The
pasted text SHALL stay in the box until the PDF is closed. Nothing SHALL be kept after the PDF
is closed or the page is reloaded.

#### Scenario: Removed
- **WHEN** the reader presses "Remove" in the dialog behind the button "Sections"
- **THEN** the grid is flat again, the two controls are marked as missing, and the box still
  holds the text

#### Scenario: Reload
- **WHEN** the page is reloaded and the same PDF is opened
- **THEN** it has no sections and the box is empty

### Requirement: Saving the sections as a file
With sections from a text shown, the reader SHALL be able to save them as a sections file
named after the PDF, `<name>.sections.txt`, with the PDF's file name and page count in it.
Where the page around the viewer keeps the sections and says how in one sentence (the attribute
`host-saves`), the dialog SHALL say that sentence in the place of its own words about saving and
SHALL offer no "Save as file", and the note after sections were added SHALL end with it. The
web page does so: its one "Save" in the list writes them. "Remove sections" SHALL stand in the
dialog only where nothing else offers it: not where editing is installed, which removes them
below the table of contents.

#### Scenario: Saved in the viewer
- **WHEN** the reader presses "Save as file" for the sections of `talk.pdf` in a viewer whose
  page says nothing about saving
- **THEN** `talk.sections.txt` is written, and the dialog says to add it next time together
  with the PDF

#### Scenario: The page keeps them
- **WHEN** sections are added in a viewer with `host-saves="This page keeps them with the PDF."`
- **THEN** the note ends with that sentence, the dialog says "They are not in the PDF. This
  page keeps them with the PDF.", and it holds "Remove sections" and no "Save as file"

#### Scenario: Saved and added again
- **WHEN** the reader adds sections to a PDF on the web page, presses "Save" in the list,
  reloads, and adds the PDF and the saved file together
- **THEN** the PDF is shown with the same sections, and nothing was pasted

### Requirement: Sections that no longer fit are not shown in silence
The viewer SHALL NOT use sections made for a PDF with another number of pages, and SHALL say
so with both numbers. With sections shown and the text of the slides read, it SHALL check
whether the titles of the slides stand on their pages; a slide without a title SHALL be left
out of that. Of a title with added words (see capability document-model) only the printed
part SHALL be looked for, and a heading SHALL NOT be looked for at all: a name that words the
slides anew is no wrong page. Where clearly fewer do than with all
page numbers shifted by one to three pages, it SHALL say that the numbers look like printed
slide numbers and offer to shift them. Where several titles do not stand on their pages, it
SHALL say how many and where the first is. A PDF without text SHALL NOT be reported. A note
that says so SHALL go when the sections it speaks of go.

#### Scenario: The sections go
- **WHEN** the note says that several titles are not on their pages, and the reader removes the sections
- **THEN** the note is gone at once

#### Scenario: A page was removed
- **WHEN** sections made for 36 pages are given for a PDF of that name with 35 pages
- **THEN** the PDF is shown without sections and the viewer says "These sections were made for
  36 pages; this PDF has 35."

#### Scenario: Printed numbers
- **WHEN** every page number of the pasted text is one too low
- **THEN** the sections are shown, the viewer says that the titles stand 1 page further on, and
  after "Shift by 1" the first title entry points at the page that holds its title

#### Scenario: Printed numbers under added words
- **WHEN** every slide title has words added after ` | ` that are not on the slides, and every
  page number is one too low
- **THEN** the viewer still offers "Shift by 1", and after it reports no title as off its page

#### Scenario: A page was moved
- **WHEN** one page of the PDF was moved ten pages back after the sections were made
- **THEN** the sections are shown and the viewer says how many slide titles are not on their
  pages

#### Scenario: Fitting sections
- **WHEN** the sections fit the PDF
- **THEN** no such note is shown

### Requirement: A sections file on the web page
The web page SHALL take a sections file chosen or dropped together with PDFs, or later, in
every view. It SHALL NOT show it as a PDF or as a refused file. It SHALL give each PDF the
block that names it, also a PDF that is added after the file, and SHALL say for how many PDFs
it added sections and which named PDFs are not there. The picker SHALL be a full equivalent of
dropping.

#### Scenario: Together
- **WHEN** the visitor chooses two PDFs without sections and a sections file that names both
- **THEN** each PDF, when opened, shows its sections, and the page says "Sections for 2 PDFs
  added."

#### Scenario: The PDF comes later
- **WHEN** the sections file is added first and the PDF it names afterwards
- **THEN** the PDF shows its sections

#### Scenario: Another chapter
- **WHEN** the file names `part1.pdf` and `part2.pdf`, and the visitor opens `notes.pdf`
- **THEN** `notes.pdf` is shown without sections

### Requirement: The same steps for the PDFs of the list
Above the PDFs of the list the web page SHALL say in one line why it offers sections, then
show one button in plain words that opens the dialog with the same steps, offered while a PDF of
the list has no sections or a copied prompt waits for its answer. The line SHALL be true of the
list as it is: "This PDF has no table of contents yet." for a list of one; "These PDFs
have no table of contents yet." where all lack sections; the one PDF by name, or "2 of
these 5 PDFs …", where some do; "Not every PDF has a table of contents yet." where others had
theirs added; and "You have copied the prompt for the assistant." while the answer is awaited.
A PDF whose bookmarks are one per page, all on one level, has no table of contents here. Where the
list has a group the line SHALL say "of its own" or "of their own" in the place of "yet",
because a group of such PDFs shows a table of contents that lists them. Where only some PDFs lack sections, the dialog SHALL name them in its
first line: the one PDF by its file name, or how many of how many. Before the steps it SHALL say
in one sentence that an AI assistant writes them, for several PDFs also that it says what each
PDF is called and, where they are not one group already, which belong together, and that the PDFs are not changed. The header of the
list SHALL hold no button for a prompt. The prompt SHALL
hold the file name and page count of each PDF and no text of the pages, and SHALL ask for one
answer with a block per PDF. For several PDFs it SHALL also ask for the title of each PDF and
of the whole and for what each PDF is, in the assistant's own words. The title of a PDF SHALL
be asked for as the name of its own part, which tells it from the others and reads like their
titles: from its first page, or, where that page names only the whole, from the next page or
divider that names this part. The prompt SHALL say that no PDF has the title of the whole or
of its group if it shows a name of its own, SHALL leave a PDF without one free to have no
title, and SHALL ask for this again in its closing check. In every variant it SHALL say that a
title page of a whole course or book is an entry before the first chapter and no heading. An
answer that gives a PDF the title of the whole or of its group, while one of its first three
entries names it as the other PDFs are named (the same word before a number), SHALL be said
in the dialog with that page and name, and SHALL NOT be said of a PDF that has only the name
of the whole. It SHALL say that the PDFs
belong together only where the list shows all of them as one group, and SHALL otherwise ask
which belong together. A PDF that has its sections SHALL be asked about for these header lines
only: no answer for it is no problem, and entries for it SHALL NOT be taken. An answer of
header lines alone SHALL be valid, and so SHALL a block without entries for a PDF of fewer than
8 pages. What an answer says of a PDF the dialog did not ask about, such as one whose sections
were added before, SHALL NOT be taken: its sections stay as they were. What the answer calls a PDF SHALL stand on its card, with its file name and its kind;
a name the visitor typed for a group SHALL stay. Before the answer is used, the dialog of the
list SHALL say under its steps what using it changes beside the sections it counts: the names of
how many PDFs, and that it makes a group, also where the answer has no line that says so; it
SHALL say so only where it does, and saying it SHALL change nothing. Once a prompt was copied and no answer has come, the button SHALL
say "Paste the answer", and the dialog SHALL be as it was left. What an answer brought SHALL be
said in one short line at the lower edge of the list: what was added, with the groups that
were made, "Undo", which takes it
back as a whole, and a cross that closes the line. It SHALL NOT go by itself; after "Undo" it
SHALL offer "Redo". The line SHALL have the focus when it appears, so that it is read and the
next Tab is on "Undo", and Escape SHALL close it. It SHALL hold no second way to save and
nothing to confirm. While the list knows names, groups or sections that the PDFs do not hold,
"Save" (see capability web-page) SHALL write one sections file with all of it, which, added
again with the PDFs, SHALL bring it back. An answer pasted in the viewer SHALL be kept for the
PDF shown, for when it is opened again, and for the other PDFs it holds sections for.

#### Scenario: Three PDFs
- **WHEN** the list holds two PDFs without sections and one with, and the visitor copies the
  prompt
- **THEN** the clipboard holds three blocks of header lines with the right numbers, and says of
  the third PDF that only its header lines are asked

#### Scenario: One PDF lacks sections
- **WHEN** sections were added for two PDFs, those of `plain.pdf` are removed again, and the
  visitor opens the offer
- **THEN** the dialog "Add sections with an assistant" begins "plain.pdf has no sections yet: it gets chapters, a
  table of contents, and sections you can collapse."

#### Scenario: A PDF that was not asked about
- **WHEN** the answer to that prompt also holds a block for the other PDF, whose sections were
  added before
- **THEN** `plain.pdf` shows the sections of the answer, and the other PDF shows those it had

#### Scenario: Titles, groups and kinds
- **WHEN** the answer gives two of three PDFs the same group, the third "group: -", and each a
  title and a kind
- **THEN** the list shows the two as one group of that name and the third alone under its title,
  each card with its kind

#### Scenario: A title page of the course
- **WHEN** an assistant gets the prompt and three PDFs, the first of which opens with the title
  page of the course and reads "Part 0: Getting Ready" on its second page, beside "Part 1: …"
  and "Part 2: …"
- **THEN** its answer calls the first PDF "Part 0: Getting Ready", and the title page is an
  entry on level 1 with nothing below it

#### Scenario: Only the name of the course
- **WHEN** one of the PDFs shows no name but that of the course
- **THEN** its answer calls it so or gives it no title, and the dialog says nothing about it

#### Scenario: Called like the whole
- **WHEN** an answer calls the whole and `a.pdf` "Sailing for Beginners", the other PDFs "Part
  1: Knots" and "Part 2: Rigging", and the second entry of `a.pdf` is "Part 0: The Boat"
- **THEN** the dialog says that the title of `a.pdf` is that of the whole and that page 2 names
  it "Part 0: The Boat"

#### Scenario: Saved and brought back
- **WHEN** the visitor saves the file, reloads, and adds the PDFs with that file
- **THEN** the list shows the same groups, titles, kinds and sections

#### Scenario: Undone and brought again
- **WHEN** an answer for two PDFs was taken
- **THEN** the line says "Added sections for 2 PDFs, 1 group." with "Undo" and a cross; "Undo"
  takes the sections and the group away and the line says "Undone." with "Redo", which brings
  them again

#### Scenario: What else changes
- **WHEN** the visitor pastes an answer that gives one PDF sections, three PDFs titles and two
  of them a group
- **THEN** beside the chapters it counts the dialog says "Using this answer also changes the
  names of 3 PDFs and makes a group.", and the list is unchanged until the button is pressed

#### Scenario: Nothing else changes
- **WHEN** the visitor pastes an answer with sections for one of the PDFs and nothing else
- **THEN** the dialog says nothing about names or groups

#### Scenario: The line stays
- **WHEN** ten minutes pass, or a PDF is opened and the reader comes back to the list
- **THEN** the line and its "Undo" are still there

#### Scenario: Cut off
- **WHEN** the answer holds a block for one of two PDFs
- **THEN** the dialog offers the sections of that one and says that the other has none in it

### Requirement: Sections that were added can be changed wherever they show
Where sections that are not in the PDF are shown, the reader SHALL find the way to change or
remove them in that place. In the viewer "Change sections" SHALL stand at the foot of the table
of contents, for one PDF and for several PDFs shown as one, and SHALL open the dialog with the
steps (where editing is installed, the line of editing leads there instead, see below); the
page around the viewer MAY offer the same in a menu. Opened to change the sections of one PDF,
the dialog SHALL begin with one line, "A new answer replaces the sections shown.", then hold
the steps as where there are none yet, and then say quietly where the sections shown come from
and how they are kept; it SHALL NOT show the result first. Opened otherwise with sections
shown, it SHALL show the result, and under it a button "Other sections with AI" that leads to
the same steps. For several PDFs the dialog
SHALL ask for the sections of all of them again, SHALL begin with "A new answer replaces the
added sections of the PDFs it names.", and SHALL offer after the steps, quietly, to remove the
added sections of all, with the sentence that says of how many PDFs they were added.
A PDF the new answer does not name SHALL keep its sections and SHALL be no problem. The reader
SHALL stay where they are: the PDFs stay shown, and one press SHALL take the change or the
removal back. On the web page the list SHALL offer the same: once no PDF lacks sections, a
quiet "Change sections" in the place of the offer; while some PDF lacks sections and others had
theirs added, a quiet button beside the offer, for those others, and each of the two SHALL say
which PDFs it is for: one PDF by the name its card shows ("Add sections for “Tides”", "Change
sections of “Tides”"), several by their number ("Add sections for the 2 PDFs without them",
"Change sections of the 2 PDFs that have them"); and "Change sections"
in the menu of a PDF for that PDF alone. None of them SHALL be drawn like the button that opens PDFs. A new answer there
SHALL replace the sections of the PDFs it names and SHALL leave what the PDFs are called and
how they are grouped. What is changed or removed in the viewer SHALL be so in the list, and the
other way round; a line of the list that offers to take an earlier answer back SHALL go then.
The button that takes an answer SHALL say "Use these sections", also where it replaces sections,
and "Use these titles" where the answer holds titles alone.
The dialog SHALL be titled by what it is for, in the words of the button that leads to it and
the same in the list and in the viewer: "Add sections with an assistant", and "Change sections
with an assistant" where sections can be changed. The offer of the list SHALL read "Add sections
with AI", and "Add groups and sections with AI" exactly where its prompt asks which PDFs belong
together: several PDFs that the list does not show as one group. The dialog SHALL say in the same
case, and only then, that the assistant says which belong together.
Where the list holds two PDFs or more, every one has a table of contents, its own or an added
one, and none is in a group, the place of the offer SHALL hold a quiet button "Add groups with
AI", with no line before it. Its dialog SHALL be titled "Add groups with an assistant" and SHALL
say what the assistant gets: the file names, the page counts and the first words of each PDF,
not the PDFs; its second step SHALL say not to attach them. Its prompt SHALL name every PDF of
the list that can be opened, also those whose sections an answer added, and SHALL ask what each
is called and which belong together, and nothing of sections. No answer to it SHALL change the
sections of a PDF: entries it holds are not taken. What the answer gives SHALL be said in groups
and titles ("2 groups, titles for 9 PDFs", "Use these groups"). The button SHALL go when a
group exists, and when an answer said that each PDF stands alone, until PDFs are added; taking
that answer back SHALL bring it back. One function SHALL decide for the button, the dialog and
the prompt what is asked: groups and sections where a PDF lacks a table of contents and not all
asked about are in one group; sections alone where one lacks it and all are in one group, or
one PDF is asked about; groups alone as said above; else nothing.
A PDF with good bookmarks of its own SHALL have no such entry.

#### Scenario: A joined overview
- **WHEN** sections were added for the two PDFs of an overview and the reader presses "Change
  sections" at the foot of the table of contents (with editing installed: "Edit", then "Ask an
  assistant")
- **THEN** the dialog begins with "A new answer replaces the added sections of the PDFs it
  names.", the steps follow and "Remove the added sections of both PDFs" stands at the end, the
  prompt names both PDFs, and an answer for one of them replaces its sections and leaves the other's

#### Scenario: Other sections from the result
- **WHEN** sections were pasted in a viewer without editing and the reader opens the dialog
  with the button "Sections"
- **THEN** it shows the result and "Other sections with AI"; pressed, the dialog shows "A new
  answer replaces the sections shown." above the steps, and keeps "Save as file" and "Remove
  sections" below them

#### Scenario: Removed for all
- **WHEN** the reader presses "Remove the added sections of both PDFs" there
- **THEN** both PDFs show their own bookmarks again, a note says "Sections removed from 2 PDFs."
  with "Undo", and the list offers to get sections again

#### Scenario: From the menu of a card
- **WHEN** the reader chooses "Change sections" in the menu of a PDF of the list and gives a new answer
- **THEN** the PDF shows the new sections, the line says "Sections of 1 PDF replaced." with
  "Undo", and the other PDFs are as before

#### Scenario: Beside the offer
- **WHEN** one PDF of the list lacks sections and another had its sections added
- **THEN** "Add sections for “plain.pdf”" and a quiet "Change sections of “untitled-deck.pdf”"
  stand side by side, and the second opens the dialog "Change sections with an assistant" for the
  PDF that has them

#### Scenario: Why
- **WHEN** the list holds one PDF with a bookmark for every page, all on one level
- **THEN** "This PDF has no table of contents yet." stands before the button

#### Scenario: Groups too
- **WHEN** the list holds three PDFs without sections that form no group, and an answer gives two
  of them the same "group:" and the third "group: -"
- **THEN** the offer read "Add groups and sections with AI" before, the two are a group and the
  third stands alone

#### Scenario: Groups alone
- **WHEN** the list holds four PDFs that each have a table of contents and no group, the reader
  presses "Add groups with AI", and pastes an answer that gives two of them one "group:", the
  others "group: -", and entries for one of them
- **THEN** the two are a group, the line says "Added titles for 2 PDFs, 1 group.", the sections
  of every PDF are as before, and nothing is offered any more

#### Scenario: Each stands alone
- **WHEN** the answer gives every PDF "group: -"
- **THEN** the dialog says "No group: each PDF stands alone", used it makes no group and the
  button is gone, and it is back once a PDF is added

#### Scenario: One name for the assistant
- **WHEN** the list offers sections, and the dialog is opened from the list and from the viewer
- **THEN** the offer reads "Add sections with AI" or "Add groups and sections with AI", both dialogs are titled "Add
  sections with an assistant", and nothing is called "Ask an assistant" or "Get sections"

#### Scenario: Several on either side
- **WHEN** two PDFs of the list lack sections and two had theirs added
- **THEN** the buttons read "Add sections for the 2 PDFs without them" and "Change sections of
  the 2 PDFs that have them"

#### Scenario: Bookmarks of its own
- **WHEN** a PDF has headings from its own bookmarks and nothing looks wrong in them
- **THEN** neither the table of contents nor the menu of its card offers to change sections

### Requirement: A sections file beside the PDF
The standalone page SHALL look, for the PDF it shows, for `<name>.sections.txt` and then
`sections.txt` in the PDF's folder, and SHALL show the PDF with the block that names it: its
sections, and the tags it gives the pages. A block with tags and no entry SHALL give the tags
and SHALL say nothing about sections. A missing file SHALL say nothing. `sectile pack` SHALL
copy such files into the packed folder.

#### Scenario: Packed with sections
- **WHEN** a folder is packed with `deck.pdf` and `deck.sections.txt` and the page is opened
- **THEN** the deck is shown with the sections of the file, and "Sections for this PDF" offers
  "Remove"

#### Scenario: No file
- **WHEN** no sections file lies beside the PDF
- **THEN** the PDF is shown as before and no note is shown

#### Scenario: Tags and no sections
- **WHEN** the file beside `plain.pdf` holds its header lines and `tag example: 2, 4`
- **THEN** the PDF shows the tag on these pages, offers "Add sections" as before, and no note
  about sections is shown

### Requirement: Sections that look wrong in a PDF
For a PDF whose own bookmarks give headings that look wrong (one chapter that holds nearly
everything, a chapter per slide), the toolbar SHALL hold the quiet button "Sections", whose
dialog SHALL say what looks wrong and offer the steps.

#### Scenario: A wrapper in the file
- **WHEN** a PDF has one top bookmark with every other bookmark below it
- **THEN** the toolbar has the button "Sections", and the dialog names the reason

### Requirement: The prompt asks for names that say what the slides are about
The prompt SHALL ask for names of chapters and sections that say what the slides below them
are about: 2 to 6 words in the language of the slides, the name the slides give the topic and
else words that stand on the slides below. It SHALL say that the title of the first slide is
the name only where it covers all of them, and that a name is no whole sentence, not the name
of the PDF or of the heading above, and not the same as a heading beside it.

Where the PDF itself numbers a chapter or section (on its divider, in the agenda, in a header
line), the prompt SHALL ask for a heading that begins with that number as printed, with the
word before it ("Chapter 2.1 Soil"), also where only some headings or only one level are
numbered. It SHALL say that the number does not count among the words of the name and that a
topic printed without a number gets none. This SHALL hold in every variant of the prompt: for
one PDF and for several, with the PDFs or with lines of their pages, and for a text document.
The format SHALL say that such a number follows the page number, the example SHALL show a
heading with a number beside headings without, and the check at the end SHALL ask for the
numbers again. A line "12 3.1 Rigging" SHALL be read as page 12 with the title "3.1 Rigging",
and a heading SHALL be shown and saved with its number as it was written.

For slides in a row that have one title and show different things, a prompt for an assistant
that sees the slides or their first words SHALL ask to keep the title and to add, after
` | `, two to five words from that slide which say what it shows; nothing SHALL be added to a
slide with a title of its own or to steps of one slide. It SHALL say that nothing may be
written that a slide does not show, and that in doubt the title stays alone. A prompt that
carries the titles only SHALL NOT ask for added words and SHALL say that such titles stay.

#### Scenario: The PDF is given
- **WHEN** the prompt is made for an assistant that gets the PDF
- **THEN** it asks for names of 2 to 6 words, and for words after ` | ` taken from the slide
  itself: its text, a caption, the labels of a figure

#### Scenario: Only titles are given
- **WHEN** the prompt carries the slide titles
- **THEN** it does not mention ` | ` and says that slides in a row may keep the same title

#### Scenario: Numbers on one level only
- **WHEN** an assistant gets the prompt and slides whose chapter dividers read "Chapter 3.1
  Knots", "Chapter 3.2 Rigging" and whose sections have no numbers
- **THEN** the chapters of its answer are "Chapter 3.1 Knots" and "Chapter 3.2 Rigging", the
  sections have no numbers, and sectile shows the headings so

#### Scenario: No numbers in the PDF
- **WHEN** an assistant gets the prompt and slides that print no number with any topic
- **THEN** no heading of its answer begins with a number

### Requirement: The prompt serves slides and text documents
The prompt SHALL name what is given as PDFs and pages, not as a lecture or a deck, and SHALL
let the assistant see for each PDF whether it is slides or a text document. For a text
document it SHALL ask for the headings only, at most three levels, each with the page where it
begins: from the printed table of contents where there is one, in its words and with its
numbers, with the position of each page in the place of the printed number; for an exam its
tasks as chapters and their parts as sections.

#### Scenario: A thesis
- **WHEN** an assistant gets the prompt and a thesis of 80 pages whose contents print page
  numbers that are 4 less than the positions
- **THEN** its answer lists the chapters and sections of the contents, each with the position
  of its page, and sectile takes it without a note about pages

#### Scenario: An exam
- **WHEN** an assistant gets the prompt and an exam of four tasks on six pages
- **THEN** its answer lists the tasks with their parts below them, and sectile shows four chapters

### Requirement: What the assistant can do with what it gets
Where the reader chooses what the assistant gets, the viewer SHALL say for each choice what
that allows for the names and what leaves the device: with the PDF the assistant sees every
slide and gets the whole PDF, and this SHALL be marked as recommended; with the first words it
gets these alone and can often tell slides with one title apart; with the titles it gets these
alone and cannot.

#### Scenario: Titles chosen
- **WHEN** the reader chooses "Only the slide titles"
- **THEN** the panel says that slides with the same title stay the same

### Requirement: Many repeated names are noticed
With sections shown from a pasted text, the viewer SHALL count the headings that are named
exactly like the first slide below them and the slides that have the title of the slide before
or after them. Where at least three headings and a third of all are such, or at least three
slides and a fifth of all with a title, it SHALL say so with the numbers and offer to copy one
sentence for the assistant that asks for better names and for nothing else to change. A
heading over slides that carry added words SHALL NOT count.

#### Scenario: A copied answer
- **WHEN** 3 of 5 headings are named like their first slide and 10 of 13 slides like a neighbour
- **THEN** the panel says "3 of 5 headings are named exactly like the first slide below, and
  10 of 13 slides have the same title as the slide beside. The assistant can name them better."

#### Scenario: Names that differ
- **WHEN** the slides of a run read "Kneading | by hand" and "Kneading | with a machine" under
  the heading "Kneading"
- **THEN** nothing is said

### Requirement: With editing installed, the line of editing leads to the dialog
Where a page installed editing of sections, the foot of the table of contents SHALL hold
neither "Edit" nor "Change sections"; in reading it SHALL hold nothing. While editing, one button
in the line under the toolbar, named "With AI" whatever else is shown or open, SHALL lead to what
an assistant of the reader's choice writes; its tooltip SHALL say that such an assistant writes it
from a prompt. It SHALL open a menu, built and behaving like the menu of levels beside "Section
here" (arrow keys, Home and End, Escape, a press beside it, under the whole line on a phone), with
"Sections" and "Tags", each with one short line of what the assistant gives. Where the dialog for
sections offers nothing for this PDF, "Sections" SHALL be greyed and say why in the place of that
line ("This PDF has sections of its own.", "These PDFs have sections of their own.", or that the
PDF is still being read). Where the viewer offers no sections at all
(`missing-features="hide"`), the button SHALL read "Tags with AI" and open the dialog for tags at
once. "Sections" SHALL open the dialog with the steps, at the steps for a new answer where
sections were added; the dialog SHALL then hold neither the result nor "Remove sections". "Tags"
SHALL open the dialog for tags (see `reader-tags`). Where the extension asks an assistant for
tags too, the switch "Sections | Tags" in the dialog for sections and in the one for tags leads
to the other. The foot SHALL then hold only the way to remove
sections that are not in the PDF, and only where there are such: for one PDF "Remove sections",
which brings the PDF's own bookmarks back and can be taken back with "Undo"; for several PDFs
"Remove sections…", which opens the dialog, where it says of which PDFs. A viewer without
editing SHALL keep "Change sections" at the foot.

#### Scenario: Added sections, editing installed
- **WHEN** sections were added to a PDF and the table of contents is open
- **THEN** the foot holds nothing; after "Edit" in the toolbar it holds "Remove sections"
  alone, and "Sections" under "With AI" in the line opens the dialog at the steps for a new answer,
  without a result and without "Remove sections"

#### Scenario: Several PDFs
- **WHEN** sections were added to the PDFs of an overview and the reader presses "Edit"
- **THEN** the foot holds "Remove sections…", which opens the dialog with "Remove the added
  sections"

#### Scenario: The menu
- **WHEN** the reader presses "With AI" while editing a PDF without sections
- **THEN** a menu holds "Sections" and "Tags" with their lines, the first has the focus, and
  Escape closes it with the focus on "With AI"

#### Scenario: Sections of its own
- **WHEN** the menu is opened for a PDF with good bookmarks
- **THEN** "Sections" is greyed and reads "This PDF has sections of its own.", and "Tags" opens
  the dialog titled "Add tags with an assistant"

#### Scenario: No sections offered
- **WHEN** the viewer has `missing-features="hide"` and the reader edits
- **THEN** the button reads "Tags with AI" and opens the dialog for tags without a menu

#### Scenario: Without editing
- **WHEN** the same PDF is shown in a viewer without editing
- **THEN** the foot holds "Change sections"

### Requirement: A new answer says that it replaces changes by hand
Where a page installed editing of sections and the dialog says that a new answer replaces
sections, it SHALL say in the same line that what the reader changed in them by hand is lost,
before an answer can be given; the list of the web page SHALL say it of the PDFs it changes in
the same words.

#### Scenario: Told before
- **WHEN** the reader renamed a heading and opens the dialog to ask an assistant again
- **THEN** the dialog says "A new answer replaces the sections shown: what you changed in them
  by hand is lost.", and after an answer "Undo" in the line of the editing brings the
  renamed heading back

### Requirement: What is said where tags are missing
Where a PDF has no tags, the panel that says what is missing SHALL say that tags come from the
PDF or from a sections file, and, where editing is installed, that the reader can add them, with
the way there.

#### Scenario: With editing
- **WHEN** a PDF without tags is shown on a page that installs editing
- **THEN** the panel says, beside its entry "Tags", that "Edit" in the toolbar adds them

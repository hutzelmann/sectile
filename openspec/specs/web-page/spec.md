# web-page Specification

## Purpose

A static web page that opens the visitor's own PDFs in the viewer: a list to arrange them, and
nothing uploaded.

## Requirements

### Requirement: A page that opens the visitor's PDFs
The web page SHALL be a static page without any PDF of its own. It SHALL show PDFs the visitor
gives it from their device in the viewer. It SHALL need no server-side code.

#### Scenario: One PDF
- **WHEN** the visitor chooses one readable PDF on the empty page
- **THEN** the list shows its card and says that it is ready, nothing opens by itself, and
  "Open" has the focus, so that Enter shows its slides in the viewer

#### Scenario: Several PDFs
- **WHEN** the visitor chooses three readable PDFs on the empty page
- **THEN** a list shows a card for each with its first page and its page count, its size in the
  tooltip and in the name of the card, and opening a card shows that PDF in the viewer

### Requirement: Adding opens nothing by itself
Adding files SHALL never open the viewer by itself: not for one PDF, not for files that are one
lecture, not for files added later. The visitor SHALL stay on the list, which SHALL say that
files are being read and when all are ready, in view and as a message for a screen reader, and
never with the word "upload". Where the list holds one PDF, one button "Open" SHALL stand for
it; a lecture has its own. After files were added to the empty page and all are read, the focus
SHALL be on the first of these buttons, unless the visitor has moved it meanwhile. Where a
sections file comes with the PDFs and the list is drawn anew for it, the focus SHALL stay on
what opens the PDFs.

#### Scenario: Ready
- **WHEN** four PDFs are added to the empty page
- **THEN** the list says "Reading 4 PDFs…" and then "All 4 PDFs are ready."

#### Scenario: One cannot be opened
- **WHEN** two PDFs are added and one of them needs a password
- **THEN** the list says that 1 of 2 PDFs is ready and that 1 cannot be opened

#### Scenario: Added later
- **WHEN** a PDF is added to a list that holds others
- **THEN** the list stays, with the focus on the card of the PDF added

#### Scenario: With a sections file
- **WHEN** PDFs are added to the empty page together with the sections file that groups them
- **THEN** once all are read, the focus is on the button that opens the group, and Enter opens it

### Requirement: One bar for the whole list
The list SHALL have one bar on the line of its heading "Your PDFs": the heading at its start,
and at its end "Remove all", "Add PDFs" and one "Save", always in this place. On a narrow screen
the buttons SHALL take the line below the heading. Nothing of it SHALL stand below the PDFs, and
the header of the page SHALL hold no button. One button of the list SHALL be filled at a time,
and it SHALL open PDFs: where several groups can each be opened, their buttons SHALL be drawn
alike and none filled. No paragraph SHALL explain grouping, moving or reloading: the "…" menu
of a card and its tooltip SHALL say that a card can be moved, its grip that it can be dragged,
and the buttons at the PDFs ("Group these 4 PDFs", "New group") what makes a group.

#### Scenario: The bar
- **WHEN** the list shows PDFs
- **THEN** "Your PDFs", "Remove all", "Add PDFs" and "Save" stand on one line, and nothing
  follows the PDFs

#### Scenario: One answer taken
- **WHEN** an assistant's answer was taken
- **THEN** one button of the page saves, and it stands where it stood before

#### Scenario: Two groups
- **WHEN** the list holds two groups that can each be opened as one overview
- **THEN** both buttons look alike and no button of the list is filled

### Requirement: Quiet cards
A card SHALL show the first page, what the PDF is called, its file name where a title stands in
its place, and one line of facts that does not wrap: what it is, where an answer said so, its
page count (a page that builds up in steps counted once, as the overview counts), and the date of the file where names alone do not tell two PDFs apart. That sections
were added SHALL be shown only where the PDFs of the list differ in it, as a small mark with
its words in a tooltip, and with the words beside it where a card is a row; the name of the card
for a screen reader SHALL say it always. The words SHALL be "Sections changed" where the PDF
has sections of its own, and "Sections added" where it has none.

#### Scenario: Every PDF got sections
- **WHEN** an answer brought sections for every PDF of the list
- **THEN** no card shows a mark, and the name of each card says "sections added"

#### Scenario: Some with, some without
- **WHEN** an answer brought sections for two of five PDFs
- **THEN** those two cards show the mark, and the offer to get sections stays for the others

#### Scenario: Its own sections changed
- **WHEN** the reader removes a heading of a PDF that has bookmarks of its own, and starts a
  section by hand in a PDF without any
- **THEN** the name of the first card says "sections changed", and that of the second
  "sections added"

### Requirement: Save shows what is not saved, and the browser asks before leaving
"Save" SHALL write everything the list knows beyond the PDFs as one sections file, and its
tooltip and the message after saving SHALL say what the file is and that it is added next time
together with the PDFs; that message SHALL stay until the reader closes it. It SHALL show three states, none by colour alone: nothing to save (PDFs
merely added: a quiet button with muted words that is not faded, said to be not available,
reachable with the keyboard, and saying why when
pressed), not saved (a dot before the word, the word stronger, and "not saved yet" in its
accessible name), and saved. The work that counts is what only the file keeps: sections added,
names, groups and order the reader changed.
While such work is not saved, and only then, the
page SHALL make the browser ask before it is left or reloaded: never for PDFs merely added,
never after saving, and not once the work was taken back or all PDFs were removed. Where the
list is kept on this device, the dot SHALL stay while the work is in no file, and the tooltip
SHALL say that it is kept on this device and in no file yet, and the line at the switch SHALL
say both in one sentence (see "Keep on this device"); the browser SHALL
NOT ask while everything is kept, and SHALL ask again while a change could not be kept. While a PDF
or an overview is shown, the button "All PDFs" in the toolbar, which leads to "Save", SHALL
carry the same dot while work is not saved, with "All PDFs: not saved yet" as its accessible
name and a tooltip that says "Save" is there; else it SHALL be named "All PDFs" and carry none.

#### Scenario: PDFs merely added
- **WHEN** three PDFs are added and nothing else is done
- **THEN** "Save" is a quiet button with muted words, says "Nothing to save yet" when pressed,
  writes no file, and the browser does not ask on a reload

#### Scenario: Not saved
- **WHEN** an assistant's answer was taken, or a PDF was moved, or a group renamed
- **THEN** "Save" shows a dot and is named "Save: not saved yet", and the browser asks before a
  reload

#### Scenario: Saved
- **WHEN** the reader then presses "Save"
- **THEN** a file is written, the message names it and says to add it next time together with
  the PDFs, the dot is gone, and the browser does not ask on a reload

#### Scenario: Taken back
- **WHEN** the reader takes the answer back with "Undo" instead
- **THEN** there is nothing to save again, and the browser does not ask

#### Scenario: The dot on the way to the list
- **WHEN** a PDF is shown and the reader puts a tag on a page
- **THEN** "All PDFs" shows a dot and is named "All PDFs: not saved yet"; after "Save" in the
  list and with the PDF shown again, it shows none and is named "All PDFs"

#### Scenario: Kept, not saved
- **WHEN** the list is kept on this device and the reader renames a group
- **THEN** "Save" shows its dot, the browser does not ask before a reload, and the list opened
  at the next visit shows the dot again

### Requirement: A shared link
The page SHALL carry Open Graph and Twitter card tags: a title, the sentence of its description,
its address and a picture of 1280 × 640 px with a text for it, the addresses whole and taken from
the `homepage` of the package. The page itself SHALL NOT load the picture.

#### Scenario: Shared link
- **WHEN** the built page is read
- **THEN** it has these tags, the picture lies beside it in the stated size, and opening the page
  does not ask for it

### Requirement: The empty page says what to do
The empty page SHALL be one composition around one area to put PDFs in: a heading, one line on
what the page does, and the area with a button that opens the file picker. A click anywhere in
the area SHALL open the picker too. In one sentence at the area it SHALL say that several PDFs
can be added at once and that those of one lecture can be grouped into one overview, and after it that a
file saved with "Save" is added together with its PDFs; a drawing MAY show the
same and SHALL be hidden from a screen reader. That files stay on the device SHALL be said
once on the page. It SHALL use plain words for lecturers and students and give no list of tips.
A hint to drag files SHALL show only where a pointer that can drag is present.

#### Scenario: First visit
- **WHEN** the page is opened
- **THEN** a heading, the area with a button "Choose PDFs" and the sentence that nothing is
  uploaded, once, are shown, and the button has the focus order's first place in the main part

#### Scenario: How saved work comes back
- **WHEN** the page is opened
- **THEN** the area says "A file you saved with “Save” is added together with its PDFs."

#### Scenario: Phone
- **WHEN** the page is opened in a phone-sized browser with touch and no hover
- **THEN** the button is shown, the hint to drag is not, and a PDF chosen with the picker
  stands in the list, where "Open" shows its slides; at a width of 320 px nothing reaches beyond the screen

### Requirement: A footer that says what the page is
The empty page and the list SHALL end in two calm lines: "Like the Roman opus sectile: one
picture made of many pieces.", with "opus sectile" marked as Latin, and "Free and open source."
followed by the links "See the code", "Report a problem" and "What's new in" with the version.
The viewer SHALL have no footer. The commit the page is built from SHALL NOT be visible: the
tooltip of "What's new" SHALL hold it, and "Report a problem" SHALL open a new issue whose text
names version and commit and nothing of the reader. "What's new" SHALL lead to the changelog in
the repository. Every address SHALL come from the repository that `package.json` names; without
one the second line SHALL name the version and have no link. Each link SHALL open a new tab, so
that the list is not lost, say so to a screen reader, be underlined and be at least 24 px high.

#### Scenario: Footer
- **WHEN** the page is opened and a PDF added
- **THEN** both show the two lines with three links that open new tabs, and the commit stands in
  no visible text

### Requirement: The picker is a full equivalent of dropping
Everything the page does with dropped files SHALL be possible with the file picker alone, in
every view: the first PDFs, more PDFs later, several at once.

#### Scenario: Adding in the list with the picker
- **WHEN** the list shows two PDFs and the visitor chooses a third with "Add PDFs"
- **THEN** the list shows three cards

#### Scenario: Adding while a PDF is open
- **WHEN** a PDF is open in the viewer and the visitor chooses another with "Add PDFs" in the
  toolbar
- **THEN** the open PDF stays shown, the viewer's note says "1 PDF added to the list: All
  PDFs.", the page's own line shows nothing beside it, and the toolbar's list of PDFs holds both

### Requirement: Dropping files
The page SHALL accept PDFs dropped anywhere on it, in every view. While files are dragged over
the page it SHALL say in words where a drop puts them, and SHALL NOT draw a frame around the
page: over a group of the list that group is marked, the words name it, and the PDFs dropped go
into it; elsewhere they go into the list. The sign SHALL go when the drag ends, however it
ends. A drop of files SHALL never make the browser leave the page. Dropped folders SHALL be
searched for PDFs.

#### Scenario: Drop on the empty page
- **WHEN** two PDFs are dropped on the empty page
- **THEN** the list shows two cards

#### Scenario: Feedback while dragging
- **WHEN** files are dragged over the page
- **THEN** on the empty page the area the PDFs go to stands out and says "Drop to add PDFs";
  elsewhere one line at the lower edge says "Drop to add to the list"; both go when the drag
  leaves

#### Scenario: Dropped on a group
- **WHEN** two PDFs are dragged over a card of the group "Module" and dropped there
- **THEN** while they are over it the group is marked and the words read "Drop to add to
  “Module”"; dropped, they are the last PDFs of that group and the status line says so

#### Scenario: Drop over the open viewer
- **WHEN** a PDF is open and another is dropped onto the slides
- **THEN** the page address is unchanged, the open PDF stays shown and the dropped one is added

#### Scenario: Dragging text
- **WHEN** selected text is dragged over the page
- **THEN** no sign of files is shown

### Requirement: Shelves and names
The list SHALL group the PDFs on shelves by the prefix their file names share, as the watch list
does, and name each card by the rest of its name. In the viewer the toolbar SHALL hold a button
with the name of what is open, and behind it a panel the page builds itself: a list of the
groups with their PDFs (see `lecture-overview`). A PDF SHALL be called
there by what differs: its card's label, without a long beginning it shares with other labels,
and with the shelf's name where two would read the same. On a narrow screen the button
SHALL fill the first row of the toolbar between "All PDFs" and "Add PDFs", so that the tools
begin on the next row; a name too long for one line there SHALL take two in the same height. With several PDFs open on a phone 360 to 430 px wide, used by touch, the
toolbar SHALL have at most three rows and end no lower than 156 px, whether the PDFs have
sections, have none or only some have them; with one PDF it SHALL have at most two rows. Its
controls SHALL be read by Tab and by a screen reader in the order in which they stand.

#### Scenario: Several PDFs on a phone
- **WHEN** two PDFs without sections are open as one overview on a phone 360 px wide, by touch
- **THEN** the toolbar has three rows: "All PDFs", the name of what is open and "Add PDFs";
  contents, "Add sections", "Edit", search and tags; zoom and the remaining tools; every button
  is 40 px high

#### Scenario: Files of one course
- **WHEN** `talk_part1.pdf`, `talk_part2.pdf` and `plain.pdf` are chosen
- **THEN** a shelf "talk" holds "Part1" and "Part2", and "plain.pdf" lies on "Other PDFs"

#### Scenario: Switching in the toolbar
- **WHEN** `talk_part1.pdf` is open and the visitor picks `talk_part2.pdf` in the toolbar's list
- **THEN** the slides of `talk_part2.pdf` are shown

#### Scenario: Names that differ late
- **WHEN** two exams of different dates, each with a second file "… with answers.pdf", are
  chosen and one with answers is opened
- **THEN** the closed list reads "With answers" and that exam's name

#### Scenario: Names that differ late on a phone
- **WHEN** the same is done in a window 390 px wide
- **THEN** the closed list shows that text whole

#### Scenario: Back to a PDF
- **WHEN** the visitor scrolls far down in one PDF, opens another and returns to the first
- **THEN** the first is shown at the slide where it was left

### Requirement: Any PDF, whatever wrote it
The page SHALL work the same for a PDF with sections and page labels, for a PDF with one
bookmark per page on one level, and for a PDF without bookmarks, page labels or title. It SHALL
tell PDFs apart by their file names, never by their titles. Its wording SHALL name no authoring
tool.

#### Scenario: One bookmark per page, no page labels
- **WHEN** `talk_part1.pdf` (12 pages, one bookmark per page on one level, no page labels) is
  chosen on the empty page
- **THEN** twelve slides are shown, named 1 to 12, and its card says "12 pages"

#### Scenario: No bookmarks, no labels, no title
- **WHEN** `plain.pdf` is chosen on the empty page
- **THEN** its slides are shown, and "About this PDF" names it `plain.pdf`

#### Scenario: The same title in two files
- **WHEN** `talk_part1.pdf` and `talk_part2.pdf`, both titled "Presentation", are chosen and one
  is opened
- **THEN** the toolbar's list names them "Part1" and "Part2" under "talk"

#### Scenario: More bookmarks than pages, in two levels
- **WHEN** `talk_notes.pdf` is chosen on the empty page
- **THEN** its slides are shown under headings, and its card gives its page count

### Requirement: Files that are not readable PDFs
The page SHALL decide by a file's content whether it is a PDF. A file that is not a PDF SHALL
not be added, and a note SHALL name it and say so. A PDF that needs a password and a PDF that
is damaged SHALL each get a card that says which it is, cannot be opened, and can be removed.
Readable PDFs given together with such files SHALL be added all the same. In the list the line
above the PDFs and the card say that a file cannot be opened; the note at the lower edge SHALL
NOT say it once more.

#### Scenario: A text file
- **WHEN** `notes.txt` is chosen together with a readable PDF
- **THEN** the PDF is added, and a note says `notes.txt` is not a PDF

#### Scenario: A text file named .pdf
- **WHEN** a text file named `fake.pdf` is chosen
- **THEN** it is not added, and a note says it is not a PDF

#### Scenario: A protected PDF
- **WHEN** a PDF that needs a password is chosen
- **THEN** its card says it needs a password and has no way to open it; chosen together with
  a readable PDF, the note says "1 PDF added." and the line above the list "1 of 2 PDFs is
  ready. 1 cannot be opened: see its card."

#### Scenario: A damaged PDF
- **WHEN** a PDF cut off in the middle is chosen
- **THEN** its card says it is damaged or incomplete

#### Scenario: Only one file, and it is unreadable
- **WHEN** the only file chosen on the empty page is a protected PDF
- **THEN** the list is shown with its card, not an empty viewer

### Requirement: Same name, same file
Two different PDFs with the same file name SHALL both be kept and SHALL be told apart by name.
The same file given again SHALL not be added a second time, and a note SHALL say it is already
open.

#### Scenario: Two versions with one name
- **WHEN** two different PDFs, both named `small.pdf`, are chosen one after the other
- **THEN** the list holds `small.pdf` and `small (2).pdf`

#### Scenario: The same file twice
- **WHEN** a PDF that is already in the list is chosen again
- **THEN** the list is unchanged, and a note says it is already in the list

### Requirement: Removing
The visitor SHALL be able to remove one PDF or all PDFs. Removing SHALL act at once and SHALL
offer to undo it. Removing all SHALL lead to the empty page.
Removals SHALL be taken back one after the other, the last first, and "Remove all" as one step:
"Undo" SHALL bring the PDFs removed last back at their place and keep all that was done since,
also PDFs added meanwhile; the note SHALL then offer the removal before it, and SHALL say how
many can be undone where that is more than one ("Removed b.pdf. 2 removals can be
undone."). Adding PDFs SHALL NOT end it. Nothing else SHALL join them: a move or a name keeps its
own "Undo", and the line SHALL offer the removals again whenever it has nothing else to say,
such as after that "Undo" or its cross. The cross of the note about a removal, and Escape on
it, SHALL only hide the note: the removals stay. Hidden, the note SHALL NOT come back by itself
when the line has nothing else to say; it SHALL come back with the next removal, which offers
all of them again, counted, and when Ctrl+Z has taken one back and more are left.
What can be taken back is done at once and offers "Undo"; what cannot be taken back asks first
(see "Keep on this device").

The note that offers "Undo" SHALL NOT go by itself: it SHALL stay until the reader closes it
with its cross, which gives the focus back to where it was. It
SHALL NOT cover the end of the list for good: scrolled to its end, the page shows its last PDF
above the note. Ctrl+Z, or Cmd+Z, SHALL press the "Undo" that the list or the start page shows,
and SHALL take back the last removal where none is shown, also while the note is hidden,
unless a text field has the focus, where the key takes back what was typed; the tooltip of
that "Undo" SHALL name the key, and nothing else on the page lists keys. The note about one
PDF SHALL call it what its card calls it. The note SHALL
come before the list for the Tab key, so that "Undo" is reached from the bar of the list
without going through the PDFs and the footer, and SHALL be drawn at the lower edge.

The card of every PDF that can be opened SHALL have the same "…" menu, with "Remove" as its
last entry, also where the list holds one PDF. The card of a PDF that cannot be opened SHALL
have a cross that dismisses it. Every button that removes ("Remove" in the menu of a card,
"Remove all", "Remove sections" in the dialog, and the "Remove" that confirms on the start
page) SHALL have one look, red words, defined once, and so be told from "Cancel" beside it.

#### Scenario: Remove one
- **WHEN** the visitor removes one of three PDFs
- **THEN** two cards remain and a note offers "Undo"; it says "Removed" and the title the card
  showed, not the name of the file below it

#### Scenario: Undo
- **WHEN** the visitor then activates "Undo"
- **THEN** three cards are shown, in the same order as before

#### Scenario: Undo, one after the other
- **WHEN** the visitor removes `a.pdf`, then `b.pdf`, adds `c.pdf`, and activates "Undo" twice
- **THEN** the note first says "Removed b.pdf. 2 removals can be undone."; the first "Undo"
  brings back `b.pdf` and the note says "Removed a.pdf."; the second brings back `a.pdf`, each
  at its place, `c.pdf` stays, and the note is gone

#### Scenario: Remove all
- **WHEN** the visitor removes all PDFs
- **THEN** the empty page is shown, and one "Undo" brings all of them back, beside PDFs added
  meanwhile

#### Scenario: The note stays
- **WHEN** the visitor removes a PDF and waits ten minutes
- **THEN** the note still offers "Undo"; its cross closes it, and the PDF stays removed

#### Scenario: The cross only hides the note
- **WHEN** the visitor removes two PDFs one after the other, closes the note with its cross or
  with Escape, and presses Ctrl+Z
- **THEN** the note is gone and stays gone while other things are said and closed; Ctrl+Z
  brings back the PDF removed last, and the note offers the removal that is left

#### Scenario: A removal after the cross
- **WHEN** the visitor removes a PDF, closes the note, and removes another
- **THEN** the note says "2 removals can be undone.", and "Undo" takes back one after the other

#### Scenario: Ctrl+Z
- **WHEN** the visitor removes a PDF and presses Ctrl+Z, once while typing a name for another
  PDF and once after leaving that field
- **THEN** the first press changes nothing in the list, and the second brings the PDF back

#### Scenario: One PDF
- **WHEN** the list holds one PDF that can be opened and one that needs a password
- **THEN** the first has the "…" menu with "Remove" in it, and the second a cross

#### Scenario: The look of removing
- **WHEN** the visitor looks at "Remove all", at "Remove" in the menu of a card and at the
  question of the start page
- **THEN** the three have the same colour, which "Cancel", "Rename" and "Add PDFs" have not

### Requirement: Files stay in the browser
The page SHALL send no file, no part of a file and no file name anywhere. It SHALL request
nothing from any address other than its own folder. A policy carried by the page SHALL forbid
the browser such requests.

#### Scenario: Requests while using the page
- **WHEN** PDFs are added, opened, searched and removed
- **THEN** every network request of the page goes to the page's own folder, none carries a body,
  and none goes to another host

#### Scenario: Policy
- **WHEN** a script of the page tries to fetch an address on another host
- **THEN** the browser refuses the request

#### Scenario: Policy in the worker
- **WHEN** code in the worker that reads the PDFs tries to fetch an address on another host
- **THEN** the browser refuses the request, and PDFs that need image decoders and font data are
  shown all the same

### Requirement: Served under any path
The page SHALL work when its folder is served under a sub-path of a site, such as `/sectile/`.

#### Scenario: Under /sectile/
- **WHEN** the folder is served under `/sectile/` only and a PDF is opened
- **THEN** the slides are shown, and every request starts with `/sectile/`

### Requirement: Nothing is kept
Unless the reader switched on "Keep on this device", a reload SHALL start the page empty, and
the files SHALL have to be added again. The page SHALL then keep nothing of a PDF in the
browser beyond its own lifetime: no file, no preview, no text and no file name, in no storage
of the browser, and looking whether an earlier visit kept something SHALL create nothing
there. What it keeps to show a PDF again at once is in memory only. Settings of the reader
that name no PDF may be kept, whatever "Keep on this device" says: the zoom, the settings of the
viewer's panel "Settings", and which of the viewer's panels were open and that a mouse was told how a page is enlarged; each
is a number or a word of the viewer's own, and "Reset settings" removes them. The start page
and the list SHALL have the appearance chosen in a viewer's settings: at once when it is
changed, and from the first drawing of a later visit, never the other colours first.

#### Scenario: The page follows
- **WHEN** the reader chooses "Dark" in the settings of a viewer on a light device and goes to the list
- **THEN** the page around the viewer is dark at once and the list is dark; with "Like the
  device" it is light again

#### Scenario: No flash
- **WHEN** "Dark" was chosen and the page is loaded again on a light device
- **THEN** the start page is dark from its first drawing: a script of the page's own, before
  its style sheet, reads the choice, within the content security policy

#### Scenario: Reload with two PDFs
- **WHEN** two PDFs are in the list and the page is reloaded
- **THEN** the empty page is shown and names neither file

#### Scenario: Storage after a PDF was open
- **WHEN** a PDF was opened and searched, and the page is reloaded
- **THEN** local storage, session storage, the databases and the caches of the browser hold no
  file name and nothing of the PDF

#### Scenario: The switch never touched
- **WHEN** PDFs are added, a group is renamed and opened, and the page is reloaded
- **THEN** the browser holds no database of the page, before and after the start page has
  looked for something kept

### Requirement: The tab says what is open; address and history state name nothing
The title of the tab SHALL say what the page shows, with what differs first and `sectile`
last: the empty page plain `sectile`; the list the name of its one group, else how many groups
and PDFs it holds; an overview what is open and how large it is ("Networks - 16 pages -
sectile", "Offshore Sailings - 4 PDFs - sectile"), unchanged by scrolling; a page shown
enlarged or presented its number as on its card and its title before the name of what is open
("12 The layer model - Networks - sectile"), or "Page 12" where it has no title. The steps of
one slide SHALL be one title, and closing the page SHALL bring back the title of the overview.
A part of a title longer than 48 characters SHALL be cut at a word, with an ellipsis. The title
SHALL be `sectile` again when the page is left. The page sets the title from the viewer's
`pagechange` event; a viewer embedded elsewhere never changes its host's title. The address and
the state the page puts into the browser's history SHALL name no PDF. A browser keeps the
titles of the pages it showed in its history, so these names stay there.

#### Scenario: The list
- **WHEN** four PDFs are in the list, the reader groups them, and a fifth is added
- **THEN** the tab reads "4 PDFs - sectile", then "Offshore Sailings - sectile", then "1 group,
  5 PDFs - sectile"

#### Scenario: A page enlarged
- **WHEN** a page is shown enlarged, the reader moves to the next, and closes it
- **THEN** the tab names the first page, then the second, then the overview again

#### Scenario: No name in the address or the state
- **WHEN** PDFs are added, opened, switched and removed
- **THEN** the address does not change, and the history state holds no file name

### Requirement: The browser's Back
Opening a PDF from the list SHALL add a step to the browser's
history, so Back, or the back gesture of a phone, leads to the list and loses no PDF. The page
address SHALL not change.

#### Scenario: Back from a PDF
- **WHEN** the visitor opens a card and goes back
- **THEN** the list is shown, with the focus on that card

#### Scenario: Back from the only PDF
- **WHEN** the visitor chooses one PDF on the empty page, opens it from the list and goes back
- **THEN** the list is shown with its card, and the PDF can be opened again

### Requirement: A press in the list of PDFs is not lost
The toolbar's list of PDFs SHALL stay as it is while it is open, also when a PDF is added or the
first page of one is read meanwhile; it SHALL be drawn anew whenever it opens.

#### Scenario: A PDF is read between press and release
- **WHEN** the reader presses a PDF in the open list, another PDF is added and read, and the
  reader lets go
- **THEN** the PDF pressed is shown

### Requirement: What is open in the list of cards stays
While the reader has the menu of a card or a field for a name open in the list, the page SHALL
NOT draw the list anew for what it finds out by itself (a first page read, PDFs that could be
one group, sections that came), and SHALL NOT move the focus out of it. The same holds while
the reader ticks PDFs for a group or carries a card, and while a press is under way. Meanwhile
nothing above the list that moves it SHALL be drawn either, such as what can be gained; the count
of PDFs read SHALL go on. While a menu or a field is open, no card SHALL be filled, which could make
a row above it higher; the card under a press SHALL not be filled either. The list SHALL
follow once the menu or the field is closed, after the press or key that closed it is over, and
the focus SHALL then be on what had it.

#### Scenario: Held while PDFs are read
- **WHEN** the reader presses the "…" of a card, the first pages are read, and the reader lets go
- **THEN** the menu of that card opens

#### Scenario: A press beside the menu while PDFs are read
- **WHEN** the reader closes that menu by a press on another card
- **THEN** the menu is closed, the suggestion to group shows, and no PDF is opened

#### Scenario: A menu opened while PDFs are read
- **WHEN** two PDFs that could be a group are added, the reader opens the menu of a card before
  their first pages are read, and the reading ends
- **THEN** the menu is still open with the focus in it, its entries do what they say, and the
  suggestion to group shows once the menu is closed
- **AND** the menu has not moved: "Remove" is pressed where it was shown before the reading

#### Scenario: A name typed while PDFs are read
- **WHEN** the reader types a name for a PDF and the reading ends meanwhile
- **THEN** the field keeps what was typed and the focus, and Enter keeps the name

### Requirement: The press that closes does nothing else
A press beside the open menu of a card SHALL close the menu and do nothing else, by mouse,
touch and pen: what lies under the pointer SHALL NOT be pressed, be it a card or a link. A
control of a bar is pressed on purpose and SHALL act at once, while the menu closes: "Remove
all", "Add PDFs" and "Save" in the bar of the list, as the controls of the viewer's toolbar. A press on the "…" of the same card SHALL close its menu, and one on the "…" of
another card SHALL open that menu instead. Scrolling beside an open menu SHALL stay possible,
and a button pressed by a key afterwards SHALL act. While the dialog of the list is open, a
press beside it SHALL press nothing under it. The same SHALL hold for the toolbar's list of
PDFs over an open PDF: a press into the pages beside it SHALL close it and SHALL neither select nor
enlarge the page under it; a press on its own button SHALL close it. The page and
the viewer SHALL follow one rule for a press on a control of a bar (slide-grid, "Panels and
menus of the viewer"): it SHALL act at once, and the list of PDFs SHALL close.

#### Scenario: Beside the menu, on "Remove all"
- **WHEN** the visitor opens the menu of a card and taps "Remove all" beside it
- **THEN** the menu is closed and "Remove all" acts with that tap, as it does without a menu

#### Scenario: Beside the menu, on a card
- **WHEN** the visitor opens the menu of a card and taps another card beside it
- **THEN** the menu is closed and no PDF is opened; the next tap opens it

#### Scenario: The same button again
- **WHEN** the visitor taps the "…" of a card twice
- **THEN** its menu opens and closes

#### Scenario: Beside the list of PDFs
- **WHEN** the visitor opens the toolbar's list of PDFs and taps a page beside it
- **THEN** the list is closed and the page is not enlarged; the next tap enlarges it

#### Scenario: On the toolbar
- **WHEN** the toolbar's list of PDFs is open and the visitor presses "About this PDF", then the
  button of the list again, then the button that folds the sections, then the button of the
  list and "All PDFs"
- **THEN** "About this PDF" opens and the list closes; the list opens beside it; the sections
  fold and the list closes; "All PDFs" leads to the list of all PDFs with that one press

### Requirement: Keyboard and screen readers
Every action of the page SHALL be possible with the keyboard alone. Buttons and cards SHALL
have names that say what they act on. What was added, refused or removed SHALL be announced in
one status line. The line SHALL have colours of its own, dark on the light page and raised
from the dark one, and its buttons SHALL be drawn on it in its own colour. While an overview is
shown, what the line says SHALL be said by the viewer's note, in the same colours, and the line
itself SHALL NOT be shown beside it: there is one note in one place; a line that offers "Undo"
is about the list and SHALL wait for the list. PDFs added while an overview is shown are not
seen there, so the note SHALL say where they are: "2 PDFs added to the list: All PDFs." The
page SHALL give its accent, its colours of text and those of the note to the viewer and to the
steps of the assistant, so that a filled button is of one blue everywhere on the page. A note that sections came for PDFs that are not here yet SHALL stay until
the reader closes it with its cross, since nothing else on the page remembers them. When such a PDF is added later, the note SHALL say that the sections kept for it are added to it. After each
action the focus SHALL be on what the visitor acts on next.

#### Scenario: Keyboard only
- **WHEN** the visitor uses Tab, Enter and Space only
- **THEN** they can open the picker, open a card, switch PDFs, return to the list, remove a PDF
  and undo that

#### Scenario: Names
- **WHEN** the list shows `talk_part1.pdf` beside `talk_part2.pdf`
- **THEN** its card is a button whose name holds "Part1", "12 pages" and its size, and its
  menu button is named "Move or remove talk_part1.pdf"

#### Scenario: Announcement
- **WHEN** two PDFs and a text file are added
- **THEN** the status line says that 2 PDFs were added and names the file that was not

#### Scenario: Sections that wait
- **WHEN** a sections file is added that names PDFs which are not in the list
- **THEN** the note says that those PDFs are not here yet, is still there a minute later, and
  goes with its cross, which puts the focus on "Add PDFs"

#### Scenario: Focus after opening
- **WHEN** a card is opened
- **THEN** the focus is in the viewer, so its keys work without a click

### Requirement: Many PDFs
The page SHALL show one PDF in a viewer at a time and SHALL read the first pages for the cards
one after the other. Viewers that are not shown are kept hidden only as "Opened again" allows.

#### Scenario: Seven PDFs
- **WHEN** seven PDFs are added and each is opened in turn
- **THEN** the page shows one viewer at every moment

### Requirement: Opened again, shown at once
A PDF or an overview that was open SHALL be shown again as it was left when it is opened again,
from the list, from the toolbar's list of PDFs or with the browser's Back and Forward: no page
is drawn and none is read a second time, and place, zoom, search and selection are the same. The
page SHALL keep the viewer for it, hidden, in memory only: nothing of it is written to any
storage of the browser, and a reload starts empty. A viewer that is still reading its PDFs when
it is left SHALL NOT be kept.

#### Scenario: Back to the list and in again
- **WHEN** an overview of several PDFs is read through, the reader zooms, scrolls and selects
  pages, goes to the list and opens the overview again
- **THEN** its previews are there with the first look, the viewer has drawn and read no page
  more than before, and place, zoom and selection are as they were left

#### Scenario: A search
- **WHEN** the reader searches, goes back with the browser and forward again
- **THEN** the same pages are found and shown

#### Scenario: A reload
- **WHEN** the page is reloaded after an overview was open
- **THEN** the empty page is shown, and no storage of the browser holds anything of the PDFs

### Requirement: Opened again, never out of date
What changed in the list or in another viewer while a viewer was kept SHALL show when it is
opened again. Sections and tags added, changed or removed for a PDF, another name of a group,
and other names, titles, sections or tags of the PDFs of an overview SHALL be taken in place,
without drawing a page again; sections that were folded there SHALL stay folded. An
overview whose PDFs stand in another order SHALL be read anew: every page has another number
there. A viewer SHALL NOT be kept of a PDF that was removed, nor of an overview whose PDFs are
no longer one group, as after one was added, taken out or removed.

#### Scenario: Tags added in another viewer
- **WHEN** a PDF and the overview of its group were open, and the reader tags a page in one of them
- **THEN** the other shows the tag when it is opened again and has drawn no page again; a tag
  called otherwise meanwhile is called so there

#### Scenario: Sections added in the list
- **WHEN** a PDF was open, the reader adds sections for it in the list and opens it again
- **THEN** it shows these sections and has drawn no page again; removed in the list, they are
  gone when it is opened once more

#### Scenario: Folded, then edited elsewhere
- **WHEN** the reader folds a section in an overview, renames a heading of one of its PDFs
  opened alone, and opens the overview again
- **THEN** the overview shows the new name, the folded section is still folded, and no other
  section is

#### Scenario: A group renamed
- **WHEN** an overview was open, its group is renamed in the list and opened again
- **THEN** the overview, the toolbar and the tab have the new name, and no page was drawn again

#### Scenario: Another order
- **WHEN** the reader moves the second PDF of a group to its start and opens the overview again
- **THEN** the overview numbers the PDFs as they stand now, and no overview of the old order
  is kept

#### Scenario: A PDF removed
- **WHEN** two PDFs were open and one of them is removed from the list
- **THEN** only the viewer of the other one is kept

### Requirement: What is kept is bounded
The hidden viewers together SHALL hold no more than a bound, counted in bytes by what each
holds, as measured: its previews at 10 bytes a pixel, the bytes of its PDFs, and 16 MB with
0.15 MB for each page for what it holds beside them. The bound SHALL be 512 MB, 128 MB on a phone or
a device of little memory, and never more than a sixteenth of the memory the browser says the
device has. Beyond it the viewer used longest ago SHALL be taken away first; a viewer that
alone holds more SHALL NOT be kept.

#### Scenario: More than fits
- **WHEN** the bound holds one PDF and three are opened one after the other
- **THEN** only the one opened last before the one shown is kept, and it is shown again as it
  was left

#### Scenario: A phone
- **WHEN** ten small PDFs are opened in turn on a desktop and on a phone
- **THEN** the desktop keeps all ten, the phone fewer, and its count stays where it is

### Requirement: A hidden viewer is silent
A viewer that is kept hidden SHALL do nothing: it draws no preview and reads no text, also
where it was left in the middle of either; it starts no timer; it takes no key; it cannot have
the focus; and no screen reader reads it. What it had begun it SHALL finish when it is shown
again. The title of the tab and the browser's Back SHALL behave as without it.

#### Scenario: Left while reading
- **WHEN** an overview is left as soon as its first previews are drawn
- **THEN** the hidden viewer draws and reads nothing more and starts no timer, also while the
  window is resized and keys are pressed; opened again, it draws and reads the rest

#### Scenario: Keyboard and screen reader
- **WHEN** a viewer is kept hidden and the reader presses Tab through the list
- **THEN** the focus never enters it, and none of its buttons has a role or a name for a
  screen reader

### Requirement: Tested and deployed by a workflow
A workflow SHALL run the unit tests and the smoke tests on every push and pull request, and
SHALL publish the page's folder from the main branch only when they pass.

#### Scenario: Failing test
- **WHEN** a test fails on the main branch
- **THEN** nothing is published

### Requirement: Sections are edited on the web page
The web page SHALL install editing of sections on its viewer, so that "Edit" stands at the end
of the toolbar of every PDF and overview, also of a PDF without sections, whose first section
is started by hand. What the reader changes there
SHALL be kept for the PDF as its sections are: it SHALL show when the PDF is opened again, alone
or in an overview, and in the list where the name of a PDF changed. The page SHALL tell the
viewer that it keeps what is added there (`host-saves`): the dialog for sections and the note
after an answer SHALL say that "Save" in the list of the PDFs keeps them as a file, and the
dialog SHALL offer no "Save as file". The viewer's quiet "Sections" button SHALL NOT show:
"Edit", "With AI" and then "Sections" lead to the dialog.

#### Scenario: Opened again
- **WHEN** the reader renames a heading of a PDF, goes back to the list and opens the PDF again
- **THEN** the heading has the new name, and the PDF is shown for reading

#### Scenario: From an overview to the PDF alone
- **WHEN** the reader moves a heading one level up in an overview and then opens that PDF alone
- **THEN** the heading stands on the new level there too

#### Scenario: Where they are kept
- **WHEN** sections were added to a PDF, and the reader presses "Edit", "With AI" and "Sections"
- **THEN** the dialog says "They are not in the PDF. “Save” in the list of your PDFs keeps them
  as a file.", and holds no "Save as file"

#### Scenario: A PDF without sections
- **WHEN** the reader starts a section by hand in a PDF without any and goes back to the list
- **THEN** "Save" shows work not saved, and the name of the card says "sections added"

### Requirement: Changes by hand are work not saved
A change to sections or to the name of a PDF SHALL count as work that only the file keeps:
"Save" SHALL show that it is not saved, the browser SHALL ask before the page is left, and the
file written SHALL hold the change in the format of the sections file. Adding that file with
the PDFs SHALL bring the change back. When every change was taken back, there SHALL be nothing
to save again. When the reader ends editing after a change that is not saved, a note SHALL say
so and name "Save" in the list. A line of the list that offers "Undo" or "Redo" SHALL end with
the first change by hand: it would bring back the list as it was before that change.

#### Scenario: Saved and added again
- **WHEN** the reader renames a heading, moves another one level up, saves, reloads, and adds
  the PDFs with the file
- **THEN** both changes are there

#### Scenario: Taken back
- **WHEN** the reader renames a heading of a PDF that was merely added, and takes it back
- **THEN** "Save" says that there is nothing to save, and the browser does not ask on a reload

#### Scenario: After an answer
- **WHEN** an answer was taken in the list, and the reader opens a PDF and renames a heading
- **THEN** the line of the list with "Undo" is gone

### Requirement: Rename on a card
The "…" menu of a card SHALL offer "Rename", without any mode, also where the list holds one
PDF. The name SHALL be typed in the place of the card's name, with a button "Rename" beside it,
as at the name of a group: nothing is saved by it, and only the file is called "Save". Enter or
the button SHALL keep the name and Escape SHALL leave it. The card SHALL then be called so, with its file name below, and so SHALL the
heading of the PDF in an overview. The line at the lower edge SHALL say it with "Undo".

#### Scenario: Renamed in the list
- **WHEN** the reader chooses "Rename" on the card titled "Offshore Sailings in Practice", types
  "Networks" and presses Enter
- **THEN** the card reads "Networks" above its file name, the overview opened afterwards heads
  the PDF "Networks", and "Save" shows work not saved

#### Scenario: Undo
- **WHEN** the reader then presses "Undo" in the line
- **THEN** the card is called as before

### Requirement: Tags are kept by the one Save
Tags the reader made or took from an assistant SHALL count as work not saved, and taking them
back SHALL count back. "Save" SHALL write them into the sections file, in the block of each
PDF, also for a PDF without added sections. A sections file added with the PDFs, or later,
SHALL give each PDF its tags, and SHALL say for how many PDFs it brought tags where it brought
no sections. An overview of a group SHALL show the tags of each of its PDFs.

#### Scenario: Saved and added again
- **WHEN** the reader tags three pages of a PDF without sections, presses "Save", reloads, and
  adds the PDF and the file
- **THEN** the PDF shows the tag on the same three pages

#### Scenario: Not saved
- **WHEN** the reader tags a page
- **THEN** "Save" shows its dot, and the browser asks before a reload

#### Scenario: Taken back
- **WHEN** the reader then presses "Undo"
- **THEN** there is nothing to save again, and the browser does not ask

#### Scenario: Tags and sections
- **WHEN** a PDF has added sections and tags and both are saved
- **THEN** the file holds the tag lines between the header lines and the entries, and added
  again it brings both back

### Requirement: A switch keeps the list on this device
The list SHALL have a switch "Keep on this device" at the end of the line that says the PDFs
are ready, on a line of its own with room below it on a narrow screen. It SHALL be off unless
the reader switches it on. Off, with nothing else to say, the switch SHALL stand alone, with no
line at it: what it does and for whom it is not SHALL be its tooltip and, so, its accessible
description: "Offers these PDFs and your work on them again next time, kept in this browser.
Not for shared devices." Switched on, the page SHALL keep in this browser the PDFs byte for
byte, what "Save" would write (names, groups, order, sections and tags), whether that work is in a file, what was open, and the place in each PDF and
overview. The page's footer SHALL then say how much is kept and who can open it: "Kept on this
device: 4 PDFs, 31 MB. Anyone who uses this browser can open them." It is the notice about
privacy: it SHALL show on every screen, also a touch screen, which has no tooltip, SHALL be
announced, and SHALL describe the switch. It SHALL say nothing of a file, also where the list
holds work that a file would keep: the PDFs are kept, and the dot on "Save" says whether that
work is saved. The size SHALL be said in this line only. What needs an action or a warning
SHALL stand at the switch, not in the footer, and describe it: that the PDFs are not kept, that
the last changes are not, the question before what is kept is replaced, and which list is kept
where it is another. Switching on or off SHALL move nothing above the footer, but where
something stood at the switch. Nothing SHALL be sent anywhere. Previews and text of the pages
SHALL NOT be kept. A browser that lacks what the keeping needs SHALL NOT be shown the switch.

#### Scenario: Off
- **WHEN** PDFs are in the list
- **THEN** the switch is off, is named "Keep on this device" and described by its tooltip,
  "Offers these PDFs and your work on them again next time, kept in this browser. Not for shared
  devices.", and neither a line at it nor one in the footer says anything

#### Scenario: Kept and not saved
- **WHEN** the list is kept, sections are added, and then "Save" is pressed
- **THEN** the footer reads "Kept on this device: 5 PDFs," with their size and who can open
  them, before "Save" and after it; "Save" has its dot until it is pressed

#### Scenario: On
- **WHEN** the reader switches it on for four PDFs
- **THEN** the footer reads "Kept on this device: 4 PDFs," with their size and "Anyone who uses
  this browser can open them.", nothing stands at the switch, the note at the lower edge says
  nothing, and the browser's storage holds each PDF with its size and one record that names them

#### Scenario: A phone
- **WHEN** the list is shown 390 px wide on a touch screen and the switch is switched on
- **THEN** the footer says how much is kept and who can open it, the PDFs stay where they were,
  and nothing reaches beyond the screen

### Requirement: Changes are kept by themselves, and the line says only what is kept
While the switch is on, every change of the list, of the work and of the place SHALL be kept
without a press: PDFs added in the list or while a PDF is shown, PDFs removed, names, groups,
sections, tags, and the place in the PDF shown, which the page looks at now and then. The line
in the footer SHALL say "Keeping…" from the moment of a change until it is written, and "Kept" only then. A
change pending when the tab is hidden or closed SHALL be written at once. Editing SHALL write
the record alone, never the PDFs again, and SHALL put it into the storage without reading
anything first, also while an earlier change is on its way: a tab closed in any moment after
such a change SHALL leave it kept. The same SHALL hold for the first change after a kept list
was opened, once its PDFs are read. PDFs whose bytes are still being written when the tab is
closed MAY be missing at the next visit, which then finds the list as it was kept before.
While the last changes could not be written, the footer SHALL say only "Anyone who uses this
browser can open what is kept on this device."

#### Scenario: A PDF added
- **WHEN** a PDF is added to a kept list of four
- **THEN** the footer reads "Kept on this device: 5 PDFs" and the storage holds five

#### Scenario: Not claimed before it is
- **WHEN** the reader renames a group of a kept list
- **THEN** in that moment the line reads "Keeping…", and "Kept" once the storage holds the name

#### Scenario: The last moment
- **WHEN** the reader renames a group and the tab is closed at once
- **THEN** the next visit is offered the list under the new name

#### Scenario: Right after opening
- **WHEN** a kept list is opened on a machine where reading the storage takes two seconds, and
  as soon as its PDFs are there a group is renamed and the tab is closed
- **THEN** the next visit is offered the list under the new name

#### Scenario: The write has begun
- **WHEN** the reader renames a group and the tab is closed half a second later, on a machine
  where reading the storage takes two seconds
- **THEN** the next visit is offered the list under the new name

#### Scenario: Two changes
- **WHEN** the reader renames a group twice within a moment and the tab is closed at once
- **THEN** the next visit is offered the list under the second name

### Requirement: The start page offers what is kept
Where something is kept, the start page SHALL show a row above the area for PDFs: "Kept on this
device", what is kept by name (its one PDF; its groups, with how many PDFs stand beside them;
else its count), its count and size,
"Anyone who uses this browser can open them.", and the buttons "Open" and "Remove". It SHALL
open nothing by itself. "Open" SHALL be the one filled button of the page then. "Open" SHALL
show the list as it was left, with the switch on, and the PDF or overview that was open at its
place, unless the reader has begun something else meanwhile; Back SHALL lead from it to the
list. The sentence "Your files stay on this device. Nothing is uploaded." SHALL stand as before.

#### Scenario: Offered
- **WHEN** four PDFs of the group "Offshore Sailings" were kept and the page is opened again
- **THEN** the row names "Offshore Sailings", "4 PDFs" and their size, no card and no viewer is
  shown, and "Open" is the only filled button

#### Scenario: Where it was left
- **WHEN** the overview was open, zoomed and scrolled when the page was left, and the reader
  presses "Open"
- **THEN** the overview is shown at the same page, and Back leads to the list with the switch on

#### Scenario: The work
- **WHEN** a group was renamed and sections were added before the page was left
- **THEN** the list opened has the name and the sections, and "Save" its dot

### Requirement: A place that was kept is found again
A place kept for an overview SHALL be told by the PDFs it was taken among. Where their order
changed since, or PDFs joined or left the group, the overview SHALL open at the same page of
the same PDF; where that PDF is no longer in the group, at the start. A place kept for a PDF
that has fewer pages than when it was taken SHALL be the same page where there is one, else the
last page, and the start where its pages are not called by plain numbers. The same SHALL hold
within one visit. A viewer made anew for a place SHALL stand exactly where the place was read,
at every width, however often it is made anew: a toolbar that takes another line while the
PDF is read SHALL NOT move it. The place SHALL be read once more when the page is hidden or
left.

#### Scenario: Again and again
- **WHEN** an overview of four PDFs is scrolled, and a viewer is made anew with the place it
  says, five times, at 390, 600, 700, 900 and 1280 px
- **THEN** the grid stands at the same position each time

#### Scenario: Closed right after scrolling
- **WHEN** the overview of a kept list is scrolled and the tab is closed at once
- **THEN** the next visit opens the overview at that position

#### Scenario: Another order
- **WHEN** an overview was left at the fifth page of its second PDF, that PDF is moved to the
  start of the group, and the list is opened at the next visit
- **THEN** the overview opens at the fifth page of that PDF, now the first

### Requirement: One kept list
The page SHALL keep one list. PDFs added on the start page beside what is kept SHALL be a list
of their own that is not kept, and what is kept SHALL stay untouched; a line at the switch
SHALL then say which list is the kept one ("Kept so far: “Offshore Sailings”, 4 PDFs. Not these
PDFs."). Switching on there SHALL ask before it replaces, in a row of its own and without a
dialog, naming both lists ("Keep these 2 PDFs instead of “Offshore Sailings”, 4 PDFs? Those
are removed from this device.", and "Keep this PDF instead of …" for one), with two buttons that look alike, "Keep these" and "Cancel",
the focus on "Cancel", and Escape for "Cancel". Replaced, nothing of the earlier list SHALL be
left.

#### Scenario: Beside what is kept
- **WHEN** two other PDFs are added on the start page that offers a kept list
- **THEN** the switch is off, the line names the kept list and says "Not these PDFs.", and the
  storage is unchanged

#### Scenario: Cancel
- **WHEN** the reader switches on there and presses "Cancel", or Escape
- **THEN** the switch is off with the focus on it, and the storage is unchanged

#### Scenario: Replace
- **WHEN** the reader switches on and presses "Keep these"
- **THEN** the footer reads "Kept on this device: 2 PDFs", and the storage holds these two PDFs and no other

### Requirement: Switching off and removing leave nothing
Switching off SHALL remove everything kept at once, leave the list in the page as it is, and
say "No longer kept on this device."; nothing is asked, since nothing is lost. A PDF removed
from a kept list SHALL leave the storage too, the note SHALL say so and that the files stay untouched ("…, also from this
device"), and "Undo" SHALL keep it again, for each removal that is taken back. "Remove all" SHALL remove everything kept and say
so; "Undo" SHALL keep it again; PDFs added afterwards SHALL NOT be kept until the switch is
switched on for them. "Remove" on the start page SHALL ask in its row, since it cannot be
taken back, and SHALL say so: how many PDFs, and, where the work is in no file, that names, groups and sections
that are not saved as a file go with them, and that the reader's files stay untouched; "Cancel"
SHALL have the focus. In a kept list the tooltip of "Remove all" SHALL say that it removes the
PDFs from this device too and that "Undo" brings them back. After each of these
the browser SHALL hold no database of the page.

#### Scenario: Switched off
- **WHEN** the reader switches off a kept list of four PDFs
- **THEN** the four cards stay, the note says "No longer kept on this device.", the browser
  holds no database of the page, and a reload shows the plain start page

#### Scenario: Remove all, and undo
- **WHEN** the reader presses "Remove all" in a kept list, and then "Undo"
- **THEN** the note says "Removed 4 PDFs, also from this device. Your files stay
  untouched." and the storage is empty;
  after "Undo" the four PDFs are kept again

#### Scenario: Remove on the start page
- **WHEN** the reader presses "Remove" in the row, then "Cancel", then "Remove" twice
- **THEN** after "Cancel" everything is still kept; after the second the row is gone, the note
  says "Removed from this device.", and the browser holds no database of the page

### Requirement: What is kept is whole, and never claimed where it is not
A change SHALL be written whole or not at all: after a crash, a closed tab or a killed browser
in the middle of a write, the list as it was kept before SHALL be there, with every PDF its
record names. Where a later change cannot be written, the earlier list SHALL stay kept, the
switch SHALL stay on, its line SHALL say that the last changes are not kept and why ("no room
in this browser", "the browser refused"), "Try again" SHALL write them, and the browser SHALL
ask before the page is left. Where switching on fails, nothing SHALL be kept, the switch SHALL
be off, and its line SHALL say why: "Not kept: no room in this browser for 31 MB." or "Not
kept: this browser does not allow it here." A browser that refuses its storage SHALL get the
plain start page. The page SHALL ask the browser to hold on to what is kept, SHALL NOT wait for
the answer, and SHALL say only that it is kept, whatever the answer.

#### Scenario: Killed in a write
- **WHEN** four PDFs are kept, six more are added, and the browser is killed while they are
  written
- **THEN** the next visit is offered four PDFs, the storage holds exactly what it held before,
  and they open

#### Scenario: No room
- **WHEN** a PDF is added to a kept list and the browser has no room for it
- **THEN** the line reads "Your last changes are not kept: no room in this browser.", the
  switch is on, the storage is as before, the browser asks before a reload, and after room was
  made "Try again" keeps all

#### Scenario: Refused
- **WHEN** the browser refuses its storage and the reader switches on
- **THEN** the line reads "Not kept: this browser does not allow it here.", the switch is off,
  and the list works as ever

#### Scenario: The browser's question
- **WHEN** the browser's question about lasting storage is answered with yes or no, fails, or
  is never answered
- **THEN** the list is kept, and the line says so and nothing else

### Requirement: What the store holds is checked before it is offered
A record of a later format, or one the page cannot read, SHALL be shown in the row as "Kept by
another version of this page", "It cannot be opened here.", with "Remove" alone; nothing SHALL
be dropped in silence. A PDF whose bytes are gone SHALL be left out, with a note that says how
many are no longer there, and the others SHALL open; where all are gone, a note SHALL say so,
nothing SHALL be offered and nothing left. A database without a record SHALL be removed. A
store that was cleared while the list is open SHALL be written anew, whole, with the next
change.

#### Scenario: A later format
- **WHEN** the store holds a record of format 2
- **THEN** the row says that it cannot be opened here and offers "Remove" alone, and the store
  is untouched until the reader removes it

#### Scenario: One PDF gone
- **WHEN** the bytes of one of four kept PDFs are gone and the reader presses "Open"
- **THEN** three PDFs open, the note says "1 kept PDF is no longer there: the browser removed
  it.", and the record names three

### Requirement: Two tabs
One tab at a time SHALL keep the list. While it is open there, the start page of another tab
SHALL show the row with "Open in another tab." and no button, and a list of another tab SHALL
NOT replace what is kept: its switch stays off and says "Not kept: another tab keeps its PDFs
on this device." Once the first tab is closed or has crashed, the other SHALL offer the list by
itself, as it is then.

#### Scenario: A second tab
- **WHEN** a list is kept in one tab and the page is opened in a second
- **THEN** the second names the list, says "Open in another tab." and has no "Open"; after the
  first tab is closed it shows "Open", and the list opens there

### Requirement: A large set costs nothing where it is not looked at
For a kept set of 9 PDFs with 30 MB, the first drawing of the start page SHALL NOT wait for
the storage; the offer SHALL be drawn from the record alone, without reading a PDF. The list
from what is kept SHALL read each PDF once and write none again, a PDF added to a kept list
SHALL have its card before its bytes are written, and an edit SHALL write no PDF.

#### Scenario: Thirty megabytes
- **WHEN** 9 PDFs of 30 MB together are kept
- **THEN** the start page is drawn while the storage has not answered yet, its offer reads no
  PDF, the list opens with nine PDFs read and none written, a PDF added has its card while its
  bytes are being written, and renaming a group writes no PDF

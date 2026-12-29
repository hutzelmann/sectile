# extension-contract Specification

## Purpose

Lets a host page add to the viewer what the viewer does not know about, such as marks or a
comparison, without the viewer depending on it.

## Requirements

### Requirement: Extensions are installed on a viewer
A host page SHALL be able to install an extension on a viewer element with `use(extension)` and
take it off again with `unuse(extension)`, before or after the PDF is read. `use` SHALL return
the object it was given. An extension SHALL be a plain object; installing one SHALL need no
build step and no library beyond the viewer's script.

#### Scenario: Plain script
- **WHEN** a page loads the viewer's script and calls `use` with an object written in the page
- **THEN** what the extension contributes shows in the viewer

#### Scenario: Before the PDF is read
- **WHEN** an extension is installed before `src` is set
- **THEN** it is told of the document once the slides are known

#### Scenario: Taken off
- **WHEN** an installed extension is removed
- **THEN** its pieces, its section of the bar, its filter and its styles are gone, and what its
  setup returned was called

### Requirement: A viewer without extensions
A viewer on which no extension is installed SHALL show no bar under the toolbar, no button for
it, no pieces on cards, and SHALL have no members for marks or for a comparison.

#### Scenario: Nothing installed
- **WHEN** a PDF is shown and nothing was installed
- **THEN** the toolbar has no bar button, and `marks`, `base` and `changes` are not members of
  the element

### Requirement: Pieces on cards, piles and headings
An extension SHALL be able to give, for a card, a pile, a folder tab, a group's name or a heading
row in view, pieces at the left edge of the picture, over the picture, in the caption and along
the bottom, with class names, text, tooltip, accessible name, and an action that makes the piece
a button. It SHALL be able to add class names, data attributes and words of the accessible name
to the card itself. Pieces SHALL NOT change the size of a card.

#### Scenario: A piece in the caption
- **WHEN** an extension returns a caption piece with text "new" for slide `1:03`
- **THEN** the card of `1:03` shows it after its title, and no other card does

#### Scenario: A piece that is a button
- **WHEN** a piece has an action and the reader presses it with the pointer or with Enter
- **THEN** the action runs, and the slide is not selected by that press

#### Scenario: A step
- **WHEN** overlay steps are shown as cards
- **THEN** the extension is asked per step and can answer differently for each

#### Scenario: Asked again
- **WHEN** the extension says its data changed
- **THEN** the cards in view show the new pieces without a reload, and the grid stays where it is

### Requirement: Colours on the map
An extension SHALL be able to give a colour for a slide or a pile on the map. When several
extensions give one for the same box, the box SHALL show each in equal parts, in the order the
extensions were installed.

#### Scenario: Two extensions, one slide
- **WHEN** two extensions each give a colour for slide `2:04`
- **THEN** its box on the map is half one colour and half the other

### Requirement: Filters
An extension SHALL be able to name the slides it lets through. The grid SHALL show the slides
that the search and every installed extension let through. When a filter leaves nothing and no
query is typed, the grid SHALL say the sentence that filter gave.

#### Scenario: Filter and search
- **WHEN** an extension lets through `1:02` and `2:05` and the reader searches a word that only
  `2:05` and `3:01` hold
- **THEN** the grid shows `2:05`

### Requirement: The bar under the toolbar
An extension SHALL be able to own a section of the bar under the toolbar and draw into it. The
bar SHALL show while it is open and a section has something to show or the host put content into
a slot of the bar. For an extension with the id `x` the bar SHALL offer the slots `x-start`
before its sections and `x-actions` at its end. With several sections each SHALL be a named
group, in the order the sections ask for and else in the order installed. `barOpen` and
`bartoggle` SHALL work as before. A panel opened from the bar SHALL close when the bar closes.

#### Scenario: Two sections
- **WHEN** two installed extensions both have something to show
- **THEN** the bar holds two groups, each with its name, and the toolbar button shows both icons
  with their numbers

#### Scenario: Host content
- **WHEN** an extension with the id `marks` is installed and the page appends an element with
  `slot="marks-actions"`
- **THEN** the element shows at the end of the bar

### Requirement: Panels
An extension SHALL be able to show a panel of its own in the row of popovers. Escape and a
press in the grid SHALL close it, and focus SHALL return to where it was when the panel opened.
The press that closes it, or that closes a menu the extension draws and closes itself (known by
the `aria-expanded` of its button), SHALL do nothing else in the grid. An extension SHALL be
able to add rows to the table of keys in "About this PDF" (`keys`).

#### Scenario: Open and Escape
- **WHEN** a piece opens the extension's panel and the reader presses Escape
- **THEN** the panel is gone and the piece has the focus

### Requirement: Contributions to the lightbox
An extension SHALL be able to draw into the header of the lightbox for the slide shown, to draw
a layer over the slide, to name another slide of another open PDF to show in its place, and to
take keys while the lightbox is open. While another slide is shown in its place the lightbox
SHALL show no links and no selectable text. The extension SHALL be able to have that other
slide made ready before it is shown, to draw beside the count of steps, to give the slide's
frame a class name, and to learn that the lightbox closed. The presentation on the full screen
SHALL show neither another slide nor a layer over the slide.

#### Scenario: Another picture
- **WHEN** an extension names the earlier version of the slide shown
- **THEN** the lightbox shows that version in place of the slide

### Requirement: What an extension may ask of the viewer
An extension SHALL be able to read the open document's model, the slides in the grid in order
and the selection; to select slides, scroll to a slide, open a slide in the lightbox, show a
note, fire an event on the element, keep small values in the browser under its id, and open
another PDF beside the one shown to read its model, its text, picture signatures and page sizes.
It SHALL also be able to read which slide is at the top of the view, to have a slide scrolled
into view once the grid is drawn anew, to take the markup of the viewer's icons, and to learn
that the reader or a link went elsewhere. A filter SHALL be switched off when the viewer has
to show a slide it hides.
It SHALL address slides by their index in the model and a step, never by a page number.

#### Scenario: A second PDF
- **WHEN** an extension opens another PDF by its address
- **THEN** it gets that PDF's model and can read the text of its slides, and the grid still
  shows the first PDF

### Requirement: The contract names no UI library
The types an extension is written against SHALL NOT name a type of a UI library. The viewer
SHALL hand an extension plain elements to draw into and SHALL take plain objects from it.

#### Scenario: Checked
- **WHEN** the tests run
- **THEN** a test fails if the file that defines the contract imports anything but the document
  model's types

### Requirement: Dependency rules
The pure logic SHALL import no UI or PDF library. The viewer element SHALL NOT import an
extension or the watch part. An extension and the watch part SHALL import, of the viewer, only
the contract's types. A test SHALL fail on the first import that breaks a rule and name it.

#### Scenario: A forbidden import
- **WHEN** a file of the viewer imports a file of the marks extension
- **THEN** `npm test` fails and names both files

### Requirement: An extension says what the PDF lacks for it
An installed extension SHALL be able to name features of its own that the PDF shown cannot
give, each with what the reader would get, why the PDF does not give it, and optionally a
prompt for an assistant that can supply it. The viewer SHALL list them in "About this PDF",
among what else a PDF can carry, under the extension's id, after its own entries, and SHALL offer to
copy such a prompt. The viewer SHALL ask again when the document changes. An extension SHALL
NOT get a control in the toolbar for this. Nothing SHALL be shown for an extension that is not
installed.

#### Scenario: Listed
- **WHEN** an installed extension names one feature that the PDF shown cannot give
- **THEN** "About this PDF" lists the feature with its reason under the extension's id

#### Scenario: With a prompt
- **WHEN** the extension gives a prompt for that feature and the reader presses "Copy prompt"
  beside it
- **THEN** the clipboard holds the extension's text

#### Scenario: Not installed
- **WHEN** no extension is installed and the PDF has sections, steps, links and tags
- **THEN** nothing is marked as missing and "About this PDF" lists nothing of the kind

#### Scenario: Data from the host
- **WHEN** an extension that gets its data from the host is installed and has no data
- **THEN** it is not listed as missing

### Requirement: A host page can offer the sections dialog itself
The element SHALL say through a read-only property what its dialog for sections offers at the
moment (to add sections, to paste a waited-for answer, to change them, or nothing), and SHALL
open that dialog through a method. With the attribute `host-sections` the element SHALL NOT
show its quiet "Sections" button; the button that says sections are missing SHALL stay. With
the attribute `host-saves`, or the property `hostSaves`, the page SHALL be able to give one
sentence that says how it keeps sections that were added: the dialog SHALL then say this
sentence in the place of its own words about saving, SHALL offer no "Save as file", and the
note after sections were added SHALL end with it.

#### Scenario: Opened by the host
- **WHEN** a PDF with pasted sections is shown with `host-sections` and the page calls
  `openSections()`
- **THEN** the toolbar has no "Sections" button, the dialog opens, and the method returns true

#### Scenario: Kept by the host
- **WHEN** a PDF with pasted sections is shown with `host-saves="This page keeps them with the
  PDF."`
- **THEN** the dialog says that sentence after "They are not in the PDF.", and holds no "Save
  as file"

### Requirement: Contributions to the table of contents
An extension SHALL be able to draw at the foot of the table of contents, and to draw the
entries of the table of contents in the place of the viewer's own for as long as it says so.
It SHALL be able to say that it offers the way to change sections itself; the viewer SHALL then
not draw its own entry for that at the foot. It SHALL be able to say, for the PDF shown, that
sections can be made by hand and what begins that: the dialog for sections then first offers
both ways (see `missing-structure`), and calls it once it has closed for that way. It SHALL be able to open and close the table of
contents. Without such an extension the table of contents SHALL be as before.

#### Scenario: A foot
- **WHEN** an extension that draws a button at the foot is installed and the table of contents
  is opened
- **THEN** the button stands below the entries, and is gone when the extension is taken off

#### Scenario: Its own entries
- **WHEN** the extension says that it draws the entries
- **THEN** its entries stand in the place of the viewer's, and the viewer's come back when it
  says so no longer

### Requirement: A button of its own in the toolbar
An extension SHALL be able to put one button with an icon and a word into the toolbar,
such as the way into a mode of its own. It SHALL give the word, which is the button's accessible
name and shows where the reader switched words on (see `navigation`), the icon, optionally what a
resting pointer is told (else the word), optionally whether the button is drawn as pressed now,
and what a press does; and it MAY ask for the place beside the table of contents (`place:
'contents'`), for what works on the headings. The viewer SHALL draw it there, else after its
tools for the view (see `navigation`, "Order of the toolbar"), while a PDF is shown, SHALL
say with `aria-pressed` what the extension says, and SHALL give it the test id `<id>-tool`. Without
such an extension
the toolbar SHALL be as before.

#### Scenario: A mode
- **WHEN** an extension with the id `edit` gives such a button "Edit" that says it is pressed
  while its mode is on, and the reader presses it
- **THEN** the toolbar holds "Edit" after its own tools for the view, or beside the table of
  contents where it asks for that, found by the test id `edit-tool`, and it is marked as
  pressed until it is pressed again

### Requirement: A button on a heading row
A piece that an extension gives for a heading row at the row's edge SHALL be drawn at the end
of the row, outside the control that folds the section, and MAY be a button. Pressing it SHALL
NOT fold or open the section.

#### Scenario: Pressed
- **WHEN** an extension gives such a piece with an action and the reader presses it
- **THEN** the action runs and the section stays as it was

### Requirement: A section of the bar that shows always
An extension SHALL be able to mark its section of the bar under the toolbar as one that shows
for as long as it has something to show, whether or not the reader has the bar open. Such a
section SHALL have no share in the toolbar button of the bar, and where it alone shows, the
bar SHALL be named by it.

#### Scenario: Bar closed
- **WHEN** an extension has such a section with something to show and the reader has not
  opened the bar
- **THEN** the section shows under the toolbar, and the toolbar holds no button for it

### Requirement: Another outline for a PDF shown, in place
An extension SHALL be able to give one of the PDFs shown another outline, and in an overview of
several another title, or to give it its own bookmarks back. The viewer SHALL build its
headings anew from what it has read, SHALL keep the pages in view, SHALL keep folded the
sections that were folded (a heading is the same one by its turn among the headings of its
slide, whatever it is called now), and SHALL NOT open a PDF again. The element's properties SHALL then say the new state. For each PDF shown an extension
SHALL be able to read its file name, its page count, whether its headings were given from
outside the PDF, and its model as when it is shown alone.

#### Scenario: One of three
- **WHEN** an extension gives the second of three PDFs another outline while the third is in view
- **THEN** the headings of the second are the new ones, the third is still in view, and no PDF
  was fetched again

### Requirement: Contributions to the tags
An extension SHALL be able to say that tags can be added; the viewer SHALL then show the tag
button also for a PDF without tags, whose panel says that there are none. It SHALL be able to
draw at the foot of the tag panel; a press there SHALL close the panel, as what stands at its
foot leads out of it. It SHALL be able to say that, for as long as it says so, every card shows
the edge of all its tags, as for pinned ones. It SHALL be able to give its own way to ask an
assistant for tags: the viewer's dialog for sections SHALL then hold the switch "Sections |
Tags", whose "Tags" closes that dialog and calls the extension. An extension with that way SHALL
also be able to say what begins adding tags by hand; the tag panel SHALL then offer both ways,
"By hand" and "With AI", which close the panel and call the extension.
Without such an extension the tag button and the panel SHALL be as before.

#### Scenario: A foot
- **WHEN** an extension that draws a button at the foot of the tag panel is installed and the
  panel is opened
- **THEN** the button stands below the chips, and is gone when the extension is taken off

### Requirement: Tags for a PDF shown, in place
An extension SHALL be able to give one of the PDFs shown other tags for its pages, in the call
that gives it another outline and title. The viewer SHALL build its model anew from what it has
read, SHALL keep the pages in view, the pins and the query, and SHALL NOT open a PDF again. The
element's properties SHALL then say the new state. For each PDF shown an extension SHALL be
able to read the tags given for its pages and the tags the PDF brings.

#### Scenario: One of three
- **WHEN** an extension gives the second of three PDFs a tag while the third is in view
- **THEN** the chip counts its pages, the third is still in view, and no PDF was fetched again

### Requirement: A tap that selects
An extension SHALL be able to say that, for as long as it says so, a tap with a finger on a
card selects or deselects it instead of enlarging the page. When it says so no longer, and
without such an extension, a tap SHALL enlarge unless pages are selected (see capability
slide-grid, selecting pages by touch). While it says so, a long press SHALL add nothing: no
panel opens and no hint is shown.

#### Scenario: While it says so
- **WHEN** the extension says so and the reader taps two cards
- **THEN** both are selected and no page was enlarged

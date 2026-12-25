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
show its quiet "Sections" button; the button that says sections are missing SHALL stay.

#### Scenario: Opened by the host
- **WHEN** a PDF with pasted sections is shown with `host-sections` and the page calls
  `openSections()`
- **THEN** the toolbar has no "Sections" button, the dialog opens, and the method returns true

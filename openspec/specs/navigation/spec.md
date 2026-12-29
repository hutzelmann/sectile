# navigation Specification

## Purpose

Helps the reader keep their bearings and move around a deck of several hundred slides: where they
are, where to jump, how to link to one slide, and how to fold sections away.

## Requirements

### Requirement: Sticky heading bar
While the grid scrolls, a bar at its top SHALL show the heading path of the first visible tile:
the whole path where it fits, and else its last heading alone, never a path of cut names.

#### Scenario: Scrolling into a section
- **WHEN** the reader scrolls until the first visible tile lies in section "2. Terminology" of
  chapter "1. Introduction"
- **THEN** the bar shows "1. Introduction > 2. Terminology"

#### Scenario: A path longer than its room
- **WHEN** the path of the section in view does not fit into the room the toolbar has for it
- **THEN** the bar shows the last heading of the path alone, ending in dots where that alone does
  not fit; the whole path is in the tooltip, and every heading of it is a button for a screen
  reader and the keyboard

### Requirement: Table of contents
A panel that the reader can open and close SHALL list the headings with their nesting. Activating
an entry SHALL scroll the grid to that heading. The entry of the section in view SHALL be marked.
Opening the panel SHALL move keyboard focus into it. Because the grid holds only the headings
near the viewport, the panel is the complete list of headings for assistive technology. Its
button in the toolbar has the word "Contents" (see "Words on buttons") and the accessible name
"Table of contents".

#### Scenario: Jump to a chapter
- **WHEN** the reader opens the panel and activates "5. Wrap-Up"
- **THEN** the grid scrolls so that this heading is at the top

### Requirement: Deep links by page label
The page address SHALL be able to carry a page label in its fragment in the form `#p=<label>`.
Opening such an address SHALL scroll to that slide and mark it with a ring in a colour of its own;
the mark SHALL go when the reader selects a slide. When a label occurs more than
once, the link SHALL resolve to its first occurrence. An unknown label SHALL leave the grid at its
start and show a short note.

#### Scenario: Opening a link
- **WHEN** the page is opened with `#p=2:14`
- **THEN** the grid scrolls to the tile `2:14` and marks it

#### Scenario: Unknown label
- **WHEN** the page is opened with `#p=99:99` and no slide has that label
- **THEN** the grid shows its start and a note says the slide was not found

### Requirement: Getting the link of a slide
Each tile and the lightbox SHALL offer to copy the link of their slide and SHALL confirm the copy
where the reader can see it. While the lightbox is open, the page address SHALL carry the label of
the slide shown, without adding entries to the browser history; when the lightbox closes, that
label SHALL leave the address again.

#### Scenario: Copying a link
- **WHEN** the reader chooses "copy link" on the tile `2:14`
- **THEN** the clipboard holds the page address ending in `#p=2:14`

#### Scenario: Copying in the lightbox
- **WHEN** the reader chooses "copy link" in the lightbox on `0:04`
- **THEN** a note over the slide says that the link to slide `0:04` was copied

#### Scenario: Lightbox closed
- **WHEN** the reader opens `2:14`, closes the lightbox and reloads the page
- **THEN** no slide is marked

#### Scenario: Address follows the lightbox
- **WHEN** the reader opens `2:14` and steps to `2:15`
- **THEN** the page address ends in `#p=2:15`

### Requirement: Copy link on a tile only with hover or focus
A tile SHALL show its copy-link offer only while a pointer that can hover is on the tile or the
offer has keyboard focus. Where no input can hover, tiles SHALL show no copy-link offer, and a tap
on any part of a tile SHALL open its slide; the lightbox SHALL still offer to copy the link.

#### Scenario: Touch screen
- **WHEN** the viewer with deep links is shown on a screen that can only be touched
- **THEN** no tile shows its copy-link offer
- **AND** a tap on the top right corner of the tile `0:02` opens `0:02` in the lightbox
- **AND** the lightbox offers "copy link"

#### Scenario: Pointer on a tile
- **WHEN** a mouse points at the tile `0:04`
- **THEN** the tile `0:04` shows its copy-link offer and no other tile does

### Requirement: Map of the deck
The viewer SHALL be able to show a narrow map at its right edge: a picture of the whole grid as it
is laid out, with a bar for each heading (longer and stronger for higher levels), a small box for
each tile and an outline for each placeholder. The map shows shape only, not the content of
slides. A frame in the map SHALL mark the part of the grid that is visible and SHALL follow
scrolling. The whole grid SHALL always fit the height of the map; a short grid keeps its
proportions.

#### Scenario: Position in the deck
- **WHEN** the reader scrolls to the middle of the deck
- **THEN** the frame in the map stands at the middle of the picture

### Requirement: Map under a search
While a search filters the grid, the map SHALL still show the whole deck. Slides that match SHALL
keep their colour; slides that do not SHALL be drawn as faint shades, so the reader sees where in
the deck the matches lie. The frame SHALL then span from the first to the last slide visible in
the grid. A click or drag in the map SHALL bring the match nearest to that place into view.

#### Scenario: Where the matches lie
- **WHEN** a query matches one slide in chapter 2 and one in chapter 3
- **THEN** the map shows all chapters at their full size, with two slides in full colour and the
  rest as shades

#### Scenario: Click near a match
- **WHEN** the reader clicks in the map near the end of the deck while a search is active
- **THEN** the grid shows the match that lies nearest to that place

### Requirement: Navigating with the map
A click in the map SHALL bring that part of the grid into view, centred on the click. Dragging the
frame SHALL scroll the grid along.

#### Scenario: Click
- **WHEN** the reader clicks in the map at 60 % of the picture's height
- **THEN** the grid shows that part of the deck and the frame is centred on the click

#### Scenario: Drag
- **WHEN** the reader drags the frame upwards
- **THEN** the grid scrolls towards the start

### Requirement: Map can be switched off
The switch "Map beside the pages" in the settings SHALL switch the map on and off, and the
choice SHALL be remembered for the next visit in the same browser. Without an earlier choice
the map SHALL be on. The host page SHALL be able to set what the viewer starts with by the
attribute `minimap`. The toolbar SHALL have no button for the map. A viewer narrower than 640 px, the
width below which the toolbar has two rows, SHALL show neither the switch nor the map, whatever
was chosen, and the table of keys and of what a finger does SHALL name no map; the choice SHALL
hold again once the viewer is wide. The map SHALL be hidden from assistive technology and take no keyboard focus, since it
repeats what scrolling and the table of contents offer.

#### Scenario: Switched off and back
- **WHEN** the reader switches the map off in the settings and reloads the page
- **THEN** the map is still off, the grid uses the freed width, and the switch brings it back

#### Scenario: Narrow viewer
- **WHEN** a viewer with the map on becomes 639 pixels wide, or opens 390 pixels wide
- **THEN** no map and no switch for it are shown, also where the host page set `minimap="on"`,
  and the pages have the whole width

#### Scenario: Wide again
- **WHEN** that viewer becomes 1280 pixels wide again
- **THEN** the map is back with its switch on; a map that was switched off stays off

### Requirement: Settings
The toolbar SHALL have a gear button "Settings" directly after "About this
PDF". It SHALL open a panel in the row of the other panels, which behaves as they do: it takes
the focus, Escape and its button close it and give the focus back, a press beside it closes it
and does nothing else, and in a narrow viewer it covers the pages, one panel at a time. The
panel SHALL hold a row for each setting, in this order: "Appearance", one choice of three,
"Like the device" (the default), "Light" and "Dark", as a group of radio buttons in which the
arrow keys move and choose; "Line while presenting", a switch for the line of a
presentation, on by default; "Map beside the pages", a switch for the map, on by default; and
"Words on buttons", a switch for the words of the toolbar's buttons (see "Words on buttons"),
off by default. A narrow viewer leaves the last two out. A switch SHALL be a button with the role `switch` that Space
and Enter press. In a narrow viewer the three choices SHALL stand on a line of their own, the
whole width and 40 px high. A setting SHALL apply at once, without a button to save, and SHALL be
remembered in this browser. The host page's attribute (`appearance`, `talk-line`, `minimap`,
`button-words`) SHALL be what the viewer starts with: at loading, and when the attribute changes, it wins over
what is remembered; without it the reader's choice holds, else the default. The reader SHALL
still be able to switch each in the panel, for this visit: no control is disabled, the new
value is remembered as without the attribute, and the next loading starts with the attribute
again. Where a page holds several viewers, shown or
hidden, a setting changed in one, and "Reset settings", SHALL hold in all of them at once.
The attribute `no-settings` of the host page SHALL take the gear and the panel away: the four
attributes are then fixed, as nothing switches them.

"Light" and "Dark" SHALL set the colour scheme of the viewer, whatever the device says: its
toolbar, panels, grid and note, the map, which is drawn anew, the enlarged page and the
presentation, and its dialogs. With "Like the device", and nothing set by the host page, the
viewer SHALL be exactly as without the setting: nothing is set on the element, and it follows
the device. The pages of the PDF SHALL keep their colours, and forced colours of the system
SHALL stay in force.

At its foot the panel SHALL say "Remembered in this browser, with the zoom. They hold nothing
of your PDFs." and offer "Reset settings". That SHALL remove what the viewer itself keeps in
the browser (the settings, the zoom, whether the selection panel and the bar under the toolbar
are open, and that a mouse was told how a page is enlarged), SHALL leave what an extension keeps and
what "Keep on this device" keeps, SHALL apply the defaults at once, and SHALL say "Settings are
reset." in a note that offers nothing to take back.

#### Scenario: The panel
- **WHEN** the reader presses the gear on the fixture deck in a viewer 1280 px wide
- **THEN** the panel opens with the focus and holds the three switches, the sentence and "Reset
  settings", and no button to save; Escape closes it and the gear has the focus

#### Scenario: Like the device
- **WHEN** nothing is chosen, on a light and on a dark device
- **THEN** "Like the device" is chosen, the element has no style of its own and the colour
  scheme `light dark`, and its colours are those of the device

#### Scenario: Chosen
- **WHEN** the reader chooses the scheme the device does not have
- **THEN** toolbar, panel and map have its colours at once, the enlarged page too, and after a
  reload and a change of the device's scheme still; "Like the device" forgets the choice

#### Scenario: Arrows
- **WHEN** the focus is on "Like the device" and the reader presses Right, then Down, Right and Left
- **THEN** "Light" is chosen with the focus, then "Dark", "Like the device" and "Dark" again; no
  page is selected, and Tab goes on to the first switch

#### Scenario: Pages
- **WHEN** the appearance changes
- **THEN** the previews of the pages are the same pixels as before

#### Scenario: Forced colours
- **WHEN** the system forces its colours and the reader chooses "Dark"
- **THEN** the toolbar keeps the forced colour

#### Scenario: A switch
- **WHEN** the reader reaches "Map beside the pages" with Tab and presses Space
- **THEN** the map goes at once, the panel stays open, and after a reload the map is still off

#### Scenario: Words on buttons
- **WHEN** the reader switches "Words on buttons" on, reloads and presses "Reset settings"
- **THEN** the buttons show their words after the reload, and none after the reset; a host
  page's `button-words="on"` is what the viewer starts with

#### Scenario: The line
- **WHEN** the reader switches "Line while presenting" off, reloads and presents
- **THEN** the presentation shows its "Leave" button without the line

#### Scenario: Set by the host
- **WHEN** the host page sets `minimap="off"`, `talk-line="off"` and `appearance="dark"` where
  the browser remembers the map on and "Light"
- **THEN** the viewer is dark without the map, and the controls show that and are enabled; the
  reader switches the map on and chooses "Like the device", which hold while the attributes
  stay; "Reset settings" brings back what the attributes say; with `no-settings` there is no
  gear, panel, switch or choice; without the attribute the reader's choice holds again

#### Scenario: No settings
- **WHEN** the host page sets `no-settings`, `minimap="on"` and `appearance="dark"` while the
  panel is open and the reader had the map off
- **THEN** the gear and the panel are gone, the map is drawn and the viewer is dark

#### Scenario: Reset
- **WHEN** the reader, with a zoom, a hidden map and a switched-off line kept, presses "Reset settings"
- **THEN** the map and the line are on and the zoom is that of a first visit, at once; the
  browser holds none of the viewer's keys, still those of an extension; the note says
  "Settings are reset." and has no "Undo"

#### Scenario: Several viewers
- **WHEN** the web page showed one PDF, shows another, and the reader there chooses "Dark" and
  switches the map and the line off; then opens the first PDF again, and an overview of two PDFs
- **THEN** the viewer kept hidden is dark at once, and each viewer shown has the settings of
  now; "Reset settings" in the overview holds in the single PDF opened next

#### Scenario: Narrow
- **WHEN** the panel is opened by touch in a viewer 390 px wide
- **THEN** it lies over the pages within the width, has one switch and no row for the map, the
  three choices of "Appearance" on one line 40 px high, and opening "About this PDF" closes it

### Requirement: A linked slide stays in view while loading
A slide reached by deep link or by `goTo` while headings are still arriving SHALL stay in view
until the structure is complete or the reader scrolls.

#### Scenario: Deep link into a large deck
- **WHEN** the page is opened with `#p=2:05` and headings above that slide arrive afterwards
- **THEN** the slide `2:05` is still in view when loading has finished

### Requirement: Relations of the selected slides
The viewer SHALL read the links between slides from the PDF, in the background, and SHALL show
for the selected slides which slides they link to and which slides link to them. Slides they link
to SHALL be marked in one colour and with an arrow pointing away, slides that link to them in
another colour and with an arrow pointing back, in the grid and in the map. Links inside one slide
and links between selected slides SHALL NOT count. Web links SHALL NOT count.

#### Scenario: Relations of one slide
- **WHEN** slide `2:02` links to `0:02` and `3:01`, slides `0:06` and `3:02` link to `2:02`, and
  the reader selects `2:02`
- **THEN** `0:02` and `3:01` are marked as linked to, and `0:06` and `3:02` as linking here

#### Scenario: Several slides selected
- **WHEN** the reader selects `2:02` together with `0:06` and `3:02`
- **THEN** only `0:02` and `3:01` are marked, as linked to

#### Scenario: Slide without links
- **WHEN** the reader selects a slide that neither links nor is linked
- **THEN** no slide is marked

### Requirement: Going along the relations
The selection bar SHALL state how many slides the selection links to and how many link to it. A
click on either SHALL bring the next of those slides into view, round and round; with Shift it
SHALL add them all to the selection. The map SHALL show the related slides in the same two
colours as the grid and SHALL NOT draw lines between slides.

#### Scenario: Stepping through the targets
- **WHEN** the selection links to two slides and the reader clicks "links to 2" three times
- **THEN** the first, the second and again the first of them come into view

#### Scenario: Selecting what links here
- **WHEN** the reader Shift-clicks "linked from 2"
- **THEN** those two slides join the selection

### Requirement: Showing the related slides only
When the selection has relations, the selection bar SHALL offer a switch that hides every slide
except the selected ones, the slides they link to and the slides that link to them. Sections left
without a slide SHALL be treated as under a search, and the map SHALL keep the whole deck with the
hidden slides shaded.

#### Scenario: Only the circle of one slide
- **WHEN** `2:02` links to `0:02` and `3:01`, `0:06` and `3:02` link to it, `2:02` is selected and
  the reader turns the switch on
- **THEN** the grid shows these five slides and no other

### Requirement: Related slides only, with search and selection
The switch SHALL combine with a search: a slide is shown when both let it through. Selecting
another slide SHALL move the circle to that slide's relations. Clearing the selection SHALL turn
the switch off, and so SHALL going to a slide that it hides.

#### Scenario: Following a link
- **WHEN** the switch is on and the reader clicks `3:01`
- **THEN** the grid shows `3:01` and the slides related to it

#### Scenario: With a search
- **WHEN** the switch is on and the reader searches for a word that only `2:02` contains
- **THEN** the grid shows `2:02` alone, and clearing the search brings the circle back

#### Scenario: Selection cleared
- **WHEN** the reader clears the selection
- **THEN** all slides are shown again and the switch is off for the next selection

### Requirement: Relations for the host page
The viewer element SHALL offer a method that gives, for a page label, the labels of the slides it
links to and of the slides that link to it.

#### Scenario: Host asks for the links of a slide
- **WHEN** a host page calls `linksOf("2:02")` after the PDF has been read through
- **THEN** it gets `0:02` and `3:01` as targets and `0:06` and `3:02` as sources

### Requirement: Collapsible sections
Activating a heading SHALL hide the tiles and sub-headings below it; activating it again SHALL
show them. Activating the divider of a part SHALL hide its chapters in the same way. One
control in the toolbar SHALL fold more with each use and then open everything: in a deck with
groups or with headings of level 2 or deeper it SHALL first fold all groups and the own slides
of those headings into piles, which puts each section whose slides all lie in piles into a
folder, then fold all sections, then open everything; in a deck whose headings are all of
level 1 it SHALL fold all sections, then open everything. Folding all sections SHALL fold every
chapter and leave the headings of the chapters and the dividers of the parts shown; the control
SHALL NOT fold a part. Opening everything SHALL also open a part that was folded by hand. Its
name SHALL say what the next use does.

#### Scenario: Folding one section
- **WHEN** the reader activates the heading "3. Exam"
- **THEN** its tiles are hidden and the next heading follows directly

#### Scenario: Collapse all
- **WHEN** the reader chooses "collapse all"
- **THEN** only the top-level headings remain visible

#### Scenario: Three steps in a deck with groups
- **WHEN** the reader uses the control three times on the fixture deck
- **THEN** after the first use "Topic 1" and "Topic 2" are piles in the folder of their
  section, the four slides of each other section lie in one pile in its folder, and no section
  has a row of its own; after the second only the top-level headings remain; after the third
  all sections, both groups and all slides are open

#### Scenario: Name says the next step
- **WHEN** the reader uses the control three times on the fixture deck
- **THEN** it is named "Fold sections into piles" before the first use, "Collapse all sections"
  before the second, "Expand all sections" before the third, and "Fold sections into piles" again
  after it

#### Scenario: Deck without groups
- **WHEN** the reader uses the control three times on a deck with chapters and sections and no
  groups
- **THEN** it is named "Fold sections into piles" at first, the first use puts the slides of each
  section into one pile in its folder, with the folders of a chapter side by side, the second
  leaves only the top-level headings, and the third opens everything

#### Scenario: Deck with chapters only
- **WHEN** the reader uses the control twice on the fixture of exercise sheets, whose headings
  are all of level 1
- **THEN** it is named "Collapse all sections" at first, the first use leaves only the
  top-level headings, and the second opens everything

#### Scenario: Some groups folded already
- **WHEN** "Topic 1" is folded by hand and the reader uses the control
- **THEN** "Topic 2" is a pile as well, and both lie in the folder of their section

#### Scenario: A section folded by hand
- **WHEN** a section without groups is folded by hand and the reader uses the control
- **THEN** the groups are folded and that section stays folded on its heading row, with no pile
  and no folder

#### Scenario: A pile opened by hand
- **WHEN** the reader uses the control once, opens the pile of one section, and uses the
  control again
- **THEN** the slides of that section lie in a pile in its folder again

#### Scenario: Three steps in a deck with parts
- **WHEN** the reader uses the control three times on the fixture of parts
- **THEN** it is named "Fold sections into piles", "Collapse all sections" and "Expand all
  sections" in turn
- **AND** after the second use the grid shows the leading slides, the folded heading rows of
  the six chapters and the two dividers, "Part I · Basics" above "1. Principles" and
  "Part II · Practice" above "3. Tools", and nothing else
- **AND** after the third use all chapters, sections, groups and slides are open

#### Scenario: Folding a part by hand
- **WHEN** the reader activates the divider "Part I · Basics" on the fixture of parts
- **THEN** "1. Principles" and "2. Methods" with everything below them are hidden, the divider
  is marked as collapsed, and the divider "Part II · Practice" follows it
- **AND** activating it again shows them as they were

#### Scenario: A part folded by hand, then the control
- **WHEN** the reader folds "Part I · Basics" by hand and uses the control until it has opened
  everything
- **THEN** "Part I · Basics" is open, and "1. Principles" and "2. Methods" are shown

### Requirement: Programmatic navigation
The viewer element SHALL offer a method to go to a slide by page label. It SHALL fire a `loaded`
event when the slides are known and shown, and a `ready` event once the structure of the PDF,
including all headings, is available.

#### Scenario: Title on a slow connection
- **WHEN** a large deck is opened over a slow connection by the standalone page
- **THEN** the browser tab shows the title of the PDF as soon as the first slides appear

#### Scenario: Host jumps to a slide
- **WHEN** a host page calls `goTo("2:14")` after `ready`
- **THEN** the grid scrolls to the tile `2:14`

### Requirement: Order of the toolbar
The toolbar SHALL hold, from the left: what a host page puts at its start (on the web page "All
PDFs", the list of what is open and "Add PDFs"); the table of contents, then the button for
sections where there is one ("Add sections", "Paste the answer" or "Sections"), then the buttons
that extensions ask to have there, such as "Edit"; the section in view, with the button of the
selection at its end; the search box and the tag button; the zoom control, the fold button, the
button of the bar, the button for the overlay steps and the other buttons of extensions; a thin
line; "Download", "About this PDF" and "Settings". A viewer narrower than 640 px SHALL keep that
order, have no line, and put the section in view after "Settings", in the room the last row
leaves; where it offers "Add sections" or "Paste the answer" it SHALL leave out the control of
the table of contents that stands for missing sections. Tab and a screen reader SHALL go through the controls in the order in which they stand.
Neither selecting a page nor beginning to edit SHALL move a button that stands there.

#### Scenario: From the left
- **WHEN** the web page shows the fixture deck 1600 px wide
- **THEN** the toolbar reads "All PDFs", "Add PDFs", the contents, "Edit", the section in view,
  search, tags, zoom, fold, steps, "About this PDF" and "Settings"

#### Scenario: Nothing moves
- **WHEN** the reader selects a page, or presses "Edit"
- **THEN** every button of the toolbar stands where it stood, those of the selection aside

### Requirement: Host controls at the start of the toolbar
The viewer SHALL let a host page put its own controls at the start of the toolbar, before the
button of the table of contents. The toolbar SHALL keep its height.

#### Scenario: A link at the start
- **WHEN** a host page puts a link into the viewer's place at the start of the toolbar
- **THEN** the link stands left of the button of the table of contents, as high as the other
  buttons, and the toolbar is as high as without it

### Requirement: Words on buttons
By default no button of the toolbar SHALL show a word: each is an icon, with an accessible name
and a tooltip that say what it is. So are the buttons of extensions, such as "Edit", the buttons
"Add sections", "Paste the answer" and "Sections", and those a page of this project puts at the
start of the toolbar ("All PDFs", "Add PDFs", a link back). What is content SHALL stay text: the
name of the PDF or group that is open in its list, the section in view, numbers such as that of
the selected pages, and the dot of work not saved. While an answer is waited for, the button
for sections SHALL have an icon of its own, that of pasting.

The reader SHALL be able to switch the words on (see "Settings"). Then every button that has a
word SHALL show it beside its icon: "Contents", "Add sections" (or "Paste the answer",
"Sections"), "Tags", the word of the fold button, "Steps", "About", "Settings", "Download",
"Edit" and those of the page. The buttons that are parts of a control have none: those in the
search box and the two of the zoom control; nor has a button that shows a number for the
selection or the bar. The words SHALL show all or none: where they do not all fit on one row,
and in a narrow viewer, none shows. "Fit" means that the toolbar has one row and the section in
view, with the button of the selection, keeps 120 px. For the words the search box SHALL get
narrower, down to 180 px, and the zoom slider SHALL shrink and, where that is not enough, go,
its two buttons staying; where that is not enough either, the buttons with words SHALL stand
closer, those of the page too (the element then has the attribute `data-snug`): fonts differ in
width. All of this before the words go. While the search box is narrower than 250 px
it SHALL say its count short, as in a narrow viewer. While "Words on
buttons" is on and the words do not fit, Settings SHALL say under the switch "The window is too
narrow for them now."; it SHALL say nothing there while the switch is off or the words show. Which words show SHALL NOT depend on the
section in view. What fits SHALL be measured anew when a control of the host page changes its
size, such as when the name of what is open is filled in. The accessible names and the tooltips
SHALL be the same with and without words, and the toolbar SHALL be as high.

The word of the fold button SHALL say what the next press does, as its name does: "Fold" (into
piles), "Collapse" (all sections) or "Expand" (all), and the button SHALL keep its width while
the word changes. While the words show, the element SHALL have the attribute `data-words`, by
which a host page can show those of its own controls.

#### Scenario: No word by default
- **WHEN** the web page shows a PDF 1600, 1280, 900 or 390 px wide, with or without sections,
  several PDFs, or while editing
- **THEN** no button of the toolbar shows a word, and each has an accessible name and a tooltip

#### Scenario: All or none
- **WHEN** the words are switched on and the viewer gets narrower step by step
- **THEN** at each width either every button with a word shows it, on one row, or none does,
  and in a viewer 390 px wide none does

#### Scenario: No room
- **WHEN** the words are switched on in a viewer too narrow for them and the reader opens
  Settings
- **THEN** the switch is on and says below that the window is too narrow for them now; the
  sentence goes when the window gets wide enough or the switch is off

#### Scenario: Room from the search box and the slider
- **WHEN** the words are switched on, on the web page 1280 px wide with one PDF, and the reader
  searches
- **THEN** the words show on one row, the search box is at least 180 px wide and says its count
  short, with room for the typed words

#### Scenario: Closer before none
- **WHEN** the words are switched on and the viewer gets narrower until no word shows
- **THEN** at the narrowest width with words the buttons stand closer, and in a wide window
  they do not

#### Scenario: Switched
- **WHEN** the reader switches "Words on buttons" on, on the web page 1600 px wide
- **THEN** the words show at once, those of the page too, the toolbar is as high as before, and
  a PDF opened next has them too

#### Scenario: Steady while scrolling
- **WHEN** the words show and the reader scrolls to a section of another name
- **THEN** the same words show

#### Scenario: The next press
- **WHEN** the words show and the reader presses the fold button three times
- **THEN** its word was "Fold", then "Collapse", then "Expand", and is "Fold" again; the button
  for the overlay steps stood at the same place throughout

#### Scenario: Controls of a host page
- **WHEN** a page puts its own buttons into the toolbar and the viewer is 1280 px wide, with
  one PDF or several, while editing, or with "Add sections" shown
- **THEN** the toolbar has one row and no control lies on another

### Requirement: Tools a finger can hit
Where the pointer is a finger, the tools of the toolbar and the controls a host page puts at
its start SHALL be 40 px wide and high, a tool that shows its word 40 px high, and the search box 40 px
high. With a mouse the toolbar SHALL keep its compact size.

The same rule SHALL hold for every other button of the viewer, and it SHALL be one rule in one
place: a button has one of three heights (a tool of the toolbar 34 px, a small button 28 px, a
large button over a page 44 px), and where the pointer is a finger the first two are 40 px. So
the buttons in the search box, in the lines under the toolbar, in the panels, in the note, in
the dialog for an assistant and in the head of the enlarged page, the chips of the tags with
their pins, the entries of the table of contents and the names of the chapters in "About this
PDF" SHALL be at least 40 px high there, and the cross of a dialog 44 px. What keeps its size
in its row (the pencil at a heading, a heading between the pages, a line
that folds in a panel) SHALL take the finger on at least 40 px around it, in height at least.
The name on a pile and the name on a group of pages lie on their pages and SHALL keep their
size, so that they take no tap from a page.

#### Scenario: A touch screen
- **WHEN** the viewer is shown where the pointer is a finger
- **THEN** every tool of the toolbar is 40 px high and the search box is 40 px high

#### Scenario: The small buttons on a touch screen
- **WHEN** the reader searches, edits, opens the tags, the dialog for an assistant and a page
  where the pointer is a finger
- **THEN** the cross and the options in the search box, "Tag", "Ask an assistant", "Done" and
  "Undo", the chips with their pins, the cross of the dialog, the entries of the table of
  contents, and "Present" and the cross of the enlarged page are each at least 40 px wide and
  high, and the pencil at a heading takes a finger 19 px beside it

#### Scenario: Headings and "About this PDF" on a touch screen
- **WHEN** the reader taps 19 px above or below the middle of a heading between the pages, of
  the name of a chapter in "About this PDF" or of the line that folds below them, where the
  pointer is a finger
- **THEN** the tap is taken by that heading, name or line

### Requirement: Folding all keeps the place
Folding slides into piles SHALL keep the row at the top of the grid where it is: a slide that
goes into a pile SHALL leave that pile at its height. Opening everything after all sections were
folded SHALL bring back the slide that stood at the top of the grid before they were folded, at
the same height, unless the reader has scrolled or folded something by hand since.

#### Scenario: Groups folded in place
- **WHEN** the row that holds `1:10` is at the top of the grid and the reader folds slides into
  piles
- **THEN** the pile of "Topic 1" stands at the height where `1:10` stood

#### Scenario: Own slides folded in place
- **WHEN** the row that holds `2:06` is at the top of the grid and the reader folds slides into
  piles
- **THEN** the pile of the section "2. Tidal Modelling part 2" stands at the height where
  `2:06` stood

#### Scenario: Round trip
- **WHEN** the reader scrolls until `2:05` is at the top of the grid and uses the control three
  times
- **THEN** `2:05` is at the top of the grid again

#### Scenario: Scrolled in between
- **WHEN** everything is folded in a low window, the reader scrolls down the chapter headings
  and opens everything
- **THEN** the heading that stood at the top of the grid still stands there

### Requirement: Jump to a group
Activating a group in the table of contents or in the heading bar SHALL scroll the grid so that
the row in which the group starts is at the top, and SHALL mark the group's surface with a ring
in the colour that marks a slide reached by a link; for a group in a section's folder its pile
SHALL be ringed. The ring SHALL go when the reader selects a slide or jumps to another heading.
A folded section or chapter above the group SHALL open.

#### Scenario: Jump from the table of contents
- **WHEN** the reader opens the table of contents of the fixture deck and activates "Topic 2"
- **THEN** the row that holds `1:12` is at the top of the grid, the surface of "Topic 2" has a
  ring and the surface of "Topic 1" has none

#### Scenario: Ring goes with a selection
- **WHEN** the reader then clicks a slide
- **THEN** no group has a ring

#### Scenario: Ring moves with the next jump
- **WHEN** the reader then activates "Topic 1" in the table of contents
- **THEN** only the surface of "Topic 1" has a ring

#### Scenario: Group in a folded section
- **WHEN** the section that holds "Topic 2" is folded and the reader activates "Topic 2" in the
  table of contents
- **THEN** the section is open and "Topic 2" is ringed

#### Scenario: Group in a folder
- **WHEN** the reader folds slides into piles on the fixture deck and activates "Topic 2" in the
  table of contents
- **THEN** the row that holds the pile of "Topic 2" is at the top of the grid, that pile has a
  ring, and its section still lies in its folder

### Requirement: Groups in the map
The map SHALL show groups as the grid lays them out: their tiles side by side, the lanes above
rows that have them, a short bar above the first tiles of each group, as long as that part of
the group, and an outline for the stub of a folded group and for a pile without a name. It SHALL
show the folder of a section with a bar above its first piles, as long as that part. The map's
tooltip SHALL name the group under the pointer, over a pile without a name its heading, and over
a folder's tab its section.

#### Scenario: Section with groups
- **WHEN** the fixture deck is shown at five tiles per row with the map on
- **THEN** the map shows the four slides of "Topic 1" and "Topic 2" as four boxes in one row,
  with a bar above the first two and a bar above the last two

#### Scenario: Tooltip beside another group
- **WHEN** the pointer is over the boxes of "Topic 2" in the map
- **THEN** the tooltip reads "Topic 2", not "Topic 1"

#### Scenario: Pile in the map
- **WHEN** the reader folds slides into piles on the fixture of groups with the map on, and the
  pointer is over the outline of the pile of "1.3 Summary" in the map
- **THEN** the map shows one outline for it and no box for `1:27` to `1:32`, and the tooltip
  reads "1.3 Summary"

#### Scenario: Folders in the map
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row,
  with the map on
- **THEN** the map's first row shows one box and four outlines with a bar above the four, and
  its second row four outlines with one bar above the first three and one above the fourth

### Requirement: Contents entries show the size of their section
Each heading entry of the table of contents SHALL show at its right end the number of slides
below the heading, sub-sections included: the same number as beside the heading in the grid.
The number SHALL NOT be part of the entry's accessible name. It SHALL describe the whole PDF,
whatever is searched or folded. An entry of a part of a page SHALL keep its page label instead.
The panel SHALL hold no totals.

#### Scenario: Chapter and sections
- **WHEN** the reader opens the table of contents on the fixture deck
- **THEN** "0. Organization" shows 13 and "1. Organization part 1" shows 4, at the right end of
  their entries
- **AND** the accessible names of the entries are their titles alone

#### Scenario: Under a search
- **WHEN** the reader searches for "Keelboat" on the fixture deck
- **THEN** the dimmed entry "0. Organization" still shows 13, and "2. Tidal Modelling", which
  holds the match, shows 13

#### Scenario: Exercise sheet
- **WHEN** the reader opens the table of contents on the exercise sheet fixture
- **THEN** each entry of a problem shows its page label and no count

### Requirement: Jump to a section in a folder
Activating a section that lies in a folder, in the table of contents or in the heading bar, SHALL
scroll the grid so that the row in which its folder starts is at the top, and SHALL ring the
folder as a group's surface is ringed. The section SHALL stay in its folder.

#### Scenario: Jump from the table of contents
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row,
  and activates "1.3 Summary" in the table of contents
- **THEN** the row that holds the folders of "1.2 Case Studies" and "1.3 Summary" is at the top
  of the grid, the folder of "1.3 Summary" has a ring, the folder of "1.2 Case Studies" has
  none, and no `h2` row is shown

### Requirement: Parts in the table of contents
The table of contents SHALL list a part before its chapters, as a label in small capitals in
the muted text colour, without a chapter's colour. The indent of an entry SHALL follow its rank:
all chapters SHALL have the same indent, whether they stand at the top of the outline or in a
part, and so SHALL all sections. The entry of a part SHALL have the indent of a chapter.
Activating the entry of a part SHALL scroll the grid so that its divider is at the top.

#### Scenario: Chapters align
- **WHEN** the reader opens the table of contents of the fixture of parts
- **THEN** the titles of "0. Organization", "1. Principles" and "5. Wrap-Up" start at the same
  distance from the left edge, and so do those of "0.1 Contact" and "1.1 Terms", further right

#### Scenario: Entry of a part
- **WHEN** the reader opens the table of contents of the fixture of parts
- **THEN** "Part I · Basics" stands between "0.2 Exam" and "1. Principles", at the indent of a
  chapter, with the number of its slides, 14

#### Scenario: Jump to a part
- **WHEN** the reader activates "Part II · Practice" in the table of contents
- **THEN** the divider "Part II · Practice" is at the top of the grid, with the heading row of
  "3. Tools" below it

#### Scenario: Jump into a folded part
- **WHEN** "Part I · Basics" is folded and the reader activates "2.1 Reviews" in the table of
  contents
- **THEN** "Part I · Basics" is open and the heading "2.1 Reviews" is at the top of the grid

#### Scenario: Deck without parts
- **WHEN** the reader opens the table of contents of the fixture deck
- **THEN** its entries have the indents they had by depth

### Requirement: Parts in the heading bar
The heading bar SHALL name the part of the first visible tile before its chapter. For a tile of
a chapter that lies in no part the path SHALL start with the chapter.

#### Scenario: In a part
- **WHEN** the reader scrolls the fixture of parts until `1:03` is the first visible tile
- **THEN** the bar shows "Part I · Basics > 1. Principles > 1.1 Terms"

#### Scenario: Outside the parts
- **WHEN** the reader scrolls the fixture of parts until `5:02` is the first visible tile
- **THEN** the bar shows "5. Wrap-Up > 5.1 Review"

### Requirement: Parts in the map
The map SHALL show the divider of a part as a bar across its full width in the muted text
colour, between the stretches of the chapters before and after it. The length and strength of
the bars of the other headings SHALL follow their rank. The map's tooltip SHALL name the part
when the pointer is over its bar.

#### Scenario: Deck with parts
- **WHEN** the fixture of parts is shown with the map on
- **THEN** the map shows two bars across its full width, one between the stretches of
  "0. Organization" and "1. Principles" and one between those of "2. Methods" and "3. Tools"

#### Scenario: Same bars for chapters
- **WHEN** the fixture of parts is shown with the map on
- **THEN** the bars of "0. Organization" and "1. Principles" have the same length, and those of
  "0.1 Contact" and "1.1 Terms" have the same, shorter length

### Requirement: Links inside a host page's fragment
With deep links on and the link fragment set to `query`, the fragment of the page address up to
its first question mark SHALL be the host page's: the viewer SHALL neither read nor change it.
The viewer SHALL read and write the slide and the selection after that question mark, in the
form they have in a fragment of its own, and SHALL write no question mark when it has nothing
to say. Links to a slide SHALL hold the host's part as it stands.

#### Scenario: Selection beside the place of a host
- **WHEN** the host fixture is open at `#deck/deck.pdf/0:01` and the reader selects `0:02` to
  `0:04`
- **THEN** the address ends in `#deck/deck.pdf/0:01?sel=0:02-0:04`, without a new entry in the
  browser history

#### Scenario: The host moves on
- **WHEN** the host then changes its part to `deck/deck.pdf/1:01`, keeping what follows the
  question mark, and the reader selects another slide
- **THEN** the address holds `#deck/deck.pdf/1:01?sel=` and the new selection

#### Scenario: Nothing selected
- **WHEN** the reader clears the selection
- **THEN** the address ends in `#deck/deck.pdf/1:01`

#### Scenario: Address of a host with a selection
- **WHEN** the host fixture is opened with `#deck/deck.pdf/0:01?sel=1:02-1:04,2:01`
- **THEN** those four slides are selected and `1:02` is in view

#### Scenario: The host's part is not read
- **WHEN** the host fixture is opened with `#sel=1:02`
- **THEN** nothing is selected

#### Scenario: Link to a slide in a host
- **WHEN** the host fixture is open at `#deck/deck.pdf/0:01` with `0:02` selected and the reader
  copies the link of `0:04`
- **THEN** the clipboard holds an address that ends in `#deck/deck.pdf/0:01?p=0:04`, and
  opening it shows `0:04`

### Requirement: The heading gone to is the current place
A heading the reader goes to from the table of contents or the path SHALL be the current
place, in the contents and in the path, until the reader scrolls, also where the grid ends
before the heading reaches the top.

#### Scenario: The last chapter
- **WHEN** the reader chooses the last chapter in the contents and the grid ends before its
  heading reaches the top
- **THEN** that chapter is marked as the current place in the contents and stands in the path
- **AND WHEN** the reader scrolls
- **THEN** the current place is again the heading of what stands at the top

### Requirement: The note has a place of its own
The viewer's note SHALL stand in a strip of its own below the grid, so that it lies over no
slide and no control. There SHALL be one note: a newer one takes the place of an older. A note
SHALL go by itself after a few seconds, unless it offers a button such as "Undo": then it SHALL
stay until the next note, until what it offers to take back changes again, or until the reader
closes it with its cross. The note SHALL be dark on a light viewer and raised from a dark one,
never a light bar, in the colours `--sectile-note` and `--sectile-note-fg`.

#### Scenario: A note is shown
- **WHEN** the viewer says something in its note
- **THEN** the note stands below the grid and the grid ends above it

#### Scenario: A note that offers "Undo"
- **WHEN** sections are added and the note offers "Undo", and a minute passes
- **THEN** the note is still there; its cross closes it; and the next thing said stands in its
  place and goes after a few seconds

# slide-grid Specification

## Purpose

Shows the frames of a PDF as a scrollable grid of small previews with the section headings
between them, and lets the reader change the preview size.

## Requirements

### Requirement: Tiles and headings in reading order
The grid SHALL show one tile per frame in document order, wrapped into rows. Each heading SHALL
stand before the tiles that belong to it: as a full-width row, for a group as a name above its
first tiles, or for a section in a folder as the name on the folder's tab. In a deck without
parts a chapter SHALL be an `h1` element, a section an `h2`, and each rank below one deeper. In
a deck with parts a part SHALL be an `h1`, a chapter an `h2`, and each rank below one deeper. In
the order of the page the name of a group or of a section in a folder SHALL come before its
tiles or piles and after what stands before it.

#### Scenario: Deck with chapters and sections
- **WHEN** a deck with chapters at depth 1 and sections at depth 2 is shown
- **THEN** each chapter title is an `h1` and each section title an `h2`, each followed by its tiles

#### Scenario: Section with groups
- **WHEN** the fixture deck is shown, where the last section of the second chapter holds the
  groups "Topic 1" and "Topic 2"
- **THEN** the section title is an `h2` on a row of its own, "Topic 1" and "Topic 2" are `h3`
  elements, and in the order of the page each stands before its own two tiles

#### Scenario: Section in a folder
- **WHEN** the reader folds slides into piles on the fixture of groups
- **THEN** "1.1 Docking Principles" is an `h2` on the tab of its folder, and in the order of the
  page it stands after `1:01` and before the pile of `1:02` to `1:05`

#### Scenario: Deck with parts
- **WHEN** the fixture of parts is shown
- **THEN** "Part I · Basics" is an `h1`, "1. Principles" and "0. Organization" are `h2`
  elements, "1.1 Terms" and "0.1 Contact" are `h3` elements, and "1.2.1 Tidal Models" is an `h4`

### Requirement: Frames that leave a section without a new heading
Where a frame follows frames or a heading of a section it does not belong to, and no heading
stands between them, the grid SHALL start a new row and show a divider before it. This happens
for a slide after the last subsection of a section, and for a top-level slide after the last
chapter.

#### Scenario: Slide after the last subsection
- **WHEN** a section holds two subsections and then a slide that belongs to the section itself
- **THEN** that slide starts a new row below a divider, and collapsing the second subsection
  leaves it visible

#### Scenario: Top-level slide after the last chapter
- **WHEN** the outline ends with a bookmark at depth 1 that has no children
- **THEN** its tile stands below a divider after the tiles of the last chapter

### Requirement: Chapter backgrounds
Each chapter, that is each heading of the rank of a chapter with everything below it, SHALL
have its own background colour in the grid, from its heading to the start of whatever follows
it, across the full width. Chapters SHALL take the colours of a fixed set in turn, in reading
order and across parts, so neighbours differ, and a chapter SHALL keep its colour when a search
hides other chapters and when it is collapsed. Frames outside any chapter and the divider of a
part SHALL have the plain background.

#### Scenario: Chapter sizes
- **WHEN** a deck with four chapters of different length is shown
- **THEN** the grid shows four coloured stretches, each from a chapter heading to the next

#### Scenario: Filtered to one chapter
- **WHEN** a search leaves only frames of the fourth chapter
- **THEN** the remaining stretch has the colour that chapter had before

#### Scenario: Slides outside a chapter
- **WHEN** a deck begins with slides before its first chapter
- **THEN** those slides stand on the plain background

#### Scenario: Chapters in parts
- **WHEN** the fixture of parts is shown
- **THEN** the grid shows six coloured stretches, one per chapter, in the first to the sixth
  colour of the set
- **AND** "1. Principles" and "2. Methods", both in "Part I · Basics", have different colours

#### Scenario: Part between two chapters
- **WHEN** the fixture of parts is shown
- **THEN** the stretch of "2. Methods" ends above the divider of "Part II · Practice", the
  divider stands on the plain background, and the stretch of "3. Tools" starts below it

### Requirement: Chapter colours elsewhere
The table of contents SHALL give the entries of a chapter the colour of that chapter, and the map
SHALL show the same coloured stretches, so that the size of each chapter can be seen there at a
glance. The entry of a part SHALL have no chapter's colour. The colours SHALL have a light and a
dark variant and SHALL be adjustable by the host page.

#### Scenario: Map
- **WHEN** a deck with four chapters of different length is shown with the map on
- **THEN** the map shows four stretches in the chapters' colours, their heights in proportion to
  the chapters

#### Scenario: Table of contents
- **WHEN** the reader opens the table of contents
- **THEN** each entry has the background of its chapter in the grid

#### Scenario: Deck with parts
- **WHEN** the fixture of parts is shown with the map on and the table of contents open
- **THEN** the map shows six stretches in the chapters' colours
- **AND** the entries "2. Methods" and "2.1 Reviews" have the colour of "2. Methods" in the
  grid, and the entry "Part I · Basics" has none

### Requirement: Tile content
A tile SHALL be a card: the rendered page with a caption below it on one surface, set off from the
background. The caption SHALL be one row with the page label and, when the slide has a title (from a leaf
bookmark, a sections list or else read from the slide, see capability slide-titles), that title on
one line, cut off with an ellipsis when it is too long; the full title
SHALL be available as a tooltip. A small card SHALL keep its title too, in smaller type and cut
shorter: a few letters tell more than none.

#### Scenario: Titled frame
- **WHEN** the frame labelled `1:04` has the title "Definition: Frame"
- **THEN** its tile shows the slide, `1:04` and "Definition: Frame"

#### Scenario: Smallest cards
- **WHEN** the reader zooms out as far as possible
- **THEN** every titled card still shows its page label and the beginning of its title

#### Scenario: Long title
- **WHEN** a title does not fit the width of its card
- **THEN** it ends in an ellipsis on the same line and the card is no taller than its neighbours

### Requirement: Headings show the size of their section
A heading in the grid SHALL show the number of slides below it, sub-sections included. While a
search or filter holds it SHALL show how many of them were found as well, "3 of 16", whether the
others are hidden or greyed. The number
SHALL NOT be part of the heading's text or accessible name. The name of a group SHALL show the
number as well, unless the part of the row that carries the name is narrower than 120 CSS pixels.

#### Scenario: Chapter with sections
- **WHEN** a chapter holds a title slide and three sections of four slides
- **THEN** the chapter heading shows 13 and each section heading shows 4

#### Scenario: Group of two slides
- **WHEN** the fixture deck is shown at five tiles per row
- **THEN** the name "Topic 1" shows 2, and its accessible name is "Topic 1"

#### Scenario: Name over one small tile
- **WHEN** the reader zooms out as far as possible and the first row of a group holds one of its
  tiles
- **THEN** that name shows no number

#### Scenario: Under a search
- **WHEN** the reader types `anchor` on the fixture deck
- **THEN** the heading "0. Organization" shows "2 of 13", with the others hidden and with the
  others greyed, and 13 again once the search is cleared

### Requirement: Overlay steps collapsed
With `overlays` set to `collapse` (the default), a frame with several steps SHALL be shown as one
tile with its last step and a badge with the number of steps. Activating the badge SHALL unfold
the steps as tiles in place; activating it again SHALL fold them. With `overlays` set to `expand`,
every step SHALL be a tile.

#### Scenario: Collapsed frame
- **WHEN** a frame has four steps and `overlays` is `collapse`
- **THEN** one tile shows the fourth step and a badge "4"

#### Scenario: Unfolding one frame
- **WHEN** the reader activates the badge of that tile
- **THEN** four tiles for the four steps appear in its place, and other frames stay collapsed

#### Scenario: Expand all
- **WHEN** `overlays` is `expand`
- **THEN** the grid holds one tile per page

### Requirement: Rendering what is near the viewport first
The grid SHALL render previews for tiles in or near the viewport first and SHALL limit the memory
used for rendered previews.

#### Scenario: Large deck
- **WHEN** a deck with about 1000 pages is opened
- **THEN** the first previews are visible within 3 seconds on a campus connection, and previews
  far from the viewport wait until those near it are there

### Requirement: Previews made ahead
Once the previews in view are there, the text is read and a comparison is done, the viewer SHALL
make the previews of the other slides shown in the grid ahead: nearest to the view first, one
at a time with pauses, so that scrolling, typing and what comes into view go first. It SHALL
make them only as far as the preview memory has room, without pushing out a preview that is
there. After a change of zoom it SHALL make them anew at the new size.

#### Scenario: Coming back later
- **WHEN** a deck of 500 slides has been open for a minute at the starting zoom
- **THEN** a jump to any place shows its previews at once

#### Scenario: Small device
- **WHEN** the deck is opened on a phone or a machine with little memory
- **THEN** no previews are made ahead; they are made when they come near the view

#### Scenario: Large cards
- **WHEN** the cards are so large that the memory holds only some dozen previews
- **THEN** the previews around the view are made ahead and the others when they come into view

### Requirement: Selecting slides with the mouse
The reader SHALL be able to select slides as files are selected in a folder. A click on a tile
SHALL select that slide alone. A click with Ctrl (Cmd on a Mac) SHALL add the slide to the
selection or remove it. A click with Shift SHALL select all slides shown from the slide clicked
last without Shift up to this one; with Ctrl as well, that range SHALL be added to the selection.

#### Scenario: Plain click
- **WHEN** two slides are selected and the reader clicks a third
- **THEN** only the third is selected

#### Scenario: Ctrl click
- **WHEN** `0:02` to `0:06` are selected and the reader clicks `0:04` with Ctrl
- **THEN** `0:02`, `0:03`, `0:05` and `0:06` are selected

#### Scenario: Shift click
- **WHEN** the reader clicks `0:02` and then `0:06` with Shift
- **THEN** the five slides from `0:02` to `0:06` are selected

### Requirement: Selecting slides with the keyboard
Space on a focused tile SHALL add it to the selection or remove it, Shift+Space SHALL extend the
selection to it, Ctrl+A SHALL select all slides, under a search those it found, whether the
others are hidden or greyed, and Escape SHALL clear the selection, once no menu and no panel
is open (see "Panels and menus of the viewer").

#### Scenario: Space and Shift+Space
- **WHEN** the reader presses Space on `0:02`, moves focus to `0:04` and presses Shift+Space
- **THEN** `0:02`, `0:03` and `0:04` are selected

#### Scenario: Select all under a filter
- **WHEN** a search shows the thirteen slides of one chapter and the reader presses Ctrl+A
- **THEN** those thirteen slides are selected

#### Scenario: Select all among greyed pages
- **WHEN** `anchor` finds 7 pages, the others are greyed and the reader presses Ctrl+A
- **THEN** the 7 pages found are selected and no greyed one

### Requirement: Selection follows what is shown
Selected tiles SHALL be marked in the grid and in the map. Under a search, a range SHALL take in
only the slides in the grid: those found, and where the others are greyed, the greyed ones
between as well. The arrow keys SHALL move through the slides in the grid in the same way.

#### Scenario: Range under a filter
- **WHEN** a search shows three slides far apart and the reader clicks the first and Shift-clicks
  the last
- **THEN** those three slides are selected and no hidden one

#### Scenario: Range among greyed pages
- **WHEN** the others are greyed and the reader clicks `0:03` and Shift-clicks `0:06`
- **THEN** `0:03` to `0:06` are selected, the greyed ones between included

### Requirement: Selection as a page range
The selection SHALL be available as text: the page labels in document order, three or more
neighbouring slides written as a range, for example `0:02-0:05, 1:03`. In an overview of
several PDFs the range (`1/3, 1/7, 2/2`) is what the address and the host page get; what the
reader sees and copies SHALL name each PDF as the overview does, with the labels the pages have
in that PDF, the PDFs in their order: "Networks: 3, 7 · Storage: 2". A panel SHALL show this
text with the number of pages and two buttons with their words, "Copy" and "Clear", as the
strip of a narrow viewer has them; it SHALL hold no button that hides it and no cross.
After copying, the note SHALL say what the text is: "Copied the page numbers: …".

#### Scenario: Range in the panel
- **WHEN** the reader selects `0:02` to `0:04` and adds `1:02`
- **THEN** the panel shows "4 pages" and `0:02-0:04, 1:02`

### Requirement: Place of the selection panel
In a viewer at least 640 px wide the selection panel SHALL sit at the top right of the grid,
below the toolbar and beside the map; a narrower viewer has the strip of the requirement
"The selection in a narrow viewer" instead, and neither this panel nor its button.
It SHALL be closed until the reader opens it: selecting slides SHALL NOT open it. While slides
are selected, the toolbar SHALL hold a button with their number that opens the panel and hides
it again; hiding the panel SHALL NOT change the selection, and the choice SHALL be remembered
for the next visit in the same browser. The button SHALL stand at the end of the section in
view and take its room from that section alone: nothing else in the toolbar
SHALL move when a selection begins, and no empty button SHALL show. This panel and the others that open from the toolbar
SHALL come before the grid in the Tab order, so that Tab reaches them from the toolbar and not
after every page.

#### Scenario: Closed after a click
- **WHEN** the reader opens the fixture deck in a browser that has not seen it and clicks `0:02`
- **THEN** `0:02` is selected, no panel is shown, and the toolbar button shows 1 and is marked
  as not expanded

#### Scenario: Opened on demand
- **WHEN** the reader then presses the toolbar button
- **THEN** the panel shows "1 page" and `0:02`

#### Scenario: Stays open
- **WHEN** the reader has opened the panel, clears the selection and selects `0:03`
- **THEN** the panel shows `0:03`

#### Scenario: Beside the search options
- **WHEN** the selection panel and the search options are open at once
- **THEN** both start at the same height below the toolbar, stand side by side with one gap and
  look alike; where the window is too narrow, one goes below the other with right edges in line

#### Scenario: Hidden panel
- **WHEN** three slides are selected and the reader hides the panel with the toolbar button
- **THEN** the three slides stay selected and the toolbar button shows 3

#### Scenario: Nothing moves
- **WHEN** the reader clicks a page in a viewer 1280 or 760 px wide
- **THEN** the button of the selection shows, and every other control of the toolbar is where
  and as wide as it was

#### Scenario: Brought back
- **WHEN** the reader presses the toolbar button
- **THEN** the panel shows the range again

#### Scenario: Copying the range
- **WHEN** the reader presses "Copy" in the panel
- **THEN** the clipboard holds `0:02-0:04, 1:02`, and the note says "Copied the slide numbers:
  0:02-0:04, 1:02"

#### Scenario: Copying from several PDFs
- **WHEN** in an overview of "Networks" and "Storage" the pages `1/3`, `1/7` and `2/2` are
  selected and the reader presses "Copy" or Ctrl+C
- **THEN** panel, clipboard and note say "Networks: 3, 7 · Storage: 2", and the selection the
  host page reads is still `1/3, 1/7, 2/2`

### Requirement: Selection in the address
With deep links on, the page address SHALL carry the selection as `sel=<ranges>` beside the slide
(`#p=2:14&sel=0:02-0:05,1:03`), without adding entries to the browser history. Opening such an
address SHALL restore the selection and bring its first slide into view.

#### Scenario: Range in the address
- **WHEN** the reader selects `0:02` to `0:04` and adds `1:02`
- **THEN** the address ends in `#sel=0:02-0:04,1:02`

#### Scenario: Address with a selection
- **WHEN** the page is opened with `#sel=1:02-1:04,2:01`
- **THEN** those four slides are selected and `1:02` is in view

### Requirement: Selection for the host page
The host page SHALL be able to read and set the selection as range text and SHALL be told of
every change by a `selectionchange` event with the labels, the text and the frames.

#### Scenario: Host sets the selection
- **WHEN** a host page sets the selection to `0:02-0:04`
- **THEN** three slides are selected and a `selectionchange` event carries their labels

### Requirement: Sharp previews
A preview SHALL be shown pixel for pixel: its bitmap SHALL have the size, in device pixels, of the
place it is shown at, and tiles SHALL sit on whole device pixels, at any pixel density up to 3.
After a change of zoom every visible preview SHALL be rendered again at its new size; until then
the previous one stays. Small previews SHALL be rendered larger than shown and scaled down, so
that small text keeps its letter shapes and spacing.

#### Scenario: Zoomed in a little
- **WHEN** the reader zooms in by 18 % and waits
- **THEN** every visible preview has a bitmap of exactly its new size, not the old one stretched

#### Scenario: Zoomed out far
- **WHEN** the reader zooms out to less than half the size and waits
- **THEN** every visible preview has a bitmap of exactly its new size, not the old one squeezed

#### Scenario: Screen with 1.5 device pixels per pixel
- **WHEN** the viewer runs at a pixel density of 1.5
- **THEN** the width and height of each visible preview in device pixels equal those of its
  bitmap, and its left edge lies on a whole device pixel

### Requirement: Readable small previews
Small previews SHALL be sharpened lightly and have their in-between tones darkened, so that text
in thin fonts does not turn pale when a slide is shrunk to a card. The treatment SHALL be at full
strength up to 450 device pixels of width, fade out above, and be absent from 900 device pixels
on. The enlarged slide in the lightbox SHALL never be treated. A host page SHALL be able to turn
the treatment off with the attribute `plain-previews`, which shows previews true to the colours of
the PDF.

#### Scenario: Card at default size
- **WHEN** a text slide is shown on a card 220 pixels wide
- **THEN** its text is darker than in the untreated rendering of the same size

#### Scenario: Plain previews
- **WHEN** the host sets `plain-previews`
- **THEN** previews are shown as rendered, and removing the attribute brings the treatment back

#### Scenario: One slide per row
- **WHEN** the reader zooms in until a preview is 1200 device pixels wide
- **THEN** the preview is shown as rendered

### Requirement: Starts at the top
Without a deep link, the grid SHALL be at its very top when loading has finished.

#### Scenario: Headings arrive
- **WHEN** a deck is opened without a fragment in the address and its headings arrive after the
  slides
- **THEN** the scroll position of the grid is 0

### Requirement: Slides before structure
The grid SHALL show tiles as soon as the frames are known and SHALL NOT wait for the outline. The
headings SHALL be added in document order as the targets of the bookmarks become known, keeping
the slide at the top of the viewport in place, and the viewer SHALL show that the structure is
still being read. Until then tiles are shown without headings.

#### Scenario: Slow connection
- **WHEN** a large deck is opened over a connection on which the whole PDF takes 30 seconds
- **THEN** the first tiles appear within a few seconds, a note says that sections are being read,
  and headings appear from the top of the document downwards

#### Scenario: Scrolled while headings arrive
- **WHEN** the reader has scrolled to a slide and further headings are added above it
- **THEN** that slide stays at the same place in the viewport

### Requirement: Continuous zoom
Zoom SHALL change the tile width continuously, from an overview with at least eight tiles per row
on a desktop screen to one tile at full width, with the columns reflowing. The reader SHALL be
able to zoom by slider, Ctrl+wheel, pinch and the `+` and `-` keys.

#### Scenario: Zooming in
- **WHEN** the reader zooms in from four tiles per row
- **THEN** the tiles grow and the row holds three tiles once four no longer fit

### Requirement: Space between tiles follows their size
The space between tiles, across and down, SHALL be in proportion to their width: about 7 % of it,
never less than 4 pixels and never more than 24 (12 in a narrow viewer). At the starting zoom on
a desktop it is 16 pixels.

#### Scenario: Dense overview
- **WHEN** the reader zooms out to ten tiles per row
- **THEN** the tiles stand less than 10 pixels apart and still fill the row

#### Scenario: Large slides
- **WHEN** the reader zooms in to two tiles per row
- **THEN** the tiles stand 24 pixels apart

### Requirement: Starting zoom
Without a zoom level from the host page or from an earlier visit, the grid SHALL start with whole
columns filling the row, at the number of columns whose tiles come closest to 220 CSS pixels.

#### Scenario: First visit on a desktop
- **WHEN** the viewer opens 1280 pixels wide for the first time
- **THEN** five columns fill the row

#### Scenario: First visit on a phone
- **WHEN** the viewer opens 390 pixels wide for the first time
- **THEN** two columns fill the row

### Requirement: Zoom buttons fit whole columns
The zoom-in and zoom-out buttons SHALL step to the nearest tile width at which a whole number of
columns fills the row exactly. They SHALL NOT restrict the continuous zoom.

#### Scenario: Stepping from a free zoom level
- **WHEN** the tiles are at a free width where three fit with space left, and the reader presses
  zoom-in
- **THEN** the tiles take the width at which three columns fill the row exactly

#### Scenario: Stepping from an exact fit
- **WHEN** three columns fill the row exactly and the reader presses zoom-in
- **THEN** the tiles take the width at which two columns fill the row exactly

### Requirement: Zoom keeps the place
Zooming SHALL keep the slide under the pointer, or at the centre of the viewport, in view. After
zooming settles, previews SHALL be rendered sharp at the new size. The zoom level SHALL be
remembered for the next visit in the same browser, and previews SHALL be sharp at that level.

#### Scenario: Zoom at a slide
- **WHEN** the reader zooms with the pointer over the slide `2:14`
- **THEN** `2:14` is still under the pointer afterwards

#### Scenario: Return visit
- **WHEN** the reader sets a zoom level and reloads the page
- **THEN** the grid opens at that zoom level

### Requirement: Survives being moved in the page
A viewer element that is removed from the page and added again SHALL show its PDF again and
SHALL react to resizing as before.

#### Scenario: Re-added element
- **WHEN** a host page removes the element and appends it elsewhere
- **THEN** the grid and its previews appear again and slides open enlarged

### Requirement: Light and dark appearance
The viewer's own surfaces SHALL follow the system light or dark setting. Slides SHALL NOT be
recoloured. Colours and spacing SHALL be adjustable by the host page through CSS custom
properties, and host page styles SHALL NOT otherwise affect the viewer.

#### Scenario: Dark system setting
- **WHEN** the system prefers a dark colour scheme
- **THEN** background, headings and toolbar are dark, and slides keep their colours

### Requirement: Keyboard access
Tiles, headings and all controls SHALL be reachable and operable by keyboard. A control that has
focus SHALL keep it when the grid is redrawn around it. The grid SHALL be one stop for Tab: Tab
SHALL come in at the page visited last (by key, click or focus), where that page is not shown
at the next page shown, and where none was visited at the first page in view; it SHALL go
through what that page offers, and then leave the grid. The page come in at SHALL come into
view, also when it stood far from what was shown. Shift+Tab on a page SHALL go to the heading
that page stands under, where one shows; there the up and down arrows SHALL go to what folds
before and after it (headings, names of groups, tabs of folders and piles, folded or not),
Home and End to the first and the last, Tab past the last control of the heading back to the
page, and Shift+Tab out of the grid. Controls an extension draws on a page or a heading SHALL
be stops of that page or heading in the same way. The down arrow in the search field SHALL
move the focus to the page Tab would come in at. The page that has the focus SHALL show a ring
of its own, different from that of a selected page and there before its preview is drawn.

#### Scenario: Opening a slide by keyboard
- **WHEN** the reader moves focus to a tile and presses Enter
- **THEN** the slide opens as it does on a double click

#### Scenario: Folding a section twice by keyboard
- **WHEN** the reader moves focus to a heading and presses Space twice
- **THEN** the section folds and unfolds again, and the heading keeps focus and its place

#### Scenario: One stop
- **WHEN** the focus is on the last control of the toolbar of the fixture deck and the reader
  presses Tab three times
- **THEN** the focus is on page `1`, then on its "Copy link", then outside the grid, and no
  other control in the grid is a stop for Tab

#### Scenario: The page visited last
- **WHEN** the reader went to `0:07` with the arrows, moved the focus to the search field,
  scrolled the grid to its end and presses Tab until the focus is in the grid
- **THEN** `0:07` has the focus and is in view

#### Scenario: Under a filter
- **WHEN** `0:03` was visited, a search shows only the third chapter and the reader presses Tab
  until the focus is in the grid
- **THEN** `3:01` has the focus

#### Scenario: The heading above
- **WHEN** `0:07` has the focus and the reader presses Shift+Tab
- **THEN** the button of the heading "2. Organization part 2" has the focus

#### Scenario: Among headings
- **WHEN** a heading has the focus and the reader presses the down arrow, the up arrow, End and
  Home
- **THEN** the next heading, the first again, the last and the first heading of the grid have
  the focus in turn, each in view, and Tab then leads back to the page come from

#### Scenario: A folded section
- **WHEN** a heading was folded with Space and the reader goes away from it with the down arrow
  and back with the up arrow
- **THEN** the folded heading has the focus again and Enter unfolds it

#### Scenario: Seen
- **WHEN** `0:03` is selected and the keys stand on `0:04`
- **THEN** `0:04` has an outline that `0:03` has not, and a page reached with Ctrl+End has it
  at once

### Requirement: Groups side by side
A heading of level 3 or deeper with frames of its own and no sub-headings is a group. A group
SHALL NOT take a row: its tiles SHALL follow, in the same row, the tiles of the heading above it
or of the group before it. Headings of level 1 and 2, headings with sub-headings and headings
without frames of their own SHALL keep a full-width row. A group that follows the groups of a
deeper heading SHALL start a new row.

#### Scenario: Two groups in one row
- **WHEN** the fixture deck is shown at five tiles per row
- **THEN** the tiles `1:10` to `1:13` of "Topic 1" and "Topic 2" stand in one row, and no row
  lies between the two groups

#### Scenario: After the section's own slides
- **WHEN** a section holds four slides of its own and then a group of two, at five tiles per row
- **THEN** the first row holds the four slides and the first slide of the group, and the second
  slide of the group starts the next row

#### Scenario: Heading of level 3 with sub-headings
- **WHEN** a heading of level 3 holds two headings of level 4 with two slides each
- **THEN** the heading of level 3 has a full-width row, and the four slides below it share one row

#### Scenario: Group after a deeper heading
- **WHEN** a group of level 3 follows the groups of level 4 of the heading before it
- **THEN** it starts a new row

#### Scenario: Slide of the section after its last group
- **WHEN** a section holds two groups and then a slide that belongs to the section itself
- **THEN** that slide starts a new row below a divider

#### Scenario: Deck without level 3
- **WHEN** a deck with chapters and sections only is shown
- **THEN** every heading has a full-width row and no row has a lane for names

### Requirement: A group across rows
A group whose tiles do not fit the rest of a row SHALL fill that row and go on at the start of
the next. A row that holds tiles of a group SHALL have a free place only when a heading with a
row of its own, a divider or the end of the grid follows it.

#### Scenario: Line break inside a group
- **WHEN** the fixture deck is shown at three tiles per row
- **THEN** one row holds `1:10`, `1:11` and `1:12`, and `1:13` starts the next row

#### Scenario: Group longer than a row
- **WHEN** a group of twelve slides follows a group of two, at five tiles per row
- **THEN** the long group takes three places of the first row, the whole second row and four
  places of the third, and the group after it starts in the fifth place of the third row

### Requirement: Tray of a group
The name and the tiles of a group SHALL stand on a surface of their own, lighter than the
chapter background and set apart from the surface of the next group. Tiles a section holds
itself SHALL have none. The host page SHALL be able to set the colour of the surface.

#### Scenario: Two groups
- **WHEN** the fixture deck is shown at five tiles per row
- **THEN** "Topic 1" and "Topic 2" each stand on a surface that takes in the name and both
  tiles, with a strip of the chapter background between the two surfaces

#### Scenario: A section's own slides
- **WHEN** a section holds four slides of its own and then a group
- **THEN** the four slides stand on the chapter background, and the group on its surface

#### Scenario: Colour from the host page
- **WHEN** a host page sets the colour of the surface
- **THEN** the surfaces of all groups take that colour

### Requirement: Tray at a line break
Where a group goes on in the next row, its surface SHALL end beside the last tile of the row
and begin again beside the first tile of the next, with square corners at both cuts and
reaching no further beyond the tiles than at an end of the group. Where two parts of one group
in neighbouring rows stand above each other, they SHALL be joined into one shape. The ends of a
group SHALL have rounded corners.

#### Scenario: Group of two at a line break
- **WHEN** the fixture deck is shown at three tiles per row
- **THEN** the surface of "Topic 2" ends square beside `1:12` and begins square beside `1:13`,
  as far beyond each as the surface of "Topic 1" reaches beyond `1:10`, and its two parts do
  not touch

#### Scenario: Group over three rows
- **WHEN** a group of twelve slides starts in the third place of a row of five
- **THEN** its surface is one shape over three rows, with no strip of the chapter background
  between its rows

#### Scenario: Surfaces in line
- **WHEN** the fixture deck is shown at three tiles per row
- **THEN** the surface of "Topic 2" behind `1:13` begins in line with the surface of "Topic 1"
  behind `1:10`, and neither reaches the edge of the chapter background

### Requirement: Even spacing of trays
The surface of a group SHALL reach the same distance beyond its tiles at both sides and below.
The strips of chapter background between two surfaces SHALL be equally wide across and down: a
quarter of the space between tiles, never less than 2 pixels. Inside a group that fills rows,
tiles SHALL stand as far apart down as across.

#### Scenario: Strips across and down
- **WHEN** groups stand side by side and one above another, at five tiles per row with 16
  pixels between tiles
- **THEN** 4 pixels of the chapter background lie between two surfaces side by side, and 4
  between two one above the other

#### Scenario: Same reach on every side
- **WHEN** a group of two slides stands in a row at five tiles per row
- **THEN** its surface reaches 6 pixels beyond its slides to the left, to the right and below

#### Scenario: Rows inside a group
- **WHEN** a group of twelve slides starts in the third place of a row of five
- **THEN** the first slide of its second row stands as far below the slide above it as the
  slides of a row stand apart

### Requirement: Names of groups
A row SHALL have a lane above its tiles where a group starts in it, and where a group goes on
in it without standing below its own tiles of the row above; other rows SHALL have none. The
name of a group SHALL stand in the lane above its first tiles, on one line, cut off with an
ellipsis where it is longer than that part of the row, with the full name as a tooltip. A group
in a section's folder SHALL have no name in a lane.

#### Scenario: Long name
- **WHEN** a group of two slides is named "Lengthy group name / one that has to wrap twice" and
  the name is wider than two tiles
- **THEN** the name ends in an ellipsis above the second tile, its tooltip holds the whole name,
  and the row is no taller than its neighbours with a lane

#### Scenario: Row without a group
- **WHEN** a section of level 2 holds six slides of its own, at five tiles per row
- **THEN** its two rows have no lane and stand as close as they did before

#### Scenario: Group in a folder
- **WHEN** the reader folds slides into piles on the fixture deck
- **THEN** no lane holds the name "Topic 1" or "Topic 2"

### Requirement: Names clear of the slides
The name of a group, and a name repeated, SHALL NOT touch the tiles below it: the line it
stands on SHALL end above them, further from them than it begins below the top of the
surface. At five tiles per row with 16 pixels between tiles, the line ends 4 pixels above the
tiles and begins 2 pixels below the top of the surface.

#### Scenario: Name clear of the slides
- **WHEN** a group stands in a row at five tiles per row
- **THEN** the line of its name ends 4 pixels above its slides and begins 2 pixels below the
  top of its surface, and its letters are at least 5 pixels from the slides

#### Scenario: Name clear when zoomed out
- **WHEN** the reader zooms out to ten tiles per row
- **THEN** the line of a group's name still ends above its slides

### Requirement: Name repeated where a group goes on
In a row with a lane, the name of each group that goes on there SHALL be repeated above its
tiles, set back and marked as a continuation, without being a heading of the page. A row wholly
below its group's tiles of the row above SHALL repeat no name.

#### Scenario: Name repeated after a line break
- **WHEN** the fixture deck is shown at three tiles per row
- **THEN** "Topic 2" stands above `1:12` and again, marked as continued, above `1:13`, and the
  page holds one `h3` named "Topic 2"

#### Scenario: Row wholly inside a group
- **WHEN** a group of twelve slides starts in the third place of a row of five and a group of
  one slide follows it
- **THEN** its second row has no lane and repeats no name, and its third row, where the next
  group starts, repeats its name above its four tiles

### Requirement: Slides keep their columns
Tiles of groups SHALL stand in the same columns, at the same size and distance, as all other
tiles; the surfaces of groups SHALL use the space between tiles. Zoom steps and the starting
zoom SHALL be the same as without groups.

#### Scenario: Whole columns
- **WHEN** three columns fill the row exactly and a row holds tiles of two groups
- **THEN** the three tiles of that row fill it from edge to edge, in line with the tiles of the
  rows above and below

#### Scenario: Closest tiles
- **WHEN** the reader zooms out until tiles stand 4 pixels apart
- **THEN** two neighbouring groups still show a strip of the chapter background between their
  surfaces

### Requirement: Folding a group
Activating the name of a group SHALL fold it: a stub of the size of one tile SHALL take the
place of its tiles, and the tiles after it SHALL move up. Activating the name or the stub SHALL
unfold it. The name SHALL keep focus and its place. Folding a section or chapter SHALL hide its
groups with it.

#### Scenario: Folded group
- **WHEN** the reader folds "Topic 1" of the fixture deck at five tiles per row
- **THEN** a stub stands in the first place of the row under the name "Topic 1", and `1:12` and
  `1:13` follow it in the same row

#### Scenario: Unfolding from the stub
- **WHEN** the reader activates the stub
- **THEN** `1:10` and `1:11` stand in its place again

#### Scenario: Folding a group twice by keyboard
- **WHEN** the reader moves focus to the name "Topic 2" and presses Space twice
- **THEN** the group folds and unfolds again, and the name keeps focus and its place

#### Scenario: Folded section
- **WHEN** the reader folds the section that holds "Topic 1" and "Topic 2"
- **THEN** neither name nor stub of the two groups is shown

### Requirement: The stub is a pile
The stub of a folded group SHALL show one slide of the group as the top of a pile: its preview
as on a tile, in the same colours as the slides of the grid. Behind it
SHALL show the edge of one sheet for each further slide of the group, at most three, and
fewer where tiles stand too close for them. Its caption SHALL give the page labels of the
group's first and last slide and the number of its slides. The stub SHALL have the size and
the place of a tile. Pointed at, it SHALL stay in place and show a deeper shadow, as a card.

#### Scenario: Pile of two
- **WHEN** the reader folds "Topic 1" of the fixture deck
- **THEN** the stub shows the preview of `1:10`, in the colours of the preview on the tile
  `1:12` beside it, one sheet behind it, and the caption "1:10–1:11" with the number 2

#### Scenario: Pile of many
- **WHEN** the reader folds a group of twelve slides at three tiles per row
- **THEN** its stub shows three sheets behind the slide on top and the number 12, and at five
  tiles per row two sheets, all of them on the surface of the group

#### Scenario: Group of one slide
- **WHEN** the reader folds a group of one slide
- **THEN** its stub shows no sheet behind the slide, and the caption gives that one page label

#### Scenario: Slides close together
- **WHEN** the reader zooms out as far as possible and folds a group of twelve slides
- **THEN** its stub shows fewer than three sheets, and none of them reaches the next tile

#### Scenario: Pointed at
- **WHEN** the pointer rests on the stub
- **THEN** its preview keeps the colours it had, the stub stays in place, and its shadow is
  deeper, its sheets still behind it

#### Scenario: Sharp preview on the pile
- **WHEN** the viewer runs at a pixel density of 1.5 and a group is folded
- **THEN** the preview on the pile has a bitmap of exactly the size it is shown at

### Requirement: Cover of a folded group
The slide on the pile SHALL be the group's first slide with a title of its own in the outline,
or its first slide where none has one, unless another slide of the group shows clearly more
picture than that slide; then it SHALL be the earliest of the slides that show the most. How
much picture a slide shows is the share of its area that differs from its own background.
Until that is known for the slides of a group, the slide to start from SHALL be shown.

#### Scenario: A later slide with a figure
- **WHEN** the reader folds a group whose first slide holds text and whose second holds a
  figure over a third of its area
- **THEN** the stub shows the second slide

#### Scenario: No slide stands out
- **WHEN** the reader folds a group whose slides all hold text only
- **THEN** the stub shows the first slide

#### Scenario: Two slides with a figure
- **WHEN** the reader folds a group of twelve slides of which the fifth and the ninth hold a
  figure of the same size
- **THEN** the stub shows the fifth slide

#### Scenario: First slide with a figure
- **WHEN** the reader folds a group whose first slide holds a figure and whose second holds one
  a little larger
- **THEN** the stub shows the first slide

#### Scenario: Overview first
- **WHEN** the reader folds slides into piles on the fixture of contents, where "1.1 Terms"
  opens with a slide that has no bookmark of its own, followed by three slides of text that
  have one
- **THEN** the pile of "1.1 Terms" shows its second slide, also before the pictures of its
  slides are known

#### Scenario: Overview before a figure
- **WHEN** the reader folds slides into piles on the fixture of contents, where "1.2 Models"
  opens with a slide without a bookmark of its own, then a slide of text and a slide with a
  figure over a third of its area, both with one
- **THEN** the pile of "1.2 Models" shows its third slide

#### Scenario: Only an overview
- **WHEN** the reader folds slides into piles on the fixture of contents, where "1.3 Outlook"
  holds a single slide of its own, without a bookmark, before its group "Next steps"
- **THEN** the pile of the own slides of "1.3 Outlook" shows that slide

#### Scenario: Untitled slide with a figure
- **WHEN** the slides of a group have titles of their own except the second, which holds a
  figure over a third of its area, and the others hold text only
- **THEN** the stub shows the second slide

#### Scenario: No titles at all
- **WHEN** no slide of a group has a title of its own and all hold text only
- **THEN** the stub shows the first slide

### Requirement: Filled rows stay filled
When whole columns fill the row and the row gets wider or narrower, whole columns SHALL fill the
new row, as many as come closest to the tile width the reader chose. Tiles smaller than that
width SHALL count as twice as far from it as tiles larger by the same factor. That width SHALL
stay chosen, so the old row width brings back the old tiles. A zoom level that leaves space in
the row SHALL keep its tile width. The slide at the top of the grid SHALL stay at the top.

#### Scenario: Contents opened
- **WHEN** five columns fill the row in a viewer 1280 pixels wide and the reader opens the
  table of contents
- **THEN** four columns fill the narrower row, from its left edge to its right edge

#### Scenario: Contents closed again
- **WHEN** the reader closes the table of contents again
- **THEN** five columns fill the row, at the tile width they had before it was opened

#### Scenario: Contents opened on a first visit
- **WHEN** the viewer opens 1440 pixels wide for the first time, where six columns fill the
  row, and the reader opens the table of contents
- **THEN** five columns a little smaller fill the narrower row, not four larger ones

#### Scenario: Large slides and the contents
- **WHEN** two columns fill the row in a viewer 1280 pixels wide and the reader opens the table
  of contents
- **THEN** one column fills the narrower row, not two smaller ones

#### Scenario: A little smaller rather than much larger
- **WHEN** five columns fill the row in a viewer 1280 pixels wide without the map and the
  reader turns the map on
- **THEN** five columns a little smaller fill the row, not four larger ones

#### Scenario: Zoomed with the contents open
- **WHEN** the table of contents is open, the reader presses zoom-in so that three columns fill
  the row, and closes the contents
- **THEN** whole columns fill the wider row, at a tile width within a tenth of the width with
  the contents open

#### Scenario: Map turned off
- **WHEN** five columns fill the row and the reader turns the map off
- **THEN** whole columns fill the wider row

#### Scenario: Window resized
- **WHEN** five columns fill the row and the window becomes 300 pixels narrower
- **THEN** whole columns fill the narrower row

#### Scenario: Free zoom level
- **WHEN** the tiles are at a free width where three fit with space left and the reader opens
  the table of contents
- **THEN** the tiles keep their width and the columns reflow

#### Scenario: Place kept
- **WHEN** the reader has scrolled to the slide `2:05` at the top of the grid and opens the
  table of contents
- **THEN** `2:05` is still in the top row of the grid

### Requirement: A filled zoom level is remembered as filled
On a return visit in the same browser a zoom level at which whole columns filled the row SHALL
fill the row again, whatever its width, by the rule of "Filled rows stay filled".

#### Scenario: Return visit in another window
- **WHEN** three columns fill the row and the reader reloads the page in a window 300 pixels
  narrower
- **THEN** whole columns fill the row

### Requirement: Own slides in one pile
When the reader folds slides into piles, the slides that a heading of level 2 or deeper holds
itself SHALL fold into one pile without a name, unless the heading is a group. The heading SHALL
keep its row unless its section lies in a folder. The pile SHALL take the place of the first of
those slides, so the heading's groups follow it in the same row. The slides of a chapter itself
SHALL stay open.

#### Scenario: Section without groups
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row
- **THEN** `1:27` to `1:32` of "1.3 Summary" lie in one pile and none of them is a tile

#### Scenario: Section with groups
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row
- **THEN** the folder of "1.1 Docking Principles" holds the pile of `1:02` to `1:05` in its
  first place, followed by the piles of its three groups

#### Scenario: Section without slides of its own
- **WHEN** the reader folds slides into piles on the fixture of groups
- **THEN** the folder of "1.2 Case Studies" holds the piles of its three groups and no pile
  without a name

#### Scenario: Slides of a chapter
- **WHEN** the reader folds slides into piles on the fixture of groups
- **THEN** `1:01`, the title slide of the chapter, is still a tile

#### Scenario: Pile below a heading row
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row,
  and opens the pile of "Open decks"
- **THEN** "1.1 Docking Principles" has its `h2` row, and the row below it holds the pile of
  `1:02` to `1:05` in its first place

### Requirement: The pile without a name
The pile of a heading's own slides SHALL be built like the stub of a folded group: one slide on
top, in the colours of the slides of the grid, sheets behind it,
and a caption with the page labels of the first and last slide and the number of slides. It
SHALL have no name of its own; in a section's folder the name on the tab is the section's. The
slide on top SHALL be chosen as for a folded group.

#### Scenario: Caption of the pile
- **WHEN** the reader folds slides into piles on the fixture of groups
- **THEN** the pile of "1.3 Summary" has the caption "1:27–1:32" and the number 6

#### Scenario: A later slide with a figure
- **WHEN** the reader folds slides into piles on the fixture of groups, where the third slide of
  "1.3 Summary" holds a figure over a third of its area and the others hold text only
- **THEN** the pile of "1.3 Summary" shows `1:29`

### Requirement: The folder
The pile without a name SHALL lie in a folder: a surface in a hue of its chapter, set apart from
the surface of a group, with a tab at its top left. The folder SHALL reach as far beyond its
piles as the surface of a group reaches beyond its tiles, on every side. Below a heading row
the tab SHALL hold no text and SHALL NOT touch the heading above it.

#### Scenario: Hue of the chapter
- **WHEN** the reader folds slides into piles on the fixture deck
- **THEN** the folders in chapter 0 and the folders in chapter 2 differ in hue, and none has the
  colour of the surface of a group

#### Scenario: Same reach as a tray
- **WHEN** the reader folds slides into piles at five tiles per row with 16 pixels between tiles
- **THEN** each folder reaches 6 pixels beyond its piles to the left, to the right and below

#### Scenario: Tab clear of the heading
- **WHEN** the reader folds slides into piles on the fixture of groups at five tiles per row and
  opens the pile of "Open decks"
- **THEN** the tab of the folder below "1.1 Docking Principles" stands above the left part of
  the folder, holds no text, and ends at least 2 pixels below the box of the heading's button

#### Scenario: Room for the tab
- **WHEN** a section of level 2 holds four slides of its own and then a heading of level 3 whose
  heading of level 4 holds two groups, and the reader folds slides into piles
- **THEN** the pile below the section stands no more than 8 pixels further below its heading
  than its first slide stood before

#### Scenario: Room for the tab beside names
- **WHEN** the reader folds slides into piles on the fixture of groups at five tiles per row and
  opens the pile of "Open decks"
- **THEN** the row below "1.1 Docking Principles" is as tall as a row that names a group

### Requirement: Opening a pile without a name
Activating the pile SHALL show the heading's own slides in its place. The pile SHALL be a
control in the order of the page, named after its heading and the number of its slides. After
it is activated, focus SHALL move to the first of the slides shown. Folding the heading SHALL
hide the pile, and opening the heading SHALL show the pile again; where activating the heading
puts its section back into its folder instead, the pile stays shown, in the folder. A slide in a
pile that is brought into view SHALL open its pile.

#### Scenario: Opening from the pile
- **WHEN** the slides of "1.1 Docking Principles" lie in a pile below its heading row and the
  reader activates the pile
- **THEN** `1:02` to `1:05` stand in its place, and the heading row is unchanged

#### Scenario: By keyboard
- **WHEN** the slides of "1.3 Summary" lie in a pile and the reader moves focus to it with Tab
  and presses Enter
- **THEN** its accessible name says "1.3 Summary" and 6 slides, `1:27` to `1:32` are shown, and
  focus is on `1:27`

#### Scenario: Heading folded and opened
- **WHEN** the slides of "1.1 Docking Principles" lie in a pile below its heading row and the
  reader folds and opens the heading of its chapter, "1. Principles"
- **THEN** the pile is hidden after the first activation and shown again, below the heading row
  of "1.1 Docking Principles", after the second

#### Scenario: Heading of a section that can lie in a folder
- **WHEN** the slides of "1.1 Docking Principles" lie in a pile below its heading row and the
  reader activates the heading
- **THEN** the pile is still shown, in the folder of "1.1 Docking Principles"

#### Scenario: A slide brought into view
- **WHEN** the slides of "1.1 Docking Principles" lie in a pile and the host page calls
  `goTo('1:03')`
- **THEN** that pile is open, `1:02` to `1:05` are tiles, and `1:03` is marked

#### Scenario: Lightbox closed on a slide of a pile
- **WHEN** the slides of "1.1 Docking Principles" lie in a pile, the reader opens `1:01` in the
  lightbox, steps to the next slide and closes the lightbox
- **THEN** the pile is open and the slide the lightbox showed is in view

### Requirement: Sections in folders
While slides are folded into piles, a section of level 2 or deeper SHALL take no row when all of
it is folded: its own slides lie in their pile, each of its sub-headings is a folded group, and
it holds at least one pile. Its piles SHALL lie side by side in one folder, which follows what
stands before it in the same row: the slides of its chapter or the folder of the section before.
A chapter SHALL keep its row.

#### Scenario: Sections side by side
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row
- **THEN** no `h2` row is shown, the first row holds `1:01` and the folder of "1.1 Docking
  Principles" with four piles, and the second row holds the folder of "1.2 Case Studies" with
  three piles and the folder of "1.3 Summary" with one

#### Scenario: Chapters keep their rows
- **WHEN** the reader folds slides into piles on the fixture deck
- **THEN** each chapter heading has its full-width row, and the title slide of each chapter is a
  tile

#### Scenario: One group open
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row,
  and opens the pile of "Open decks"
- **THEN** "1.1 Docking Principles" has its `h2` row again, `1:10` and `1:11` are tiles, and
  "1.2 Case Studies" and "1.3 Summary" still lie in folders

#### Scenario: Folded back by hand
- **WHEN** the reader then folds "Open decks" by its name
- **THEN** "1.1 Docking Principles" lies in its folder again and has no `h2` row

#### Scenario: Groups folded by hand only
- **WHEN** the reader folds "Warm-up", "A long case study" and "Wrap-up" by hand and does not use
  the toolbar control
- **THEN** "1.2 Case Studies" keeps its `h2` row

#### Scenario: Folded sections keep their rows
- **WHEN** the reader uses the toolbar control twice on the fixture of groups and then opens
  "1. Principles"
- **THEN** its three sections stand as folded `h2` rows and no folder is shown

### Requirement: The folder of a section
The folder of a section SHALL look like the folder of a pile without a name and reach as far
beyond its piles. Its tab SHALL hold the section's name and number of slides on one line, as
wide as they need and no wider than the folder, the name cut off with an ellipsis and given in
full as a tooltip. The number SHALL go where the folder is narrower than 120 pixels. Two folders
side by side SHALL leave the space that two trays leave.

#### Scenario: Name on the tab
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row
- **THEN** the tab of the folder of "1.1 Docking Principles" reads "1.1 Docking Principles" with
  the number 10, and its accessible name is "1.1 Docking Principles"

#### Scenario: Narrow folder
- **WHEN** the reader folds slides into piles on the fixture of groups and zooms out as far as
  possible
- **THEN** the tab of "1.3 Summary" is no wider than its folder and shows no number, and its
  tooltip reads "1.3 Summary"

#### Scenario: Space between folders
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row
  with 16 pixels between tiles
- **THEN** the folders of "1.2 Case Studies" and "1.3 Summary" leave 4 pixels of chapter
  background between them

### Requirement: Piles of groups in a folder
In a section's folder a group SHALL have no tray and no name above its pile. The caption of its
pile SHALL hold the group's name where a slide shows its title, a leading number of the name
where a slide shows its page label, and the number of slides; its tooltip SHALL give its pages.
The pile SHALL be a control in the order of the page, named after the group and the number of
its slides.

#### Scenario: Caption with the name
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row
- **THEN** the pile of "Open decks" has the caption "Open decks" with the number 2, its
  tooltip names `1:10` to `1:11`, and no tray lies under it

#### Scenario: Numbered name
- **WHEN** a group named "2.1.1 B Knots" lies in a section's folder
- **THEN** its caption shows "2.1.1" where a slide shows its page label and "B Knots" where a
  slide shows its title

#### Scenario: Piles by keyboard
- **WHEN** the reader folds slides into piles on the fixture of groups and moves focus with Tab
  from the name on the tab of "1.1 Docking Principles"
- **THEN** focus reaches the pile of `1:02` to `1:05`, then the piles of "Economy of movements",
  "Lengthy group name / one that has to wrap twice" and "Open decks", each named after its
  group or section and its number of slides

### Requirement: Opening a section in a folder
Activating a pile in a section's folder SHALL open that pile and give the section its heading
row back. Activating the name on the tab SHALL open the whole section: its own slides and all its
groups. Either SHALL keep in place what stood before the section in its row, the other sections
SHALL stay in their folders, and focus SHALL move to the first slide shown.

#### Scenario: Opening a pile
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row,
  and activates the pile of "1.3 Summary"
- **THEN** "1.3 Summary" has its `h2` row followed by the tiles `1:27` to `1:32`, the folder of
  "1.2 Case Studies" stands where it stood, and focus is on `1:27`

#### Scenario: Opening by the name
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row,
  and activates the name on the tab of "1.1 Docking Principles"
- **THEN** "1.1 Docking Principles" has its `h2` row followed by the tiles `1:02` to `1:11`,
  `1:01` stands where it stood, and "1.2 Case Studies" and "1.3 Summary" still lie in folders

#### Scenario: Name by keyboard
- **WHEN** the reader folds slides into piles on the fixture of groups, moves focus to the name
  on the tab of "1.1 Docking Principles" and presses Enter
- **THEN** the name was marked as collapsed before, the section is open, and focus is on `1:02`

### Requirement: Folding a section back into its folder
While slides are folded into piles, activating the heading row of a section that can lie in a
folder SHALL put the section back into its folder, its own slides and all its groups into their
piles, instead of folding the heading. What stood before the section SHALL keep its place, and
focus SHALL move to the name on the folder's tab. Without slides in piles, and for a heading
that can lie in no folder, activating a heading SHALL fold it as before.

#### Scenario: Back into the folder
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row,
  opens "1.1 Docking Principles" by the name on its tab and activates its heading row
- **THEN** "1.1 Docking Principles" lies in its folder with four piles beside `1:01` again, has
  no `h2` row, and `1:01` stands where it stood

#### Scenario: After one pile was opened
- **WHEN** the reader folds slides into piles on the fixture of groups, at five tiles per row,
  opens the pile of "1.3 Summary" and activates its heading row
- **THEN** "1.3 Summary" lies in its folder beside the folder of "1.2 Case Studies" again

#### Scenario: With one group open
- **WHEN** the reader folds slides into piles on the fixture of groups, opens the pile of "Open
  decks" and activates the heading row of "1.1 Docking Principles"
- **THEN** "1.1 Docking Principles" lies in its folder, and "Open decks" is a pile in it

#### Scenario: By keyboard
- **WHEN** the reader folds slides into piles on the fixture of groups, opens "1.1 Docking
  Principles" by its name, moves focus to its heading row and presses Space
- **THEN** the section lies in its folder, and focus is on the name on the folder's tab

#### Scenario: Open view
- **WHEN** the reader activates the heading "1.1 Docking Principles" of the fixture of groups
  without folding slides into piles
- **THEN** its slides are hidden, its `h2` row stays, marked as collapsed, and no folder is shown

#### Scenario: A chapter
- **WHEN** the reader folds slides into piles on the fixture of groups and activates the
  heading "1. Principles"
- **THEN** the chapter is folded on its heading row, and nothing of it is shown below it

### Requirement: Cards pointed at stay in place
A card SHALL NOT move while the pointer rests on it; it SHALL show a deeper shadow instead.

#### Scenario: Card pointed at
- **WHEN** the pointer rests on the card of `0:02`
- **THEN** the card has the place it had before and a deeper shadow

### Requirement: Layout by rank
What a heading is in the grid SHALL follow from its rank, not from its depth in the outline.
Where a requirement on groups, piles or folders names a level, it SHALL be read as the rank:
level 1 a chapter, level 2 a section, level 3 and deeper a subsection. A chapter SHALL keep its
heading row and its own slides open, at the top of the outline and in a part. In a deck without
parts the grid SHALL be the same as by depth.

#### Scenario: Section without subsections in a part
- **WHEN** the fixture of parts is shown
- **THEN** "1.1 Terms" has a heading row of its own, followed by the tiles `1:02` to `1:04`,
  as "0.1 Contact" has, followed by `0:02` and `0:03`

#### Scenario: Subsections in a part
- **WHEN** the fixture of parts is shown at five tiles per row
- **THEN** "1.2 Models" has a heading row, and `1:05` and the groups "1.2.1 Tidal Models" and
  "1.2.2 Trawl Models" with two tiles each share the row below it

#### Scenario: Folded into piles
- **WHEN** the reader folds slides into piles on the fixture of parts, at five tiles per row
- **THEN** "1. Principles" keeps its heading row, `1:01` stays a tile, and "1.1 Terms" and
  "1.2 Models" lie in folders beside it
- **AND** "0. Organization" keeps its heading row, `0:01` stays a tile, and "0.1 Contact" and
  "0.2 Exam" lie in folders beside it

#### Scenario: Chapter whose sections hold no subsections
- **WHEN** the reader folds slides into piles on the fixture of parts
- **THEN** "2. Methods" lies in no folder, and `2:01` lies in no pile

#### Scenario: Deck without parts
- **WHEN** the fixture deck, the fixture of groups and the fixture of chapters and sections are
  laid out, open and folded into piles, at three, five and eight tiles per row
- **THEN** their rows, cells, trays and folders are those they had before ranks were introduced

### Requirement: The divider of a part
A part SHALL be shown as a divider: a row across the full width on the plain background, lower
than the heading row of a chapter, with the part's name in small capitals in the muted text
colour and a thin rule from the name to the right edge. It SHALL stand before the heading of
the part's first chapter, with more space above it than below it.

#### Scenario: Above the first chapter
- **WHEN** the fixture of parts is shown
- **THEN** the divider "Part I · Basics" stands below the tiles of "0. Organization" and
  directly above the heading row of "1. Principles", and is lower than that row

#### Scenario: Chapter after the last part
- **WHEN** the fixture of parts is shown
- **THEN** "5. Wrap-Up" follows the tiles of "4. Cases" with its heading row and its own colour,
  and no divider stands between them

#### Scenario: Light and dark
- **WHEN** the fixture of parts is shown in the light and in the dark appearance
- **THEN** the name on a divider has a contrast of at least 4.5 to 1 against the background

### Requirement: A part is a heading
The divider of a part SHALL be a heading with a control that folds and opens the part, and
SHALL show the number of slides of the part, as the heading row of a chapter does. A part SHALL
take no place in a row of tiles, SHALL have no pile and SHALL lie in no folder. Under a search a
divider SHALL be shown when one of its chapters is.

#### Scenario: Name and count
- **WHEN** the fixture of parts is shown
- **THEN** the divider of "Part I · Basics" shows its name in capitals and 14 slides, and that
  of "Part II · Practice" 8 slides

#### Scenario: Folded into piles
- **WHEN** the reader folds slides into piles on the fixture of parts
- **THEN** both dividers are rows of their own as before, and neither is a pile or a folder

#### Scenario: By keyboard
- **WHEN** the reader moves focus to the divider "Part II · Practice" with Tab and presses Enter
- **THEN** "3. Tools" and "4. Cases" are hidden, the divider is marked as collapsed, and the
  heading row of "5. Wrap-Up" follows it

#### Scenario: Under a search
- **WHEN** the reader searches for "Nautilus", which only `3:02` holds, on the fixture of parts
- **THEN** the divider "Part II · Practice" is shown above "3. Tools", and "Part I · Basics" is
  not shown

### Requirement: Where a folder starts
A section in a folder SHALL start in the rest of a row when its piles fit there or when at least
two places are left there, and SHALL go on at the start of the next row as a group does. Where a
single place is left and its piles do not fit in it, its folder SHALL start the next row. Where
it goes on not below its own start, its name SHALL be repeated on a tab, set back, marked as
continued, and no heading.

#### Scenario: Two places left
- **WHEN** the reader folds slides into piles on the fixture of groups, at four tiles per row
- **THEN** the first row holds `1:01`, the pile of `1:02` to `1:05` and the piles of "Economy
  of movements" and "Lengthy group name / one that has to wrap twice"; the second row holds the
  pile of "Open decks" under the name of "1.1 Docking Principles" again, then the folder of
  "1.2 Case Studies"; "1.3 Summary" starts the third row

#### Scenario: One place left
- **WHEN** the reader folds slides into piles on the fixture of groups, at three tiles per row
- **THEN** the folder of "1.1 Docking Principles" holds the pile of `1:02` to `1:05` and the pile
  of "Economy of movements" beside `1:01`, and goes on with the piles of "Lengthy group name /
  one that has to wrap twice" and "Open decks" at the start of the next row, as one shape;
  the folder of "1.2 Case Studies" starts the row after that

#### Scenario: One pile in the last place
- **WHEN** a section of one pile follows when a single place is left in a row
- **THEN** its folder takes that place

#### Scenario: Long section and a single place
- **WHEN** a section of seven piles follows when a single place is left in a row of five
- **THEN** its folder starts the next row

### Requirement: Moving the selection with the keyboard
While a page has the focus, the arrow keys SHALL go from page to page whether or not pages are
selected: to the page before or after in reading order, or above or below in the same column,
among the pages that stand as tiles, past headings and folded sections and from one PDF to the
next. The page gone to SHALL take the focus and come into view. The selection SHALL stay as it
is. While the grid itself has the focus and pages are selected, the keys SHALL go on from the
page selected last. Where there is no page that way, the focus and the place of the grid SHALL
stay.

#### Scenario: Left and right
- **WHEN** the reader clicks `0:03` on the fixture deck at four tiles per row and presses the
  right arrow, then the left arrow three times
- **THEN** after the first key `0:04` has the focus, after the last `0:01`, the slide before
  `0:02` in the row above, and `0:03` alone is selected throughout

#### Scenario: Up and down
- **WHEN** `0:03` has the focus at four tiles per row and the reader presses the down arrow
  twice and the up arrow once
- **THEN** `0:07`, then `0:11`, then `0:07` has the focus: the slide in the same column of the
  next row of slides, past the heading between them

#### Scenario: Several pages by keys
- **WHEN** nothing is selected and the reader goes with the arrows to `0:02`, `0:04` and `0:08`
  and presses Space on each
- **THEN** these three pages are selected, and Space once more on `0:08` takes it out

#### Scenario: Past a folded section
- **WHEN** the second section of the first chapter is folded, `0:03` has the focus and the
  reader presses the down arrow
- **THEN** `0:11` has the focus, the page below in the next section that is open

#### Scenario: At the end
- **WHEN** the first slide has the focus and the reader presses the left arrow, the up arrow
  and Home
- **THEN** it keeps the focus and the grid does not scroll

#### Scenario: Slides in piles
- **WHEN** slides are folded into piles, `0:01` has the focus and the reader presses the right
  arrow
- **THEN** `1:01` has the focus, the next slide that stands as a tile, and no pile is opened

### Requirement: Extending the selection with the keyboard
Shift with a key that goes to another page SHALL select everything from the slide the
selection started at to the slide gone to, among the slides shown; without a selection it
SHALL start at the page the keys stood on. A key without Shift SHALL then go on and leave the
selection as it is.

#### Scenario: Extending
- **WHEN** `0:02` is selected and the reader presses Shift with the right arrow twice, then
  Shift with the left arrow three times
- **THEN** the selection reads `0:02-0:04` after the second key and `0:01, 0:02` after the last

#### Scenario: One slide again
- **WHEN** `0:01` and `0:02` are selected that way and the reader presses the right arrow
- **THEN** `0:02` has the focus and both stay selected

### Requirement: Further keys for the selection
While a page has the focus: Home and End SHALL go to the first and the last page of its row,
Ctrl+Home and Ctrl+End to the first and the last page shown, Page Up and Page Down by as many
rows as the grid shows; Ctrl with the left or right arrow SHALL go to the first slide of the
section before or after, Ctrl with the up or down arrow to that of the chapter before or
after. Enter SHALL open the slide the keys stand on. Ctrl+C SHALL copy the selection as its
range text unless text is marked on the page. Keys held with Alt or Meta SHALL be left alone.

#### Scenario: Home and End
- **WHEN** `0:03` has the focus at four tiles per row and the reader presses End, Home,
  Ctrl+End and Ctrl+Home
- **THEN** `0:05`, `0:02`, `3:13` and `1` have the focus in turn, each in view

#### Scenario: Page keys
- **WHEN** `0:01` has the focus and the reader presses Page Down, then Page Up
- **THEN** a slide more than one row further down has the focus and is in view, then `0:01`
  again

#### Scenario: Sections and chapters
- **WHEN** `0:07` has the focus and the reader presses Ctrl with the left arrow twice, then
  Ctrl with the down arrow
- **THEN** `0:06`, then `0:02`, then `1:01` has the focus

#### Scenario: Enter
- **WHEN** the reader goes to `0:04` with the right arrow and presses Enter
- **THEN** `0:04` opens enlarged, the arrows step through slides there, and closed the page
  shown last has the focus

#### Scenario: Copying
- **WHEN** `0:02` to `0:04` are selected and the reader presses Ctrl+C
- **THEN** the clipboard holds `0:02-0:04`

### Requirement: Keys without a selection and outside the grid
While the grid itself has the focus, not a page, and nothing is selected, an arrow key SHALL
move the focus to the page Tab would come in at; Home, End and the page keys SHALL scroll the
grid as the browser does. That page SHALL show the ring of the keys while the grid has the
focus by a key, as after a PDF is opened by keyboard, and Enter SHALL enlarge it; after a PDF is opened by a tap
or a click the grid has the focus too, and no ring SHALL show until a key is pressed. What counts is the last
press in the window, a key or a pointer, also where it was made on the page around the viewer, as on a card
or a button of a list; before any press a focus given by script counts as a key's. While the focus is in the
table of contents, the search field (but for the down arrow), a panel or anywhere outside the
grid, the viewer SHALL NOT take these keys: they do what the browser or the page around the
viewer does with them. A key an extension takes SHALL NOT reach the grid.

#### Scenario: Nothing selected
- **WHEN** nothing is selected, the grid itself has the focus and the reader presses Page Down,
  then the down arrow twice
- **THEN** the grid scrolls, then the first page in view has the focus, then the page below
  it, and nothing is selected

#### Scenario: Opened by a finger
- **WHEN** a PDF is chosen and opened by taps in a window 390 px wide
- **THEN** no page has the ring; after the first arrow key one page has it

#### Scenario: Opened from the list
- **WHEN** PDFs stand in the list of the web page and one is opened by a tap or a click on its card,
  on "Open", on "Open as one overview" or in the chooser of the toolbar
- **THEN** no page has the ring; opened there by Enter or Space, the first page in view has it

#### Scenario: Seen from the start
- **WHEN** a PDF is shown, the grid itself gets the focus and the reader presses Enter
- **THEN** the first page in view has the ring before the key, and is enlarged by it

#### Scenario: Elsewhere
- **WHEN** `0:03` is selected, the focus is on an entry of the table of contents and the reader
  presses the right arrow
- **THEN** `0:03` stays selected and the entry keeps the focus

#### Scenario: Keys of others
- **WHEN** a page has the focus, an extension answers `true` to the right arrow and the reader
  presses it; then the focus is on a button of the toolbar and the reader presses the down arrow
- **THEN** the focus stays on the page, and the page around the viewer gets the down arrow
  with its default not prevented

### Requirement: A title is said once
The caption of a slide SHALL NOT say as loudly again what stands directly before it in the
grid: the title of the slide before it under the same heading, or the name of the heading that
begins with this slide. Such a title SHALL be shown quietly (lighter and muted), so that no
slide looks nameless and what differs is seen first. Where words were
added to the printed title (see capability document-model), the caption SHALL show them first
and the printed title after them, and the added words alone where the printed title was just
said. The tooltip and the accessible name SHALL keep the whole title, and every slide SHALL
keep its card. Where the slide before is not in the grid, as under a search, the title SHALL
be shown.

#### Scenario: A run of one title
- **WHEN** four slides in a row are titled "Kneading"
- **THEN** the first card shows "Kneading", the next three show it quietly, and the tooltip of
  each says "Kneading"

#### Scenario: A heading and its first slide
- **WHEN** the section "Kneading" begins with a slide titled "Kneading"
- **THEN** the card of that slide shows its title quietly

#### Scenario: Added words
- **WHEN** two slides in a row are titled "The oven | heat" and "The oven | steam"
- **THEN** the cards show "heat – The oven" and "steam"

#### Scenario: Under a search
- **WHEN** a search leaves only the third of four slides titled "Kneading"
- **THEN** its card shows "Kneading"

### Requirement: Panels and menus of the viewer
A press into the grid beside an open panel or menu SHALL close it and SHALL do nothing else: it
SHALL NOT select the page under it, enlarge it or start a long press, by mouse, finger or pen.
This SHALL hold for every panel that pops out of the toolbar, for the table of contents where
it covers the grid, for a panel or menu of an extension, for a control the page put into the
toolbar that closes on a press elsewhere (known by its `aria-expanded`), and for the backdrop
of the dialog. The grid SHALL scroll beside an open panel. The selection panel SHALL stay open
under presses into the grid.

One rule SHALL hold for a press on a control of the toolbar beside what is open, the viewer's
controls and those the page put there: it SHALL act at once, and SHALL NOT be spent on
closing. In a viewer narrower than 640 px, where one panel is open at a time, what is open
SHALL close with that same press; in a wider viewer it SHALL stay open. A press into the search
box SHALL close nothing: typing goes on beside a panel. The controls of the bars below the
toolbar SHALL act and close nothing: there the work on what a panel shows goes on, as "Undo"
while editing in the table of contents.

Every panel that pops out of the toolbar (search options, tags, "About this PDF", the PDFs to
download, the selection) SHALL follow one rule for the focus: opening it SHALL move the focus
into the panel, so that Tab reaches what it holds next, and closing it while the focus is
inside SHALL give the focus back to what had it before the panel opened: its button, or the page
from which a key opened it. A panel that closes while the focus is elsewhere SHALL leave it
there. The table of contents SHALL follow the same rule. A panel taller than the grid SHALL scroll.

The focus SHALL never be lost: when what has it vanishes (the button of the selection after
"Clear" or Escape, a panel, a menu, anything of the viewer), the focus SHALL go to the page the
keys stand on, else to the grid, so that the keys of the viewer work at once.

Escape SHALL close, in this order: an open menu or panel of an extension, then the open panels
of the viewer, then the table of contents; only with none of them open SHALL it clear the
selection. Under an enlarged page Escape is that page's.

One rule says how a panel closes, the table of contents among them: by its button, by Escape and
by a press beside it, and it SHALL need no button of its own for that, neither a cross nor
"Close". In a narrow viewer, where a panel covers the pages, it SHALL also close when it has
done its work (a tag chosen in the tag panel, a heading chosen in the table of contents or in
"About this PDF") and when another panel opens, so that one is open at a time. In a wider
viewer the tag panel SHALL stay open while tags are chosen and the table of contents beside the
other panels. Two stay under a press beside them, because pages are pressed while they are
open: the selection panel and the tag field of editing; both close by their button and by
Escape. Tab past the last control of a panel SHALL lead on to the pages, and that SHALL count as
a press there: what such a press closes is closed, so that no panel stays open behind a focus
that went on, and Escape and `?` work on the page reached.

#### Scenario: Beside a panel
- **WHEN** the search options, the tags or "About this PDF" are open and the reader clicks a page
- **THEN** the panel is closed, nothing is selected and nothing is enlarged; the next click selects

#### Scenario: By touch
- **WHEN** "About this PDF", the table of contents or the search options are open in a viewer
  390 px wide and the reader taps a page beside them
- **THEN** it is closed and no page is enlarged; with nothing open the same tap enlarges

#### Scenario: On the toolbar
- **WHEN** the search options, the tags, "About this PDF" or, in a viewer 390 px wide, the table
  of contents are open and the reader presses the button that folds the sections
- **THEN** the sections are folded with that press; the panel stays open in a viewer 1280 px
  wide and is closed in one 390 px wide. A press on "About this PDF" while the search options
  are open opens it, beside them in the wide viewer and in their place in the narrow one; a
  click into the search box leaves the options open

#### Scenario: A menu of others
- **WHEN** the page's control in the toolbar is expanded and closes on the press, and that press
  is on a page
- **THEN** the page is not selected

#### Scenario: Beside the dialog
- **WHEN** the dialog for sections is open and the reader clicks beside it, over a page
- **THEN** the dialog is closed and nothing is selected

#### Scenario: One at a time
- **WHEN** the table of contents is open in a viewer 390 px wide and the reader taps "About this
  PDF", then the button of the contents, then the tag button, then the search options
- **THEN** each time the one tapped is open and the one before is closed

#### Scenario: Work done
- **WHEN** the reader taps a tag in the tag panel of a viewer 390 px wide
- **THEN** the panel is closed, the tag is in the search and the pages found show; in a viewer
  1280 px wide the panel stays open for the next tag

#### Scenario: One rule
- **WHEN** the reader opens the search options, the tags, "About this PDF" or the selection with
  Enter on its button, presses Tab and then Escape
- **THEN** the focus was in the panel, then on what it holds, and is on the button again, with
  the panel closed; `/` then goes to the search

#### Scenario: Tab past the end
- **WHEN** the settings, "About this PDF", the tags or the search options are open with the focus
  in them and the reader presses Tab until the focus has left the panel
- **THEN** the focus is on a page and the panel is closed; `?` opens the table of keys from there

#### Scenario: From a page
- **WHEN** the focus is on page `0:03` and the reader presses `?` and then Escape
- **THEN** the table of keys was open with the focus on it, and the focus is on `0:03` again;
  Escape while the table of contents is open and the focus is on a page closes the contents and
  leaves the focus on that page

#### Scenario: Never lost
- **WHEN** a page is selected, by a click or by Space, and the selection is cleared with Escape
  on its button or with "Clear" in its panel, by key or by mouse
- **THEN** the focus is on the page the keys stand on, and `?` and the arrows work at once

#### Scenario: Escape
- **WHEN** three pages are selected, the selection panel is open and the reader presses Escape
  twice
- **THEN** the first closes the panel and keeps the three pages, the second clears them

### Requirement: Selecting pages by touch
While reading, a finger held on a page or its caption for half a second SHALL select that page
and SHALL NOT enlarge it; lifting the finger SHALL change nothing more. While pages are
selected, a tap with a finger on a page SHALL add it to the selection or take it out, and SHALL
NOT enlarge it; with nothing selected a tap SHALL enlarge, as before. The first page selected
by a long press SHALL bring up the selection panel, which for a finger SHALL hold "Copy" and
"Clear" with its word, each at least 40 px high; in a narrow viewer the strip below the grid
is there instead, and selecting SHALL move no page. A finger that moves more than 10 px before
the half second is over, a scroll of the grid and a second finger SHALL select nothing. Where
the finger that selected a page goes on to scroll the grid without a lift between, that
selection SHALL be taken back and the panel it brought up SHALL close. The
browser's own menu for a long press SHALL NOT open over a page, and no text SHALL be marked.
A mouse held on a page SHALL select on its click as before.

#### Scenario: Held
- **WHEN** nothing is selected and the reader holds a finger on the second page for 700 ms
- **THEN** the second page is selected, no page is enlarged, and the selection panel shows
  "Copy" and "Clear"

#### Scenario: Further taps
- **WHEN** the second page is selected that way and the reader taps the fourth, the third and
  the third again
- **THEN** the selection reads `2, 4` and no page was enlarged

#### Scenario: The end
- **WHEN** the reader taps "Clear" and then a page
- **THEN** nothing is selected and the page is enlarged

#### Scenario: Tap
- **WHEN** the only selected page is tapped
- **THEN** nothing is selected, and the next tap enlarges

#### Scenario: No selection by a gesture
- **WHEN** the reader rests a finger on a page for 300 ms and drags it to scroll, lets a finger
  slip 14 px before holding it, or holds two fingers on the grid
- **THEN** nothing is selected

#### Scenario: Rested, then scrolled
- **WHEN** a finger rests on a page for 650 ms, so that the page is selected, and then drags
  the grid upwards and lifts
- **THEN** the grid has scrolled, nothing is selected and no selection panel shows

#### Scenario: The browser stays out
- **WHEN** a finger is held on the caption of a page
- **THEN** the page is selected, the browser's menu for it is prevented and no text is marked

### Requirement: The long press is told once
Where the device's pointer is a finger, no line SHALL say at the bottom how a page is enlarged
or selected, at no time: the part "Keys" of "About this PDF" says there, under "By touch", what
a tap and a finger that rests do. No note SHALL stand over or beside the pages that does not
answer something the reader did and go by itself or with its button. Where the pointer is a
mouse, the note SHALL say once per browser, with the first plain click that selects a page:
"Double-click a page to enlarge it. ? shows the keys." A click that is the first half of a
double click SHALL NOT bring the line. Who has enlarged a page once knows how: the line SHALL
go when a page is enlarged, by a double click, by Enter or by a link, and SHALL NOT come to a
mouse afterwards, also after a reload. The line shown, it SHALL NOT show again.

#### Scenario: No line where a finger points
- **WHEN** a PDF is shown on a touch device for the first time
- **THEN** no note stands at the bottom, before and after a page is held, and the help holds
  the rows "Tap" and "Press and hold"

#### Scenario: Told once, to a mouse
- **WHEN** the reader clicks a page with a mouse for the first time, and again after a reload
- **THEN** the note says that a double click enlarges the first time and nothing the second

#### Scenario: Not told to who knows
- **WHEN** the reader's first click on a page is a double click, and later a single one, also
  after a reload; or a single click has brought the line and Enter then enlarges the page
- **THEN** no note lies over the enlarged page and the single click brings none; the line that
  stood goes when the page is enlarged

### Requirement: Roles of a grid
For assistive technology the pages SHALL be a grid: the sheet with role `grid`, a name ("Pages"), `aria-multiselectable` and the number of all its rows; every row drawn with role
`row` and its number among all rows, in rising order; every page a `gridcell` with
`aria-selected`. A heading SHALL stay a heading of its level, inside a cell of a row of its
own. What is drawn for the eye alone (bands, trays, rings) SHALL be hidden from assistive
technology.

#### Scenario: Roles
- **WHEN** the fixture deck is shown
- **THEN** every child of the grid is a row or hidden, every child of a row a cell or hidden,
  fewer rows are drawn than `aria-rowcount` says, the heading "0. Organization" is a heading
  of level 1 inside a cell, and a selected page is a selected cell

### Requirement: The selection in a narrow viewer
In a viewer narrower than 640 px, what is selected SHALL stand in a strip of its own below the
grid for as long as pages are selected: their number, their range, "Copy" and "Clear" with its
word, both at least 40 px high, and the links of the selection in a second row where it has
any. The strip SHALL lie over no page: the grid ends above it, so that its last row scrolls
clear of it. The toolbar SHALL get no button for the selection there, so that it keeps its rows
and no page moves when pages are selected or the selection is cleared. While the tag field of
editing is open, which says the number itself and clears, the strip SHALL NOT show. The strip
SHALL stand at the lower edge with the viewer's note above it, so that a note that comes or
goes does not move "Copy" and "Clear". A range that does not fit beside them SHALL keep one line
and end in an ellipsis where it is cut; it is not scrolled sideways, and "Copy" gives all of it.

#### Scenario: A neighbour by touch
- **WHEN** an overview of two PDFs without sections is shown 390 px wide, the reader holds a
  finger on the first page and then taps the second, and the same on the third and fourth
- **THEN** both pages are selected each time, no page and no part of the toolbar has moved, and
  the strip below the grid says "2 pages" with "Copy" and "Clear"

#### Scenario: Copied
- **WHEN** the reader then taps "Copy"
- **THEN** the note says what was copied above the strip, and the strip and the pages stand
  where they stood

#### Scenario: A long range
- **WHEN** every second page of a PDF is selected in a viewer 390 px wide
- **THEN** the strip shows the beginning of the range in one line that ends in an ellipsis, "Copy"
  stands whole beside it and copies the whole range

#### Scenario: Three rows
- **WHEN** pages are selected in that overview at 360, 390 and 430 px
- **THEN** the toolbar has at most three rows and is no taller than without a selection

#### Scenario: The last row
- **WHEN** pages are selected and the reader scrolls the grid to its end
- **THEN** the last page stands whole above the strip

#### Scenario: Beside the tag field
- **WHEN** editing is on at 390 px, three pages are selected and the reader opens "Tag"
- **THEN** the field says "3 pages selected" and the strip is not shown; closed again, the
  strip is back

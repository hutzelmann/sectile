# frame-tags Specification

## Purpose

Lets a reader of a PDF that carries a tag record find, combine and mark slides by their tags.

## Requirements

### Requirement: No tags, no difference
A deck without tags SHALL look and behave as without this capability: no tag button, no tag
panel, no tag list while typing, no tile edge. The tags of a deck SHALL be those of its record
and those given for its pages. Where an installed extension says that tags can be added, the
tag button SHALL stand also in a deck without tags, and its panel SHALL say "No tags yet."

#### Scenario: Pixel for pixel
- **WHEN** the fixture deck without tags is shown, and the reader types `#` in the search box
- **THEN** at a width of 1280 pixels the screenshot equals that before this change, there is no
  tag button and no tag panel, and no list opens

#### Scenario: Broken record in the viewer
- **WHEN** the fixture with a cut-off record is shown
- **THEN** it is shown as the fixture deck without tags, and no error is shown

#### Scenario: Tags given for pages
- **WHEN** the fixture deck without tags is given a tag for two pages
- **THEN** the tag button, the panel, the list while typing and the pins work as for a deck
  with a record

### Requirement: The tag panel
A deck with tags SHALL offer a panel of tag chips, with one chip per tag of the deck in the order
of the deck's tags, grouped by axis, each group introduced by the name of its axis. Tags without
an axis SHALL come last, without a name. A chip SHALL show the tag's colour and label, and the
tag's description as its tooltip. The panel SHALL take no room in the layout: the grid SHALL not
move when it opens or closes.

#### Scenario: Panel of the tagged deck
- **WHEN** the reader opens the tag panel of the tagged fixture deck
- **THEN** it shows the group "task" with "Task", "Exam" and "Homework", then the group "role"
  with "Example", then the group "tool" with "Grapnel"

#### Scenario: Tooltip
- **WHEN** the reader points at the chip "Exam"
- **THEN** its tooltip is the description of `exam` from the record

#### Scenario: Grid stays
- **WHEN** the reader opens the tag panel
- **THEN** the first row of slides stays where it was

### Requirement: Opening the tag panel
A tag button in the toolbar, beside the search box and looking like the other tools, SHALL open
and close the panel. The panel SHALL start closed, on every screen. It SHALL close on Escape and
on a click into the grid, and stay open while the reader uses its chips, except in a narrow
viewer, where it covers the pages and closes when a tag is chosen (see "Panels and menus of the
viewer"). The button SHALL show
how many tags are in the query or pinned, when there are any. Its name SHALL be "Tags", and
"Tags: 3 in use" with such a count.

#### Scenario: Closed at first
- **WHEN** the tagged fixture deck is shown, wide or at 390 pixels
- **THEN** the tag button is in the toolbar beside the search box and no panel is open

#### Scenario: Closing
- **WHEN** the panel is open and the reader presses Escape, or clicks a slide
- **THEN** the panel closes

#### Scenario: Count on the button
- **WHEN** the query is `#exam -#grapnel` and "Example" is pinned
- **THEN** the tag button shows 3

### Requirement: Live counts on chips
Each chip SHALL show the number of frames the query would match if the query held this tag as a
required term and none of its other terms on this tag. With an empty query, that is the number of
frames that carry the tag. A chip whose tag the query requires already, also as one of several
joined by `OR`, SHALL show the number of matching frames that carry it.

#### Scenario: Empty query
- **WHEN** the tagged fixture deck is shown and the search box is empty
- **THEN** each chip shows the number of frames that carry its tag

#### Scenario: Under a query
- **WHEN** the reader types `#exam`, and one frame carries both `exam` and `example`
- **THEN** the chip "Exam" shows the number of frames tagged `exam`, the chip "Example" shows 1,
  and the chip "Homework" shows 0 and is dimmed

#### Scenario: One of two tags
- **WHEN** the reader types `#exam | #homework`
- **THEN** the chip "Homework" shows the number of frames tagged `homework`, not 0

#### Scenario: Under a word
- **WHEN** the reader types `grading`
- **THEN** each chip shows how many frames that contain "grading" carry its tag

### Requirement: Counts stay current
The counts SHALL follow every change of the query and of the slide text read so far. A chip with
the count 0 SHALL be shown dimmed and stay in its place.

#### Scenario: Dimmed chip
- **WHEN** the reader types `#exam`
- **THEN** the chip "Homework" shows 0, is dimmed and keeps its place in the panel

#### Scenario: Text read later
- **WHEN** the reader has typed a word that occurs only in the body of a tagged slide whose text
  is not read yet
- **THEN** the chip of its tag counts that slide once its text has been read

### Requirement: Chips keep their size
A chip SHALL keep its size while its count changes and while it is pointed at, so that no chip
moves when the query or the pins change. Its count SHALL have the room of the largest count it
can show, the number of frames that carry the tag.

#### Scenario: Selecting a tag
- **WHEN** the panel of the tagged fixture deck is open and the reader clicks the chip "Exam"
- **THEN** every chip has the same size and place as before, although the counts of "Task",
  "Homework", "Example" and "Grapnel" changed

#### Scenario: Pointing at a chip
- **WHEN** the reader points at the chip "Exam", and its pin shows
- **THEN** no chip changes its size or place

### Requirement: Chips edit the query
The query in the search box SHALL stay the only filter; chips SHALL change its text. A click on a
chip whose tag has no term in the query SHALL add `#key` at its end, an Alt-click `-#key`. A click
on a chip whose tag has a term in the query, required or left out, SHALL remove every term on that
tag, with an `OR` or `|` that joined it.

#### Scenario: Adding a tag
- **WHEN** the search box holds `grading` and the reader clicks the chip "Exam"
- **THEN** the search box holds `grading #exam`, the grid shows its matches, and the host receives
  a `filter` event

#### Scenario: Leaving a tag out
- **WHEN** the search box is empty and the reader Alt-clicks the chip "Grapnel"
- **THEN** the search box holds `-#grapnel`, and the frames tagged `grapnel` are not shown

#### Scenario: Removing a tag
- **WHEN** the search box holds `#exam | #homework` and the reader clicks the chip "Exam"
- **THEN** the search box holds `#homework`

### Requirement: Chips show the query
A chip whose tag is required in the query SHALL look pressed; one whose tag is left out SHALL
look pressed and crossed out, whether the term was clicked or typed. The chips SHALL be reachable
by keyboard; Enter SHALL act as a click and Alt+Enter as an Alt-click.

#### Scenario: Typed term
- **WHEN** the reader types `-#grapnel` by hand
- **THEN** the chip "Grapnel" looks pressed and crossed out

#### Scenario: Keyboard
- **WHEN** the chip "Exam" has the focus and the reader presses Alt+Enter
- **THEN** the search box holds `-#exam`

### Requirement: Tag list while typing
In a deck with tags, typing `#` at the start of a word in the search box, also after a minus,
SHALL open a list below the search box with the tags whose key or label begins with what follows
the `#`, each with its colour, label, key and the count its chip shows for the query without
the word being typed. The list SHALL close when the
word no longer begins with `#`, and when the search box loses focus.

#### Scenario: Opening the list
- **WHEN** the reader types `patching #` in the tagged fixture deck
- **THEN** a list opens with all five tags and their counts

#### Scenario: Closing by typing
- **WHEN** the list is open and the reader deletes the `#`
- **THEN** the list closes

### Requirement: Picking from the tag list
The first entry of the list SHALL be highlighted. Arrow keys SHALL move the highlight; Enter or a
click SHALL replace the word with `#key` (or `-#key`) and a space, and close the list. Escape
SHALL close the list and keep the query; a second Escape SHALL clear the search as before.

#### Scenario: Narrowing and picking
- **WHEN** the reader types `#ex`, presses the down arrow once and Enter
- **THEN** the list showed "Exam" and "Example" only, and the search box holds `#example `

#### Scenario: After a minus
- **WHEN** the reader types `-#gh` and presses Enter
- **THEN** the search box holds `-#grapnel `

#### Scenario: Escape
- **WHEN** the list is open and the reader presses Escape
- **THEN** the list closes and the search box keeps its text; a second Escape clears it

### Requirement: Pinned tags
A chip SHALL offer a pin. While a tag is pinned, every tile of a frame that carries it SHALL show a
thin edge in the tag's colour along its bottom. Pins SHALL NOT filter the grid, and SHALL NOT
change the query or the counts. Several tags SHALL be pinnable at once; a second activation SHALL
unpin. A pinned chip SHALL show its pin at all times.

#### Scenario: Pinning
- **WHEN** the reader pins "Exam" in the tagged fixture deck with an empty query
- **THEN** all frames are still shown, and exactly the tiles of frames tagged `exam` carry an edge
  in the colour of `exam`

#### Scenario: Pins and search
- **WHEN** "Exam" is pinned and the reader types `-#grapnel`
- **THEN** the frames tagged `grapnel` are hidden, and the remaining exam frames keep their edge

#### Scenario: Unpinning
- **WHEN** "Exam" is pinned and the reader activates its pin again
- **THEN** no tile carries an edge

### Requirement: Where the pin edge shows
A frame with several pinned tags SHALL show one segment of the edge per pinned tag, in the order
of the deck's tags. The edge SHALL show on every overlay step of the frame when steps are shown,
on small cards, and on the cover of a pile that holds such a frame. The edge SHALL NOT cover a
mark's strip or a change flag.

#### Scenario: Two pins
- **WHEN** the reader pins "Exam" and "Example", and one frame carries both
- **THEN** that tile's edge has two segments, in the colours of `exam` and `example`

#### Scenario: Pile
- **WHEN** "Exam" is pinned and the reader folds the slides into piles
- **THEN** the cover of each pile that holds an exam frame carries the edge, and no other does

#### Scenario: Pins with marks
- **WHEN** `1:03` carries a mark and the tag `exam`, and "Exam" is pinned
- **THEN** the tile shows the mark's strip at its left edge and the tag's edge at its bottom

### Requirement: Pins last for the visit
Pins SHALL be kept while the same deck is shown, also across a rebuild under live reload and while
the query changes. A pin on a tag that a rebuild removes SHALL be dropped. A new deck SHALL start
without pins. Pins SHALL NOT be kept for later visits.

#### Scenario: Rebuild
- **WHEN** "Exam" is pinned and the watched deck is rebuilt with the same tags
- **THEN** the exam tiles of the new version carry the edge

#### Scenario: Reload
- **WHEN** "Exam" is pinned and the reader loads the page again
- **THEN** no tag is pinned

### Requirement: A colour per tag
Each tag SHALL have a colour that follows from its key alone: the same key SHALL have the same
colour in every deck and on every load. Chip, tag list and tile edge SHALL use that colour. The
colour SHALL have a light and a dark variant, each with a contrast of at least 3:1 to the plain
background of the viewer in that appearance. The text of chips and list entries SHALL keep the
viewer's text colour.

#### Scenario: Same key, same colour
- **WHEN** two fixture decks both carry the tag `exam`
- **THEN** its chip has the same colour in both

#### Scenario: Different keys
- **WHEN** the tagged fixture deck is shown
- **THEN** `exam`, `homework`, `example` and `grapnel` have four different colours

#### Scenario: Dark appearance
- **WHEN** the system prefers a dark colour scheme
- **THEN** every tag colour of the tagged fixture deck has a contrast of at least 3:1 to the dark
  background, and the chip labels stay legible

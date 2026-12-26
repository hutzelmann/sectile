# search Specification

## Purpose

Lets the reader find slides by typing words, tolerating typos, and reduces the grid to the slides
that match.

## Requirements

### Requirement: Search filters the grid
While the search box holds a query, the grid SHALL show only frames that match. A heading with no
remaining frame below it SHALL be hidden. Clearing the query SHALL restore the full grid and
SHALL keep what was found in view, among all the others again. A new
query SHALL open folded sections and piles, so that no match is hidden in them.

#### Scenario: Filtering
- **WHEN** the reader types "keelboat" and three frames in one section match
- **THEN** the grid shows those three tiles under their chapter and section headings and nothing
  else

#### Scenario: Match in a folded section
- **WHEN** all sections are collapsed and the reader types a word that one frame contains
- **THEN** the sections open and that frame is shown

#### Scenario: Match in a pile
- **WHEN** the reader has folded slides into piles and types a word that one frame contains
- **THEN** the piles open and that frame is shown as a tile

#### Scenario: No match
- **WHEN** no frame matches the query
- **THEN** the grid is empty and a note says that nothing was found

#### Scenario: Clearing
- **WHEN** the reader clears the search box
- **THEN** all frames and headings are shown again, and the frame that was found is still in
  view

### Requirement: Search syntax
A query SHALL be read as follows. Words separated by spaces SHALL all be required. `OR` in
capitals, or `|`, between two terms SHALL make one of them enough; it joins the terms next to it,
so `a OR b c` means (a or b) and c. A term with a minus in front SHALL leave out the frames that
contain it. Words in double quotes SHALL match only side by side, in that order, spelled exactly.
A query with exclusions only SHALL show every frame that none of them leaves out.

#### Scenario: One of several words
- **WHEN** the reader types `keelboat OR swell`
- **THEN** the frames that contain "Keelboat" and the frames that contain "SWELL" are shown

#### Scenario: Leaving slides out
- **WHEN** the reader types `anchor -exam`
- **THEN** the frames that contain "anchor" are shown, except those that contain "exam"

#### Scenario: Exact phrase
- **WHEN** the reader types `"anchor trees"`
- **THEN** a frame with "Anchor trees model trawls" is shown and a frame with "an anchor on the
  tree" is not

#### Scenario: Only an exclusion
- **WHEN** the reader types `-cartography`
- **THEN** all frames are shown except those of the chapter "Cartography" and those whose text
  contains the word

### Requirement: Searching for a page
A word that is the page label of a slide SHALL find that slide and no other: no typo tolerance, no
word beginnings, and no slides that merely mention the label. A word shaped like a page label (a
digit together with a mark such as a colon) that is no complete label SHALL find the slides whose
label begins with it, and nothing when there is none. Words with a digit SHALL never be matched
with typo tolerance.

#### Scenario: Exact page
- **WHEN** the reader types `4:19`
- **THEN** the slide `4:19` is shown, and neither `4:9` nor `4:18` nor a slide that mentions 4:19

#### Scenario: On the way to a page
- **WHEN** the reader has typed `1:1`
- **THEN** the slides `1:10` to `1:19` are shown and no other

#### Scenario: A year
- **WHEN** a slide contains "2023" and the reader types `2024`
- **THEN** that slide is not shown

### Requirement: Exclusions are strict
A term with a minus SHALL leave out only frames that contain the word itself or a word beginning
with it. Typo tolerance SHALL NOT apply to exclusions.

#### Scenario: Look-alike word
- **WHEN** a frame contains "tickets" and the reader types `keelboat -tickats`
- **THEN** the frame is still shown

### Requirement: Syntax help
The search box SHALL offer a panel that explains the syntax with examples and holds the options
of the search. The panel SHALL close on Escape and on a click into the grid. In a deck with tags,
the panel SHALL also explain `#tag` and `-#tag` with a tag of that deck. Below the syntax it
SHALL hold a second table "Keys" with the keys of the search (`/`, Escape), of what has the
focus (Enter enlarges, the arrows go on, Escape closes; Space selects) and Ctrl+C for the
numbers of the selection.

#### Scenario: Opening the help
- **WHEN** the reader activates the options button in the search box
- **THEN** a panel lists examples for all words, `OR`, exclusion and phrases

#### Scenario: Keys in the help
- **WHEN** the reader opens the panel
- **THEN** a table "Keys" names `/`, Enter, Space and what each does

#### Scenario: Help in a tagged deck
- **WHEN** the reader opens the panel in the tagged fixture deck
- **THEN** it lists an example `#task` and an example `-#task`, and in the fixture deck without
  tags it lists neither

### Requirement: Sections without a match
By default a heading with no remaining frame below it SHALL be hidden. With the setting
`emptySections` at `keep`, every heading SHALL stay, and where none of a section's own frames
match, one placeholder of the size of a tile SHALL stand in their place. The reader SHALL be able
to switch between the two in the search panel; the host page by the attribute `empty-sections`.

#### Scenario: Sections kept
- **WHEN** `emptySections` is `keep` and a query matches one frame in one section
- **THEN** all headings are shown, that section shows its frame, and every other section that has
  frames of its own shows one placeholder saying that nothing matches

#### Scenario: Switching while filtered
- **WHEN** the reader turns the switch on while a matching frame is in view
- **THEN** that frame stays in view

### Requirement: Matching headings keep their section
When a heading matches the query, all frames below it SHALL be shown.

#### Scenario: Query hits a section title
- **WHEN** the reader types "tidal modelling" and a chapter has that title
- **THEN** all frames of that chapter are shown

### Requirement: Typo tolerance
Matching SHALL tolerate small spelling errors and SHALL match word beginnings, without regard to
upper and lower case.

#### Scenario: Typo
- **WHEN** the reader types "kerberso"
- **THEN** frames containing "Keelboat" match

#### Scenario: Word beginning
- **WHEN** the reader types "carto"
- **THEN** frames containing "Cartography" match

### Requirement: Titles first, slide text in the background
Headings and frame titles SHALL be searchable as soon as the structure is available. The text on
the slides SHALL be read in the background without blocking the grid; the search box SHALL show
how far this has come, and results SHALL update as more text becomes available.

#### Scenario: Searching right after load
- **WHEN** the reader types a word that occurs in a frame title while slide text is still being
  read
- **THEN** that frame is shown at once, and the search box shows the reading progress

#### Scenario: Text arrives later
- **WHEN** a word occurs only in the body of a slide whose text is read after the query was typed
- **THEN** that frame appears in the grid once its text has been read

### Requirement: Steps of a frame searched as one
The text of all steps of a frame SHALL count as the text of that frame.

#### Scenario: Word on a later overlay step
- **WHEN** a word appears only on the third step of a collapsed frame
- **THEN** a query for that word shows the frame

### Requirement: Filter change is announced
The viewer SHALL fire a `filter` event with the query and the number of matching frames whenever
the search result changes, also when the number stays the same.

#### Scenario: Host shows a count
- **WHEN** a query reduces the grid to twelve frames
- **THEN** the host receives a `filter` event with the count 12

### Requirement: Groups without a match
By default a group with no remaining frame SHALL be hidden with its name, and the tiles that
remain SHALL close up in the row. With `emptySections` at `keep`, such a group SHALL keep its
name and its surface, with one placeholder of the size of a tile in the place of its tiles; the
tiles of the next group SHALL follow the placeholder in the same row.

#### Scenario: Group hidden
- **WHEN** a query on the fixture deck matches only `1:12`, a slide of "Topic 2"
- **THEN** the grid shows the name "Topic 2" above `1:12` and no "Topic 1"

#### Scenario: Group kept
- **WHEN** `emptySections` is `keep` and the same query is active, at five tiles per row
- **THEN** "Topic 1" stands above one placeholder saying that nothing matches, and "Topic 2"
  with `1:12` follows it in the same row

#### Scenario: Folded group under a kept search
- **WHEN** "Topic 1" is folded, `emptySections` is `keep` and the same query is active
- **THEN** "Topic 1" shows its stub and no placeholder

### Requirement: Tag terms in the syntax
In a deck with tags, a word that begins with `#` SHALL be a tag term. A tag term SHALL combine
with the other terms as a word does: required, joined by `OR` or `|`, or left out with a minus.
A `#` in double quotes SHALL be part of a phrase, and a `#` alone SHALL be ignored.

#### Scenario: Tag and word
- **WHEN** the reader types `#exam grading` in the tagged fixture deck
- **THEN** the frames tagged `exam` that contain "grading" are shown and no other

#### Scenario: One of two tags
- **WHEN** the reader types `#exam | #homework` in the tagged fixture deck
- **THEN** the frames tagged `exam` and the frames tagged `homework` are shown and no other

#### Scenario: Tag left out
- **WHEN** the reader types `-#grapnel` in the tagged fixture deck
- **THEN** every frame is shown except those tagged `grapnel`

#### Scenario: Tag without another
- **WHEN** the reader types `#task -#homework` in the tagged fixture deck
- **THEN** the frames tagged `task` are shown except those also tagged `homework`

### Requirement: A tag term finds tagged frames
A tag term `#key` SHALL match the frames that carry the tag `key`, without regard to upper and
lower case. A complete key SHALL match exactly: no typo tolerance and no tag that merely begins
with it. A tag term SHALL NOT match slide text, titles or headings, and a plain word SHALL NOT
match tags.

#### Scenario: Tag, not text
- **WHEN** the reader types `#exam` in the tagged fixture deck, where the frame `2:07` "Exam and
  Grading 2.2.2" carries no tag
- **THEN** exactly the frames tagged `exam` are shown, and `2:07` is not

#### Scenario: Word, not tag
- **WHEN** the reader types `homework` in the tagged fixture deck, where no slide contains the
  word
- **THEN** no frame is shown, also none tagged `homework`

#### Scenario: Complete key
- **WHEN** the tagged fixture deck has the tags `exam` and `example`, and the reader types `#exam`
- **THEN** a frame tagged `example` and not `exam` is not shown

#### Scenario: Upper case
- **WHEN** the reader types `#Exam`
- **THEN** the same frames are shown as for `#exam`

### Requirement: A key typed in part
A tag term whose key is no complete key of the deck SHALL match the frames with a tag whose key
begins with it, and nothing when there is none. This SHALL hold for exclusions too.

#### Scenario: On the way to a key
- **WHEN** the reader has typed `#ex` in the tagged fixture deck
- **THEN** the frames tagged `exam` and those tagged `example` are shown

#### Scenario: Unknown key
- **WHEN** the reader types `#exma`
- **THEN** the grid is empty and the note says that nothing was found

### Requirement: Hash words in a deck without tags
In a deck without tags, a word that begins with `#` SHALL be searched as before this change.

#### Scenario: Deck without tags
- **WHEN** the reader types `#grading` in the fixture deck without tags
- **THEN** the same frames are shown as for `grading`

### Requirement: Room for the typed words
The search box SHALL leave room for the typed words beside its count and its buttons at every
width of the viewer, with or without tags: at least 36 pixels with a query typed. Where the
toolbar is short of room, the zoom slider SHALL give way first; the toolbar SHALL NOT overflow.

#### Scenario: Phone and medium widths
- **WHEN** the fixture deck, with or without tags, is shown at 390, 640, 768 and 1280 pixels and
  the reader types `grading anchor`
- **THEN** the search box keeps at least 36 pixels for the words, and nothing in the toolbar is
  cut off

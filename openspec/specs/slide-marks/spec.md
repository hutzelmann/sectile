# slide-marks Specification

## Purpose

Lets a host page lay what it knows about slides over the deck, as marks of kinds it names, and
learn which mark the reader acts on. The viewer knows nothing of what a mark stands for.

## Requirements

### Requirement: Marks from the host page
The viewer SHALL accept a list of marks, each with an id, a page label, a kind, an optional
text and an optional overlay step, and a legend of kinds, each with a name, a tone from a fixed set (neutral, info, success,
warning, error) and whether it starts hidden. A slide SHALL be able to carry several marks. A
kind without an entry in the legend SHALL be named by itself, in the neutral tone. Marks set
before the PDF is read SHALL be shown once it is.

#### Scenario: Several marks on one slide
- **WHEN** the host sets the legend `open` (warning), `later` (neutral) and three marks on `1:03`,
  one `open` and two `later`
- **THEN** `1:03` carries a strip in two segments and the tag "open +2"

#### Scenario: Kind without legend
- **WHEN** the host sets a mark of kind `idea` on `2:06` and no legend
- **THEN** `2:06` carries the tag "idea" in the neutral tone

#### Scenario: Set before loading
- **WHEN** the host sets marks, then `src`
- **THEN** the marks show on their slides when the slides are shown

### Requirement: No marks, no difference
While no marks are set, or `marks` is `null`, the viewer SHALL look and behave as without this
feature and SHALL make no request for it.

#### Scenario: Pixel for pixel
- **WHEN** the fixture deck is shown without marks, and again after marks were set and set to
  `null`
- **THEN** both screenshots are equal, there is no marks bar and no marks button, and the list
  of requests is the same as before this change

### Requirement: Marks on cards
A slide with shown marks SHALL carry a strip along the left edge of its card, one segment per kind
(at most three, most important at the top), and in its caption a tag with the name of its most
important kind and the number of further marks. A small card SHALL carry a hollow ring in that
tone instead. Marks SHALL NOT use a ring around the card.

#### Scenario: Strip and tag
- **WHEN** `1:03` carries one `open` mark
- **THEN** its card has a strip at its left edge in the warning tone, the tag "open", and its
  ring is that of any card

#### Scenario: Small card
- **WHEN** the reader zooms out until cards show their page label only
- **THEN** `1:03` carries a hollow ring in the warning tone and still its strip

### Requirement: Marks beside change flags
A slide that is changed against `base` and marked SHALL show both: the change on the top edge
with its filled word, the marks on the left edge with their outlined tag. The map SHALL draw such
a slide half in the mark's tone and half in the change colour. "Most of this deck changed" SHALL
hide change flags only.

#### Scenario: Both on one card
- **WHEN** the second fixture deck is compared with the first and `0:04` carries an `open` mark
- **THEN** `0:04` has a strip on top in the changed colour with the word "changed", and a strip
  on the left in the warning tone with the tag "open"

#### Scenario: One bar
- **WHEN** a base is set and marks are set
- **THEN** one bar under the toolbar holds the group of changes and the group of marks, each
  with its own name, "Only changes" in the first and "Only marked" in the second

### Requirement: Marks in the map
The map SHALL fill a slide with shown marks in the tone of its most important kind. Selection,
linked slides and the slide reached SHALL keep their own colours. A folded pile that holds
marks SHALL be outlined in the tone of its most important kind.

#### Scenario: Colours
- **WHEN** `1:03` carries an `open` mark and `2:06` a `later` mark
- **THEN** the map shows the warning tone and the neutral tone at those slides, and `1:03` is
  drawn as selected once it is selected

### Requirement: Marks in folded parts
A pile SHALL show the number of shown marks among its slides, and carry the strip of their
kinds. The tab of a folder and a folded heading row SHALL show the number of shown marks below
them. Their accessible names SHALL give the counts per kind.

#### Scenario: Pile
- **WHEN** two slides of the group "Open decks" of the fixture of groups carry `open` marks and
  the reader folds slides into piles
- **THEN** the pile of "Open decks" shows the count 2, and its name says "2 marks: 2 open"

#### Scenario: Folder and heading
- **WHEN** three slides of "1.1 Docking Principles" carry marks and the section lies in its folder
- **THEN** the folder's tab shows 3; after the chapter "1. Principles" is folded on its heading,
  its heading row shows the number of all shown marks of the chapter

### Requirement: Marks in the bar
While `marks` is an array, the bar under the toolbar SHALL hold a group of marks, after the group
of changes when there is a base, in the same row. For each kind with marks it SHALL show the count
and the name, in the order of the legend, each a switch that hides and shows that kind; with no
marks it SHALL say "No marks". The
toolbar button of the bar SHALL carry the number of shown marks.

#### Scenario: Counts
- **WHEN** the host sets 2 `open` marks and 12 `later` marks with `later` hidden
- **THEN** the bar reads "2 open" (pressed) and "12 later" (not pressed), the toolbar button
  says 2, and no card carries a `later` mark

#### Scenario: Switching a kind on
- **WHEN** the reader presses "12 later"
- **THEN** the twelve slides carry their marks and the toolbar button says 14

#### Scenario: Last mark resolved
- **WHEN** the host sets `marks` to an empty list after it held marks
- **THEN** the bar stays and says "No marks", and the grid does not move

### Requirement: Changes and marks apart in one bar
The group of changes and the group of marks SHALL be named apart for screen readers and set
apart by a divider and by the marks' flag icon. When the row is too narrow for both, the group of
marks SHALL start a new line, and a group wider than the row SHALL wrap inside itself. Hiding
the bar SHALL leave the marks. Host pages SHALL be able to put controls at the start of the group
of marks and at the end of the bar.

#### Scenario: Narrow viewer
- **WHEN** a base and marks are set and the viewer is 360 px wide
- **THEN** the group of marks starts below the group of changes, and no control of the bar lies
  outside the viewer

### Requirement: Telling the host of switched kinds
Every change of the set of hidden kinds, by the reader or by the host, SHALL fire a `markkinds`
event with the hidden kinds, in the order of the legend. The host SHALL be able to read and set
the hidden kinds.

#### Scenario: Reader switches
- **WHEN** `later` is hidden and the reader presses "12 later"
- **THEN** one `markkinds` event fires with `hidden: []`, and `hiddenMarkKinds` is empty

#### Scenario: Host switches
- **WHEN** the host sets `hiddenMarkKinds` to `['open']`
- **THEN** `markkinds` fires with `hidden: ['open']` and no card carries an `open` mark

### Requirement: Working with marks
The bar SHALL offer "Only marked", which reduces the grid to slides with shown marks and
combines with the search and the other filters; previous and next mark, round and round, which
go to the slide and ring it, opening its pile if it lies in one; and "Select", which selects the
slides with shown marks.

#### Scenario: Only marked
- **WHEN** `1:03` and `2:06` carry shown marks and the reader switches on "Only marked"
- **THEN** the grid shows `1:03` and `2:06`, and a search for a word of `2:06` leaves `2:06`

#### Scenario: Next mark into a pile
- **WHEN** slides are folded into piles and the reader presses "Next mark"
- **THEN** the pile of the first marked slide is open and that slide is ringed

#### Scenario: Select
- **WHEN** the reader chooses "Select"
- **THEN** the selection is `1:03, 2:06`

### Requirement: Telling the host of an activated mark
Activating a mark's tag, by click or by keyboard, SHALL fire a cancelable `mark` event with the
mark's id, label, step (`null` for a mark on the slide), kind, tone and text. A tag of a slide with several shown marks SHALL open a list
of them, each entry firing the event for its mark. Unless the event is cancelled, the viewer
SHALL go to the slide and ring it. The lightbox SHALL show the marks of its slide as tags that
fire the same event.

#### Scenario: Click
- **WHEN** the reader clicks the tag "open" of `1:03`, which carries the mark `{ id: 'D-12',
  kind: 'open', text: 'Figure too small' }`
- **THEN** one `mark` event fires with `{ id: 'D-12', label: '1:03', step: null, kind: 'open',
  tone: 'warning', text: 'Figure too small' }`

#### Scenario: Keyboard and several marks
- **WHEN** the reader tabs to the tag "open +2" of a slide and presses Enter
- **THEN** a list of three marks opens; Enter on the second fires `mark` for it; Esc closes the
  list and focus is on the tag again

#### Scenario: Cancelled
- **WHEN** the host cancels the `mark` event
- **THEN** the grid does not scroll and no slide is ringed

#### Scenario: In the lightbox
- **WHEN** the reader opens `1:03` in the lightbox
- **THEN** the tag "open" is shown with the slide, and activating it fires `mark`

### Requirement: Marks on an overlay step
A mark with a step SHALL belong to that step of its slide. Where steps are folded into one tile it
SHALL count for the slide like any mark and name its step in the list of the slide's marks. With
every step shown as a tile it SHALL be on the tile of its step only, while a mark without a step
is on every step tile. In the lightbox it SHALL show only while its step is shown, and the step
counter SHALL show which steps hold marks. A step the slide does not have SHALL leave the mark
without a place.

#### Scenario: Collapsed
- **WHEN** a slide with three steps carries a mark on step 1 (0-based) and the reader opens its
  tag's list
- **THEN** the tile carries the strip, and the entry says "step 2 of 3"

#### Scenario: Expanded
- **WHEN** the same mark is set and the reader shows every overlay step
- **THEN** only the tile of the second step carries the strip and the tag, and a mark without a
  step on the same slide is on all three tiles

#### Scenario: Lightbox
- **WHEN** the reader opens that slide in the lightbox on its first step and steps on
- **THEN** the step mark's tag shows on the second step only, and the counter marks the second
  step

#### Scenario: Detail and range
- **WHEN** the reader activates the step mark
- **THEN** the `mark` detail has `step: 1`, and `marksIn` of the slide's label holds it with
  `step: 1`

#### Scenario: Step out of range
- **WHEN** the host sets a mark on step 5 of a slide with three steps
- **THEN** the mark is in `unplacedMarks`

### Requirement: Marks without a place
Marks whose label is not a page label of the PDF SHALL be left out of the view and listed in a
read-only property, which is `null` until the labels are known. The bar SHALL say how many there
are and name their labels in a tooltip.

#### Scenario: Unknown label
- **WHEN** the host sets a mark on `1:03` and two on `9:99`
- **THEN** `unplacedMarks` holds the two marks on `9:99` and the bar says "2 not in this PDF"

### Requirement: Marks of the selection
The marks extension SHALL return the marks on the slides of a range text, all kinds included, in
document order (`in(range)`). The detail of `selectionchange` SHALL carry the range as text and
SHALL NOT carry marks.

#### Scenario: Range
- **WHEN** `1:03` carries one mark and `2:06` two, and the host calls `in('1:01-2:06')` on the
  marks extension
- **THEN** it returns the three marks, that of `1:03` first

#### Scenario: Selection event
- **WHEN** the reader selects `2:06` and the host calls `in(detail.text)` in its
  `selectionchange` listener
- **THEN** it gets the two marks of `2:06`, also when their kind is hidden, and the detail
  itself has no `marks`

### Requirement: Replacing marks keeps the view
Setting marks, the legend or the hidden kinds again SHALL replace what is shown without
rendering previews again and SHALL keep zoom, place, selection, search, folded sections, the
lightbox and the reader's switches of kinds, also when the host sets the legend again with
`hidden` on a kind the reader switched on. Marks SHALL stay through `reload()` and be placed on
the new version by label.

#### Scenario: Replace
- **WHEN** the reader has zoomed, scrolled, searched, selected and folded, and the host sets new
  marks
- **THEN** the count of rendered previews is unchanged and the first visible slide, the
  selection, the search and the folds are those before

#### Scenario: Reload
- **WHEN** the host calls `reload()` with a version in which a slide was inserted before `1:03`
- **THEN** the mark on `1:03` is on the slide now labelled `1:03`, and `unplacedMarks` is
  recomputed

### Requirement: Marks for every reader
Marks SHALL NOT be told by colour alone: each tone appears with its kind's name or with a named
count. Tags and the kind switches SHALL be reachable by keyboard, and the name of a slide SHALL
include its shown marks. Setting marks SHALL announce nothing.

#### Scenario: Names
- **WHEN** `1:03` carries one `open` and two `later` marks, all shown
- **THEN** its slide is named "Slide 1:03: <its title>, 1 open, 2 later" and its tag is a button in
  the tab order of the card

### Requirement: The bar's button when no mark is shown
The toolbar button of the bar SHALL show the number of shown marks whether the bar is open or
closed. With marks set but none shown, it SHALL show the flag without a number, and its name
SHALL say how many marks are switched off.

#### Scenario: All kinds switched off
- **WHEN** 12 marks of the kind `later` are set, `later` is switched off, and the bar is closed
- **THEN** the button shows the flag and no number, and its name ends with "12 marks switched off"

#### Scenario: Bar closed with marks shown
- **WHEN** 2 marks are shown and the bar is closed
- **THEN** the button shows 2

### Requirement: Hatched kinds
A legend entry SHALL take an optional style, `tag` or `hatch`; without it, or with any other
value, the kind SHALL look as before. A card with a shown mark of a hatched kind, on the slide or
on the step the card shows, SHALL carry diagonal stripes in that kind's tone over its picture and,
in their middle, a filled pill with the kind's name in capitals. A small card SHALL carry the
stripes only. Of several hatched kinds on one card, the most important SHALL give tone and name.
Strip and tag SHALL stay as they are, and the stripes SHALL NOT take clicks meant for the picture.

#### Scenario: Hatched card
- **WHEN** the legend gives `work` the style `hatch` and the tone `info`, and `1:03` carries one
  `work` mark
- **THEN** the picture of `1:03` is covered by stripes, a pill in the info tone reads "IN WORK"
  in its middle, its strip and its tag "in work" are there, and a click on the picture selects
  the slide

#### Scenario: Tag by default
- **WHEN** a kind has no style, or the style `fancy`
- **THEN** its cards have no stripes

#### Scenario: Most important hatched kind
- **WHEN** a card carries marks of two hatched kinds
- **THEN** the pill names the one earlier in the legend, in its tone

#### Scenario: Small hatched card
- **WHEN** the reader zooms out until cards show their page label only
- **THEN** the hatched card keeps its stripes and has no pill

#### Scenario: Step
- **WHEN** a `work` mark is on step 2 of `1:03` and the steps are shown
- **THEN** only the card of step 2 is hatched

### Requirement: Marks are an extension
Marks SHALL be an optional extension, installed with `use(marks())`. The object that `use`
returns SHALL carry what the element carried: `marks`, `kinds` (was `markKinds`), `only` (was
`marksOnly`), `hidden` (was `hiddenMarkKinds`), `unplaced` (was `unplacedMarks`) and `in(range)`
(was `marksIn`). The events `mark` and `markkinds` SHALL fire on the viewer element as before.
Every other requirement of this capability SHALL hold for a viewer on which the extension is
installed.

#### Scenario: Installed
- **WHEN** a page installs the extension and sets `marks` and `kinds` on the returned object
- **THEN** cards, piles, folded headings, the map, the bar and the lightbox show the marks as
  before

#### Scenario: Not installed
- **WHEN** no page installs it
- **THEN** the viewer's script holds no code for marks and the element has no `marks` member

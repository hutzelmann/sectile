# change-view Specification

## Purpose

Shows the result of the comparison in the viewer in a way that fits its other marks, stays calm
when much changed, and can be handed on as a page range.

## Requirements

### Requirement: Base version
The extension SHALL accept the address of an earlier version of its PDF (`base`) and, when it is
made, a function that brings a difftych result of the two versions. With both, the viewer SHALL
load the earlier version in the background, after the slides of the current PDF are shown, and
set the flags from the result; it SHALL compare neither text nor pictures itself. Without a base
or without the function the viewer SHALL show nothing of the comparison and SHALL load nothing
for it. Changing the base SHALL compare anew without loading the current PDF again.

#### Scenario: A result brought
- **WHEN** the function answers with the result of the two versions
- **THEN** the counts appear and `complete` is true

#### Scenario: No comparison to be had
- **WHEN** the function fails, or its answer belongs to other files
- **THEN** the bar says "This build could not be compared.", with the reason as tooltip

#### Scenario: No base
- **WHEN** the viewer shows a PDF and no base is set
- **THEN** no changes bar and no flag is visible and only that PDF is requested

#### Scenario: No result brought
- **WHEN** the extension is made without the function and a base is set
- **THEN** no changes bar and no flag is visible and only the PDF shown is requested

#### Scenario: Base cannot be read
- **WHEN** the base address answers with an error
- **THEN** the bar says that the earlier version could not be read and the deck stays usable

### Requirement: Flags on cards
A changed, new or moved slide SHALL carry a coloured strip along the top edge of its card and a
short word in its caption ("changed", "new", "moved"); a card too small for the word SHALL carry
a dot instead. The flags SHALL NOT use a ring around the card. The colours SHALL be theme
properties with a light and a dark value.

#### Scenario: Changed slide
- **WHEN** the second fixture deck is compared with the first
- **THEN** the card `0:04` has a strip and the word "changed", and its ring is that of any card

#### Scenario: Later labels
- **WHEN** a slide was inserted before `1:05`
- **THEN** `1:05` and `1:06` carry no flag

### Requirement: Changes bar
With a base, a bar directly under the toolbar SHALL show the number of changed, new, moved and
removed slides, or that nothing changed. A toolbar button that carries the total SHALL hide and
show the bar; hiding it SHALL leave the flags. The bar SHALL NOT overlap the selection panel.

#### Scenario: Counts
- **WHEN** the second fixture deck is compared with the first
- **THEN** the bar reads "2 changed", "1 new", "1 moved", "1 removed"

#### Scenario: Hidden
- **WHEN** the reader presses the toolbar button
- **THEN** the bar is gone and the card `0:04` still carries its flag

### Requirement: Working with the changes
The bar SHALL offer a switch "Only changes" that reduces the grid to changed, new and moved
slides, combined with the search and the other filters; buttons that go to the next and the
previous change, round and round; and an action that selects all changed, new and moved slides.

#### Scenario: Only changes
- **WHEN** the reader switches on "Only changes" on the fixture pair
- **THEN** the grid shows `0:04`, `1:04`, `2:06` and `3:07`, and a search narrows them further

#### Scenario: Select
- **WHEN** the reader chooses "Select"
- **THEN** the selection is `0:04, 1:04, 2:06, 3:07`

### Requirement: Removed slides
The count of removed slides SHALL open a list of them with their title, their page label in the
base and the current slide each followed; choosing that slide SHALL go to it. Removed slides
SHALL NOT appear as cards in the grid.

#### Scenario: List
- **WHEN** the reader opens the list on the fixture pair
- **THEN** it holds one entry, `3:04` "Anchorage Models 3.1.3", "after 3:03"

### Requirement: Changes in the map
The map SHALL draw changed, new and moved slides in their colours. A selected slide, a slide
related by links and the marked slide SHALL keep their own colours.

#### Scenario: Colours
- **WHEN** the fixture pair is compared
- **THEN** the map shows the three change colours, and a changed slide that is then selected is
  drawn as selected

### Requirement: Before and after
On a changed slide the lightbox SHALL offer to show the earlier version of that slide, by a
switch and by the key `B`, and SHALL say on the slide which version is shown. Other slides SHALL
have no such switch. A slide SHALL open in its current version.

#### Scenario: Looking back
- **WHEN** the reader opens `0:04` and presses `B`
- **THEN** the earlier slide is shown with the tag "Before · was 0:04"

#### Scenario: Unchanged slide
- **WHEN** the reader steps on to `0:05`
- **THEN** there is no switch and the current slide is shown

### Requirement: Spotlight on what changed
On a changed slide the lightbox SHALL dim what did not change, in both versions, as the difftych
result says: the boxes marked changed stay as rendered, those marked shifted are lit half, the
rest is dimmed, with soft edges. A version of a page is dimmed only when the result says so for
that side (`light` is `dimmed`) and marks a place on it; the viewer measures nothing of its own.
The dimming SHALL be on whenever the page is opened; the reader SHALL be able to turn it off and
on (key `S`) for the visit. Where neither version of the page would be dimmed, there SHALL be no
control for it.

The earlier page shown is the partner of the page shown. The version tag SHALL be one line that
never grows wider than the page; it is cut with an ellipsis where it does not fit. It says the
version and, of the earlier one, the page label it had. Of the notes of the pair it adds only
where content went to or came from, by the labels of those pages ("content to 9:20", "content
from 9:12"); where no other page can be named, this is left out of the tag. All other notes
SHALL stand in the tooltip of the tag and nowhere on the page, each once and without
measurements; a note `renumbered` is the one word "renumbered", and the notes
`reference-resolved` and `small-shift` are left out. While the reader has the dimming off on a
page that can be dimmed, no notes are shown.

#### Scenario: Most of a page
- **WHEN** the result says that changes light most of a page of the pair (`mostly-lit`,
  `other-mostly-lit`)
- **THEN** nothing is dimmed

#### Scenario: Nothing to dim
- **WHEN** the result dims neither version of the page shown
- **THEN** the lightbox offers Before and After and no control for dimming

#### Scenario: Numbers that counted on
- **WHEN** a changed page has a note `renumbered`
- **THEN** the tooltip of the version tag says "renumbered", and a page whose numbers only
  counted on is not flagged

#### Scenario: Many notes
- **WHEN** a changed page has six notes, four of them of frames that changed their size
- **THEN** the version tag is one line of the height it has without notes, and the four read as
  one in its tooltip

#### Scenario: One new line
- **WHEN** a slide gained one line and the reader opens it in the lightbox
- **THEN** the current version shows that line bright and the rest dimmed, and the earlier
  version shows a bright spot where the line went in

### Requirement: Calm when most changed
When more than a third of the slides are changed, new or moved, the bar SHALL say that most of
the deck changed and SHALL keep the counts; cards and map SHALL carry no flags then, unless "Only
changes" is on.

#### Scenario: Most of the deck
- **WHEN** the fixture deck is compared with a deck that holds 20 of its 54 slides
- **THEN** the bar says "Most of this deck changed", no card is flagged, and "Only changes" shows
  the flagged slides

### Requirement: Telling the host
The viewer SHALL fire an event `changes` with the counts and the page labels per status when a
comparison has a result, and SHALL offer the same as a read-only property. Its `complete` SHALL
be true. A host page SHALL be able to put its own controls at the
end of the bar.

#### Scenario: Event
- **WHEN** the fixture pair is compared
- **THEN** the last event lists `changed: 0:04, 2:06`, `added: 1:04`, `moved: 3:07`, the removed
  slide, and `complete: true`

### Requirement: Host controls at the start of the changes bar
A host page SHALL be able to put its own controls at the start of the changes bar, before the
counts, so that its words and the counts read as one sentence. The bar SHALL show when only
such controls are there.

#### Scenario: Words before the counts
- **WHEN** a host page puts the word "Changes" into the place at the start of the changes bar
  of the fixture pair
- **THEN** the word stands left of "2 changed" on the same line

### Requirement: Host opens and closes the bar
The host page SHALL be able to read whether the bar under the toolbar is open and to open or
close it, also before the PDF is read. Its write SHALL act as the toolbar button does but SHALL
NOT be kept as the reader's choice. When the reader opens or closes the bar with the toolbar
button, the viewer SHALL fire `bartoggle` with whether it is open; it SHALL NOT fire it for the
host's writes. A page that never writes it SHALL see the bar as before.

#### Scenario: Host closes the bar
- **WHEN** marks are set whose kinds are all switched off and the host writes `barOpen = false`
- **THEN** the bar is hidden, `barOpen` reads false, no `bartoggle` fires, and the reader's
  stored choice is unchanged

#### Scenario: Written before the PDF is read
- **WHEN** the host writes `barOpen = false` and sets marks before the slides are shown
- **THEN** the bar is hidden once they are

#### Scenario: The reader chooses
- **WHEN** the host closed the bar and the reader presses the toolbar button
- **THEN** the bar is shown, `bartoggle` fires with `open: true`, and the choice is kept for the
  next visit

#### Scenario: Never written
- **WHEN** a page never writes `barOpen` and the reader has not chosen
- **THEN** `barOpen` reads true and the bar shows as soon as it has something to hold

### Requirement: The comparison is an extension of the watch part
The comparison with an earlier version SHALL be the optional extension `changes`, delivered with
the watch part and usable without the watch server. The object that `use(changes())` returns
SHALL carry `base`, `baseCacheKey`, `only` (was `changesOnly`) and `result` (was `changes`). The event `changes` SHALL fire on the viewer element as before. Every other
requirement of this capability SHALL hold for a viewer on which the extension is installed.

#### Scenario: Installed by any page
- **WHEN** a page that is not served by `sectile watch` installs the extension with a function
  that brings a result, and sets `base` to the address of the other PDF
- **THEN** the changed slides are flagged and the bar shows the counts

#### Scenario: Not installed
- **WHEN** no page installs it
- **THEN** the viewer never loads a second PDF and the element has no `base` member

# live-reload Specification

## Purpose

Lets a page that knows the PDF was rebuilt show the new version without throwing the reader out
of what they were doing.

## Requirements

### Requirement: Reload in place
The viewer SHALL offer a method that loads the PDF again and swaps the new version in. Until the
new version's slides and headings are known, the old grid SHALL stay on screen; the viewer SHALL
NOT show an empty grid or a loading message in between.

#### Scenario: No blank screen
- **WHEN** a host asks to reload while the grid shows slides
- **THEN** from frame to frame the grid holds slides with previews, and no loading message

### Requirement: What is kept
A reload SHALL keep the zoom level, the slide at the top of the view at its place, the selection,
the search and its result, folded sections, unfolded overlay steps and an open lightbox. A slide
SHALL be found in the new version by its label and title, else by a title that only it has, else
by its label. When the slide in view is gone, the nearest earlier slide that is still there SHALL
take its place.

#### Scenario: Place and zoom
- **WHEN** the deck is reloaded as its second version while `2:07` is in view
- **THEN** the cards have the same width and `2:07` stands where it stood

#### Scenario: Selection follows the slides
- **WHEN** `2:06-2:08, 3:12` is selected and `3:12` is `3:07` in the new version
- **THEN** the selection reads `2:06-2:08, 3:07`

#### Scenario: Search
- **WHEN** the grid is filtered to one match and the deck is reloaded
- **THEN** the query stays and the grid shows that match throughout

### Requirement: A broken file changes nothing
When the new version cannot be read, or is cut off, the viewer SHALL keep the old one with all
its state, SHALL say so in a short note, and SHALL take a good version on a later reload.

#### Scenario: Cut-off file
- **WHEN** a host reloads from a file that holds the first half of a PDF
- **THEN** the method reports failure, a note says the last version stays, and the selection is
  as before

#### Scenario: Next try
- **WHEN** the host reloads again from a whole PDF
- **THEN** the new version is shown

### Requirement: Comparison across a reload
After a reload the comparison with the base SHALL be worked out anew. The viewer SHALL keep the
version shown before, so that a host that then names it as the base gets the comparison without
that PDF being fetched again.

#### Scenario: Previous version as base
- **WHEN** a host reloads to the second version and then sets the base to the address of the first
- **THEN** the changes are shown and the first version was requested only once

### Requirement: Presentation across a reload
A reload SHALL NOT end a presentation. When the slide presented is gone in the new version, the
nearest earlier slide that is still there SHALL be shown, else the nearest later one.

#### Scenario: Slide moved
- **WHEN** `3:12` is presented and the deck is reloaded as its second version, where it is `3:07`
- **THEN** `3:07` shows on the full screen

#### Scenario: Slide gone
- **WHEN** the slide presented does not exist in the second version
- **THEN** the nearest earlier slide shows on the full screen

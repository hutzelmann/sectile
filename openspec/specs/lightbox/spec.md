# lightbox Specification

## Purpose

Shows one slide large over the grid, lets the reader step through slides and overlay steps, and
lets a host program replace this behaviour.

## Requirements

### Requirement: Slide opens enlarged
A double click on a tile, Enter on a focused tile, or a tap with a finger SHALL open its slide in
a lightbox that fills the viewport and shows the heading path (for example chapter > section >
title) and the page label. A single click with a mouse SHALL NOT open it; it selects (see
slide-grid).

#### Scenario: Double click on a tile
- **WHEN** the reader double-clicks the tile `1:04` in section "2. Terminology" of chapter
  "1. Introduction"
- **THEN** the slide fills the viewport with "1. Introduction > 2. Terminology", its title and
  `1:04`

#### Scenario: Single click
- **WHEN** the reader clicks the tile `1:04` once with a mouse
- **THEN** no lightbox opens

#### Scenario: Tap on a phone
- **WHEN** the reader taps the tile `1:04` with a finger
- **THEN** the slide opens enlarged

### Requirement: Stepping through steps and frames
In the lightbox, the keys that move through the slides SHALL be those of the presentation: Right,
Down, Page Down, Space, Enter and `N`, and swipe gestures, SHALL move one step forward; Left, Up,
Page Up, Shift+Space, Backspace and `P` one step back; past the last or first step of a frame to
the neighbouring frame. Shift with any arrow key SHALL move by whole frames, to the fully built
slide. Home and End SHALL go to the first and the last slide. Typing a page label and Enter SHALL
go to that slide as while presenting, with the same display and note. Enter and Space on a
focused button or link SHALL belong to that control, except while a label is typed. Keys an
installed extension takes SHALL go to it first. The keys that blank the screen SHALL do nothing
in the lightbox. On opening, no button SHALL have the focus, so that Space and Enter step.

#### Scenario: Through overlay steps
- **WHEN** a frame with three steps is open at step 1 and the reader presses the right arrow three
  times
- **THEN** steps 2 and 3 are shown, then the first step of the next frame

#### Scenario: Keys as in the presentation
- **WHEN** `0:03` with three steps is opened at step 1 and the reader presses Down twice and Enter
- **THEN** steps 2 and 3 show, then the first step of `0:04`

#### Scenario: By whole slides
- **WHEN** `0:03` is open and the reader presses Shift with the right or the down arrow
- **THEN** the last step of the next frame is shown

#### Scenario: Going to a slide
- **WHEN** the reader types `2:05` and presses Enter
- **THEN** `2:05` shows

#### Scenario: Only in the presentation
- **WHEN** the reader presses `W` in the lightbox
- **THEN** the screen stays as it is

#### Scenario: A focused control
- **WHEN** the Close button has the focus and the reader presses Space
- **THEN** the lightbox closes

### Requirement: Slides change at once
A step to the next or previous slide SHALL show that slide sharp at once, without a rough
picture in between. The lightbox SHALL prepare the slides one step away for this while the
reader looks at the current one. Where a slide is not prepared, as after a jump, the slide
before SHALL stay until the new one is sharp, for at most a moment; then a rough picture MAY
stand in.

#### Scenario: Next slide
- **WHEN** the reader has looked at a slide for a second and presses the right arrow
- **THEN** the next slide shows sharp at once

#### Scenario: Holding a key down
- **WHEN** the reader holds the right arrow down
- **THEN** the lightbox keeps showing slides passing, sharp or rough, and ends sharp

### Requirement: Keys work wherever focus is
While the lightbox is open, its keys SHALL work whether or not keyboard focus lies inside it, and
the grid behind SHALL NOT react to them.

#### Scenario: Focus left on the page
- **WHEN** the lightbox is open, focus is on the page behind it, and the reader presses the right
  arrow
- **THEN** the next step or slide is shown

### Requirement: Stepping follows the search filter
While a search filter is active, stepping SHALL move through the frames shown in the grid only.

#### Scenario: Filtered grid
- **WHEN** a query leaves the frames `1:04` and `3:02` in the grid, `1:04` is open and the reader
  presses Shift+Down
- **THEN** `3:02` is shown

### Requirement: Closing
Escape or a click outside the slide SHALL close the lightbox, and the grid SHALL then show the
frame last viewed. The Escape that leaves a presentation SHALL NOT close the lightbox as well,
also when the key is held down. A press that starts on the slide and is released beside it, as
when selecting text, SHALL NOT close the lightbox.

#### Scenario: Closing after moving on
- **WHEN** the reader opens `1:04`, moves to `1:09` and presses Escape
- **THEN** the lightbox closes and the tile `1:09` is visible in the grid

#### Scenario: Escape held down
- **WHEN** the reader holds Escape down while presenting
- **THEN** the presentation ends and the lightbox stays open

#### Scenario: Selection ends beside the slide
- **WHEN** the reader presses the mouse on the text of the slide, drags beyond the slide's edge
  and releases it there
- **THEN** the lightbox stays open and the text dragged across is selected

### Requirement: Focus stays in the lightbox
While the lightbox is open, keyboard focus SHALL stay inside it; on closing, focus SHALL return to
the tile of the frame last viewed.

#### Scenario: Tab key
- **WHEN** the reader presses Tab repeatedly in the open lightbox
- **THEN** focus cycles through the lightbox controls and never reaches the grid behind it

#### Scenario: Last slide
- **WHEN** the reader activates "Next" on the last slide
- **THEN** nothing moves, and the arrow keys and Escape still work

### Requirement: Each page at its own proportions
The enlarged slide SHALL have the proportions of the page shown, also when pages of one PDF
differ, and SHALL never show content of a PDF that was shown before.

#### Scenario: Source changed
- **WHEN** a slide of one PDF was open, the host sets another `src`, and the reader opens the
  first slide of the new PDF
- **THEN** the new slide is shown, at the proportions of its page

### Requirement: PDF links work
Links on the enlarged slide SHALL work: a link to a place in the same PDF SHALL show the target
frame, and a link to a web address SHALL open in a new tab. A link to the first page of a frame
with several steps SHALL show its last step, as the handout shows the frame; a link to a later
step SHALL show that step.

#### Scenario: Internal link
- **WHEN** the reader clicks a link that points at the frame `3:02`
- **THEN** the lightbox shows `3:02`

#### Scenario: Web link
- **WHEN** the reader clicks a link to `https://example.org`
- **THEN** that address opens in a new tab and the lightbox stays open

#### Scenario: Link to a frame with steps
- **WHEN** the reader clicks a link to the first page of the frame `2` with three steps
- **THEN** the lightbox shows `2` at step 3 of 3

#### Scenario: Link to a later step
- **WHEN** the reader clicks a link to the second page of the frame `2` with three steps
- **THEN** the lightbox shows `2` at step 2 of 3

#### Scenario: Link to a frame of one page
- **WHEN** the reader clicks a link to the frame `3` of one page
- **THEN** the lightbox shows `3`, without steps

### Requirement: Host can replace the lightbox
Before opening a slide, the viewer SHALL fire a cancelable `select` event that carries the frame,
the step and the page label. When the host cancels the event, the lightbox SHALL NOT open.

#### Scenario: Cancelled selection
- **WHEN** a host page cancels the `select` event and the reader clicks a tile
- **THEN** the host receives the page label of that tile and no lightbox opens

### Requirement: Slide text can be copied
The text of the slide shown in the lightbox SHALL be selectable with the mouse and by touch, and
SHALL be copied with the browser's keys and menu, in reading order as the PDF gives it. The
slide SHALL look the same as without this. Ctrl+A (Command+A) SHALL select the text of the slide
shown and nothing else. A selection SHALL go when another slide or step is shown. Text SHALL NOT
be selectable on the earlier version of a changed slide and while presenting. PDF links SHALL
keep working.

#### Scenario: Selecting a line
- **WHEN** the reader opens `0:03` at its first step and drags the mouse across the line "Slide 0:03, step 1 of 3"
- **THEN** the selection holds that text, and the lightbox stays open at `0:03`

#### Scenario: Select all
- **WHEN** the reader opens `0:03` at its first step and presses Ctrl+A
- **THEN** the selection holds the title and "Slide 0:03, step 1 of 3", and no text of the grid

#### Scenario: Next step
- **WHEN** text on `0:03` is selected and the reader presses the right arrow
- **THEN** step 2 is shown and nothing is selected

#### Scenario: Looks unchanged
- **WHEN** the reader opens a slide
- **THEN** no text of the selectable layer is visible over the picture of the slide

#### Scenario: Presenting
- **WHEN** the reader presents a slide and clicks on its text
- **THEN** the next step is shown and nothing is selected

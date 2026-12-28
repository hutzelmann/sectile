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
While a search filter is active, stepping SHALL move through the frames it found only, also
while the others stand in the grid greyed. From a frame that was not found, a step forward SHALL
lead to the next frame found after its place and a step back to the one found before it,
unless a talk stands elsewhere (see "A talk goes on where it left off").
Outside the presentation the lightbox SHALL then say, after the place in the PDF, which of the
frames found this one is: "2 of the 3 shown", or "the only one shown"; while the others are
greyed "2 of the 3 found", or "the only one found". On a frame that was not found it SHALL say
so, set off from the rest: "not among the 3 found" ("shown" while the others are hidden). These
are the words the presentation shows beside its exit button. While
every frame is shown and none greyed it SHALL say nothing of the kind. Closing the lightbox
SHALL keep the search, however it is closed: on a greyed frame, and on a frame the search hides
that a link on a page led to or that was opened directly; the grid SHALL then show the frame
viewed last that it holds, else the next frame it holds after the one closed, else its last.

#### Scenario: Filtered grid
- **WHEN** a query leaves the frames `1:04` and `3:02` in the grid, `1:04` is open and the reader
  presses Shift+Down
- **THEN** `3:02` is shown, and the lightbox says "2 of the 2 shown"

#### Scenario: The only one
- **WHEN** a query leaves one frame in the grid and it is opened
- **THEN** the lightbox says "the only one shown"; once the query is cleared and a frame is
  opened, it says nothing of the kind

#### Scenario: A greyed page
- **WHEN** `anchor` finds `0:03` and `0:08` among others, the others are greyed and the reader
  opens the greyed `0:05`
- **THEN** the lightbox says "not among the 7 found"; Right shows `0:08` and "2 of the 7 found",
  and from `0:05` Left shows `0:03`

#### Scenario: Closing on a greyed page
- **WHEN** the reader closes the lightbox on the greyed `0:05`
- **THEN** the query is still `anchor`, and `0:05` is in view, greyed

#### Scenario: Closing on a page that is not shown
- **WHEN** a search shows `2:02` alone, the reader enlarges it, follows its link to `0:02`, which
  the lightbox calls "not the one shown", and closes there by the cross, by Escape or by a click
  beside the page
- **THEN** the query is as typed, the grid still shows `2:02` alone, and the focus is on it

#### Scenario: Opened on a page that is not shown
- **WHEN** a search shows `2:02` alone, the host opens the lightbox on `0:02` with no frame
  enlarged before, and the reader closes it
- **THEN** the query is as typed, the grid still shows `2:02` alone, and the focus is on it

### Requirement: A talk goes on where it left off
While a search or filter holds, the viewer SHALL remember the frame found that a presentation
showed last. From a frame that was not found, a step forward SHALL then lead to the frame found
after the remembered one, and a step back to the remembered one itself, whatever the place of
the frame shown; several frames from outside in a row SHALL keep it. It SHALL hold on the way
over the overview and for a frame reached by its number, and in the lightbox once a presentation
went before; a frame found that is shown then is the new place. It SHALL end when the query
changes, when a filter no longer lets the remembered frame through, and when another PDF or
overview is opened. With nothing remembered, the step SHALL go by the place of the frame shown.
After the last frame found, a step forward from a frame outside SHALL do nothing, as on that
last frame. On a frame that was not found, the names of the lightbox's Previous and Next SHALL
say where they lead, as "Next: 2:11"; where that is in another PDF of the overview than the
frame shown, with the name of that PDF, as "Next: Storage, page 18".

#### Scenario: On after a page in between
- **WHEN** `anchor` finds `0:03`, `0:08`, `1:02`, `2:11` and three more, the others are greyed,
  the reader presents up to `1:02`, types `3:01`, a page not found far behind, and steps forward
- **THEN** `2:11` shows, the page found after `1:02`

#### Scenario: Back to where the talk stood
- **WHEN** the talk stands at `2:11`, the reader types `0:05` and steps back
- **THEN** `2:11` shows

#### Scenario: Two in a row
- **WHEN** the talk stands at `0:08`, the reader types `3:01`, then `0:05`, and steps on
- **THEN** the second step of `0:05` shows, then `1:02`

#### Scenario: Steps
- **WHEN** the talk stands at `2:11`, a page of three steps, the reader types `0:04` and steps
  back
- **THEN** `2:11` shows fully built, at step 3 of 3

#### Scenario: At the end
- **WHEN** the talk stands at `3:10`, the last page found, the reader types `0:05` and steps
  forward
- **THEN** `0:05` stays, and a step back shows `3:10`

#### Scenario: Named
- **WHEN** the talk stood at `2:11`, the reader has left it for the overview and enlarges the
  greyed `0:05`
- **THEN** the buttons are named "Previous: 2:11" and "Next: 3:04", and on `3:04` "Next" again

#### Scenario: Into another PDF
- **WHEN** five PDFs are one overview, the only page found is page 6 of "Backups", and the
  reader enlarges a greyed slide of the PDF after it
- **THEN** the button back is named "Previous: Backups, slide 6", and Next is named "Next"

#### Scenario: Within the PDF
- **WHEN** the reader enlarges a greyed page of "Backups" before that page
- **THEN** the button is named "Next: 6"

#### Scenario: Another query
- **WHEN** the reader then searches for another phrase that finds `0:03` and `2:11` and
  enlarges `0:05`
- **THEN** the buttons are named "Previous: 0:03" and "Next: 2:11": by the place of `0:05`

#### Scenario: Several PDFs, a page in between
- **WHEN** several PDFs are one overview, a talk through the pages found in the second PDF
  stands at its second page found, and the reader presents a greyed page of the first PDF by
  way of the overview and steps forward
- **THEN** the third page found shows, and a step back from there the second

### Requirement: Closing
Escape or a click outside the slide SHALL close the lightbox, and the grid SHALL then show the
frame last viewed, unless the search hides it (see "Stepping follows the search filter"). The Escape that leaves a presentation SHALL NOT close the lightbox as well,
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

### Requirement: The host is told which page is shown
The viewer SHALL fire a `pagechange` event whenever another page is shown enlarged or presented:
on opening, on every move, on a step within a slide, on a switch between enlarged and presented,
and with no detail (`null`) when none is shown any more. The detail SHALL give the frame index,
step, page index, page label, the number on the page's card, title, read title, the PDF the page
is in, the headings above it and the mode. The event SHALL bubble, cross shadow roots and not be
cancelable. The viewer SHALL offer the same as the read-only property `current`, and to
extensions.

#### Scenario: A move
- **WHEN** a page is shown enlarged and the reader presses the right arrow key
- **THEN** `pagechange` fires once with the next step or page, and `current` equals its detail

#### Scenario: A redraw
- **WHEN** the window is resized or the grid is drawn again while a page is shown
- **THEN** no `pagechange` fires

#### Scenario: Closing
- **WHEN** the large view is closed
- **THEN** `pagechange` fires once with `null`

#### Scenario: The overview
- **WHEN** the reader scrolls the grid
- **THEN** no `pagechange` fires

### Requirement: What arrives later is told
Where the title read from the page or the headings above it become known only after the page was
shown, the viewer SHALL fire `pagechange` again.

#### Scenario: Opened before the text is read
- **WHEN** a page is opened before the text of the PDF is read
- **THEN** `pagechange` fires again once its title is read

### Requirement: A reload tells only of a change
After the PDF is reloaded, the viewer SHALL fire `pagechange` only if something a reader sees of
the page shown changed.

#### Scenario: Only the index changed
- **WHEN** a new version has a page more before the page shown
- **THEN** no `pagechange` fires, and `current` has the new index

#### Scenario: The number changed
- **WHEN** the page shown has another number in the new version
- **THEN** `pagechange` fires once

### Requirement: Turning pages on a touch screen
On a screen without hover the lightbox SHALL show its controls for the previous and the next
slide, each at least 44 px wide and high, in the lower corners of the stage. A swipe SHALL turn
the page as before.

#### Scenario: Previous and Next on touch
- **WHEN** a slide is opened by a tap on a phone held upright
- **THEN** "Previous" and "Next" are seen below the slide, each at least 44 px, and a tap on
  "Next" shows the next slide

### Requirement: The place in the PDF
Outside the presentation the lightbox SHALL say where the slide shown stands as "3 of 62": the
position among the slides of its PDF and their count, also where several PDFs are one overview.
A slide of several pages SHALL count once. A PDF of one slide SHALL show no place.
The place SHALL stand first. While the slide shown is built up over several pages, its step
SHALL follow in words ("step 3 of 3"). The number of the card SHALL follow only where it is
not the number of the place. The accessible name of the lightbox SHALL hold all of it, as
"Slide 0:03, 5 of 54, step 3 of 3".

#### Scenario: 3 of 62
- **WHEN** the third slide of a PDF of 62 slides is open and the reader goes to its second step
- **THEN** the place reads "3 of 62" before and after

#### Scenario: A page whose number is its place
- **WHEN** the second page of a PDF whose pages are numbered from 1 is open
- **THEN** the lightbox shows "2 of" and the count, and no second number

#### Scenario: Not in the presentation
- **WHEN** the presentation starts
- **THEN** no place is shown

### Requirement: Looking keeps a selection of several
Opening a slide by a double click SHALL leave a selection of several slides as it was before
the double click. A single selected slide SHALL follow the reader to the slide the lightbox is
closed on, as before.

#### Scenario: Several selected
- **WHEN** two slides are selected, a third is opened by a double click, the reader goes on and
  closes the lightbox
- **THEN** the two slides are selected

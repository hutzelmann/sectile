# presentation Specification

## Purpose

Shows the slides alone on the full screen, for a talk, with the keys known from presentation
programs.

## Requirements

### Requirement: Entering the presentation
The lightbox SHALL offer a button and the key `F` that show its slide, at its step, on the full
screen. Where the browser does not allow fullscreen, the button SHALL be absent and the key SHALL
do nothing.

#### Scenario: Button
- **WHEN** `0:03` is open at step 1 and the reader activates "Present"
- **THEN** step 1 of `0:03` fills the screen, sharp, as large as its proportions allow

#### Scenario: Key
- **WHEN** the lightbox is open and the reader presses `F`
- **THEN** the slide fills the screen

#### Scenario: No fullscreen
- **WHEN** the browser reports that fullscreen is not available
- **THEN** the lightbox has no button "Present", and `F` changes nothing

### Requirement: Only the slide
While presenting, the screen SHALL show the current version of the slide on black and no header,
marks, step buttons, messages of the viewer or signs of a comparison. Back in the lightbox the
comparison SHALL be as it was. The slide SHALL be announced to assistive technology.

#### Scenario: Changed slide
- **WHEN** the reader looks at the earlier version of a changed slide and presents it
- **THEN** the current version shows without frame and tag, and after leaving the lightbox shows
  the earlier version again

### Requirement: Leaving the presentation
Escape, `F` and an exit button SHALL lead back to where the presentation began: to the lightbox
at the slide shown, or to the overview (see "Presenting from the overview"). The button
SHALL show at the start, when the mouse moves, on a tap, under a finger that rests for half a second
(which SHALL step nothing, also not when it lifts) and on keyboard focus, and SHALL go after
about two seconds, with the mouse pointer. When the lightbox is closed by the host, the
presentation SHALL end.

#### Scenario: Escape
- **WHEN** the reader presents `0:04` from the lightbox, steps to `0:05` and presses Escape
- **THEN** the lightbox shows `0:05` with its header, and a second Escape closes it

#### Scenario: Button fades
- **WHEN** the mouse rests for three seconds and then moves
- **THEN** the exit button and the pointer are hidden, then visible, and the button leaves

#### Scenario: Finger that rests
- **WHEN** the reader holds a finger on the screen for half a second and lifts it
- **THEN** the exit button shows, the slide stays, and a tap on the button leaves

#### Scenario: Closed by the host
- **WHEN** a host page calls `close()` while presenting
- **THEN** fullscreen ends and the grid shows

### Requirement: Stepping while presenting
Right, Down, Page Down, Space, Enter, `N`, a mouse click and a tap with a finger SHALL go one step forward; Left, Up,
Page Up, Shift+Space, Backspace and `P` one step back. Shift with any arrow key SHALL go by whole
slides, to the fully built slide: with Right or Down forward, with Left or Up back. Home and End
SHALL go to the first and the last slide. These keys are the lightbox's too (see lightbox). Swipes SHALL step as in the lightbox.
Stepping SHALL go through the slides a search found, as in the lightbox, also while the others
stand in the grid greyed. A click on a link SHALL follow the link
and not step; it SHALL show the step the lightbox shows for that link.

#### Scenario: Keys
- **WHEN** `0:03` with three steps is presented at step 1 and the reader presses Down twice and
  Enter
- **THEN** steps 2 and 3 show, then the first step of `0:04`

#### Scenario: Click
- **WHEN** the reader clicks beside or on the slide
- **THEN** the next step shows and the presentation goes on

#### Scenario: Link
- **WHEN** the reader clicks a link to `3:01`
- **THEN** `3:01` shows

#### Scenario: Link to a frame with steps
- **WHEN** the reader clicks a link to the first page of the frame `2` with three steps
- **THEN** `2` shows at step 3 of 3, and the presentation goes on

#### Scenario: Tap
- **WHEN** the reader taps beside or on the slide with a finger
- **THEN** the next step shows and the exit button shows, and a tap on that button leaves

### Requirement: Blank screen
`B` or `.` SHALL make the screen black, `W` or `,` white. The next key, click, tap or swipe SHALL
bring the same slide back and do nothing else; Escape and `F` SHALL leave the presentation.

#### Scenario: Black and back
- **WHEN** the reader presses `B` on `0:04` and then Right
- **THEN** the screen is black, then shows `0:04`

### Requirement: Going to a slide by label
Typing a page label and Enter SHALL show the first step of that slide, also when a search hides
it in the grid. The text typed SHALL show on the screen; Backspace SHALL correct it, and stepping
or waiting SHALL drop it. An unknown label SHALL leave the slide and show a short note. A label
that starts with the letter of a command cannot be typed.

#### Scenario: Known label
- **WHEN** the reader types `2:05` and presses Enter
- **THEN** `2:05` shows

#### Scenario: Unknown label
- **WHEN** the reader types `99` and presses Enter
- **THEN** the slide stays and a note says that slide 99 was not found

### Requirement: Screen stays awake
While presenting, the viewer SHALL ask the browser to keep the screen on, and SHALL stop doing so
on leaving. A refusal SHALL NOT disturb the presentation.

#### Scenario: Held and given back
- **WHEN** the reader enters and leaves the presentation
- **THEN** the screen lock was requested once and released

### Requirement: Presenting from the overview
Where the browser allows the full screen, the line of the search SHALL hold a button, and the
overview the key `F`, that present the pages a search found, at the first step of a page. `F`
SHALL begin at the page chosen (the card that has the focus when `F` is pressed, else the one
page selected, found or not), else at the first page found that is in view or after it, else at
the last page found. The button, which says "Present these 7", SHALL begin at the one page
selected if it is among the pages found, else where a talk through these pages stopped before
the last of them, else at the first page found, wherever the view stands. The page a talk was
left on, which is selected by that, SHALL count as the talk's place and not as a page selected. Without
a search `F` SHALL present all pages in the same way. The cancelable `select` event SHALL fire
as for any page that is opened. Leaving a presentation begun this way SHALL lead back to the
overview, at the page shown last, and not to the lightbox.

#### Scenario: From the first
- **WHEN** `anchor` finds 7 pages, the reader has scrolled to the last of them and activates
  "Present these 7"
- **THEN** the first page found fills the screen

#### Scenario: On where it stopped
- **WHEN** the reader has presented up to `1:02`, left the presentation, scrolled elsewhere and
  activates "Present these 7" again
- **THEN** `1:02` fills the screen

#### Scenario: A page selected
- **WHEN** one page found is selected and the reader activates "Present these 7"
- **THEN** that page fills the screen

#### Scenario: A greyed page selected
- **WHEN** one greyed page is selected, as after it was enlarged, and the reader activates
  "Present these 7"
- **THEN** the talk goes on where it stopped, else the first page found fills the screen; `F`
  with the focus on the greyed page presents that page

#### Scenario: After the end
- **WHEN** a talk was left on the last page found and the reader activates "Present these 7"
- **THEN** the first page found fills the screen

#### Scenario: Present these
- **WHEN** `anchor` finds 7 pages, the grid stands at its top, nothing is selected and the
  reader activates "Present these 7"
- **THEN** the first page found fills the screen at its first step, and Right leads through the
  7 pages found only

#### Scenario: At the page chosen
- **WHEN** the others are greyed, the reader clicks the greyed `0:05` and presses `F`
- **THEN** `0:05` fills the screen, and Right shows the next page found after it, since no
  presentation went before

#### Scenario: Back to the overview
- **WHEN** the reader presses Escape in a presentation begun from the overview
- **THEN** the overview shows, with the page shown last in view, and no lightbox

#### Scenario: Another page in between
- **WHEN** the others are greyed and the reader, presenting the pages found, presses Escape,
  clicks a greyed card and presses `F`
- **THEN** that page fills the screen after these three steps, the search still holds, and
  Right leads to the page found after the one the talk stood at

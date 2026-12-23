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
Escape, `F` and an exit button SHALL lead back to the lightbox at the slide shown. The button
SHALL show at the start, when the mouse moves, on a tap and on keyboard focus, and SHALL go after
about two seconds, with the mouse pointer. When the lightbox is closed by the host, the
presentation SHALL end.

#### Scenario: Escape
- **WHEN** the reader presents `0:04`, steps to `0:05` and presses Escape
- **THEN** the lightbox shows `0:05` with its header, and a second Escape closes it

#### Scenario: Button fades
- **WHEN** the mouse rests for three seconds and then moves
- **THEN** the exit button and the pointer are hidden, then visible, and the button leaves

#### Scenario: Closed by the host
- **WHEN** a host page calls `close()` while presenting
- **THEN** fullscreen ends and the grid shows

### Requirement: Stepping while presenting
Right, Down, Page Down, Space, Enter, `N` and a mouse click SHALL go one step forward; Left, Up,
Page Up, Shift+Space, Backspace and `P` one step back. Shift with any arrow key SHALL go by whole
slides, to the fully built slide: with Right or Down forward, with Left or Up back. Home and End
SHALL go to the first and the last slide. These keys are the lightbox's too (see lightbox). Swipes SHALL step as in the lightbox.
Stepping SHALL go through the slides shown in the grid. A click on a link SHALL follow the link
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
- **WHEN** the reader taps the slide with a finger
- **THEN** the slide stays and the exit button shows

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

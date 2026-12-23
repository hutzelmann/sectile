# slide-titles Specification

## Purpose

Names the slides of a PDF without titles by the heading line that stands on them, and by nothing
where that is in doubt.

## Requirements

### Requirement: A title read from the slide
The pure logic SHALL give, for every page of a slide deck, the heading line of the page as a
read title, or none, from the lines of text of all pages with their size and place. In a deck of
several PDFs, each PDF SHALL be read by its own pages alone. It SHALL
take the line that stands where the deck has its headings, else the line that is clearly the
largest and also large for the deck, and SHALL join up to three lines of one heading. It SHALL need no PDF library and no
user interface.

#### Scenario: A deck with a heading on every slide
- **WHEN** every page has a line of size 28 at the top and lines of size 14 below it
- **THEN** every page's read title is the words of its top line

#### Scenario: Two lines
- **WHEN** a page's heading stands in two lines of the same size, one directly below the other
- **THEN** its read title is both lines joined by a space

#### Scenario: A title slide
- **WHEN** the first page has one large line in the middle and a smaller line below it
- **THEN** its read title is the large line

#### Scenario: A figure with large marks
- **WHEN** a page has its heading where the other pages have theirs, and a larger "X" twice in
  a figure
- **THEN** its read title is the heading

### Requirement: Headers and footers are no titles
A line that stands with the same words, numbers aside, at the same height on at least three
pages and on at least 30 % of them SHALL NOT become a read title. A line that is the largest
text on most of its pages SHALL be kept as a heading that slides share, unless more than 60 %
of the pages carry it.

#### Scenario: A lecture name on every slide
- **WHEN** every page carries "Offshore Sailings in Practice" in a small line at the top and
  its own heading below it
- **THEN** each read title is the page's own heading

#### Scenario: A page number
- **WHEN** every page ends with "Page 3 of 14", with its own number
- **THEN** no read title holds it

#### Scenario: A heading that five slides of fourteen share
- **WHEN** five pages in a row have the same heading in the heading's place
- **THEN** each of the five has it as read title

### Requirement: In doubt, none
Where no line is at the deck's place for headings and none is clearly the largest, or where
lines of the heading's size are stacked and do not form one heading, the page SHALL get no
read title. A page without text SHALL get none. A read title SHALL have a word of at least
three letters and at most 120 characters.

#### Scenario: A figure with its source
- **WHEN** a page shows a figure and one line smaller than the deck's usual text, such as the
  figure's source
- **THEN** the page has no read title

#### Scenario: Stacked lines
- **WHEN** a page shows a chapter line, a section line and a subsection line in the same size,
  set closer than lines of one paragraph
- **THEN** the page has no read title

#### Scenario: Only body text
- **WHEN** a page holds six lines of one size and no other text
- **THEN** the page has no read title

#### Scenario: A picture
- **WHEN** a page holds no text
- **THEN** the page has no read title

### Requirement: Text documents get no read titles
A PDF whose pages are mostly portrait, or whose median page holds more than 1500 characters,
SHALL get no read title on any page.

#### Scenario: A report
- **WHEN** a PDF of portrait pages with running text is read
- **THEN** no page has a read title

### Requirement: Read with the text, not again
The lines for read titles SHALL come from the same reading of a page that gives its text for
the search. No page SHALL be read a second time for them, and the text of a page SHALL be the
same as without them. What the browser keeps for a PDF SHALL hold the lines, so that a PDF
opened again has its read titles without reading a page.

#### Scenario: One reading
- **WHEN** a PDF of 14 pages is opened for the first time
- **THEN** the text content of every page is asked for once

#### Scenario: Opened again
- **WHEN** the same PDF is opened again in a browser that kept it
- **THEN** the cards show their read titles and no page's text content is asked for

#### Scenario: The same text
- **WHEN** the text of a page is read with and without the lines
- **THEN** both texts are equal

### Requirement: Cards show the read title
Where a slide has no title from a bookmark or a sections list, its card SHALL show the read
title in the caption and in the card's accessible name, and the large view and the selection
SHALL name the slide by it. A title from a bookmark or a sections list SHALL always be shown
in place of a read title, unless it is a placeholder ("Slide 7", "Folie 7", "Title goes here") and
the slide has a read title. "About this PDF" SHALL say how many slides have a read title.

#### Scenario: A deck without bookmarks
- **WHEN** a deck without bookmarks is shown and its text is read
- **THEN** the card of the fourth slide shows its heading, and its name is "Slide 4: " and
  the heading

#### Scenario: A bookmark wins
- **WHEN** a slide has the bookmark "Rigging tables" and the heading "Rigging" on the page
- **THEN** its card shows "Rigging tables"

#### Scenario: A placeholder bookmark
- **WHEN** a slide has the bookmark "Slide 7" and the heading "Rigging" on the page
- **THEN** its card shows "Rigging", and "Slide 7" where the slide has no read title

#### Scenario: A sections list with headings only
- **WHEN** a sections list gives chapters and no titles of slides
- **THEN** the cards show read titles under the chapters of the list

#### Scenario: Switched off
- **WHEN** the host sets `no-read-titles`
- **THEN** the cards of a deck without bookmarks show no titles

### Requirement: Captions arrive without moving the grid
Read titles SHALL appear when the text of all slides is read, all at once. No card and no row
SHALL change its place or size when they appear, and nothing SHALL be announced.

#### Scenario: Arriving
- **WHEN** a deck without bookmarks is open and the reading of its text ends
- **THEN** the cards show read titles, and every card is where it was and as large as it was

### Requirement: Comparison and links are not touched
The title of a slide in the model, the comparison of two versions, the list of removed slides
and the links to slides SHALL be the same with read titles as without them.

#### Scenario: Compared
- **WHEN** two versions of a deck without bookmarks are compared, with read titles and with
  `no-read-titles`
- **THEN** the same slides are marked as new, changed and moved

#### Scenario: A link
- **WHEN** the link to a slide is copied with read titles and with `no-read-titles`
- **THEN** both links are equal

### Requirement: Search knows the read title
A slide SHALL be found by the words of its read title as by a bookmark title, from the moment
the read titles are there.

#### Scenario: A phrase
- **WHEN** the reader searches for the quoted heading of a slide without a bookmark
- **THEN** that slide is found

### Requirement: Read titles for the sections prompt and for extensions
The sections prompt SHALL be able to carry read titles where a slide has no bookmark title,
and SHALL say that they were read from the slides. An extension SHALL be able to ask the deck
for the read titles.

#### Scenario: A deck without bookmarks
- **WHEN** the panel "Sections for this PDF" is open for a deck without bookmarks whose text
  is read
- **THEN** "Only the slide titles" is offered, and the prompt then holds one line per slide
  with its page number and its read title

#### Scenario: An extension
- **WHEN** an extension asks the deck for its read titles
- **THEN** it gets one entry per slide, none where the slide has none

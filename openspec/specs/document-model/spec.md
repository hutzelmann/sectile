# document-model Specification

## Purpose

Turns a PDF into the structure the viewer shows: frames with their overlay steps and page labels,
and a heading tree taken from the PDF outline.

## Requirements

### Requirement: Frames from page labels
The model SHALL group consecutive pages that carry the same page label into one frame; each page
is a step of its frame. A PDF without page labels SHALL yield one frame per page, labelled with
the page number.

#### Scenario: Overlay pages
- **WHEN** a PDF has pages labelled `1`, `2`, `2`, `2`, `3`
- **THEN** the model holds three frames, and the second frame has three steps

#### Scenario: No page labels
- **WHEN** a PDF with five pages has no page labels
- **THEN** the model holds five frames with one step each, labelled `1` to `5`

### Requirement: Page label identifies a slide
Every place that names a slide SHALL use its PDF page label, made unique where labels repeat and
preceded by the PDF's key in a deck of several PDFs (see capability lecture-overview). The model
SHALL NOT expose a running frame number as the name of a slide.

#### Scenario: Labelled deck
- **WHEN** the fifth page of a PDF has the label `0:01`
- **THEN** its frame is named `0:01`, not `5`

### Requirement: Heading tree from the outline
The model SHALL give each outline entry at depth N the heading level N. Frames between two
bookmarks SHALL belong to the preceding bookmark. Frames before the first bookmark SHALL form a
leading group without a heading. A PDF without an outline SHALL yield one group without headings.

#### Scenario: Nested outline
- **WHEN** the outline holds "1. Intro" at depth 1 with "1.1 Scope" at depth 2 below it
- **THEN** "1. Intro" has level 1, "1.1 Scope" has level 2, and the frames after "1.1 Scope" up to
  the next bookmark belong to it

#### Scenario: Pages before the first bookmark
- **WHEN** the first bookmark points at page 3
- **THEN** the frames of pages 1 and 2 form a leading group without a heading

#### Scenario: No outline
- **WHEN** a PDF has no outline
- **THEN** all frames form one group without headings

### Requirement: Leaf bookmarks as titles or headings
The setting `leafBookmarks` SHALL accept `title`, `heading`, `part` and `auto` (default). With
`title`, a bookmark without children SHALL become the title of the frame it points at and SHALL
NOT be a heading. With `heading`, every bookmark SHALL be a heading. With `auto`, the model SHALL
choose `title` when the leaf bookmarks number between 0.5 and 1.5 times the frames, `heading`
when they are fewer and `part` when they are more.

#### Scenario: Slide deck
- **WHEN** a PDF has 20 frames and 19 leaf bookmarks, and `leafBookmarks` is `auto`
- **THEN** the leaf bookmarks are frame titles, and only bookmarks with children are headings

#### Scenario: Exercise sheet
- **WHEN** a PDF has 4 frames and 12 leaf bookmarks, and `leafBookmarks` is `auto`
- **THEN** the leaf bookmarks are parts of their pages, and only bookmarks with children are
  headings

#### Scenario: Long sections
- **WHEN** a PDF has 40 frames and 6 leaf bookmarks, and `leafBookmarks` is `auto`
- **THEN** all bookmarks are headings, each followed by the frames up to the next bookmark

#### Scenario: Bookmark without a target
- **WHEN** a leaf bookmark points at no page of the PDF, and leaf bookmarks are titles
- **THEN** no frame gets its title

#### Scenario: Explicit setting
- **WHEN** the slide deck above is loaded with `leafBookmarks` set to `heading`
- **THEN** all bookmarks are headings

### Requirement: Leaf bookmarks as parts of a page
With `part`, a bookmark without children SHALL NOT be a heading. Each frame SHALL keep the titles
of the leaf bookmarks that point at it, in order, as its parts, and its title SHALL join them.
The frame SHALL be listed under the heading that holds those bookmarks, so that no heading stands
over nothing because the next one begins on the same page.

#### Scenario: Several problems on a page
- **WHEN** a sheet has the bookmarks "1.1" to "1.5" under "1. Introduction", all on page 1
- **THEN** "1. Introduction" is the only heading, page 1 is listed under it, and its parts are
  "1.1" to "1.5"

#### Scenario: A part that runs over the page
- **WHEN** no bookmark points at the next page of that sheet
- **THEN** that page is listed under the same heading and has no parts

### Requirement: Structure from a partly read outline
The model SHALL be buildable from the first entries of an outline in document order, so that
headings can be shown while the targets of later bookmarks are still unknown. An entry whose
children are not included yet SHALL still count as an entry with children. Headings SHALL keep
their identity as more entries are added.

#### Scenario: Branch without its children yet
- **WHEN** the model is built from the first four of seven outline entries, and the fourth has
  children that are not included
- **THEN** the fourth entry is a heading, not a frame title, and the headings built so far are the
  same as in the model built from all seven entries

### Requirement: Usable without a user interface
The model SHALL be buildable and queryable without a DOM, so that another program can use it
without the viewer element.

#### Scenario: Headless use
- **WHEN** the core is loaded in a test runner without a browser DOM and given a fixture PDF
- **THEN** it returns the frames and the heading tree

### Requirement: Rank of a heading
The model SHALL give each heading a rank: part, chapter, section or subsection. A heading at
the top of the outline that is no part SHALL be a chapter, and so SHALL a heading below a part
that is no part itself. Every other heading SHALL rank one below its parent. The level of a
heading SHALL stay its depth in the outline. The model SHALL list the chapters in reading order
and SHALL say whether the deck has parts.

#### Scenario: Deck with parts
- **WHEN** the model is built from the fixture of parts
- **THEN** "Part I · Basics" and "Part II · Practice" are parts
- **AND** "0. Organization", "1. Principles", "2. Methods", "3. Tools", "4. Cases" and
  "5. Wrap-Up" are the chapters, in that order
- **AND** "0.1 Contact" and "1.1 Terms" are sections, and "1.2.1 Tidal Models" is a subsection

#### Scenario: Deck without parts
- **WHEN** the model is built from the fixture deck
- **THEN** it has no parts, each heading of level 1 is a chapter, each of level 2 a section, and
  "Topic 1" and "Topic 2" are subsections

#### Scenario: Section numbered like a chapter
- **WHEN** the model is built from the fixture deck, where "1. Introduction part 1" stands below
  "0. Organization"
- **THEN** "0. Organization" is a chapter and "1. Introduction part 1" a section

### Requirement: Parts by the numbers of their chapters
A heading SHALL be a part when its title has no leading number and it has sub-headings of which
at least one has a leading number, and each such number has one component, such as "4." or
"12". No other heading SHALL be a part.

#### Scenario: Heading without a number at the top
- **WHEN** the outline holds "Appendix" at depth 1 with "Proofs" and "Tables" below it
- **THEN** "Appendix" is a chapter, and "Proofs" and "Tables" are sections

#### Scenario: Sub-headings numbered as sections
- **WHEN** the outline holds "Overview" at depth 1 with "1.1 Scope" and "1.2 Goals" below it
- **THEN** "Overview" is a chapter, and "1.1 Scope" and "1.2 Goals" are sections

#### Scenario: Chapter without a number in a part
- **WHEN** the outline holds "Part I" at depth 1 with "1. Basics" and "Excursus" below it
- **THEN** "Part I" is a part, and "1. Basics" and "Excursus" are chapters

#### Scenario: Outline partly read
- **WHEN** the model is built from the entries of the outline of the fixture of parts up to
  and with "Part I · Basics", whose chapters are not read yet
- **THEN** "Part I · Basics" is a chapter
- **AND** built from the entries up to and with "1. Principles", "Part I · Basics" is a part
  and "1. Principles" a chapter

### Requirement: Tags from the document information
The model SHALL read the tag record from the custom entry `SectileTags` of the PDF's document
information: a JSON object with `version` 1, `tags` (each tag's key with its label, axis and
description) and `pages` (each page label with the keys of its tags). The model SHALL list the
deck's tags in the order of the record, and each frame SHALL carry the tags of its page label,
in that order.

#### Scenario: Tagged deck
- **WHEN** the model is built from the tagged fixture deck
- **THEN** it lists the tags `task`, `exam`, `homework`, `example` and `grapnel` with their labels
  and axes, in that order, and the frame `1:03` carries `task` and `exam`

#### Scenario: Overlay steps
- **WHEN** a tagged frame has three steps that share its page label
- **THEN** the frame carries its tags once, and no step is a frame of its own

### Requirement: What the record does not declare
A tag named in `pages` but missing from `tags` SHALL be listed after the others, labelled with
its key and without an axis. A page label that names no frame SHALL be ignored.

#### Scenario: Undeclared tag
- **WHEN** the record maps `2:06` to `draft`, and `tags` has no `draft`
- **THEN** the model lists `draft` last, labelled "draft", and `2:06` carries it

#### Scenario: Label without a frame
- **WHEN** the record maps `9:99` to `exam`, and the deck has no slide `9:99`
- **THEN** the model is built as without that entry

### Requirement: No record, no tags
A PDF without the entry SHALL yield a model without tags, whose frames carry none, and everything
else SHALL be as before. An entry that is not valid JSON, has another version, or is no object
SHALL count as no entry. Within a valid record, an entry of the wrong shape SHALL be skipped and
the rest kept. None of this SHALL be reported to the reader.

#### Scenario: Deck without tags
- **WHEN** the model is built from the fixture deck
- **THEN** it lists no tags, and its frames, headings and titles are the same as before this
  change

#### Scenario: Broken record
- **WHEN** the model is built from a fixture whose entry is `{"version": 1, "tags": ` (cut off),
  and from one whose `version` is 2
- **THEN** both models list no tags, and the viewer shows both decks without an error

#### Scenario: One bad entry
- **WHEN** the record maps `1:03` to `["exam"]` and `1:05` to `"exam"` (no list)
- **THEN** `1:03` carries `exam`, and `1:05` carries no tag

### Requirement: Tags without a user interface
The tags of the model SHALL be available without a DOM, from the same headless core.

#### Scenario: Headless tags
- **WHEN** the core is loaded in a test runner without a browser DOM and given the tagged fixture
  deck
- **THEN** it returns the deck's tags and the tags of each frame

### Requirement: One place decides the structure
What the pages and bookmarks of a PDF mean SHALL be decided by one replaceable reader: which
pages form a slide, what a slide is called, what a bookmark without children is, and which
heading wraps chapters. The model SHALL be assembled from the reader's answer alone.

#### Scenario: The default
- **WHEN** no reader is chosen
- **THEN** the model is the one this capability describes for page labels and the outline

### Requirement: The host chooses the reader
The host SHALL be able to choose a reader by name (`structure`: `auto`, `labels`, `pages`) or to
give one of its own. `auto` SHALL be `labels`. `pages` SHALL make every page a slide.

#### Scenario: Pages
- **WHEN** a PDF has pages labelled `1`, `2`, `2`, `2`, `3` and `structure` is `pages`
- **THEN** the model holds five slides with one step each

#### Scenario: A reader of the host
- **WHEN** the host gives a reader that puts every two pages into one slide
- **THEN** the grid shows half as many cards, each with two steps

### Requirement: Names of slides are unique
Every slide SHALL have a name that no other slide of the document has. Within one PDF it SHALL be
the page label where no earlier slide has that label; otherwise the label with the number of the slide's
first page added. Going to a slide, links, selections and marks SHALL address slides by that
name.

#### Scenario: Numbering that starts again
- **WHEN** a PDF of 14 pages has the labels i, ii, iii, 1 to 10, and 1
- **THEN** the last slide is named `1 (p. 14)`, and going to `1` shows the fourth page

#### Scenario: Unique labels
- **WHEN** no label repeats except on consecutive pages
- **THEN** every slide is named by its label, as before

### Requirement: The model names its sources
The model SHALL list the PDFs it is made of, and every slide SHALL say which of them holds its
pages. A model of one PDF SHALL list one.

#### Scenario: One PDF
- **WHEN** a PDF is read
- **THEN** the model lists one source and every slide belongs to it

### Requirement: PDFs that are not lecture decks
The model SHALL give a usable structure for a PDF without page labels and with one bookmark per
page on one level, for one without page labels and with bookmarks on two levels, and for a text
document with few bookmarks and labels that restart.

#### Scenario: One bookmark per page
- **WHEN** a PDF of 12 pages has no page labels and 12 bookmarks on one level
- **THEN** the model holds 12 slides named `1` to `12`, each titled by its bookmark, and no heading

#### Scenario: Bookmarks on two levels
- **WHEN** a PDF of 12 pages has no page labels and 3 bookmarks with 10 children between them
- **THEN** the model holds 3 headings of rank 1 and 12 slides

#### Scenario: A text document
- **WHEN** a PDF of 14 pages has 5 bookmarks on 3 levels
- **THEN** all 5 are headings and every page is a slide

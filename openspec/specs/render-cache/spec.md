# render-cache Specification

## Purpose

Keeps what the viewer and the watch list render and read from a PDF in the browser, under a key
that names the PDF's content, so that a PDF that did not change is shown again without rendering
or reading it again.

## Requirements

### Requirement: Kept only with a key
The viewer SHALL keep renderings and readings of a PDF beyond the life of the page only when the
host page names the content of the PDF shown by the attribute `cache-key`, and that of the
version compared with by `base-cache-key`. Without a key it SHALL keep nothing in the browser's
storage. When the storage cannot be used, the viewer SHALL work as without a key.

#### Scenario: Storage that does not answer
- **WHEN** a deck is opened with a key in a browser whose storage answers neither with success nor
  with an error
- **THEN** its pages are shown and searched as without a key, after a wait of a few seconds

#### Scenario: No key
- **WHEN** the standalone page shows a PDF from a static server
- **THEN** the browser's storage of the page holds nothing of sectile

### Requirement: Previews kept by content
With a key, a preview the viewer renders SHALL be kept, and a preview of the same key, page and
width SHALL be shown from the store instead of being rendered. A preview under another key
SHALL be rendered. The property `previews` SHALL tell how many previews were rendered and how
many were taken from the store.

#### Scenario: Second visit
- **WHEN** `deck.pdf` was shown with the key `A` and is opened again with `A`
- **THEN** the previews in view are taken from the store and none of them is rendered

#### Scenario: Other content
- **WHEN** `deck-v2.pdf` is opened with the key `B` after `deck.pdf` was shown with `A`
- **THEN** its previews are rendered

### Requirement: Text and links kept by content
With a key, the text and the links of each page SHALL be kept once read and SHALL be taken from
the store on a later visit; the search and the relations are then complete without reading the
text of the PDF again. With `base-cache-key`, the same SHALL hold for the version compared
with, together with the small pictures the comparison takes of its slides. The property
`readings` SHALL tell how many pages were read and how many were taken from the store.

#### Scenario: Search at once
- **WHEN** `deck.pdf` was read through with the key `A` and is opened again with `A`
- **THEN** no page's text is read from the PDF, and a search for "Keelboat" finds `2:03`

#### Scenario: Comparison at once
- **WHEN** `deck-v2.pdf` with the key `B` was compared with `deck.pdf` under the base key `A`,
  and the page is opened again with both keys
- **THEN** no page of either PDF is read or rendered for the comparison, and the counts are
  "2 changed, 1 new, 1 moved, 1 removed"

### Requirement: A bound on what is kept
What is kept SHALL stay below a bound, 500 MB unless the host page sets another. When more is
kept, everything kept under the keys used longest ago SHALL be dropped first, never what
belongs to a key the page uses.

#### Scenario: Oldest first
- **WHEN** keys `A`, `B` and `C`, used in this order, hold 200 MB each and the bound is 500 MB
- **THEN** what is kept under `A` is dropped

#### Scenario: In use
- **WHEN** the key used longest ago is the one of the PDF shown
- **THEN** the next oldest key is dropped instead

### Requirement: First pages of the list kept by content
The list of a watched folder SHALL show the first page kept for the same bytes without rendering
it, and SHALL render the first page of a PDF whose bytes changed.

#### Scenario: Nothing changed
- **WHEN** the list is opened a second time and no PDF was built in between
- **THEN** every card shows its first page from the store and none is rendered

#### Scenario: One rebuilt
- **WHEN** `crs-sheets.pdf` was built since the list was last open
- **THEN** only the first page of `crs-sheets.pdf` is rendered

### Requirement: Previews confirmed after a reload are kept
With a key, a preview carried over a reload and confirmed SHALL be kept under the key of the new
version, as a rendered one is. Opening the new version again with its key SHALL then render none
of the confirmed previews.

#### Scenario: Reopened after a build
- **WHEN** the deck is reloaded from key `A` to key `B`, the previews in view are confirmed, and the page is opened again with `B`
- **THEN** the previews in view are taken from the store and none of them is rendered

### Requirement: Counts of carried-over previews
The property `previews` SHALL also tell how many previews were carried over by the last reload,
how many of them were confirmed, how many were replaced, and how many are still waiting to be
checked.

#### Scenario: Counts add up
- **WHEN** the deck is reloaded and all checks are done
- **THEN** carried over equals confirmed plus replaced, and none is waiting

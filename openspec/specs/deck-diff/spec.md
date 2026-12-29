# deck-diff Specification

## Purpose

Tells what became of each slide between an earlier version of a deck (the base) and the current
one, so that a reader sees where work happened. Where the page brings a result of difftych, the
flags come from it ("Flags from a difftych result"). Without one, the slides are compared by
their text and pictures, as the requirements on matching, labels, citations and pictures say.

## Requirements

### Requirement: Status per slide
The comparison SHALL give each slide of the current version one status: `same`, `changed`,
`added` or `moved`. It SHALL list the slides of the base that the current version no longer has,
each with the current slide it used to follow.

#### Scenario: The fixture pair
- **WHEN** the second version of the fixture deck is compared with the first
- **THEN** `0:04` is changed, `1:04` is added, `3:07` is moved, the old `3:04` is removed after
  `3:03`, and by text alone all other slides are the same

#### Scenario: Identical decks
- **WHEN** a deck is compared with itself
- **THEN** every slide is the same and none is removed

#### Scenario: Unrelated decks
- **WHEN** two decks without a common slide are compared
- **THEN** every current slide is added and every base slide is removed

### Requirement: Flags from a difftych result
A result of `difftych compare` of format version 1 SHALL be turned into one status per slide.
difftych counts pages from 1; page labels SHALL play no part. A slide none of whose pages has a
partner is `added`. Else it is `changed` when one of its pages is changed or added, or a page of
its earlier slide is removed; else `moved` when its last page with a partner moved; else
`same`, also when content on it only shifted. Its earlier slide is the one that holds the
partner of that last page. An earlier slide all of whose pages are removed is removed and
follows the slide that holds the page difftych names. A result of files with other page counts
SHALL count as no result.

#### Scenario: A step came
- **WHEN** a slide of two steps gets a third
- **THEN** that slide is changed

#### Scenario: Only shifted
- **WHEN** content on a page only shifted
- **THEN** the slide carries no flag

#### Scenario: The fixture pair, by difftych
- **WHEN** difftych compared the two versions of the fixture deck
- **THEN** the flags are those of the scenario "The fixture pair"

### Requirement: Matching by content
Slides SHALL be matched by their title and text, never by position or page label. Slides with
equal title and text in the same order are the same. Between two such slides, an old and a new
slide with equal title, or with at least half of their words in common, SHALL be one slide that
changed. A new slide whose exact title and text belong to an unmatched old slide elsewhere SHALL
be moved.

#### Scenario: One slide inserted
- **WHEN** a slide is inserted in the middle of a deck
- **THEN** that slide is added and no later slide is flagged

#### Scenario: One slide moved
- **WHEN** a slide is taken out and put back five places earlier, unchanged
- **THEN** that slide is moved, no slide is added or removed, and the slides between are the same

#### Scenario: Repeated titles
- **WHEN** two new slides between unchanged neighbours share the title of one old slide
- **THEN** the one whose text is closer to the old slide is changed and the other is added

### Requirement: Page labels do not count
Before comparing, the text of a slide SHALL lose every word that is a page label of its own
document and holds a character that is neither letter nor digit, also with punctuation around it
and as a range of two labels. A slide numbered with a plain number SHALL lose that number once.
Other numbers SHALL stay.

#### Scenario: Printed label shifts
- **WHEN** a slide prints "Slide 1:05, step 1 of 2" and, after an insertion before it, "Slide
  1:06, step 1 of 2"
- **THEN** the slide is the same

#### Scenario: Plain numbers
- **WHEN** a slide's text holds "2 apples" and the deck has a page labelled `2`
- **THEN** "2" stays part of the text of every slide but the one labelled `2`

### Requirement: Changed pictures
For slides whose title and text are the same, the viewer SHALL compare a small rendering of the
slide in both versions and SHALL report the slide as changed when they differ by more than a
tolerance. The tolerance SHALL be wide enough that a page number with other digits does not
count.

#### Scenario: A figure replaced
- **WHEN** a rectangle is drawn on `2:06` and its text stays as it was
- **THEN** `2:06` is changed once the pictures are compared

#### Scenario: Only the page number differs
- **WHEN** a slide differs from its earlier version only in the digits of its printed label
- **THEN** it is the same

### Requirement: Rebuild noise is no change
Two builds whose pages are equal SHALL compare as equal, also when the files differ in metadata
such as producer, creation date or document id.

#### Scenario: Metadata only
- **WHEN** a deck is compared with another build of it that differs only in producer, creation
  date and document id
- **THEN** every slide is the same, by text and by picture, and none is removed

### Requirement: Comparison without the viewer
The comparison by title and text SHALL be available to a program without any user interface,
from plain data.

#### Scenario: In Node
- **WHEN** a script reads two PDFs with PDF.js in Node and compares their slides
- **THEN** it gets the status of each slide and the removed slides without a browser

### Requirement: Citation numbers do not count
Before comparing, a citation SHALL count the same whatever its numbers, as long as it holds as
many of them. A citation is a number in square brackets that stands as its own word, alone, as a
list separated by commas or as a range with an en dash; punctuation may follow it, an opening
parenthesis may precede it. Numbers in brackets that hang on a word SHALL still count.

#### Scenario: Citation renumbered
- **WHEN** a slide holds "Reed (1953) [41]" and, after a reference was removed earlier in the
  deck, "Reed (1953) [40]"
- **THEN** the slide is the same, by text and once the pictures are compared

#### Scenario: Reference slide renumbered
- **WHEN** a reference slide lists "[41] H. G. Reed …" and "[42] P. Goodwind …" and, after
  an insertion, "[42] H. G. Reed …" and "[43] P. Goodwind …"
- **THEN** the slide is the same

#### Scenario: Lists, ranges and punctuation
- **WHEN** "see [3, 4]." becomes "see [5, 6].", "[7–9]" becomes "[8–10]", "([41])" becomes
  "([42])" or "[40]…" becomes "[39]…"
- **THEN** the slide is the same

#### Scenario: A reference added to a citation
- **WHEN** "Reed (1953) [41]" becomes "Reed (1953) [41, 42]"
- **THEN** the slide is changed

#### Scenario: A citation added
- **WHEN** a slide gains a sentence that ends in "[12]"
- **THEN** the slide is changed

#### Scenario: Indices and intervals stay
- **WHEN** a slide's code reads "key[0]" and later "key[1]", or its formula reads "k = [1 , 25]"
  and later "k = [1 , 26]"
- **THEN** the slide is changed

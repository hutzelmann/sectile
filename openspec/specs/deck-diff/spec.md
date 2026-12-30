# deck-diff Specification

## Purpose

Tells what became of each slide between an earlier version of a deck (the base) and the current
one, so that a reader sees where work happened. The comparison itself is the program difftych's;
sectile turns its result into one flag per slide.

## Requirements

### Requirement: Status per slide
The comparison SHALL give each slide of the current version one status: `same`, `changed`,
`added` or `moved`. It SHALL list the slides of the base that the current version no longer has,
each with the current slide it used to follow.

#### Scenario: The fixture pair
- **WHEN** difftych compared the second version of the fixture deck with the first
- **THEN** `0:04` and `2:06` are changed, `1:04` is added, `3:07` is moved, the old `3:04` is
  removed after `3:03`, and all other slides are the same

#### Scenario: Identical decks
- **WHEN** a deck is compared with itself
- **THEN** every slide is the same and none is removed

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

### Requirement: What counts as a change
What counts as a change SHALL be what difftych says: sectile SHALL NOT compare text or pictures
itself and SHALL mask nothing.

#### Scenario: Metadata only
- **WHEN** the result of a deck and another build of it that differs only in producer, creation
  date and document id is shown
- **THEN** every slide is the same and none is removed

#### Scenario: Citation renumbered
- **WHEN** difftych leaves a slide unmarked whose citations were renumbered
- **THEN** that slide carries no flag

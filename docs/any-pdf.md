# Any PDF

sectile reads what a PDF itself holds: its pages, their labels, its bookmarks and its text. It
does not ask which program wrote it. How much structure you see depends on what is in there.

## Pages and page labels

Slides are named by their page label, the number a PDF reader shows.

- Neighbouring pages with the same label are the steps of one slide, shown as one card. Slide
  software that builds a slide up over several pages can write labels that way.
- A PDF without page labels, as many slide programs write it, has one card per page, named by
  the page number.
- A label that appears again later (numbering that starts over) gets the page added, `1` and
  `1 (p. 14)`, so that links and selections stay unambiguous.

## Bookmarks

- **Nested bookmarks** become headings: chapters, sections, subsections.
- **Flat bookmarks, about one per page**, as some slide programs write them, become the titles of
  the slides. There are then no headings, contents or folding.
- **Few flat bookmarks**, as in a long document, become headings.
- **More bookmarks than pages** (an exercise sheet with several problems on a page) name the
  parts of a page: its card lists them and so does the table of contents.
- **No bookmarks**: a flat grid, named by page label.

`leaf-bookmarks="title"`, `"heading"` or `"part"` says what bookmarks without children are,
where the automatic choice (by how many there are per slide) is wrong.

Where a PDF gives no headings, they can be [added from a text beside it](sections.md).

## Titles read from the slides

A slide without a title from a bookmark or a sections list is named by the heading line on it:
in the card's caption and name, in the enlarged slide, in the search, in the prompt for sections, and for extensions.
"About this PDF" says how many titles were read. They appear together once the text of all
slides is read, without a card moving. Nothing leaves your device for this.

A bookmark or a sections list wins, except a placeholder such as "Slide 7" or "Title goes here",
which gives way to a heading that was read. Where the heading is in doubt, on a slide without
text and in a text document (mostly portrait pages, or much text per page) there is none. The
attribute `no-read-titles` switches them off.

## Choosing how pages are read

`structure="pages"` makes every page a slide of its own, also where neighbours share a label.
`structure="labels"`, the default (`auto`), folds them into one slide. From script the property
also takes a function that reads the structure itself (`StructureReader` of `sectile/core`).

Pages take the shape of the first page. A PDF that mixes shapes shows them in that box.

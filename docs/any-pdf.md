# Any PDF

sectile reads what a PDF itself holds: its pages, their labels, its bookmarks and its text.
How much you see depends on what is in there.

## Pages and page labels

A page is named by its page label, the number a PDF reader shows (`2:14`, `vii`, `12`).

- Neighbouring pages of the PDF with the same label are the steps of one page, shown as one card.
- A PDF without page labels has one card per page, named by the page number.
- A label that appears again later gets the page added: `1` and `1 (p. 14)`.
- Cards take the shape of the first page. A PDF that mixes shapes shows them in that box.

`structure="pages"` on the element makes every page a card of its own.

## Bookmarks

| The PDF has | You get |
|---|---|
| nested bookmarks | headings: chapters, sections, subsections |
| flat bookmarks, about one per page | the titles of the pages; no headings, contents or folding |
| few flat bookmarks, as in a long document | headings |
| more bookmarks than pages, as on an exercise sheet with several problems on a page | the parts of a page: its card lists them, and so does the table of contents |
| no bookmarks | a flat grid, named by page label |

Where the automatic choice is wrong, `leaf-bookmarks="title"`, `"heading"` or `"part"` on the
element says what bookmarks without children are.

A PDF without headings can [get sections](sections.md).

## Titles read from the pages

A page without a title from a bookmark or a sections file is named by the heading line on it.

- A bookmark or a sections file wins, except a placeholder such as "Slide 7".
- No title is read where the heading is in doubt, on a page without text, or in a text document
  (mostly portrait pages, or much text per page).
- The attribute `no-read-titles` switches this off.

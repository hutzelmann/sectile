# What the viewer does

See also [keys and search](keys.md) and [what a PDF has to hold](any-pdf.md).

## Headings and cards

- **Headings** come from the bookmarks: chapters, below them sections, then subsections. Each
  chapter has its own colour in the grid, the table of contents and the map.
- **Chapters and sections** have a row of their own. A subsection takes none: its pages follow
  in the same row, on a lighter surface under its name.
- **Parts.** A heading without a number above chapters numbered "1.", "2." is a part: a quiet
  divider, without a colour. Click it to fold the part. On the web page you can
  [start parts yourself](sections.md#parts), over chapters with or without numbers.
- **A card** is one page, named by its page label (`2:14`). A page built up in several steps
  is one card; a toolbar button shows every step as a card.
- **A caption** does not repeat the title of the card before it or of its heading. The tooltip
  has the full title.

## Zoom

Zoom from the whole PDF to one page per row. Whole columns keep filling the row when the
contents, the map or the window change its width.

## The enlarged page

Double-click a page to enlarge it. Links on it work, and its text can be selected and copied.

- The header says where you are, such as "5 of 54"; under a search also which of the pages
  found, such as "2 of the 3 shown". Where the search keeps the other pages greyed, one of
  them can be enlarged too: the header then says "not among the 3 found", and Next leads to
  the next page found after it. After a presentation, Next leads on from the page found that
  you presented last, so a talk continues where it left off; the button then says where it
  leads ("Next: 2:11"), with the name of the PDF where that is another one of the overview
  ("Next: Storage, page 18").
- Step with the keys, a swipe, or the Previous and Next buttons.
- **Present:** the button in the corner, or `F`, shows the page alone on the full screen. When
  the pointer moves, on a tap, and when you step past the last page, "Leave" shows for a moment
  and beside it which page of how many is shown. The
  button is missing where the browser allows no full screen: on an iPhone, and in an `<iframe>`
  without `allow="fullscreen"`.

## Selection and links

- Select pages as you select files. A toolbar button shows how many are selected and opens the
  selection as a page range, such as `0:02-0:05, 1:03`, to copy. In an overview of several PDFs
  it names each PDF with its own page numbers: `Networks: 3, 7 · Storage: 2`.
  On a phone, and in any viewer narrower than 640 px, the range stands in a strip below the
  pages instead, with **Copy** and **Clear**, for as long as pages are selected; a range too
  long for its line ends in "…", and **Copy** gives all of it.
- A selected page shows its relations: pages it links to and pages that link to it are marked in
  the grid and the map. "Only these" hides everything else.
- A packed or embedded PDF has links to single pages (`#p=2:14`). The web page has none, as
  your files are only in your browser.

## Contents, map, settings and "About this PDF"

The buttons of the toolbar are icons; rest the pointer on one to read its name. "Words on
buttons" in the settings puts a word beside each, where all of them fit on one row. They need a
wide window: from about 1000 pixels in the viewer alone, about 1250 on the web page, about 1450
there with several PDFs. On a narrow screen there are none.

- **The table of contents** lists all headings, each with the number of its cards; in a packed
  zip, with the page it starts on instead.
- **The map** at the right edge shows the whole PDF: headings as bars, pages as boxes, the part
  in view framed. Click or drag in it to move. Under a search it shades what does not match.
  A viewer narrower than 640 px, as on a phone, has no map.
- **Settings** (the gear) holds what you set once: the appearance (like the device, light or
  dark; the pages of your PDF keep their colours), whether a presentation shows its line
  ("2 of 54", and the end), and whether the map stands beside the pages. They apply at once and
  are remembered in this browser, as the zoom is; they hold nothing of your PDFs.
  **Reset settings** brings them, the zoom and the hint of a first click back.
- **"About this PDF"** (ⓘ) gives title, file size and a table with a row per chapter: its
  sections, subsections and pages, and where pages build up in steps the count with all steps. Click a row to go there. The numbers are those of
  the whole PDF, whatever is searched or folded. Its part **Keys** lists the [keys](keys.md);
  `?` opens it.

A panel closes by its button, by Escape and by a press beside it. On a phone, where a panel
covers the pages, it also closes when you have chosen a tag or a heading, and when you open
another one.

## Folding

Click a heading to fold what is below it. One toolbar button folds more with each use, and says
what the next press does ("Fold", "Collapse", "Expand"):

1. **Pages into piles.** Each subsection becomes a pile, with one of its pages on top. The
   piles of a section lie side by side in a folder with the section's name on its tab.
2. **All sections.** The chapter headings remain.
3. **Everything open again,** back at the page you were at.

Click a pile to open it, or the tab to open the whole section. The page on top of a pile is its
first with a bookmark, unless another one shows clearly more picture.

## More

- [Tags](tags.md), where the PDF carries them: `#exam` finds the pages tagged as exam tasks.
- [Sections for a PDF that has none](sections.md).
- [Several PDFs as one overview](groups.md).

## What is untested

The smoke tests run in Chromium and Firefox, including a phone-sized viewport with touch. Not
tried:

- Safari, and real phones and tablets: pinch zoom, the buttons on touch, the long press that selects a page, dragging files in;
- PDFs that need the JPEG 2000 or JBIG2 decoders;
- real PDFs with Chinese, Japanese or Korean fonts that are not embedded (one generated page was
  tried; how such text looks depends on your system's fonts);
- Moodle versions other than 5.0, and a proxy that strips range requests (the viewer then waits
  for the whole PDF);
- the prompt for sections with assistants other than the ones tried by hand.

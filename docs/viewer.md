# What the viewer does

- The bookmarks give the headings: the top ones are chapters, those below them sections, deeper
  ones subsections. Bookmarks of single slides become the titles of their tiles.
- Chapters may be wrapped in parts. A part is a heading without a number whose sub-headings are
  numbered as chapters ("1.", "12."); its chapters, and chapters beside it at the top, are
  chapters all the same, and their sections sections. A part is shown as a quiet divider above
  its first chapter: its name in small capitals with a thin rule, on the plain background. It
  is a heading: click it to fold the part. A deck looks the same with and without parts.
- Chapters and sections have a row of their own. A subsection with slides of
  its own and no sub-headings is a group: it takes no row. Its slides follow the ones before
  them in the same row, on a lighter surface under the group's name, and go on in the next row
  where the row ends, so a lecture with a few slides per concept leaves no places empty.
- Overlay steps of a slide (pages that share a page label) fold into one tile.
- Slides are named by their PDF page label (`2:14`), never by a running number.
- Zoom from an overview to one slide per row. Double-click a slide to enlarge it; links on it
  work. When whole columns fill the row, they keep filling it as the contents, the map or the
  window change its width, with as many columns as come closest to the chosen size. Large
  slides lose a column rather than shrink: two columns become one when the contents open.
- Present: the button in the corner of an enlarged slide, or `F`, shows the slide alone on the
  full screen, with the keys you know from PowerPoint. `Esc` leads back. A rebuild of the PDF does
  not end the presentation.
- Select slides as you select files (click, Ctrl+click, Shift+click). A button in the toolbar
  shows how many are selected; it opens a panel with the selection as a page range such as
  `0:02-0:05, 1:03` and a copy button, ready to paste into another program. The panel stays
  closed until you open it, and open until you hide it. The range is in the address too.
- Table of contents, collapsible sections, links to single slides (`#p=2:14`; in packed and
  embedded decks: the web page addresses nothing on purpose, as the files are only there). The contents
  indent by what a heading is, so all chapters align, in a part or not; a part is a label
  above its chapters, and the bar at the top names it before the chapter. Each entry of the
  contents ends with the number of slides below its heading, the same number as beside the
  heading in the grid. A folded group
  is a pile in one place: one of its slides on top, with its pages and their number
  below. That slide is the group's first with a bookmark of its own, so an overview that a slide
  template inserts at the start of a section stays below, unless another slide shows clearly
  more picture, so a folded lecture shows its figures. A jump to a group rings it.
- "About this PDF" (ⓘ) gives the PDF's title and file size and a table with a row per chapter:
  its sections, subsections (of all depths), slides and pages, and the totals. In a deck with
  parts, each part has a muted row above its chapters with their sums; it does not count in the
  totals.
  Slides before the first chapter, or after the last, have a row of their own. A PDF with a
  single chapter gets a row per section instead, and so on down. A column shows only when it
  holds something: a handout, one page per slide, has no Pages. A PDF without bookmarks gets one
  line, "5 slides". Click a row to go to its chapter. The numbers are those of the whole PDF,
  whatever is searched or folded. The size is the length the server reports for the PDF (or,
  without one, that of the whole file once it is loaded), and the download button names it too:
  "Download PDF (20.5 MB)".
- One button folds more with each use: first the slides into piles, where they are, then all
  sections, then it opens everything and brings back the slide you were at. In the first step
  every group becomes its pile, and the slides a section or subsection holds itself
  become one pile without a name, before the piles of its groups. A section whose slides then
  all lie in piles has no row of its own: its piles lie side by side in one folder in the
  chapter's colour, with the section's name and number of slides on the folder's tab, and the
  folders of a chapter follow its own slides (such as its title slide, which stays open) in the
  same rows. A folder starts in the rest of a row when its piles fit there or at least two
  places are left, and goes on in the next row; where it does not go on below its own start,
  its name stands above it again, set back. A single place that cannot hold a section stays
  free. In a folder a group
  has no name above its pile: its caption names it, where a slide shows its title, and its
  tooltip gives its pages. Click a pile, or reach it with Tab and press Enter, to open it; the
  section then gets its heading row back. Its name on the tab opens the whole section. Its
  heading puts it back into its folder, beside what stands before it, as does folding again the
  one group you opened. Chapters keep their rows, and fold on their headings as before. A PDF whose bookmarks are all of depth 1 has the last two steps only.
  The button stops at the chapters: with all sections folded, the chapters' headings and the
  dividers of the parts remain. A part folds on its divider only, and opening everything opens
  it again.
- Select a slide to see its relations: slides it links to and slides that link to it are marked
  in the grid and in the map. "Only these" hides everything else.
- Typo-tolerant search over titles and slide text that reduces the grid to the matches, with
  `OR`, `-exclusion` and `"exact phrases"`.
- Frame tags, where the PDF carries them (see [Frame tags](tags.md)): `#exam` finds the
  slides tagged as exam tasks, `-#grapnel` leaves out the Grapnel walkthroughs. A tag button
  beside the search box opens the tag chips with live counts; a list of tags while typing `#`;
  pins that mark a tag's slides with a coloured edge without filtering the grid.
- Each chapter has its own background colour, in the grid, the table of contents and the map, so
  the size of a chapter shows at a glance. Where chapters are wrapped in parts (a heading without
  a number whose sub-headings are numbered "1.", "2.", …), the colours still go by chapter, across
  the parts; a part itself has no colour.
- A map of the whole deck at the right edge: headings as bars, slides as boxes, the visible part
  framed. Click or drag in it to move. Under a search it keeps the whole deck and shades the
  slides that do not match.
- Compare with an earlier version of the same PDF: slides that changed, are new or moved are
  flagged, removed ones listed, and a changed slide can be seen before and after.
- A page that embeds the viewer can lay marks of its own over slides (an open review item, an
  idea for later), name their kinds and colours, and learn which mark the reader activates.
- `sectile watch` shows a build folder, updates the page when a PDF is rebuilt and flags what
  the build changed.

What else to read: [keys and search](keys.md), [any PDF](any-pdf.md), [frame tags](tags.md),
[watching a build folder](watch.md), [marks](marks.md).

## What is untested

- Safari and real phones. The smoke tests run in Chromium and Firefox, including a phone-sized
  viewport with touch. Pinch zoom is written for touch events and Safari's gesture events but
  was not tried on a device.
- PDFs that need the JPEG 2000 or JBIG2 decoders, and real PDFs with Chinese, Japanese or Korean
  fonts that are not embedded: the character maps for them are shipped and tried with one
  generated page, and how such text looks depends on the fonts of the reader's system.
- Moodle versions other than 5.0, and a Moodle behind a proxy that strips range requests. The
  viewer then still works but waits for the whole PDF.
- The web page on real phones and tablets, and dragging into it from a real file manager.
- The buttons for the previous and the next page on a touch screen, and the note at the lower
  edge above a phone's own bars: tried in a phone-sized viewport with touch, not on a device.
- The prompt for sections with assistants other than the ones tried by hand: what an assistant
  answers is checked when it is pasted, not foreseen.

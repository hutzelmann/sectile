# Keys, mouse and search

## Search

| Query | Finds |
|---|---|
| `rye bread` | pages with both words, in any order; small typos are fine |
| `rye OR wheat`, `rye \| wheat` | pages with one of them; `OR` joins the terms next to it |
| `-yeast` | leaves out pages with this word (no typo tolerance) |
| `"rye bread"` | exactly these words, side by side |
| `rye OR wheat flour -"old recipe"` | (rye or wheat) and flour, without that phrase |
| `4:19` | exactly the page with this label; a label is never matched loosely |
| `#exam`, `-#homework` | in a PDF with [tags](tags.md): pages tagged `exam`; pages not tagged `homework` |

`/` goes to the search box, `Esc` clears it; the pages that were found stay in view. The panel
behind the options button of the search box lists the syntax.

The keys are listed in the viewer itself, in one place: the part **Keys** of **About this PDF**
in the toolbar; `?` opens it. On a touch device that part says what a finger does instead.

Under a search a line below the toolbar asks what becomes of the other pages: **Hidden**, or
**Greyed**. Greyed, they stay in the overview where they are and can be selected, enlarged and
presented like any page, while the arrows of the enlarged page and of the presentation still
go through the pages found only. `Enter` in the search box then goes to the next page found,
`Shift+Enter` to the one before. **Present these** in that line, or `F` in the overview, presents
the pages found. The button begins at the first of them, or where your talk stopped before
its end, or at the one page found that you selected; `F` begins at the page the keys stand on,
greyed or not, else at the one page selected, else at the first one found in view.

## Grid

| Mouse or key | |
|---|---|
| click, Ctrl+click, Shift+click | select, add or remove, extend |
| double click, or a tap with a finger | enlarge the page; a mouse is told so once, with its first single click |
| a finger held on a page for half a second | select it; while pages are selected a tap adds a page or takes it out, and **Clear** ends it: in the selection panel, which the button with the number of selected pages opens and hides, or on a phone in the strip below the pages. A finger that rests and then scrolls selects nothing |
| `+` `-`, Ctrl+wheel, pinch | zoom |
| `Enter`, `Space`, `Shift+Space` on a page | enlarge, select or take out, extend |
| `Ctrl+A` | select all pages, under a search those it found |
| `Esc` | close what is open: a menu first, then a panel (the selection panel too, which keeps the selection); with neither open, clear the selection |
| `?` | open the table of keys in **About this PDF** |
| `F` | present, from the page the keys stand on or the one page selected, else from the first page found in view; `Esc` leads back to the overview |
| `Ctrl+C` | copy the selection as its page range; of several PDFs, each by its name with its page numbers |

Where a page installed [editing of sections](sections.md#correct-a-heading-yourself), as the web
page does:

| Key | |
|---|---|
| `F2` on a heading of the table of contents, while editing | rename it; `Enter` keeps, `Esc` leaves |
| `Enter` on **…**, `↑` `↓`, `Esc` | open the menu of a heading or of a tag you added, move in it, close it |
| `S` on a page, while editing | start a section there, as **Section here** in the line of editing does at the first selected page |
| `Shift+S` on a page, while editing | open the levels for a heading there: part, chapter, section or below; `↑` `↓` move, `Enter` starts, `Esc` closes |
| `T`, while editing | open the field for the tags of the selected pages; `↑` `↓` move in its list, `Enter` takes the entry, `Esc` closes it |
| `Ctrl+Z` | undo the last change to the sections or tags |
| `Esc` | end editing, once no name is typed and no menu or field is open |

### From page to page

The arrows go from page to page, across headings, folded sections and from one PDF to the
next, and through greyed pages as through any other. They move the focus, not the selection: what is selected stays until you press `Space`
or `Esc`. `Shift` with one of these keys selects everything from where you began.

| Key | To |
|---|---|
| `←` `→` | the page before and after |
| `↑` `↓` | the page above and below |
| `Home` `End` | the first and last page of the row |
| `Ctrl+Home` `Ctrl+End` | the first and last page |
| `Page Up` `Page Down` | a screenful of rows |
| `Ctrl+←` `Ctrl+→` | the first page of the section before and after |
| `Ctrl+↑` `Ctrl+↓` | the first page of the chapter before and after |

`Tab` treats all pages as one stop. It comes in at the page you visited last (the first one in
view, if none), goes on to what that page offers, such as **Copy link** and its steps, and
then leaves the pages. `↓` in the search box goes to the pages as well, and so does an arrow
right after a PDF was opened: the page it would come in at has the ring already, and `Enter`
enlarges it.

A panel takes the focus when it opens, so that `Tab` goes on inside it; `Esc` closes it and
puts the focus back where it was: on its button, or on the page from which a key such as `?`
opened it. `Tab` past its last control goes on to the pages and closes it, as a click there does. When what has the focus vanishes, as the button of the selection does after
**Clear**, the focus goes to the page the keys stand on: the keys work at once. A click or tap beside an open panel or menu closes
it and does nothing else. A button of the toolbar always acts at once; where the window is
narrow, the open panel closes with that press.

| Key | |
|---|---|
| `Shift+Tab` on a page | to the heading it stands under; `Enter` or `Space` folds it |
| `↑` `↓`, `Home` `End` on a heading among the pages | to the heading, group or pile before and after, the first and last; not in the table of contents, where `Tab` goes from heading to heading |
| `Tab` on a heading | to what it offers while editing, then back to the page |
| `Shift+Tab` on a heading | out of the pages, to the toolbar |

## Enlarged page and presentation

| Key | |
|---|---|
| `→` `↓` `Page Down` `Space` `Enter` `N` | one step forward |
| `←` `↑` `Page Up` `Shift+Space` `Backspace` `P` | one step back |
| `Shift` with `→` `↓` / `←` `↑` | a whole page forward / back |
| `Home` `End` | first and last page |
| `2:14` `Enter` | to the page with this label |
| `F` | present on the full screen, and back |
| `Esc` | close the enlarged page; while presenting, back to it, or to the overview where the presentation began there |
| `Ctrl+A` | select the text of the enlarged page |
| `B` | a changed page before and after, under [`sectile watch`](watch.md) |

On touch, swipe to step: to the left goes on, to the right goes back. A tap beside the enlarged
page closes it. Under a search, stepping goes through the pages found, and the header
says which of them is shown. A presentation says the same for a moment beside its "Leave"
button, whenever that shows: "2 of the 4 shown", and at the end "the last of the 4 shown", also
when you step past the last page. To show another page in between while presenting: type its number
and `Enter`; or `Esc`, click a greyed card and `F`. Going on, the talk continues where it left
off: with the page found after the one you presented last, and one step back leads to that one.

While presenting, a click or a tap with a finger steps forward too, a finger that rests for half a
second shows the button that leaves without stepping, and:

| Key | |
|---|---|
| `B` or `.` | black screen; the next key, click or tap brings the page back |
| `W` or `,` | white screen, likewise |

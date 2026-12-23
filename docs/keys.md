# Keys, mouse and search

## Search

| Query | Finds |
|---|---|
| `rye bread` | slides with both words, in any order; small typos are fine |
| `rye OR wheat`, `rye \| wheat` | slides with one of them; `OR` joins the terms next to it |
| `-exam` | leaves out slides with this word (no typo tolerance) |
| `4:19` | exactly that slide; a page label is never matched loosely |
| `"rye bread"` | exactly these words, side by side |
| `rye OR wheat flour -"old version"` | (rye or wheat) and flour, without that phrase |
| `#exam`, `-#grapnel` | in a deck with tags: slides tagged `exam`; slides not tagged `grapnel` |

## Grid

Mouse: click selects, Ctrl+click adds or removes, Shift+click extends, double click opens. A tap
with a finger opens. On a focused card: `Enter` opens, `Space` selects, `Shift+Space` extends;
`Ctrl+A` selects all slides shown, `Esc` clears the selection. With slides selected, the keys of
a file manager move the selection in the grid: `←` `→` to the slide before and after, `↑` `↓` to
the slide above and below, `Home` `End` to the first and last slide, `Page Up` `Page Down` by a
screenful of rows, `Ctrl+←` `Ctrl+→` to the first slide of the section before and after,
`Ctrl+↑` `Ctrl+↓` of the chapter. `Shift` with any of them extends the selection. `Enter` opens
the slide, `Ctrl+C` copies the selection as its range. Without a selection the arrows scroll.

Keys: `+` `-` zoom, `/` search, `Esc` clear search. Ctrl+wheel and pinch zoom the grid.

The text of the slide in the lightbox can be selected with the mouse or a long press and copied
as on any web page; `Ctrl+A` selects all of it. It is the text the PDF holds, laid invisibly over
the picture, so ligatures and formulas come out as the PDF has them. The earlier version of a
changed slide and the presented slide have no selectable text.

## Enlarged slide and presentation

In the lightbox and while presenting, the same keys move:

| Key | |
|---|---|
| `→` `↓` `Page Down` `Space` `Enter` `N` | one step forward |
| `←` `↑` `Page Up` `Shift+Space` `Backspace` `P` | one step back |
| `Shift` with `→` `↓` / `←` `↑` | a whole slide forward / back |
| `Home` `End` | first and last slide |
| `2:14` `Enter` | to the slide with this page label |
| `F` | present on the full screen, and back |

`Esc` closes the lightbox; on a focused button or link, `Enter` and `Space` press it. `B` shows a
changed slide before and after, where the [comparison](watch.md#compare-with-an-earlier-version) is installed.

While presenting, a click steps forward too, and:

| Key | |
|---|---|
| `B` or `.`, `W` or `,` | black or white screen; the next key or click brings the slide back |
| `Esc` `F` | back to the enlarged slide; so does the button that shows when the mouse moves or on a tap |

Under a search, stepping goes through the slides found. On touch, swipe to step. `F5` reloads the
page, also when a clicker sends it. The button is missing where the browser does not allow
fullscreen: on an iPhone, and in a frame without `allow="fullscreen"`. A page that embeds sectile
in an `<iframe>` should set it.

# Frame tags

`/SectileTags` is sectile's own format, not part of the PDF standard. It carries a version
number; what follows is version 1.

A PDF can say what kind of slide each slide is: an exam task, homework, a worked example, a
walkthrough in some tool. sectile reads this from the custom entry `/SectileTags` of the PDF's
document information, a JSON string in ASCII:

```json
{"version": 1,
 "tags":  {"exam": {"label": "Exam", "axis": "task", "description": "A task from a past exam"}},
 "pages": {"7:23": ["task", "exam"]}}
```

The entry is a text string in the Info dictionary, under the name `SectileTags`. Writing it as
ASCII, with every other character as `\uXXXX`, keeps it safe from the PDF's string encodings.
This is the whole format, version 1:

| Field | Value | Meaning |
|---|---|---|
| `version` | the number `1` | required |
| `tags` | object: key → object | the deck's tags, in the order they are listed |
| `tags.<key>.label` | string, optional | the name shown; without it the key |
| `tags.<key>.axis` | string, optional | the group of the tag in the tag panel |
| `tags.<key>.description` | string, optional | the chip's tooltip |
| `pages` | object: page label → array of keys | the tags of each slide; every step of a slide shares its label |

- A key names a tag in the search as `#key`, so it holds no spaces. Keys are compared in lower
  case and without surrounding spaces; of two entries that then agree, the first counts.
- Strings are trimmed; an empty one counts as absent.
- A key used in `pages` but not declared in `tags` is a tag whose label is its key, listed after
  the declared ones. A declared tag that no page uses is not listed. A key given twice for one
  page counts once, and a page's tags follow the order of the deck's tags.
- A value of the wrong shape is skipped: a page that is no array, a key that is no string, a
  `tags` entry that is no object (its tag keeps the key as label). A page label that the PDF
  does not have tags nothing.
- Other fields, such as the booleans `badge` and `internal` that a writer may add to a tag, are
  ignored, as are unknown fields of the record.
- A PDF without the entry, or with one that is no valid JSON, no object or of another version,
  is shown as before, without a word about it.

sectile only reads the record and works with any PDF that carries it.

In a deck with tags:

- `#key` in the search finds the slides with that tag, exactly; a key typed in part (`#ex`) finds
  the slides with a tag that begins with it. Tags never match slide text, and words never match
  tags. It combines with the rest: `#exam patching`, `#exam | #homework`, `#exam -#homework`,
  `-#grapnel`. To search for a word with `#` on the slides, put it in quotes: `"#include"`.
- Typing `#` opens a list of the tags with their counts; `↑` `↓` and `Enter` pick, `Esc` closes.
  On touch, `-#` with the list is the way to leave a tag out.
- The tag button beside the search box opens a panel with every tag, grouped by axis, and the
  number of slides it would give under the current query; the button shows how many tags are in
  the query or pinned. A click on a chip adds `#tag`, Alt+click `-#tag`, a click on a tag in the
  query removes it; on a focused chip `Enter` and `Alt+Enter` do the same. `Esc` or a click into
  the grid closes the panel.
- The pin on a chip marks every slide with that tag by an edge in the tag's colour along the
  bottom of its card, without hiding anything, so you see where the exam tasks sit in the
  chapters. Several tags can be pinned. Pins last while the deck is shown, also across a rebuild.
- Each tag has a colour derived from its key, the same in every deck, in a light and a dark
  variant; `--sectile-tag-<key>` sets another one.

`model.tags` lists the deck's tags and `frame.tags` the keys of each slide's tags, also in the
model without the viewer.

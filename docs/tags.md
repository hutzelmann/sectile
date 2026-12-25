# Tags

A PDF can say what kind of page each page is: an exam task, homework, a worked example. In a PDF
that does:

- **Search.** `#exam` finds the pages with that tag, `-#exam` leaves them out, and `#ex` finds
  tags that begin so. It combines with words: `#exam yeast`, `#exam | #homework`. For a word
  with `#` in the text, use quotes: `"#include"`.
- **A list while typing** `#` shows the tags with their counts.
- **The tag button** beside the search box opens a panel with every tag and the number of pages
  it would give. Click a chip to add `#tag`, Alt+click for `-#tag`.
- **Pins.** The pin on a chip marks every page with that tag by a coloured edge, without hiding
  anything.
- **Colours.** Each tag has a colour derived from its key. `--sectile-tag-<key>`, such as
  `--sectile-tag-exam`, sets another one.

`model.tags` lists the PDF's tags and `frame.tags` the keys of each page's tags.

## The format

sectile reads the tags from `/SectileTags`, a custom entry of the PDF's Info dictionary: its own
format, not part of the PDF standard. The entry is a text string that holds JSON. Write it in
ASCII, with every other character as `\uXXXX`.

```json
{"version": 1,
 "tags":  {"exam": {"label": "Exam", "axis": "task", "description": "A task from a past exam"}},
 "pages": {"7:23": ["task", "exam"]}}
```

| Field | Value | Meaning |
|---|---|---|
| `version` | the number `1` | required |
| `tags` | object: key → object | the PDF's tags, in the order they are listed |
| `tags.<key>.label` | string, optional | the name shown; without it the key |
| `tags.<key>.axis` | string, optional | the group of the tag in the tag panel |
| `tags.<key>.description` | string, optional | the chip's tooltip |
| `pages` | object: page label → array of keys | the tags of each page; every step of a slide shares its label |

- A key holds no spaces. Keys are compared in lower case.
- A key used in `pages` but not declared in `tags` is a tag whose label is its key. A declared
  tag that no page uses is not listed.
- A value of the wrong shape and unknown fields are skipped. A page label that the PDF does not
  have tags nothing.
- A PDF without the entry, or with one that is no valid JSON or of another version, is shown
  without tags and without a word about it.

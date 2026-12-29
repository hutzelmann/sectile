# Tags

A tag says what kind of page a page is: an exam task, homework, a worked example. A PDF can
bring its tags, and you can [add your own](#add-your-own-tags). Where there are tags:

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

`model.tags` lists the tags and `frame.tags` the keys of each page's tags.

## Add your own tags

On the web page, and wherever a page installed
[editing](embedding.md#let-readers-correct-the-sections). The PDF is never changed.

1. Press **Edit**, the pencil beside the table of contents. A line under the toolbar says "Editing". **Add
   tags** in the panel of the tag button (**Edit tags** where there are some) leads to the same
   place, with the field of step 3 open.
2. Select pages: click, Ctrl+click or Space, Shift+click; on a touch screen a tap selects while
   you edit.
3. **Tag** in that line (or `T`) opens a field. Type a name and press Enter, or pick a tag from
   the list. Tags in use that match come first, and Enter takes the first; a new name is offered
   last. Capitals do not count: "Example" and "example" are one tag.

The box before a tag says whether all, some or none of the selected pages carry it. A press
puts it on all of them; a press on a full box takes it off. **…** beside a tag you added opens a
menu with **Rename** and **Remove from all pages**; the arrow keys move in it, and Esc closes it. The line says what was done, with the one **Undo**
(also Ctrl+Z), and **Done** ends editing; the pages you selected for tagging are then selected
no longer. While you edit, every card shows the edge of its tags.

- Tags of the PDF are held. You can put such a tag on more pages and take it off those again;
  on the pages where the PDF has it, it stays, and it keeps its name.
- The pages stay selected, for a second tag; **Clear** in the field begins with others.
- To enlarge a page on a touch screen, press **Done** first.
- A search for a tag follows it: after **Rename** it asks for the new name, and after **Remove
  from all pages** it asks for the tag no longer.
- In a narrow window the field is part of the line, above the pages.
- The tags are kept with the sections: **Save** on the web page writes them into the
  [sections file](sections.md#the-sections-file) as lines `tag example: 4, 9-11`, and that file,
  added again with the PDFs, brings them back.

### Let an AI assistant propose them

The button for the assistant in the line of editing opens three steps, as for sections: copy a
prompt, give it to a chat assistant you use, paste its answer. While the tag field is open it
reads **Tags with AI** and opens **Add tags with an assistant**; else it reads
**Sections with AI**, and **Sections | Tags** at the top of the dialog switches. In
the first step, name the tags you want, or leave the field empty
and the assistant proposes a few kinds of page that come back in different chapters. What you
give the assistant, the PDF or the first words of every page in the prompt, is sent to it and
may leave your device.

The answer only adds: no page loses a tag, no section changes, and one **Undo** takes it back.
An answer may miss pages; add them by hand. An answer that names another PDF is taken where it
fits, with a warning. In a trial on real slides, answers tagged the right
kind of page nearly always and found about nine of ten such pages, sometimes fewer.

### In your own page

`viewer.pageTags = [{ name: 'Example', pages: [3, 8, 9] }]` gives a PDF tags from outside, with
pages by position from 0; an entry of `sources` takes `pageTags` too. They add to the tags of
the PDF. This needs no extension: only making tags does.

```js
import { blockFor, parseSections, tagsOfLines } from 'sectile';

const { block } = blockFor(parseSections(text), { name: 'talk.pdf', pages: 12 });
if (block?.tags) viewer.pageTags = tagsOfLines(block.tags, 12).tags;
```

## The format

sectile reads a PDF's own tags from `/SectileTags`, a custom entry of the PDF's Info dictionary: its own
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
| `pages` | object: page label → array of keys | the tags of each page; every step of a page shares its label |

- A key holds no spaces. Keys are compared in lower case.
- A key used in `pages` but not declared in `tags` is a tag whose label is its key. A declared
  tag that no page uses is not listed.
- A value of the wrong shape and unknown fields are skipped. A page label that the PDF does not
  have tags nothing.
- A PDF without the entry, or with one that is no valid JSON or of another version, is shown
  without tags and without a word about it.

# PDFs without sections

A PDF without bookmarks, or with one flat bookmark per page, has no headings: no table of
contents, no colour per chapter, nothing to fold. The viewer then offers **Add sections**.

On the web page that button offers two ways:

- **By hand:** select a page, start a chapter or section there, type its name. Good for a few
  headings. Editing begins; see [Correct a heading yourself](#correct-a-heading-yourself).
- **With AI:** the steps below. Good for many pages. **Back** leads to the two ways again.

Where a page does not let you edit, and once you have copied a prompt, the button leads to the
steps at once.

## Add sections with an AI assistant

sectile writes a prompt. You give it to an assistant of your choice, with the PDF or with text
from its pages in the prompt; either is sent to the assistant and may leave your device. You
bring the answer back, in three steps:

1. **Copy the prompt.** First choose what the assistant gets:

   | Choice | The assistant gets | Good for |
   |---|---|---|
   | **Attach the PDF yourself** (recommended) | the whole PDF, from you; the prompt holds no text of the pages | names by what the pages show |
   | **Only the first words of every page** | those words, in the prompt | most PDFs; not pages that differ only in a figure |
   | **Only the page titles** | the titles, in the prompt | grouping; pages with one title stay the same |

2. **Paste it into the assistant**, with the PDF if you chose so. You may close the dialog
   meanwhile.
3. **Paste the answer**, all of it. It is checked as you paste. If something is wrong, the
   dialog says what, and **Copy for the assistant** copies a sentence to send back. An answer that names
   another PDF and fits this one is taken, with a warning that names both.

The PDF is not changed, and sectile keeps nothing. The **Sections** button then has **Save as
file**, which gives you `<name>.sections.txt` to add next time, **Other sections with AI** and
**Remove sections**. It also stands where a PDF's own bookmarks look wrong, such as a chapter
for every page. On the web page the dialog has no **Save as file**: **Save** at the top of the
list keeps the sections, with everything else you did there.

Sections that were added can be changed wherever you see them: **Change sections** stands at
the foot of the table of contents (on the web page: **Edit** in the toolbar, then **With
AI** and **Sections**). The dialog then begins with the steps, under one line that says what a new answer
replaces. A new answer replaces the sections it is for, and **Undo**
brings the ones before back. A PDF with good bookmarks of its own has no such entry.

For a text document (a thesis, a report, an exam) the assistant lists the headings only; for
slides, every page under its chapter and section.

### Correct a heading yourself

On the web page you put a wrong name or level right where you see it, without another answer.
Press **Edit**, the pencil beside the table of contents. The table of contents opens (in a narrow window, where
it would cover the pages, it stays as it is; **Done** closes it again unless you had it open), a line under the toolbar says **Editing**, and then:

- every heading has a **…** menu: **Rename**, **One level up**, **One level down**, **Remove
  heading**, and on a chapter **Start a part here**. What is not possible says why;
- a double click on a heading, or `F2`, renames it in place: `Enter` keeps the name, `Esc`
  leaves it as it was;
- a heading between the pages has a pencil that leads to its entry;
- a section starts as a tag is set: select a page, then press **Section here** in the line
  (**Section** on a phone). The section starts at that page, at the first of several, named by
  the page until you type another name. By keyboard, `S` on a page starts it there at once.
  On a phone the table of contents closes once the name is given, and the pages are free for
  the next section;
- the small button joined to **Section here** opens the levels: **Part**, **Chapter**,
  **Section**, **Subsection**, and deeper ones where the page lies that deep. Each says where
  it lands before you press it, such as "In “Flour”, pages 12–19, over “Types” and “Rye”"; the
  one **Section here** takes carries its key `S`. What cannot be is greyed and says why: no
  level is skipped, and where a heading begins at the page, a new one stands above it or
  directly below it. `Shift+S` on a page opens the levels for that page.

The line says what you did and holds **Tag** (for [tags of your own](tags.md#add-your-own-tags)),
**Section here** with its levels, **With AI**, **Done** and **Undo**. **Undo** undoes step by step (`Ctrl+Z`, on a Mac
`Cmd+Z`). **Done** ends editing, and so do `Esc` and **Edit** pressed again; nothing is
discarded, and a note says once that the changes are not saved yet.

- One level down puts a heading below the heading before it; one level up puts it beside the
  heading it was under. Its sub-headings go with it.
- A removed heading leaves its pages: they join what stands before. A removed part leaves its
  chapters: they join the part before it, or stand outside any part.
- A name changes no level: a chapter stays a chapter whatever number you give it or take from
  it, and a [part](viewer.md#headings-and-cards) stays a part. A heading you move is a chapter or a
  section, never a part, and a chapter does not move up out of its part. A saved sections file
  says so in a line `parts:`, where the names alone would be read otherwise.
- The PDF itself is never changed. Its headings become sections that you added, also where
  they came from its own bookmarks; **Restore the PDF’s own sections**, below the table of
  contents while you edit, brings those back.
- In several PDFs shown as one, the heading of a PDF is what the PDF is called: rename it
  there. Its level is fixed. Where one chapter holds the whole PDF, its menu also has **Remove
  heading**, and the PDF is then called like that chapter. A PDF called like its one chapter
  keeps that name when you give it a second chapter.
- **Section here** starts a heading on the level of the heading the page lies under; before the
  first section of a chapter it starts a section of that chapter, and directly in a part a
  chapter of that part. The line says what began: "A chapter begins at page 5." For another
  level, open the levels beside it.
- A PDF without any heading can be edited too: **Section here** at a selected page starts its first
  section.
- **With AI** in the line opens a menu of what an assistant writes: **Sections** and **Tags**.
  **Sections** leads to the steps for a new answer, in the dialog
  **Change sections with an assistant**; where the PDF has good sections of its own it is greyed
  and says so. **Sections | Tags** at the top of that dialog switches
  to the steps for tags. A new answer replaces the sections shown, and what you changed in them
  by hand is lost; the dialog says so in its first line.
- **Remove sections** stands below the table of contents while you edit, where sections were
  added. For several PDFs it reads **Remove sections…** and opens the dialog, which says for
  which PDFs.
- Not yet: a PDF whose bookmarks name several parts of one page.

### Parts

A part is the level above chapters, as "Part I" over the chapters of a book. Start one with
**Part** in the levels beside **Section here**, or with **Start a part here** in the **…** menu
of a chapter, since a part begins where a chapter begins. Both say before which chapters the
part takes.

- A part takes the chapters from its page up to the next part, or to the end. The chapters
  before the first part stay as they are, outside any part.
- To give a PDF with chapters its parts, start one at the chapter each part begins with. To
  build top down in a PDF without headings, start the parts first and the chapters in them;
  or go page by page: a part started in a chapter ends that chapter, as a new chapter would.
  Only where the chapter goes on with a section after that page no part starts there: start a
  chapter first.
- A part and its first chapter may begin on one page.
- The chapters need no numbers. The saved file says where the parts are, in its line `parts:`.
- Chapters keep their colours; a part has none. **About** lists each part above its chapters.
- **Remove heading** on a part leaves its chapters, and **Undo** takes every step back.
- Not in several PDFs shown as one: there each PDF is the first level.

In the list, **Rename** in the **…** menu of a PDF says what the PDF is called, there and in an
overview.

What you change is not saved by itself: **Save** at the top of the list writes it into the
sections file, as it does for an answer.

### Several PDFs

Several PDFs shown as one have the same steps, with one prompt and one answer for all. On the
web page, **Add sections with AI** above the list does the same; it reads **Add groups and
sections with AI** where the prompt also asks which of the PDFs belong together, which is where they
are not one group already. Changing works
the same way: a new answer replaces the sections of the PDFs it names and leaves the others. To
take the added sections away from all of them, use **Remove the added sections of both PDFs**
(or "of all 3 PDFs") at the end of the dialog of an open overview, or **Remove the sections of
all 2** (or "all 3") near the top of the dialog of the web page's list. An answer pasted in an
open overview that names the PDFs or the whole otherwise shows there at once.

The prompt then also asks what the whole and each PDF is called, what each PDF is, and which
PDFs belong together; the list names and groups them so. A name you typed for a group wins over
the assistant's. Before you use an answer, the dialog says what it changes beside the sections:
the names of how many PDFs, and whether it makes a group. An answer for several PDFs makes them
one group, also where it has no `group:` line.

Above the PDFs of the list a line says why sections are offered, such as "2 of these 5 PDFs have
no table of contents yet.", before the button.

Where only some PDFs of the list lack sections, the offer is for those and the dialog names
them. PDFs that have their sections keep them, and what an answer says of a PDF that was not
asked about is not taken.

Once every PDF of the list has sections, a quiet **Change sections** takes the place of the
offer; while some still lack them, it stands beside the offer, and both buttons say which PDFs
they are for: **Add sections for the 2 PDFs without them**, **Change sections of “Tides”**. The "…" menu of a PDF has the
same for that PDF alone. A card says **Sections added**, or **Sections changed** where the PDF
has sections of its own.

The web page keeps nothing by itself. **Save** at the top of the list writes names, groups and
sections as one sections file; add it again together with the PDFs. [Keep on this
device](keep.md) keeps them in the browser instead, where you switch it on.

## The sections file

```text
sectile: 1
title: Bread at Home

file: bread-1-ingredients.pdf
pages: 36
title: Ingredients
group: Bread at Home
kind: lecture
1 Bread at Home
2 Agenda
3 Flour
  4 Types of flour
    4 Wheat and rye
    5 Protein
    6
  7 Choosing a flour
    7 Which flour? | for a tall loaf
    8 Which flour? | for a dense loaf
35 Questions
```

| Line | Meaning |
|---|---|
| `sectile: 1` | The version. Comes first. |
| `title:` | Names the whole, or, after `file:`, that PDF. |
| `file:` | Begins the block of one PDF. A file may hold several blocks. |
| `pages:` | The PDF's page count. Sections made for another count are not used. |
| `group:` (optional) | PDFs with the same words here are one group of that name; `group: -` is in no group. Without the line anywhere, all PDFs of the file are one group. |
| `kind:` (optional) | What the PDF is, in any words. |
| `shown: separately` | No longer written. Earlier versions wrote it for a group whose PDFs were shown separately; it is still read, and the PDFs of that group are then in no group. One block of the group says it for all. |
| `tag <name>: <pages>` (optional) | A [tag you added](tags.md#add-your-own-tags) and its pages, as numbers and ranges: `tag example: 4, 9-11`. Before the entries. A block may hold tag lines and no entry: the PDF then keeps its own headings. |
| `parts: <pages>` (optional) | The pages at which a heading of the first level is a [part](viewer.md#headings-and-cards): `parts: 1, 40`, or `parts: -` for none. Before the entries. With the line the names are not asked; without it a heading without a number above headings numbered "1.", "2." is a part. sectile writes it only where you changed headings by hand and the names would say otherwise. Two headings of the first level on one page cannot be told apart. |
| an entry | The page number, a space and the title, indented by two spaces per level. |

- An entry with entries below it is a heading, and needs a title. One with nothing below it is a
  page.
- A page number is the position of the page in the PDF, from 1, not the number printed on it.
- In the title of a page, what follows ` | ` was added to the printed title, to tell pages with
  one printed title apart.
- Text around a code block is ignored, so an assistant's whole answer can be pasted.

## Where the file is read

- **Web page:** add it with the PDFs or later, or paste it anywhere on the page.
- **A packed or static page:** beside the PDF, as `<name>.sections.txt` or `sections.txt`.
  `sectile pack` takes these files along. Its tag lines tag the pages there too.
- **Your own page:** set the element's `outline` property:

  ```js
  import { blockFor, outlineOf, parseSections } from 'sectile';

  const { block } = blockFor(parseSections(text), { name: 'talk.pdf', pages: 12 });
  if (block) viewer.outline = outlineOf(block, { pages: 12, slides: 12 }).items;
  ```

  `missing-features="hide"` on the element hides the offer to add sections.

## What is checked, and what is not

- A page the PDF does not have, a page number that goes down, or no section at all changes
  nothing. Each problem is named with its line.
- sectile looks for each page title on its page and lists those it does not find. Where the
  numbers are the printed ones, it offers to shift them.
- Where many headings or pages are named alike, it offers a sentence that asks the assistant for
  better names.

It cannot see a page moved between neighbours with the same title, a made-up title, or anything
in a PDF without text. Look over what you got.

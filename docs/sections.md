# PDFs without sections

A PDF without bookmarks, or with one flat bookmark per page, has no headings: no table of
contents, no colour per chapter, nothing to fold. The viewer then offers **Add sections**.

## Add sections with an AI assistant

sectile contacts no service. It writes a prompt; you carry it to an assistant of your choice and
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
   dialog says what and gives a sentence to send back to the assistant.

The PDF is not changed, and sectile keeps nothing. The **Sections** button then has **Save as
file**, which gives you `<name>.sections.txt` to add next time, **Change sections** and
**Remove sections**. It also stands where a PDF's own bookmarks look wrong, such as a chapter
for every page.

Sections that were added can be changed wherever you see them: **Change sections** stands at
the foot of the table of contents. A new answer replaces the sections it is for, and **Undo**
brings the ones before back. A PDF with good bookmarks of its own has no such entry.

For a text document (a thesis, a report, an exam) the assistant lists the headings only; for
slides, every slide under its chapter and section.

### Several PDFs

Several PDFs shown as one have the same steps, with one prompt and one answer for all. On the
web page, **Get sections with an AI assistant** above the list does the same. Changing works
the same way: a new answer replaces the sections of the PDFs it names and leaves the others, and
**Remove the added sections** takes them away from all.

The prompt then also asks what the whole and each PDF is called, what each PDF is, and which
PDFs belong together; the list names and groups them so. A name you typed for a group wins over
the assistant's.

Once every PDF of the list has sections, a quiet **Change sections** takes the place of the
offer, and the "…" menu of a PDF has the same for that PDF alone.

The web page keeps nothing. **Save** at the top of the list writes names, groups and sections as
one sections file; add it again together with the PDFs.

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
| `group:` (optional) | PDFs with the same words here are one group of that name; `group: -` stands alone. Without the line anywhere, all PDFs of the file are one group. |
| `kind:` (optional) | What the PDF is, in any words. |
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
  `sectile pack` takes these files along.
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

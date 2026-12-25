# PDFs without sections

A PDF without bookmarks, or with one flat bookmark per slide, has no headings: no table of
contents, no colour per chapter, nothing to fold. sectile does not hide that. The buttons for
the contents and for folding stand in their places, drawn dimmed in a dashed frame, and beside
them a button says what you can get: **Add sections**. All three open the same dialog.

## Add sections with an AI assistant

sectile contacts no service. It writes a prompt; you carry it to an assistant of your choice and
bring the answer back. The dialog leads through three steps, the next one standing out:

1. **Copy the prompt.** Above the button you choose what the assistant gets:
   - **Attach the PDF yourself.** Recommended. The assistant sees every page, so it can name
     the sections by what is on them and tell pages with the same title apart. For that it
     gets the whole PDF, which leaves your device through you, not through sectile; the prompt
     itself holds the file name and no text of the pages.
   - **Only the first words of every page**, in the prompt. The assistant needs no PDF and gets
     nothing else. That is often enough to tell pages with the same title apart, not where they
     differ in a figure.
   - **Only the page titles**, in the prompt. The assistant can group the pages, but pages
     with the same title stay the same: it cannot see what each shows.

   A line there says how much text the prompt holds; whoever gets the prompt gets that text.
2. **Paste it into the assistant you use**, with the PDF if you chose so. You may close the
   dialog or leave the window meanwhile: the button now says **Paste the answer**, and the
   dialog is as you left it.
3. **Paste the answer**, all of it. It is checked as you paste. If it fits, the dialog says
   what it found ("4 chapters, 4 sections for 36 pages") and **Add these sections** closes it
   with the sections in the grid and the table of contents open. If not, it says what is wrong
   and gives a sentence to send back to the assistant. An answer that seems cut off is said too.

The grid now has headings, the contents and folding work. A note offers **Undo**. The PDF is not
changed, and sectile keeps nothing: the button, now a quiet **Sections**, opens the dialog with
**Save as file**, which gives you `<name>.sections.txt` to add next time, **Change sections**
and **Remove sections**.

The prompt serves any PDF. For slides the assistant lists every slide under its chapter and
section. For a text document (a thesis, a report, an exam) it lists the headings only: those of
the printed table of contents with the positions of their pages, for an exam its tasks and
their parts.

A few entries on one level, as the tasks of an exam, are headings too: each stands over its
pages up to the next. One entry for nearly every page and no heading is refused.

Several PDFs shown as one have the same button and the same steps, with one prompt and
one answer for all of them. In the list of the web page the line below the PDFs leads to them
too; what the answer brought is then said in the list, with **Undo** to take it back as a whole.

For several PDFs the prompt also asks what the whole and each PDF is called, what each PDF is
(a lecture, exercises, an exam, a thesis: the assistant's own word) and, where the list does not
show them as one group, which PDFs belong together. The list then names and groups them so. A
PDF that has its sections is asked about for these lines only, and keeps its sections. An answer
may hold these lines alone, and a PDF of fewer than 8 pages may come back without chapters.

A name you typed for a group stays above what the assistant says, and that above what sectile
reads from the PDFs.

The web page keeps nothing: a reload forgets names, groups and added sections. **Save as file**
below the list writes all of it as one sections file; add that file again together with the PDFs
and everything is back.

Where a PDF's own bookmarks look wrong (one chapter holding nearly everything, a chapter for
every slide), the toolbar has the quiet **Sections** button, and the same way replaces them.

## The sections file

A text, one line per heading or slide:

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

- `sectile: 1` is the version and comes first. `file:` begins the block of one PDF, `pages:` is
  its page count when the sections were made. `title:` names the whole, or the PDF within it.
  One file may hold a block for each of several PDFs. Key lines it does not know are skipped.
- `group:` and `kind:` are optional. PDFs with the same words after `group:` belong together
  and are shown as one group of that name; `group: -` is a PDF that stands alone. Where no block
  has the line, all PDFs of the file are one group, called by the `title:` of the whole. `kind:`
  says what the PDF is, in any words. A block may hold these header lines and no entry.
- An entry is the page number, then a space and the title, indented by two spaces for every
  level below the first. An entry with entries below it is a heading, one with nothing below it a
  slide. A page number alone is a slide without a title; a heading always has one.
- In the title of a slide, what follows ` | ` was added to the printed title, to tell slides
  with one printed title apart. The grid shows the added words first.
- A page number is the position of the page in the PDF, counted from 1, not the number printed
  on the slide. For a slide of several pages it is the first.
- Text around a code block is ignored, so an assistant's whole answer can be pasted.

The file is called `<PDF name without .pdf>.sections.txt`, or `sections.txt` for a folder.

## Where the file is read

- **Web page:** pick or drop it together with the PDFs, or later, or paste it anywhere on the
  page. The steps above do the same without a file.
- **A packed or static page:** beside the PDF, as `<name>.sections.txt` or `sections.txt`.
  `sectile pack` takes these files along, under the names the PDFs get in the zip.
- **Your own page:** set the element's `outline` property:

  ```js
  import { blockFor, outlineOf, parseSections } from 'sectile';

  const { block } = blockFor(parseSections(text), { name: 'talk.pdf', pages: 12 });
  if (block) viewer.outline = outlineOf(block, { pages: 12, slides: 12 }).items;
  ```

## What is checked, and what is not

- A text with no entry, a page the PDF does not have, a page number that goes down or no
  section at all changes nothing; each problem is named with its line.
- Sections made for a PDF with another number of pages are not used.
- Once the text of the slides is read, sectile looks for each slide title on its page. Where
  the numbers are printed numbers, it offers to shift them; where several titles are not on
  their pages, it says how many and lists them.
  For that it takes the printed title, without the words added after ` | `; headings are
  worded freely and are not looked for.
- Where many headings are named exactly like their first slide, or many slides like the slide
  beside them, it says so and offers a sentence to copy that asks the assistant for better
  names.
- It cannot see a slide moved between neighbours with the same title, a made-up title on a
  slide without a heading, added words that the slide does not show, or anything in a PDF
  without text. Look over what you got.

## Names that repeat

With or without sections, the caption of a slide does not say as loudly again what stands
directly before it: the title of the slide before it, or the heading that begins with it. Such
a title is drawn quietly, or the added words stand alone, and the tooltip has the whole title. Every slide stays where
it is. Under a search a slide whose neighbour is not shown has its title.

## Switch it off

`missing-features="hide"` on the element draws no dimmed buttons and no line about what is
missing. `outline` still works.

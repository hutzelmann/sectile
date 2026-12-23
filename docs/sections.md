# PDFs without sections

A PDF without bookmarks, or with one flat bookmark per slide, has no headings: no table of
contents, no colour per chapter, nothing to fold. sectile does not hide that. The buttons for
the contents and for folding stand in their places, drawn dimmed in a dashed frame. Press one,
or the line "No sections: how to add them" under "About this PDF", and a panel says what is
missing and what you can do.

## Add sections with an AI assistant

sectile contacts no service. It writes a prompt; you carry it to an assistant of your choice and
bring the answer back.

1. Open the panel and choose what the assistant gets:
   - **The PDF: I attach it there.** The prompt holds the file name and no text of the slides.
   - **Only the slide titles**, or **only the first words of every slide**, in the prompt. Then
     the assistant needs no PDF, and whoever gets the prompt gets that text. A line above the
     prompt says how much.
2. **Copy prompt**, give it to the assistant (with the PDF, if you chose so).
3. Paste its answer into **Paste the answer** and press **Show sections**.

The grid now has headings, the contents and folding work. The PDF is not changed, and sectile
keeps nothing: **Save as file** gives you `<name>.sections.txt` to add next time, and **Remove**
brings the PDF back as it is.

Where a PDF's own bookmarks look wrong (one chapter holding nearly everything, a chapter for
every slide), "About this PDF" says "Sections look odd", and the same way replaces them.

## The sections file

A text, one line per heading or slide:

```text
sectile: 1
title: Offshore Sailings in Practice

file: os-1-networks.pdf
pages: 36
title: Networks
1 Offshore Sailings in Practice
2 Agenda
3 Networks
  4 Layers
    4 The layer model
    5 Frames and packets
    6
  7 Rigging
    7 Static routes
35 Questions
```

- `sectile: 1` is the version and comes first. `file:` begins the block of one PDF, `pages:` is
  its page count when the sections were made. `title:` names the whole, or the PDF within it.
  One file may hold a block for each of several PDFs. Key lines it does not know are skipped.
- An entry is the page number, then a space and the title, indented by two spaces for every
  level below the first. An entry with entries below it is a heading, one with nothing below it a
  slide. A page number alone is a slide without a title; a heading always has one.
- A page number is the position of the page in the PDF, counted from 1, not the number printed
  on the slide. For a slide of several pages it is the first.
- Text around a code block is ignored, so an assistant's whole answer can be pasted.

The file is called `<PDF name without .pdf>.sections.txt`, or `sections.txt` for a folder.

## Where the file is read

- **Web page:** pick or drop it together with the PDFs, or later. "Prompt for sections" in the
  list of PDFs copies one prompt for all of them, with their names and page counts only.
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
- It cannot see a slide moved between neighbours with the same title, a made-up title on a
  slide without a heading, or anything in a PDF without text. Look over what you got.

## Switch it off

`missing-features="hide"` on the element draws no dimmed buttons and no line about what is
missing. `outline` still works.

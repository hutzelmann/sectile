# A lecture in several PDFs

A lecture often comes as one PDF per chapter. sectile shows them together as one overview: each
PDF is a chapter with its own colour, its sections stand below it, and one search, one table of
contents and one map cover the whole lecture.

## On the web page

Add the PDFs, together with whatever else lies in the folder.

- **What is proposed as a lecture.** PDFs with landscape pages whose names differ in a running
  number: `networks-1-basics.pdf`, `networks-2-rigging.pdf`, or `01 Basics.pdf`,
  `02 Rigging.pdf`. They stand in one block at the top of the list, in the order of the numbers.
  Exams, sheets and other portrait documents stay on their own shelves below. Adding opens
  nothing by itself: the list says when all PDFs are read, and **Open as one overview** has the
  focus then, so Enter opens the lecture.
- **Separate** takes a lecture apart, **Combine** puts it together again. A shelf of landscape
  PDFs that was not proposed has the button too. Two yearly reports may be proposed by mistake;
  one press corrects it.
- A card of the block opens that PDF alone. The list in the viewer's toolbar switches between
  the whole lecture and its PDFs.
- The page keeps nothing: after a reload you add the files again, and sectile proposes anew.
- The tab of the browser is called by what is open: the group of the list or how many PDFs it
  holds, an overview with its size ("Networks - 16 pages - sectile"), a page shown enlarged with
  its number and title ("12 The layer model - Networks - sectile"). The address and what the
  page puts into the history name no PDF. The browser itself keeps the title in its history:
  one entry for the page, with the title it had last. Measured in Chromium and Firefox, that is
  "sectile" after a reload, and the name of the PDF or of the page shown where the tab was
  closed while it was open. Paging through enlarged pages adds no entries.

### What a group is called

A group takes its name from what there is, in this order: what you typed with **Rename**; the
`title:` line of a sections file; a title its PDFs share on their first pages (also a name in
quotation marks after a word such as "Lecture", or the title of an opening PDF numbered 0);
a title in their metadata, unless a program wrote it; what their file names have in common.
Where nothing says a title, the group is called by its count, such as "7 PDFs". A person, an
institution or a date is not taken for a title.

### Arranging by hand

What the page proposes can be corrected in the list before anything is opened. Every card has
**Move**: earlier or later within its group, into another group, out of its group, or the
beginning of a new group. Dragging a card does the same. **Rename** beside the name of a group
changes what it is called. The order of the cards is the order of the chapters in the overview.
The page keeps this until it is loaded anew.

## In the overview

- Fold everything and one row per PDF is left.
- The large view and the presentation go on from the last slide of one PDF to the first of the
  next.
- A card shows the number printed on its slide; the heading above says which PDF it is in.
- Comparing with an earlier version is for a single PDF and is not offered.

## Order, titles and sections from a file

A [sections file](sections.md#the-sections-file) with a block for each of two or more PDFs makes
them a lecture, whatever their names are. The blocks give the order, `title:` names the lecture
and each PDF, and the entries are the sections of each.

```
sectile: 1
title: Bread at Home

file: ingredients.pdf
title: Ingredients
1 Ingredients
3 Flour
  4 Types of flour

file: dough.pdf
title: Dough
1 Making the dough
```

Add it with the PDFs or afterwards. **Get sections with an AI assistant** below the list asks
an assistant for such a file for all PDFs at once, in [three steps](sections.md); an open
lecture without sections has the button **Add sections** for the same.

## In your own page

Set the property `sources`; `deck-title` names the whole. A slide is then called after its PDF
and its label, so `#p=2/7` is slide 7 of the PDF with the key `2`. Give the running number of
the chapter as its key: the address stays right when a chapter is added at the end.

```js
viewer.deckTitle = 'Bread at Home';
viewer.sources = [
  { url: 'bread-1-ingredients.pdf', key: '1', title: 'Ingredients' },
  { url: 'bread-2-dough.pdf', key: '2', title: 'Dough' },
];
```

Each entry may also have `name` (the file name, for the download list), `cacheKey` and
`outline`, as the element has them for one PDF. A PDF that cannot be opened is left out and
named in a note. Extensions address slides by the same names, so marks for one chapter need the
PDF's key before the label.

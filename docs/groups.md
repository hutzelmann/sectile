# Several PDFs as one overview

PDFs that belong together, such as one PDF per chapter of a course, can open as one overview. Each
PDF is a chapter with its own colour, and one search, one table of contents and one map cover
them all.

## On the web page

Add the PDFs. They are listed as cards with their first page, one beside the other. Adding
opens nothing and groups nothing by itself: a PDF is in a group or it is not, and a group is
made by you, by an assistant's answer, or by a list you saved or kept.

- **Group these … PDFs** stands at PDFs that look like the chapters of one thing: PDFs with
  landscape pages whose names differ in a running number, such as `bread-1-ingredients.pdf` and
  `bread-2-dough.pdf`, in the order of the numbers; and landscape PDFs that share the beginning
  of their names. One press makes them a group. Until then they are no group. PDFs whose names
  share nothing get no such button.
- **Open as one overview** opens the group; a card opens that PDF alone.
- **Ungroup** dissolves a group: its PDFs stand among the others again. **Undo** in the note
  brings the group back as it was.
- **New group**, after the last group, makes an empty group and lets you type its name. Its
  field says **Drag PDFs here**; **Pick from the list** shows the PDFs with a checkbox each,
  for a keyboard, a screen reader or a touch screen. A group that holds no PDF, also one you
  just emptied, stays in the list until you remove it or leave the page; it is not saved.
- The "…" menu of a card moves it within its group, into another group, out of its group, or to
  the start of a new one. Dragging does the same, and a note offers **Undo**. A card has a grip
  at the end of its lowest line, where a mouse can reach it. While you drag, every place the card can go has a
  dashed line, and the place under the pointer is marked: a bar shows where in a group it will
  stand. The order of the cards is the order of the chapters.
- PDFs you add later go into the list, not into a group. Where their number continues a group,
  **Add to “…”** stands at them. Files dragged from your desktop onto a group go into that
  group; dropped anywhere else they go into the list, and a line of words says which it will be.
- **Add groups with AI** stands above the PDFs where each has its table of contents and none
  is in a group. It gives you a prompt for an AI assistant of your choice that holds the file
  names, the page counts and the first words of each PDF; you attach no PDF. Paste the answer,
  and the PDFs that belong together are groups. Where PDFs also lack sections, the one button
  **Add groups and sections with AI** [asks for both](sections.md).
- **Remove**, the last entry of that menu, and **Remove all** act at once. **Undo** takes
  removals back one after the other, the last first, also after you added PDFs; the note says
  how many are left and stays until you close it. Its cross only hides it: `Ctrl+Z` (on a Mac
  `Cmd+Z`) still takes the last removal back, and the next removal offers all of them again.
- **Rename** changes what a group is called.
- **Save**, beside **Add PDFs** at the top of the list, writes names, groups, order and sections
  as one [sections file](sections.md#the-sections-file). The page keeps nothing by itself:
  after a reload, add that file together with the PDFs. A dot on **Save** says that something is not saved yet,
  and the browser then asks before you leave or reload the page. While a PDF is shown, **All
  PDFs** in the toolbar carries the same dot.
- **Keep on this device** keeps the list in this browser until your next visit: see
  [Keep on this device](keep.md). It is off unless you switch it on.

In the viewer, the button at the start of the toolbar switches between the group and its PDFs,
and **All PDFs** leads back to the list, where the PDFs are arranged and saved. **Edit**, beside the
table of contents, changes the sections and tags of what is shown.

### What a group is called

By the first of these that exists:

1. what you typed with **Rename**;
2. the `title:` line of a sections file;
3. a title its PDFs share on their first pages;
4. a title in their metadata, unless a program wrote it;
5. what their file names have in common;
6. their count, such as "7 PDFs"; a group of one PDF is called as that PDF.

### What the tab is called

The browser tab names what is open: the group, an overview with its size, or an enlarged page
with its number and title. The address names no PDF. The browser's history keeps the title the
tab had last.

## Order, titles and sections from a file

A [sections file](sections.md#the-sections-file) with a block for each of two or more PDFs makes
them a group, whatever their names are. The blocks give the order, `title:` names the group and
each PDF, and the entries are the sections of each.

```text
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

## In your own page

Set the property `sources`; `deck-title` names the whole.

```js
viewer.deckTitle = 'Bread at Home';
viewer.sources = [
  { url: 'bread-1-ingredients.pdf', key: '1', title: 'Ingredients' },
  { url: 'bread-2-dough.pdf', key: '2', title: 'Dough' },
];
```

- A page is addressed by the key of its PDF and its label: `#p=2/7` is page 7 of the PDF with
  the key `2`. Marks and other extensions use the same names.
- Give the running number of the chapter as its key, so that addresses stay right when a chapter
  is added at the end. Default: the file name without `.pdf`.
- An entry may also have `name` (the file name), `cacheKey` and `outline`, as the element has
  them for one PDF.
- A PDF that cannot be opened is left out and named in a note.
- Another `deck-title`, or `sources` with the same addresses and keys but other titles or
  outlines, is shown in place: no PDF is loaded and no preview is made again. Other addresses,
  keys or another order load anew.

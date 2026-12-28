# Changelog

## Unreleased

- A click or tap beside an open menu or panel closes it and does nothing else: it no longer
  selects or enlarges the page under it, and beside the "…" menu of a card it no longer presses
  what lies there. A second press on "…" closes its menu.
- Removing follows one rule: what can be taken back is done at once and offers "Undo", what
  cannot asks first. In the list the note with "Undo" stays until the next change and can be
  closed, and Ctrl+Z (Cmd+Z) presses it. Every button that removes has one look, red words; the
  card of a single PDF has the same "…" menu as the others.
- The selection panel says "Copy" and "Clear". Escape closes an open menu first, then an open
  panel, and clears the selection only with none open.
- A panel opened from the toolbar takes the focus, and Escape gives it back to its button. A
  panel taller than the window scrolls.
- The keys are listed in "About this PDF" under "Keys", and `?` opens it; on touch the part
  lists what a finger can do. An extension adds its rows (`keys`). The search options no longer
  repeat "Greyed" or hold the keys.
- A mouse is told once that a double click enlarges a page. The selection button no longer
  moves the toolbar when a selection begins. After a PDF is opened by keyboard, the page the
  keys start at shows its ring, and Enter enlarges it.
- While presenting, a tap with a finger steps forward as a click does. A finger that rests for
  half a second shows the button that leaves, and steps nothing.
- A heading renamed, moved or started by hand keeps what it is: a name with or without a number
  no longer turns a chapter into a part or a part into a chapter. The sections file says it in
  a line `parts:`, written only where the names would be read otherwise. In an overview of
  several PDFs, a PDF named by its one chapter keeps that name when a second chapter is added
  by hand.
- While editing, sections that an assistant's answer adds, replaces or removes are one step of the
  same "Undo", and the line says what happened (`answered` for extensions). The note that
  titles are not on their pages goes with its sections. The answer pasted for tags stays when
  the dialog closes, until its tags are added.
- "Undo" in the list undoes removals one after the other, the last first, also after PDFs were
  added; "Remove all" is one step, and the note says how many can be undone. With "Keep on this
  device" on, a PDF brought back is kept again.
- One note: the same dark strip in the list and in the viewer, in both themes, and never two at
  once. A note that offers "Undo" stays until the next one and has a cross; any other goes
  after a few seconds. PDFs added while an overview is open are "added to the list: All PDFs".
  The hint for tapping is not shown while editing.
- The viewer on the page has the page's blue. Sizes, corners, type and weight of the viewer
  come from a few tokens (`--sectile-note`, `--sectile-note-fg` are new for a host), the dialog
  has one title size and one cross, and on a phone nothing to hit in the viewer is under 40 px.
- The fold, map, steps, tag and "About" buttons carry a word where the toolbar has room, in
  this order, while the section in view keeps 120 px; scrolling changes no word. The fold
  button says what the next press does ("Fold", "Collapse", "Expand").
- On a phone a panel that covers the pages closes when a tag or a heading is chosen and when
  another panel opens. The tag field of editing has no "Close" button; "Tag" and Escape close
  it. The editing line has "Done" before "Undo".
- The assistant has one name: "Add sections with an AI assistant" in the list, dialogs titled
  "Add sections with an assistant", "Change sections with an assistant" and "Add tags with an
  assistant", and "Ask for sections" or "Ask for tags" in the editing line. An answer is taken
  with "Use these sections", "Use these titles" or "Use these tags", and both dialogs show the
  result alike. The step that attaches PDFs says that those with sections are attached too.
- Words: a search that finds nothing says so once, with "page" or "slide" as the PDF has;
  "Undo" gives "Undone" everywhere; a PDF given twice is "already in the list"; clearer
  sentences on the start page, in "About this PDF" and where a new answer replaces changes
  made by hand.
- A group keeps its name while one PDF is left in it, and a group of one is named after its
  PDF.
- A double click is no longer told that a double click enlarges, and that line goes when a
  page is enlarged.
- Fixed: when editing ends, the focus goes to "Edit" at once; a key pressed right after Escape
  or "Done", such as Ctrl+Z, is no longer lost.
- The focus is never lost when what had it vanishes: it goes to the page the keys stand on. A
  panel gives the focus back to where it was before it opened.
- "By touch" says what a tap, a swipe and a resting finger do in a presentation and beside the
  enlarged page. The table of keys names Tab to "+ Section" and the Escape that ends editing;
  the "Undo" of the list names Ctrl+Z.
- Fixed: closing an enlarged page that a link led to no longer empties the search.
- An answer that replaces sections says "replaced"; the note after a removal calls the PDF
  what its card calls it.
- A button of a bar always acts at once beside an open panel or menu, in the viewer and in the
  list; in a narrow viewer the open panel closes with that press. Only a press into the pages,
  on a card or into empty room is spent on closing.
- The cross on the note after a removal, and Escape, only hide it: Ctrl+Z still undoes the
  removal, and the next removal offers all of them again.
- Fixed: a PDF that "Undo" brings back into a kept list is kept whole again; it could come back
  after a reload with the bytes of another PDF.
- "Combine N PDFs into one overview" combines every PDF it stands above and says their number;
  a group is no longer called "Other PDFs", nor like the group above it.
- The assistant's dialog says, before an answer is used, that it also changes the names of PDFs
  and makes a group; the note afterwards counts the groups made.
- The line at "Keep on this device" reads "Kept on this device: …" and says nothing of a file;
  the dot on "Save" says that.
- The section in view, in the toolbar: a path of headings that does not fit shows its last
  heading alone, ending in dots where that is too long; the whole path is in the tooltip.
- On touch the headings between the pages and the fold lines of the panels take a finger on
  40 px, and the chapter names in "About this PDF" are 40 px high.
- Who has enlarged a page, by a double click, Enter or a link, is not told later that a double
  click enlarges.
- Fixed: closing an enlarged page that was opened directly on a page the search hides keeps the
  search.
- **Keep on this device.** The list of the web page has a switch, off unless you switch it on.
  On, the page keeps your PDFs in this browser, with names, groups, order, sections, tags and
  the place where you were, and keeps what you change later by itself. At the next visit the
  start page offers them by name; "Open" shows them where you left off, "Remove" takes
  everything kept away. Switching off removes it at once. The line at the switch says how much
  is kept and that anyone who uses this browser can open them: not for a shared computer.
  Nothing is uploaded. It is no "Save" and no backup: the browser may remove it, and the dot on
  "Save" stays while your work is in no file. Without the switch nothing changes: a reload
  starts empty, and nothing of a PDF stays in the browser. See [Keep on this
  device](docs/keep.md).
- "Show separately" is kept by "Save": the sections file has a line `shown: separately` for a
  group whose PDFs open each alone, and brings it back. Releases before this one skip the line.
  Separating or combining a group now counts as work not saved.
- Back in an overview whose PDFs you put into another order, the page opens at the same page of
  the same PDF as before. Before, it opened at the page that had its old number.
- A viewer given a place (`place`) stands exactly there. Before, in a window narrower than
  about 1280 px, an overview stood a line of the toolbar too far, each time it was made anew.
- A search can keep the pages it does not find: under a search, a line below the toolbar asks
  about the **other pages**, **Hidden** (as before) or **Greyed**. Greyed, they stay in the
  overview where they are and can be selected, tagged, enlarged and presented like any page; the
  enlarged page and the presentation still go through the pages found only. After a greyed
  page shown in between, a talk goes on where it left off: with the page found after the one
  presented last, and a step back leads to that one. Without a presentation before, a greyed
  page leads on to the next page found after it. The enlarged page says "not among the 7
  found". The choice holds until the page is reloaded; a host page sets it with the attribute
  `unmatched="grey"`, and the `filter` event says it as `unmatched`.
- **Present these 7** in that line, or `F` in the overview, presents the pages found. The button
  begins at the first of them, wherever the view stands; where a talk stopped before its end, it
  goes on there, and one page found that is selected is where it begins. `F` begins at the page chosen, else at the first one
  found in view. `Esc` then leads back to the overview, so that another page is three steps
  away: `Esc`, click it, `F`.
- In a large overview of several PDFs: the switch between **Hidden** and **Greyed** keeps the
  first page found that is in view where it stood (before, the view could end at the head of a
  PDF with no page found in sight); a query typed among greyed pages goes to the next page
  found when none is in view; and the buttons of the enlarged page name the PDF they lead into
  when it is another one ("Next: Storage, page 18").
- Under a search, headings say how many of their pages were found ("2 of 13"), and `Enter` in
  the search box goes to the next page found among the greyed ones. `Ctrl+A` selects the pages
  found.
- In an overview of several PDFs without sections, **+ Section** starts the first section below
  its PDF, which keeps its name, and the name of the section can be typed at once. Before, the
  section became the name of the PDF and no field came.
- The arrow keys go from page to page in the grid, across headings, folded sections and PDFs,
  whether or not pages are selected, and `Tab` treats the pages as one stop: it comes in at the
  page visited last, goes through what that page offers and leaves. `Shift+Tab` on a page goes
  to its heading, where `↑` `↓` go from heading to heading; `↓` in the search box goes to the
  pages, and so does an arrow right after a PDF was opened. The page the keys stand on has a ring of its own. **Changed:** the arrows now move the
  focus and leave the selection (before, with a page selected, they selected the next page
  alone); `Space` selects, `Shift` with a key extends. `Home` and `End` keep to the row;
  `Ctrl+Home` and `Ctrl+End` go to the first and last page. For a page that embeds the viewer:
  the viewer takes these keys only while the focus is on a page or a heading of its grid, an
  extension is still asked first, and keys with Alt or Meta are left alone; buttons an
  extension draws on a page or heading become stops of that page or heading. For assistive
  technology the pages are a grid of rows and cells; headings stay headings.
- On a touch screen a finger held on a page selects it, without editing: its number can be
  copied with **Copy**, and **Clear** ends it: both stand in a strip below the pages on a phone
  (in any viewer narrower than 640 px, where the toolbar no longer gets a button for the
  selection and no page moves when pages are selected), else in the selection panel. While pages are
  selected a tap adds a page or takes it out; with nothing selected it enlarges, as before. A
  scroll or a pinch selects nothing. The viewer says so once in its note where a finger
  points. For a page that embeds the viewer: `selectionchange` now also comes from touch
  devices, and the note shows once per browser; nothing needs to be set.
- `sectile watch` says on the terminal when it cannot copy a PDF, for example on a full disk:
  the PDF's name and the system's reason, once for each cause. Before, the PDF was left out
  without a word.
- One **Edit** at the end of the toolbar begins editing of sections and tags alike, is drawn as
  pressed while you edit, and ends editing when pressed again; it takes the place of "Edit" at
  the foot of the table of contents, and opens the contents where there is room. The line under
  the toolbar reads "Editing", what was done, then **Tag**, **Ask an assistant**, **Undo** and
  **Done**. "Ask an assistant" opens the dialog for sections, or the one for tags while the tag
  field is open. Below the table of contents only "Remove sections" is left, which reads
  "Restore the PDF’s own sections" after a PDF's own were changed and, for several PDFs, opens
  the dialog.
- A PDF without sections can be edited: "+ Section" on a page starts its first section by hand.
- Asked to change sections that are shown, the dialog begins with the steps, under one line:
  "A new answer replaces the sections shown", and where you can edit them, "what you changed in
  them by hand goes with them". The result no longer stands before them. "Change sections" in
  the dialog is a button "Ask for other sections" under the result. "Remove sections" stands in
  the dialog only where no editing offers it below the table of contents, and for several PDFs
  "Remove the added sections" stands quietly at its end and says of how many PDFs. Asked again
  after an answer was added, the steps begin anew, with nothing copied and nothing pasted; an
  answer taken back stays in the box.
- An answer that names a PDF that was not asked about says so, for sections and for tags (for
  tags it gave no reply at all). Entries for a PDF that has sections of its own are said to be
  left out. Sections that waited for a PDF say that they went in when it is added.
- On the web page, sections from an assistant added in an open PDF show the dot of work not
  saved at once. The menu of a card says "Change or remove sections". The mark "Sections added"
  on a card takes a line of its own on a phone and is not cut.
- For a wrong answer, "Copy for the assistant" comes first, and the sentence it copies is cut
  after two lines.
- "…" beside a tag you added is a menu: the focus goes to its first entry, the arrows, Home and
  End move in it, and Esc closes it with the focus back on "…".
- The panel of the search options lists the keys used most, under "Keys".
- On a touch screen the tools of the toolbar and the search box are 40 px high, "+ Section" and
  the pencil at a heading are larger, and no tooltip names a double-click or F2.
- On the web page, "All PDFs" in the toolbar carries a dot while work is not saved, as "Save"
  does, and says so in its name. "Save" with nothing to save is a quiet button, no longer faded.
  The note at the lower edge has colours of its own, also in dark mode; it no longer repeats
  that a file cannot be opened, and one about sections whose PDFs are not here yet stays until
  you close it. A note about a moved PDF calls it as its card does. An answer pasted in an open
  overview that names its PDFs or the whole otherwise shows there at once.
- The two dialogs that ask an assistant, for sections and for tags, have one frame and a switch
  "Sections | Tags" between them, and say less: "An AI assistant writes them. The PDF is not
  changed." Both are titled "Ask an assistant"; the dialog for tags holds what you want in its
  first step.
  The words about what the prompt carries show only where it carries titles or text.
- An answer written for another PDF, for sections or for tags, is taken where it fits and now
  gives a warning that names both PDFs.
- On the web page the dialog for sections has no "Save as file" any more: it says that "Save" in
  the list keeps them. For pages that embed the element this is the attribute `host-saves`
  ([embedding](docs/embedding.md#attributes)).
- The list of the web page: the start page says that a file you saved goes in together with its
  PDFs. Where some PDFs lack sections and others had theirs added, "Change sections" stays
  beside the offer, both buttons say which PDFs they are for ("Get sections for the 2 PDFs
  without them", "Change sections of “Tides”"), the offer's dialog names its PDFs, and what an
  answer says of a PDF that was not asked about is not taken. A card says "Sections changed"
  where the PDF has sections of its own, else "Sections added". A group that is called by its
  count does not repeat it, and one PDF is "1 PDF". "Show separately" says what it did. The
  note with "Undo" ends with the first change by hand, which it would have taken away too. The
  focus stays on what opens the PDFs when a sections file comes with them.
- On the web page, the menu of a card and a name being typed stay when the list is drawn anew
  by itself, as when the last first page is read and PDFs turn out to be one group: the list
  follows once the menu or the field is closed. Before, both vanished under the visitor's hand.
- In the toolbar, "Contents" and, on the web page, "All PDFs" carry their words where there is
  room, and the tag button is named "Tags". The list behind the name of what is open ends in
  one entry, "All PDFs: arrange and save". In a narrow viewer the name of the section in view
  follows the tools in the room they leave and gives way where there is none; "Edit" never
  stands on a row alone. On a phone the name of what is open stands between "All PDFs" and
  "Add PDFs": the toolbar has three rows with several PDFs and two with one, and is lower than
  it was although its buttons are larger for a finger.
- Sections you folded stay folded when headings are built anew in place: after a change by
  hand, and when a kept overview shows what was changed elsewhere. Before, everything opened.
- Under a search or a filter the enlarged page says which of the pages shown it is, "2 of the 3
  shown" or "the only one shown". Emptying the search keeps what was found in view. Panels
  opened from the toolbar come before the grid in the Tab order. The note after copying a
  selection says "Copied the page numbers: …".
- Tags: a search for a tag follows its new name and ends with the tag, so that the grid is not
  left empty. Pages selected while the tag field was used are selected no longer after "Done".
  The field names Space beside Ctrl+click, and in a narrow window it is part of the line of
  editing, above the pages.
- Tags of your own, on the web page: **Edit**, or **Add tags** behind the tag button, begins
  editing; select pages, then **Tag** in the line under the toolbar (or `T`) puts a tag on them. Tags in use
  come first in its list and Enter takes the first, so "ex" never stands beside "Example". A tag
  is renamed or removed from all pages there, tags the PDF brings are held, and the one "Undo"
  takes every step back. "Save" keeps them in the sections file as lines `tag example: 4, 9-11`.
  **Ask an assistant** gives a prompt for tags you name, or for a few the assistant proposes;
  its answer only adds tags and may miss pages ([tags](docs/tags.md#add-your-own-tags)).
- For pages that embed the element: the property `pageTags` (and `pageTags` of an entry of
  `sources`) gives a PDF tags from outside, without any extension. With `editing()` installed
  the tag button stands in every PDF, `sectionsedit` tells `tags` and `change: 'tags'`, and a
  tap selects while the reader edits. The extension contract grew by `tags`, `tapSelects()`,
  `tags` in `viewer.restructure()`, and `tool` (the type `ToolPart`): a button with words at the
  end of the toolbar, with the test id `<id>-tool`
  ([extensions](docs/extensions.md#the-contract)). A sections file beside a PDF of a packed or static page
  tags its pages too.
- Sections are corrected where you see them, on the web page: **Edit** at the end of the
  toolbar, for one PDF and for several shown as one. While editing, every heading has a "…"
  menu (rename, one level up, one level down, remove), a double click or F2 renames in place,
  and a page has "+ Section" beside its title. A line under the toolbar says "Editing" and what
  was done, with the one "Undo" (also Ctrl+Z) and "Done". The PDF is never changed; the changes
  are saved with "Save" like an answer's sections. "Rename" in the "…" menu of a PDF in the
  list says what it is called. "Change sections" at the foot of the table of contents moved
  into editing, as "Ask an assistant".
- For pages that embed the element, editing is an extension that is off unless installed:
  `editing()` from `edit.js` (`sectile/edit`), with the event `sectionsedit`
  ([embedding](docs/embedding.md#let-readers-correct-the-sections)). The extension contract grew
  by `contents`, `bar.always`, `viewer.contents()`, `viewer.restructure()` and more about each
  PDF in `deck.sources`; `openSections(true)` opens the dialog at the steps for a new answer.
- The footer of the web page says where the name comes from and links to the code, to a new
  problem report that names the build, and to what is new; the commit is in the tooltip.
- The dialog for sections from an AI assistant says plainly that the PDFs, or the text in the
  prompt, are sent to the assistant and may leave your device.
- On the web page, what was open is shown again at once. Going from a PDF or an overview to the
  list, or to another PDF, no longer takes its viewer away: it is kept, hidden and at rest, and
  opening it again shows it as it was left, with the same place, zoom, search and selection. No
  page is drawn or read a second time; an overview of 360 pages took half a second to show its
  previews again and then drew all 360 anew, now it is there in the next frame. What changed in
  the list meanwhile shows: sections, the name of a group and the names of its PDFs in place; an
  overview of another order or of other PDFs is read anew. Kept in memory only, never in the
  browser's storage, so a reload starts empty; at most 512 MB, 128 MB on a phone, the one used
  longest ago goes first, and a PDF that is removed is freed.
- The element has a property `paused` for a page that hides it for a while: at rest it draws
  and reads nothing and keeps its layout, also under `display: none`
  ([embedding](docs/embedding.md#properties)). Another `deck-title`, or `sources` with the same
  addresses and keys but other titles or outlines, is shown in place: nothing is loaded and no
  preview is made again. Before, another `deck-title` loaded everything anew, and other titles
  of the same list did not show.
- A press in the toolbar's list of PDFs is no longer lost. The list was drawn anew when the
  first page of another PDF was read or a PDF was added, also while it was open: between a press
  and its release the button was then another one, and nothing opened. Now an open list stays as
  it is.
- The prompt for several PDFs asks for a title that tells each PDF from the others: where the
  first page of a PDF is the title page of the whole course, its title is the name of its own
  part from the next page. Before, such a PDF could get the course's title and stand above its
  own chapter. An answer that still does so is pointed out in the dialog.
- The list of the web page is calmer. One bar on the line of "Your PDFs" holds "Remove all",
  "Add PDFs" and one "Save"; nothing stands below the PDFs any more. "Save" shows with a dot that
  names, groups, order or added sections are not saved, and the browser asks before the page is
  left or reloaded with them; never for PDFs that were only added, never after saving. What an
  assistant's answer brought is one line at the lower edge with "Undo", then "Redo", and a cross;
  it stays until it is closed. A card has one line of facts, the size of the file is in its
  tooltip, and a PDF of a group has no number before a title that tells it apart.
- Sections that were added can be changed or removed wherever they show: "Change sections" at
  the foot of the table of contents, for one PDF and for several shown as one, and on the web
  page above the list and in the "…" menu of a PDF. A new answer replaces the sections of the
  PDFs it names and leaves the others. The event `sectionsanswer` says with `removed` that
  sections were removed.
- The prompt for an assistant keeps the numbers a PDF prints: a chapter whose divider reads
  "Chapter 3.1 Knots" is called so in the answer, also where the sections below have no number.
  Before, the numbers were dropped unless every level had them. Nothing is numbered that the PDF
  does not number.
- A file name finds its sections however its letters are spelled: macOS writes "ü" as u and a
  combining mark, most texts as one character.
- The element tells which page is shown enlarged or presented: the event `pagechange` and the
  property `current` ([embedding](docs/embedding.md#the-page-shown)).

## 0.2.0

The first public version.

**See every page of a PDF at once**

- A PDF as a zoomable grid of page previews, with its bookmarks as headings. Each chapter has its
  own colour in the grid, the table of contents and a map at the right edge. A slide built up
  over several pages is one card.
- Several PDFs, such as one per chapter, as one overview.
- Folding of pages into piles, then of sections and chapters.
- Search in titles and text, tolerant of typos, with `OR`, `-word` and `"phrases"`.
- An enlarged page and a full-screen presentation with the keys you know.
- Selection of pages, copied as a page range; links to single pages; the links between pages
  made visible.
- A PDF without sections can get them: a prompt for an AI assistant, and a sections file that
  takes its answer. sectile contacts no service itself. Pages without bookmarks are named by the
  title read from the page.
- Chinese, Japanese and Korean text in fonts that are not embedded is shown and found: PDF.js's
  character maps are shipped and read only for a PDF that needs them.
- The licences of sectile and of everything shipped with it are in one file, `LICENSES.txt`,
  beside the viewer's files: on the web page, in a packed zip, in the folder `sectile embed`
  writes, and in `dist/standalone/` of the npm package.

**Ways to use it**

- A web page that lists your PDFs and groups those that belong together. The files are not
  uploaded.
- A zip for a Moodle course (`sectile pack`).
- A folder with the viewer for your own web site (`sectile embed`).
- `sectile watch`, which follows your builds and flags the pages a build changed.
- The element `<sectile-viewer>` for your own pages, with marks on pages and an interface for
  extensions. `sectile/core` and `sectile/reader` give the model of a PDF without the viewer.
- Experimental, may change in a later version: the interface for comparing two versions of a PDF
  in your own page (`sectile/watch`, `watch.js`).

Tested in Chromium and Firefox. Safari and real phones are not tested.

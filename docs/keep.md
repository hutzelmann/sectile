# Keep on this device

The web page forgets your PDFs with a reload. On a computer of your own you can let it keep
them: the list has a switch, **Keep on this device**. It is off unless you switch it on.

## What it does

- **On**, the page keeps in this browser: the PDFs, their names, groups and order, sections and
  tags you added, and the place where you were. What you
  change later is kept by itself. The foot of the page says how much is kept, such as
  "Kept on this device: 9 PDFs, 31 MB", and that anyone who uses this browser can open them.
  Whether names, groups or sections you gave are saved as a file is what the dot on **Save** says.
- **At your next visit** the start page offers them by name. **Open** shows the list as you left
  it, and the PDF or overview that was open, at its place. Nothing opens by itself.
- **Off** removes everything kept at once. The list stays on the page until you reload.
- **Remove** on the start page removes everything kept; it asks first, since it cannot be taken
  back. Your own files stay untouched: what is kept is a copy. In a kept list, removing a PDF
  or **Remove all** removes it from the device too, and each **Undo** keeps what it brings
  back again.
- The page keeps **one list**. PDFs you add on the start page without opening what is kept are
  a list of their own, which is not kept; switching on there asks before it replaces the other.
- **One tab** at a time: while the kept list is open in one tab, another tab says so and
  offers it once the first is closed.

Nothing is uploaded: what is kept stays in the storage of this browser.

The settings of the viewer and the zoom are no PDFs: the browser remembers them whether the
switch is on or off, and **Reset settings** in the viewer's settings forgets them.

## What it is not

- **Not for a shared computer.** Whoever opens the page in this browser is offered your PDFs.
- **Not "Save", and no backup.** **Save** writes names, groups, sections and tags as a
  [sections file](sections.md#the-sections-file) that you can carry, send and back up. The dot
  on **Save** stays while your work is in no file, kept or not. Only the browser's question on
  leaving goes while everything is kept.
- **Not for good.** The browser may remove what a page keeps:
  - when the device runs short of room;
  - Safari, after seven days of use in which you did not visit the page;
  - a private window, when it is closed;
  - when you clear the site's data, or the browser's.

  The page asks the browser to hold on to it; Firefox then asks you. It is kept either way.
- **Not the previews.** The pages are read and drawn again when a PDF is opened.

## What the page says of it

Off, the switch stands alone; pointing at it says what it does: "Offers these PDFs and your work
on them again next time, kept in this browser. Not for shared devices." The lines that begin
with "Kept on this device", "Keeping…" or "Anyone who" stand at the foot of the page, the others
at the switch.

| Line | Meaning |
|---|---|
| Kept so far: “Tides”, 4 PDFs. Not these PDFs. | Off. Another list is kept, not the one shown. |
| Keeping… | A change is being written. |
| Kept on this device: 4 PDFs, 31 MB. Anyone who uses this browser can open them. | Everything shown is kept, with the names, groups, sections and tags you gave. Whether these are in a file too is said by the dot on **Save**, not here. |
| Anyone who uses this browser can open what is kept on this device. | Beside one of the three warnings below: something is kept, but not your last changes. |
| Your last changes are not kept: no room in this browser. | The list as it was before is still kept. Make room, then **Try again**. |
| Your last changes are not kept: another tab keeps its PDFs here. | The list as it was before is still kept. Close the other tab, then **Try again**. |
| Your last changes are not kept: the browser refused. | The list as it was before is still kept. **Try again** writes it once more. |
| Not kept: no room in this browser for 31 MB. | Switching on failed. Nothing is kept. |
| Not kept: this browser does not allow it here. | The browser refuses its storage, as some do with strict settings. |
| Not kept: another tab keeps its PDFs on this device. | Close the other tab first. |

A change is written whole or not at all: after a crash in the middle of it, the list is there as
it was kept before.

A name, a group, sections, tags or the place you change are kept even if you close the tab in
that very moment. PDFs take longer: close the tab while the page still says "Keeping…" after
adding PDFs, and the next visit may find the list as it was before them.

## Where it is kept

In a database of the browser called `sectile-page:` and the folder of the page. A browser keeps
such data for the site, not for the folder: other pages of the same site could read it, their
room is counted together, and clearing the site's data removes it. On
`https://hutzelmann.github.io/sectile/` the other pages of the site are the same author's.

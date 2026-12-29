# Write an extension

An extension adds things to the viewer: words on cards, a colour on the map, a section of the
bar, a layer over the enlarged page. It is a plain object, needs no UI library and no build
step, and is installed with `use`. [Marks](marks.md) and the
[comparison of versions](watch.md#compare-with-an-earlier-version) are extensions and use
nothing that yours cannot.

```js
import './sectile/sectile.js'; // the folder that `sectile embed` writes

const odd = (frame) => frame.index % 2 === 1;
let context;

const demo = {
  id: 'demo',
  styles: '.demo-chip { color: var(--sectile-tone-error); }',
  setup(viewer) { context = viewer; },
  decorate(target) {
    if (target.kind !== 'slide' || !odd(target.frame)) return null;
    return { label: 'odd one', pieces: [{ at: 'caption', class: 'demo-chip', text: 'odd' }] };
  },
  mapColour: (target) => (target.kind === 'slide' && odd(target.frame) ? 'var(--sectile-tone-error)' : null),
  bar: {
    label: 'Demo',
    icon: 'flag',
    present: () => true,
    count: () => context.deck?.model.frames.filter(odd).length ?? null,
    render(host) {
      if (host.firstChild) return;
      const button = document.createElement('button');
      button.textContent = 'About';
      button.addEventListener('click', () => context.panel('about'));
      host.append(button);
    },
  },
  panels: { about: (host) => { host.textContent = 'Marks every second page.'; } },
  lightbox: {
    header: (host, at) => { host.textContent = `Demo: ${context.deck.model.frames[at.frame].name}`; },
  },
};

const viewer = document.querySelector('sectile-viewer');
viewer.use(demo);   // returns the object; viewer.unuse(demo) takes it away
```

## The contract

The types are exported by `sectile` (`Extension`, `ViewerContext` and the rest); they are in
`src/viewer/extension.ts`. Everything but `id` is optional.

What exists many times on screen (cards, piles, headings, boxes of the map) an extension
describes as data, and the viewer draws it. For what exists once (its section of the bar, its
panels, the parts of the enlarged page) it gets an empty element and fills it. Such a function
is called on every update while the place is shown, so it must be cheap when nothing changed.

Names in the contract keep the words of the code: a `frame` is a card (a page, with all the
steps it is built up in), a `deck` is what is open.

| Member | What it is for |
|---|---|
| `id` | Names the extension. Also names its slots in the bar (`<id>-start`, `<id>-actions`) and what it keeps in the browser. |
| `styles` | CSS for everything it draws, in the viewer and the enlarged page. |
| `setup(viewer)` | Called once, with what it may ask of the viewer. May return what undoes it. |
| `document(deck, was)` | The pages are known, the headings grew, the PDF was reloaded, or it went (`null`). |
| `filter()` | The pages it lets through, or `null` for all. The grid shows what search and every extension let through. |
| `decorate(target)` | What it draws on a card, or on a pile, a folder's tab, a subsection's name or a heading row: class names, `data-*` attributes, words for the accessible name, and pieces. A piece is a strip, something over the picture, in the caption or along the bottom (of a heading row: at its end, after the button that folds it); with `press` it is a button. |
| `mapColour(target)` | Its colour for a page or pile on the map, or `null`. |
| `bar` | Its section of the bar under the toolbar: a label and icon, whether it has something to show, a number and words for the bar's button, and `render`. With `always` it shows while it has something to show, whether or not the bar is open, and has no share in the bar's button. |
| `contents` | What it adds to the table of contents: `foot`, an element below the entries; `entries` with `replaces()`, to draw the entries itself for as long as that says so; `sections`, when it offers the way to change sections itself; `byHand()`, asked where the PDF shown has no sections: what begins making them by hand, or `null`. With it the dialog for sections first offers both ways, by hand and with an assistant, and calls it once the dialog has closed for the first. |
| `tags` | What it adds to the tags: `adds`, when it lets the reader make tags, so that the tag button stands also in a PDF without tags; `foot`, an element at the foot of the tag panel, which closes when something there is pressed; `all()`, to show the edge of every tag on the cards for as long as that says so; `ask()`, its own way to ask an assistant for tags, to which the dialog for sections then leads with a switch "Sections \| Tags". |
| `tool` | Its button in the toolbar (`ToolPart`), such as the way into a mode of its own: `label` (its accessible name, and its word where the reader switched words on), `icon` (the name of one of the viewer's icons, or SVG markup), `title` for a resting pointer (else the label), `pressed()`, when it is drawn as pressed (`aria-pressed`), and `press()`. With `place: 'contents'` it stands beside the table of contents, for what works on the headings; else after the viewer's tools for the view. It shows while a PDF is shown, and has the test id `<id>-tool`. |
| `tapSelects()` | For as long as it says `true`, a tap with a finger on a card selects it instead of enlarging the page. |
| `panels` | Panels by name, opened with `viewer.panel(name)`. |
| `lightbox` | For the enlarged page: beside the step count, in the header, a layer over the page, another page to show in its place, a class for the page, and when it closed. |
| `moved(by)` | The viewer went to a page, or the visitor turned the wheel or pointed into the map. |
| `answered(said, back)` | The dialog for sections added, replaced or removed sections: `said` says it, `back` takes it back. `true` when the extension says it and takes it back among its own steps; the viewer then shows no note with "Undo". |
| `key(event, where)` | A key was pressed in the grid or the enlarged page; `true` when handled. Asked before the viewer's own keys, which in the grid include the arrows, `Home`, `End`, the page keys and `Tab`. |
| `keys` | Its rows of the table of keys in "About this PDF": pairs of the keys and what they do; a word between backticks is drawn as a key. |
| `missing(deck)` | What of its features this PDF cannot give: `{ name, why, prompt? }`, listed under the extension's id in the panel that says what is missing; `prompt()` is offered to copy. |

`setup` receives the element; `deck` (the model, the texts and the titles read from the pages);
`current`, `shown`, `selection` and `top`; `select`, `reveal`, `open`, `lightbox`; `refresh`,
to call after the extension's data changed; `icon`, `panel`, `openPanel`, `say`; `contents`,
to ask whether the table of contents is open, or to open or close it; `restructure`, to give one
of the PDFs shown another outline, title or tags in place; `emit` for events on the element;
`openDeck` for another PDF; and `kept`, small values kept in the browser. `deck.sources` names
each PDF shown: its file name, its page count, whether its headings were given from outside,
the tags given for its pages from outside, and its model as when shown alone.

## Styling

Pieces are drawn inside cards, so an extension's CSS meets the viewer's class names. These are
stable: `.tile` (a card), `.stub`, `.small` and `.large` (by the room a card has), `.selected`,
`.caption`, and the tones `.tone-neutral`, `.tone-info`, `.tone-success`, `.tone-warning`,
`.tone-error`. In `styles` and `mapColour`, `var(--sectile-…)` of a colour is the colour in use:
the page's, else the default. Each card has `--_image-height`, the height of its picture.

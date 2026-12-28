/*
 * The table of keys in "About this PDF": what the keys, the mouse and a finger do. A word
 * between backticks is a key. docs/keys.md says the same at length.
 */
import { html, type TemplateResult } from 'lit';

type Row = readonly [keys: string, does: string];

const KEYS: readonly Row[] = [
  ['`/`', 'to the search; `↓` goes on to the pages, `Enter` to the next page found among greyed ones, `Esc` empties it'],
  ['`?`', 'opens this table'],
  ['`F`', 'presents, from the page chosen; `Esc` leads back'],
  ['`Enter`', 'enlarges what has the focus; the arrows go on, `Esc` closes'],
  ['`←` `→` `↑` `↓`', 'from page to page; `Tab` leaves the pages, `Shift` `Tab` goes to the heading'],
  ['`Home` `End`', 'the first and last page of the row; with `Ctrl` of all pages'],
  ['`Page Up` `Page Down`', 'a screenful of rows'],
  ['`Ctrl` `←` `→`', 'the first page of the section before and after; `Ctrl` `↑` `↓` of the chapter'],
  ['`Shift`', 'with a key that moves: selects everything from where you began'],
  ['`Space`', 'selects the page or takes it out, `Shift` `Space` extends; `Ctrl` `A` selects all, `Ctrl` `C` copies the numbers of the selection'],
  ['`↑` `↓` `Home` `End`', 'on a heading among the pages: to the heading before and after, the first and last; `Enter` folds it'],
  ['`+` `-`', 'zoom, as `Ctrl` with the wheel'],
  ['`Esc`', 'closes a menu, then a panel; with neither open it clears the selection'],
  ['Click', 'selects; with `Ctrl` it adds or takes out, with `Shift` it extends. A double click enlarges'],
  ['`→` `↓` `Space` `N`', 'on the enlarged page: one step forward; `←` `↑` `Backspace` `P` one back, with `Shift` a whole slide'],
  ['`Home` `End`', 'there: the first and last page; a number such as `2:14` and `Enter`: to that page'],
  ['`B` `W`', 'while presenting: a black or white screen; the next key brings the page back'],
];

/** What a finger can do; shown in the place of the keys where a finger points. */
const TOUCH: readonly Row[] = [
  ['Tap', 'enlarges a page; while pages are selected it adds a page or takes it out. Beside the enlarged page it closes it; in a presentation it goes on'],
  ['Press and hold', 'selects a page; in a presentation it shows the button that leaves'],
  ['Swipe', 'on the enlarged page and in a presentation: to the left goes on, to the right goes back'],
  ['Pinch', 'zooms'],
];

const keyed = (text: string) => text.split('`').map((part, i) => (i % 2 === 1 ? html`<kbd>${part}</kbd>` : part));
const rows = (list: readonly Row[]) => list.map(([keys, does]) => html`<tr><th>${keyed(keys)}</th><td>${keyed(does)}</td></tr>`);

/** The part "Keys" of "About this PDF", closed at first; `added` are the rows of extensions. */
export function keysHelp(added: readonly Row[]): TemplateResult {
  return html`
      <details class="info-keys" data-testid="keys-help">
        <summary><span class="by-keys">Keys</span><span class="by-touch">By touch</span></summary>
        <table class="syntax">
          <tbody class="by-keys">${rows([...KEYS, ...added])}</tbody>
          <tbody class="by-touch" data-testid="touch-help">${rows(TOUCH)}</tbody>
        </table>
      </details>`;
}

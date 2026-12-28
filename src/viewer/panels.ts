/*
 * What lies beside and over the grid: the table of contents, "About this PDF" with a table of
 * its parts, the options of the search and the short note at the bottom; which of them is open.
 */
import { html, nothing, type ReactiveController, type TemplateResult } from 'lit';
import { cardWord, type DocumentModel, type Heading } from '../core/model.js';
import type { Tag } from '../core/tags.js';
import { countName, deckStatistics, formatSize, outsideName, type StatisticsCounts } from '../core/statistics.js';
import { drawn, type ViewerParts } from './parts.js';
import { icons } from './icons.js';
import { keysHelp } from './keyshelp.js';
import { chapterStrong, readStoredFlag, storeFlag, titleOf } from './util.js';

interface InfoPanel {
  model: DocumentModel;
  name: string;
  /** Size of the PDF; null while unknown. */
  bytes: number | null;
  /** Share of the headings that are known. */
  structure: number;
  /** Titles read from the slides, by their index. */
  read: readonly (string | null)[];
  /** Scrolls to a heading named in the table. */
  go(heading: Heading): void;
  /** What else the PDF could carry. */
  others: TemplateResult | typeof nothing;
  /** The keys that extensions add to the table of keys. */
  keys: readonly (readonly [string, string])[];
}

function renderInfo({ model, name, bytes, structure, read, go, others, keys }: InfoPanel): TemplateResult {
  const named = model.frames.filter((frame) => titleOf(frame, read) !== frame.title).length;
  const stats = deckStatistics(model);
  const size = bytes === null ? '' : formatSize(bytes);
  const reading = structure < 1 ? `reading sections ${Math.round(structure * 100)}\u00a0%` : '';
  const { columns } = stats;
  const cell = (count: number) => (count === 0 ? html`<td><span class="none">–</span></td>` : html`<td>${count}</td>`);
  const cells = (row: StatisticsCounts) => html`
    ${columns.sections ? cell(row.sections) : nothing}
    ${columns.subsections ? cell(row.subsections) : nothing}
    ${cell(row.slides)}
    ${columns.pages ? cell(row.pages) : nothing}`;
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const word = columns.pages ? 'slide' : 'page';
  return html`
    <div class="popover info-panel" data-testid="info" role="group" aria-label="About this PDF" tabindex="-1">
      <div class="info-head">
        <span class="info-name" data-testid="info-name" title=${name}>${name}</span>
        <span class="info-size" data-testid="info-size">${[size, reading].filter(Boolean).join(' · ')}</span>
      </div>
      ${stats.rows.length === 0 ? html`
        <p class="info-line" data-testid="info-line">${plural(stats.total.slides, word)}${columns.pages
          ? ` · ${plural(stats.total.pages, 'page')}` : ''}</p>` : html`
        <table class="info-table" data-testid="info-table">
          <thead>
            <tr>
              <th scope="col">${stats.kind[0].toUpperCase()}${stats.kind.slice(1)}</th>
              ${columns.sections ? html`<th scope="col">Sections</th>` : nothing}
              ${columns.subsections ? html`<th scope="col" title="Subsections" aria-label="Subsections">Subsec.</th>` : nothing}
              <th scope="col">${columns.pages ? 'Slides' : 'Pages'}</th>
              ${columns.pages ? html`<th scope="col">Pages</th>` : nothing}
            </tr>
          </thead>
          <tbody>
            ${stats.rows.map((row) => {
              const heading = row.heading;
              if (!heading) {
                return html`<tr class="outside"><th scope="row">${outsideName(row.place!, stats.kind)}</th>${cells(row)}</tr>`;
              }
              return html`<tr class=${row.part ? 'part' : nothing}>
                <th scope="row" style="border-left-color:${chapterStrong(model, heading)}">
                  <button class="info-go" title="Go to ${heading.title}" @click=${() => go(heading)}>${heading.title}</button></th>${cells(row)}</tr>`;
            })}
          </tbody>
          <tfoot>
            <tr><th scope="row">${countName(stats.total.headings, stats.kind)}</th>${cells(stats.total)}</tr>
          </tfoot>
        </table>`}
      ${keysHelp(keys)}
      ${others}
      <!-- Known only once the text is read: it comes last, so that nothing above it moves under the pointer when it appears. -->
      ${named === 0 ? nothing : html`
        <p class="info-line" data-testid="info-read-titles">${named} of ${plural(model.frames.length, word)} ${named === 1 ? 'has' : 'have'} no title in the PDF: it is read from the ${word}.</p>`}
    </div>`;
}

/** The panel below the search box: what to do with empty sections, and the syntax. */
function renderOptions(tag: Tag | null, keepEmpty: boolean, onKeepEmpty: (keep: boolean) => void, lacking: boolean, grey: boolean): TemplateResult {
  return html`
    <div class="popover search-panel" data-testid="search-panel" role="group" aria-label="Search options" tabindex="-1">
      <label class="switch">
        <input type="checkbox" data-testid="keep-empty" .checked=${keepEmpty} ?disabled=${grey}
          @change=${(event: Event) => onKeepEmpty((event.target as HTMLInputElement).checked)} />
        <span>Keep sections without a match, with a placeholder${lacking ? ' (this PDF has no sections)' : grey ? ' (while the other pages are hidden)' : ''}</span>
      </label>
      <table class="syntax">
        <caption>How to search</caption>
        <tr><th><code>rye bread</code></th><td>both words, in any order; small typos are fine</td></tr>
        <tr><th><code>rye OR wheat</code></th><td>one of them; <code>|</code> works too</td></tr>
        <tr><th><code>-exam</code></th><td>leave out pages with this word</td></tr>
        <tr><th><code>"rye bread"</code></th><td>exactly these words, side by side</td></tr>
        <tr><th><code>rye OR wheat -"old version"</code></th><td>all of it together</td></tr>
        ${tag ? html`
          <tr data-testid="syntax-tag"><th><code>#${tag.key}</code></th><td>pages tagged “${tag.label}”; type <code>#</code> for the list of tags</td></tr>
          <tr data-testid="syntax-tag-out"><th><code>-#${tag.key}</code></th><td>leave out pages tagged “${tag.label}”</td></tr>
          <tr><th><code>"#include"</code></th><td>a word with <code>#</code> on the pages, in quotes</td></tr>` : nothing}
      </table>
    </div>`;
}

interface Contents {
  model: DocumentModel;
  /** The heading of what is at the top of the grid. */
  current: Heading | null;
  /** Headings in the grid under a search; null without one. */
  shown: ReadonlySet<number> | null;
  /** Slides in the grid under a search; null without one. */
  matches: ReadonlySet<number> | null;
  /** Number of slides under each heading. */
  counts: ReadonlyMap<number, number>;
  pages: boolean;
  go(heading: Heading): void;
  goPart(frame: number): void;
  /** What stands below the entries. */
  foot: TemplateResult | typeof nothing;
  /** The id of the extension that draws the entries itself; null where the viewer does. */
  by: string | null;
  /** The ids of the extensions that draw at the foot. */
  feet: readonly string[];
}

/** The foot of the table of contents: the viewer's own entry, and an element for each extension that draws there. */
function renderFoot(foot: Contents['foot'], feet: readonly string[]): TemplateResult | typeof nothing {
  if (feet.length === 0) return foot;
  return html`<div class="toc-feet">${foot}${feet.map((id) => html`<div class="toc-foot" data-contents-foot=${id}></div>`)}</div>`;
}

function renderToc({ model, current, shown, matches, counts, pages, go, goPart, foot, by, feet }: Contents): TemplateResult {
  // What the number beside a heading is: the tooltip, which is also the accessible description
  // beside the name. A count is of slides only where a slide is built up over several pages.
  const unit = cardWord(model);
  const said = (heading: Heading) => {
    if (pages) return `page ${model.frames[heading.frameIndex]?.label ?? ''}`.trim();
    const count = counts.get(heading.id) ?? 0;
    return `${count} ${count === 1 ? unit : `${unit}s`}`;
  };
  return html`
    <nav class="toc" aria-label="Table of contents" data-testid="toc">
      ${by === null ? nothing : html`<div class="toc-entries" data-contents=${by}></div>`}
      <ul ?hidden=${by !== null}>
        ${model.headings.map((heading) => html`
          <li>
            <button class="toc-entry rank-${Math.min(4, heading.rank)} ${shown && !shown.has(heading.id) ? 'dim' : ''}"
              style="padding-left:${12 + (Math.max(1, heading.rank) - 1) * 14}px;border-left-color:${chapterStrong(model, heading)}"
              aria-current=${heading === current ? 'location' : nothing}
              data-count=${pages ? nothing : counts.get(heading.id) ?? 0}
              data-page=${pages ? model.frames[heading.frameIndex]?.label ?? nothing : nothing}
              aria-label=${heading.title} title=${said(heading)}
              @click=${() => go(heading)}><span class="toc-title">${heading.title}</span></button>
          </li>
          ${model.leafBookmarks === 'part' ? heading.frames.flatMap((frame) => frame.parts.map((part) => html`
            <li>
              <button class="toc-entry part ${matches && !matches.has(frame.index) ? 'dim' : ''}" data-testid="toc-part"
                style="padding-left:${12 + Math.max(1, heading.rank) * 14}px;border-left-color:${chapterStrong(model, heading)}"
                title="${part} (page ${frame.label})"
                @click=${() => goPart(frame.index)}>
                <span class="part-title">${part}</span><span class="part-page">${frame.label}</span></button>
            </li>`)) : nothing}`)}
      </ul>
      ${renderFoot(foot, feet)}
    </nav>`;
}

export interface SearchState {
  total: number;
  /** Slides the search finds; null without one. */
  found: number | null;
  narrow: boolean;
  /** Share of the slide text that is read. */
  read: number;
  /** Previews carried over a rebuild that are not checked against the new version yet. */
  checking: number;
}

/** The words beside the search box. The count is that of the search, also while "related only" shows fewer slides. */
export function searchStatus({ total, found, narrow, read, checking }: SearchState): string {
  // Little room beside the typed words on a phone: the count only.
  if (narrow) return found !== null ? `${found}/${total}` : '';
  const parts: string[] = [];
  if (found !== null) parts.push(`${found} of ${total}`);
  if (read < 1) parts.push(`reading ${Math.round(read * 100)} %`);
  if (checking > 0) parts.push(`checking ${checking}`);
  return parts.join(' · ');
}

/** The panels that pop out of the toolbar: the test id of each panel and of its button. */
const POPPED = {
  options: ['search-panel', 'search-options'], tags: ['tag-panel', 'tags-toggle'], info: ['info', 'info-toggle'],
  downloads: ['downloads', 'download'], selection: ['selection', 'selection-toggle'],
} as const;
type Popped = keyof typeof POPPED;
/** The panels that lie over the pages in a narrow viewer; the selection has a strip of its own there. */
const COVERING = ['options', 'tags', 'info', 'downloads', 'contents'] as const;

/**
 * What opens a panel or a menu itself: a control that says so, and in the toolbar every one that is marked as
 * expanded or not. The page's `closesBeside` (web/dom.js) knows them by the same.
 */
const OPENS = '[aria-haspopup], .bar [aria-expanded]';

const SELECTION_STORAGE_KEY = 'sectile.selection';

export class Panels implements ReactiveController {
  readonly #parts: ViewerParts;
  /**
   * Which panels are open: the options and the syntax of the search, the tag chips, "About this PDF", the list of
   * the PDFs to download, the selection (closed until the reader opens it: a click on a page brings up its button
   * only) and the table of contents; and the short note at the bottom (empty for none), with what one press on it
   * does, such as taking back what it says.
   */
  readonly state: Record<Popped | 'contents', boolean> & { note: string; noteAction: { label: string; run(): void } | null };
  #noteTimer = 0;
  /** What stood open when the last press went into the grid, and whether that press closed one of the viewer's own. */
  #pressed: { open: Element[]; closed: boolean } | null = null;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, {
      options: false, tags: false, info: false, downloads: false, selection: readStoredFlag(SELECTION_STORAGE_KEY) ?? false,
      contents: false, note: '' as string, noteAction: null as { label: string; run(): void } | null,
    });
    parts.host.addController(this);
  }

  hostDisconnected(): void {
    clearTimeout(this.#noteTimer);
  }

  /**
   * A press beside what is open, into the grid or (`bar`) on the toolbar: what lies over the
   * grid goes, and the contents where they cover it. True when something of the viewer's went. Such a press does
   * nothing else: see `spent`. One rule for what was pressed: a control that itself opens a panel or a menu acts,
   * and where one is open at a time what was open closes; any other control only closes. Typing goes on beside a panel.
   */
  pressed(event: PointerEvent, bar = false): boolean {
    const { host, view, missing, extensions } = this.#parts;
    const target = event.target as Element;
    const opener = target.closest?.(OPENS) ?? null;
    this.#pressed = null;
    if (bar && this.#leaves(target, opener)) return false;
    // Before anything closes: a menu of an extension or of the page closes by itself, and is known by its button.
    const open = [host.renderRoot, host].flatMap((within) => [...within.querySelectorAll('[aria-expanded="true"]:not(.heading-button)')]);
    let closed = !opener && extensions.closePanel(false);
    closed = missing.close(false) || closed;
    for (const name of view.state.narrow ? COVERING : COVERING.slice(0, -1)) {
      closed ||= this.state[name];
      this.state[name] = false;
    }
    if (!opener) this.#pressed = { open, closed };
    return closed;
  }

  /** What a press on the toolbar leaves open: a field is typed in beside a panel, a button closes its own panel itself, and in a wide viewer the panels stand beside each other. */
  #leaves(target: Element, opener: Element | null): boolean {
    return target.matches('input') || (opener !== null && (!this.#parts.view.state.narrow || opener.getAttribute('aria-expanded') === 'true'));
  }

  /** A press on the toolbar; listens at the root of the viewer, before every control. The bars below it are where the work on a panel goes on: their controls act. */
  readonly beside = {
    capture: true,
    handleEvent: (event: PointerEvent): void => {
      // A press that ended in no click, as one that scrolled, spends no later one.
      this.#pressed = null;
      if (event.composedPath().some((node) => node instanceof Element && node.matches('.bar'))) this.pressed(event, true);
    },
  };

  /**
   * The one place for a press beside what is open, by mouse, finger and pen: the click of a press that closed a
   * panel or a menu goes no further, so that it selects and enlarges nothing and no button acts. Listens at the
   * root of the viewer, before the pages and the controls.
   */
  readonly spent = {
    capture: true,
    handleEvent: (event: MouseEvent): void => {
      const pressed = this.#pressed;
      this.#pressed = null;
      // A click made with a key belongs to no press.
      if (!pressed || event.detail === 0) return;
      if (!pressed.closed && pressed.open.every((button) => button.getAttribute('aria-expanded') === 'true')) return;
      event.stopPropagation();
      event.preventDefault();
    },
  };

  /** Escape closes what is open beside the grid: a menu or panel of an extension first, then the viewer's panels; false when nothing was. */
  close(): boolean {
    if (this.#parts.extensions.closePanel(true) || this.#parts.missing.close()) return true;
    // Under an enlarged page Escape is that page's.
    const open = this.#parts.opening.state.position ? [] : (Object.keys(POPPED) as Popped[]).filter((name) => this.#find(POPPED[name][0])?.matches('.popover'));
    for (const name of open) void this.show(name, false);
    return open.length > 0;
  }

  #find(testId: string): HTMLElement | null {
    return this.#parts.host.renderRoot.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  }

  /**
   * Opens or closes a panel that pops out of the toolbar. One rule for all of them: see `#moveFocus`.
   */
  show(name: Popped, open = !this.state[name]): Promise<void> {
    const [panel, button] = POPPED[name];
    return this.#moveFocus(name, open, panel, button, () => {
      this.state[name] = open;
      // Kept as the reader's choice.
      if (name === 'selection') storeFlag(SELECTION_STORAGE_KEY, open);
      if (open) this.uncover(name);
      // One thing to read at a time.
      if (open && (name === 'info' || name === 'downloads')) {
        this.#parts.missing.close(false);
        for (const other of name === 'info' ? ['downloads'] as const : ['info', 'options', 'tags'] as const) this.state[other] = false;
      }
    });
  }

  /** What had the focus when each panel opened. */
  readonly #from = new Map<string, Element | null>();

  /**
   * The one rule of the focus for every panel, around the `change` that opens or closes it: opening moves the focus into
   * the panel (to `into`), so that what it holds comes next for the keyboard; closing it with the focus inside
   * gives the focus back to what had it before the panel opened: the page from which a key opened it, or its
   * button. A panel that closes while the focus is elsewhere leaves it there.
   */
  #moveFocus(name: Popped | 'contents', open: boolean, panel: string, button: string, change: () => void, into = () => this.#find(panel)): Promise<void> {
    const active = (this.#parts.host.renderRoot as ShadowRoot).activeElement;
    const inside = this.#find(panel)?.contains(active) ?? false;
    if (open && !inside) this.#from.set(name, active);
    change();
    return this.#parts.host.updateComplete.then(() => {
      const from = this.#from.get(name);
      const back = from instanceof HTMLElement && from.isConnected ? from : this.#find(button);
      // The entry of the contents that is in view is scrolled to.
      (open ? into() : inside ? back : null)?.focus({ preventScroll: !open || name !== 'contents' });
    });
  }

  /**
   * In a narrow viewer a panel lies over the pages: the one place where such a panel closes because it has done
   * its work (a tag or a heading chosen) or because another one opens.
   */
  uncover(opening?: Popped | 'contents'): void {
    if (!this.#parts.view.state.narrow) return;
    this.#parts.missing.close(false);
    for (const name of COVERING) {
      if (name === opening || !this.state[name]) continue;
      if (name === 'contents') this.state.contents = false;
      else void this.show(name, false);
    }
  }

  /** Escape closes the contents, `?` opens the table of keys; false for any other key. */
  key(event: KeyboardEvent): boolean {
    if (event.key === '?' && this.#parts.document.model) {
      void this.show('info', true).then(() => {
        const keys = this.#find('keys-help') as HTMLDetailsElement | null;
        if (keys) keys.open = true;
        keys?.querySelector('summary')?.focus();
      });
      return true;
    }
    if (event.key !== 'Escape' || !this.state.contents) return false;
    this.toggleContents();
    return true;
  }

  toggleContents(): void {
    this.#parts.scroll.keepPlace();
    const open = !this.state.contents;
    void this.#moveFocus('contents', open, 'toc', 'toc-toggle', () => {
      this.state.contents = open;
      if (open) this.uncover('contents');
    }, () => this.#parts.host.renderRoot.querySelector<HTMLElement>('.toc-entry[aria-current]') ?? this.#parts.host.renderRoot.querySelector<HTMLElement>('.toc-entry'));
  }

  say(note: string, action: { label: string; run(): void } | null = null): void {
    this.state.note = note;
    this.state.noteAction = action;
    clearTimeout(this.#noteTimer);
    // A note that offers something has to be read and reached: it stays until the next one or until it is closed. Any other goes by itself.
    if (!action) this.#noteTimer = window.setTimeout(() => { this.state.note = ''; }, 5000);
  }

  /** The one note at the bottom, a newer in the place of an older, with its button and a cross where it offers something; below it, in a narrow viewer, the strip of the selection. */
  note(): TemplateResult {
    const { noteAction } = this.state;
    // What a tap does is said by the extension that has it select: the hint for tapping is not shown beside it.
    const note = this.state.note.startsWith('Tap a ') && this.#parts.extensions.tapSelects() ? '' : this.state.note;
    // The strip stands last, at the edge: a note that comes and goes above it does not move "Copy" and "Clear" from under a finger.
    return html`<div class="note" role="status" data-testid="note" ?hidden=${note === ''}><span>${note}</span>${noteAction ? html`
      <button data-testid="note-action" @click=${() => { noteAction.run(); this.say(''); }}>${noteAction.label}</button>
      <button class="close" data-testid="note-close" aria-label="Close this message" title="Close" @click=${() => this.say('')}>${icons.close}</button>` : nothing}</div>${this.#parts.selection.panel(true)}`;
  }

  info(model: DocumentModel): TemplateResult {
    return renderInfo({
      model, name: model.title ?? this.#parts.document.name, bytes: this.#parts.document.bytes, structure: this.#parts.document.structure,
      read: this.#parts.text.titles,
      others: this.#parts.missing.others(), keys: this.#parts.extensions.keys(),
      go: (heading) => this.#parts.navigate.scrollToHeading(heading),
    });
  }

  /** For an extension: whether the contents are open, after opening or closing them where asked. */
  openContents(open?: boolean): boolean {
    if (open !== undefined && open !== this.state.contents) this.toggleContents();
    return this.state.contents;
  }

  contents(model: DocumentModel, current: Heading | null): TemplateResult {
    const added = this.#parts.surfaces.contents();
    return renderToc({
      model, current, shown: this.#parts.view.shown, matches: this.#parts.search.matches, counts: this.#parts.folds.counts, pages: this.#parts.host.tocNumbers === 'pages',
      foot: added.some(({ part }) => part.sections) ? nothing : this.#parts.missing.tocFoot(),
      by: this.#parts.surfaces.contentsBy()?.id ?? null, feet: added.filter(({ part }) => part.foot).map(({ ext }) => ext.id),
      go: (heading) => this.#parts.navigate.scrollToHeading(heading),
      goPart: (frame) => {
        this.#parts.navigate.reveal(frame, { mark: true });
        this.uncover();
      },
    });
  }

  options(): TemplateResult {
    return renderOptions(this.#parts.document.model?.tags[0] ?? null, this.#parts.host.emptySections === 'keep', (keep) => {
      this.#parts.scroll.keepPlace();
      this.#parts.host.emptySections = keep ? 'keep' : 'hide';
    }, this.#parts.missing.dimmed, this.#parts.search.greys);
  }
}

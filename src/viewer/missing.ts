/*
 * What the PDF shown cannot give and what the reader does about it: what is known of the PDF
 * for that, and the buttons in the toolbar that stand in for what is missing.
 */
import { html, nothing, type ReactiveController, type TemplateResult } from 'lit';
import { missingNeeds, pdfFacts, type PdfFacts } from '../core/features.js';
import type { DocumentModel, RawOutlineItem } from '../core/model.js';
import { judgeOutline, shiftPages, titleFit, type Judgement, type TitleFit } from '../core/sectionscheck.js';
import type { OutlineCheckDetail } from './details.js';
import type { Deck } from './extension.js';
import type { ExtensionHost } from './host.js';
import { icons } from './icons.js';
import { deckPages } from './pages.js';
import { drawn, type ViewerParts } from './parts.js';
import { fileNameOf } from './util.js';
import type { PastedOutline } from './structure.js';
import './structure.js';

/** What opened the panel: a button that stands for what is missing, or "About this PDF". */
export type Opener = 'toc' | 'fold' | 'info';

/** The button that gets the focus back when the panel closes. */
const OPENERS: Record<Opener, string> = { toc: 'toc-toggle', fold: 'collapse-all', info: 'info-toggle' };

const BUTTONS = {
  toc: { testId: 'toc-toggle', name: 'Table of contents', icon: icons.toc },
  fold: { testId: 'collapse-all', name: 'Folding sections', icon: icons.collapse },
};

/** What is said of sections whose titles do not stand on their pages. */
export interface Misfit {
  sentence: string;
  /** The first pages, from 1, of the titles that are not on theirs. */
  pages: number[];
  /** The shift of all numbers that puts them there; null where none does. */
  shift: number | null;
}

/** From how many titles off their pages it is said; or from this share of them. */
const MANY_OFF = 3;
const MANY_OFF_SHARE = 0.1;
const PAGES_NAMED = 10;

function misfitOf({ asked, off, better }: TitleFit): Misfit | null {
  if (!better && (off.length === 0 || (off.length < MANY_OFF && off.length <= asked * MANY_OFF_SHARE))) return null;
  const by = Math.abs(better?.shift ?? 0);
  const sentence = better
    ? `The page numbers look like the numbers printed on the slides: the titles stand ${by} ${by === 1 ? 'page' : 'pages'} ${better.shift > 0 ? 'further on' : 'earlier'}.`
    : `${off.length === 1 ? '1 slide title is not on its page' : `${off.length} slide titles are not on their pages`} (first: page ${off[0]}). The PDF may have changed since these sections were made.`;
  return { sentence, pages: off.slice(0, PAGES_NAMED), shift: better?.shift ?? null };
}

export class Missing implements ReactiveController {
  readonly #parts: ViewerParts;

  /** `open`: the panel is shown, opened by this; null while it is closed. */
  readonly state: { open: Opener | null };
  /** The panel was opened for this PDF: it stays in the grid, hidden, and keeps what is typed. */
  #used = false;
  #opener: Opener | null = null;

  /** The outline the panel set, and the page count it was read for; another PDF drops it. */
  #pasted: PastedOutline | null = null;
  #judged: { model: DocumentModel; judgement: Judgement } | null = null;
  /** The given outline whose titles were looked for, and what was found. */
  #fit: { outline: RawOutlineItem[]; misfit: Misfit | null } | null = null;

  #rows: { deck: Deck; revision: number; rows: ReturnType<ExtensionHost['missing']> } | null = null;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, { open: null as Opener | null });
    parts.host.addController(this);
  }

  get misfit(): Misfit | null {
    return this.#fit && this.#fit.outline === this.#parts.host.outline ? this.#fit.misfit : null;
  }

  /** Once all text is read: whether the titles of a given outline stand on their pages. */
  hostUpdated(): void {
    const { host, document: { model }, search, text } = this.#parts;
    const { outline } = host;
    if (!outline || !model || search.progress < 1 || this.#fit?.outline === outline) return;
    const pageTexts = Array.from({ length: model.numPages }, () => '');
    for (const frame of model.frames) for (const page of deckPages(model, frame)) pageTexts[page] = text.texts[frame.index] ?? '';
    const fit = titleFit(outline, pageTexts);
    this.#fit = { outline, misfit: misfitOf(fit) };
    host.dispatchEvent(new CustomEvent<OutlineCheckDetail>('outlinecheck', {
      detail: { share: fit.share, off: fit.off, shift: fit.better?.shift ?? null }, bubbles: true, composed: true,
    }));
    if (this.#fit.misfit) this.#parts.panels.say(this.#fit.misfit.sentence);
    // The panel and "About this PDF" say it too.
    host.requestUpdate();
  }

  #shift = (): void => {
    const { host } = this.#parts;
    const by = this.misfit?.shift;
    if (!host.outline || !by) return;
    const items = shiftPages(host.outline, by);
    if (this.given === 'pasted') this.#pasted = { ...this.#pasted!, items };
    this.#give(items);
  };

  /** What is known of the PDF shown; null without one. */
  get facts(): PdfFacts | null {
    const { document, search, selection } = this.#parts;
    const { raw, model } = document;
    // Links are counted once the text of all slides is read.
    return raw && model ? pdfFacts(raw, model, search.progress === 1 ? selection.state.links : null) : null;
  }

  /** Who gave the outline shown: the panel, the host, or nobody. */
  get given(): 'pasted' | 'host' | null {
    const { outline } = this.#parts.host;
    if (!outline) return null;
    return outline === this.#pasted?.items ? 'pasted' : 'host';
  }

  /** What the outline shown holds and what looks wrong in it; null without one. */
  get judged(): Judgement | null {
    const { host: { outline }, document: { model, raw } } = this.#parts;
    if (!model || !raw || model.headings.length === 0) return null;
    if (this.#judged?.model !== model) this.#judged = { model, judgement: judgeOutline(model, outline ?? raw.outline) };
    return this.#judged.judgement;
  }

  /** What installed extensions cannot give; asked anew for another document and after `use` and `unuse`. */
  get rows(): ReturnType<ExtensionHost['missing']> {
    const { document: { deck }, host: { _extRevision: revision }, extensions } = this.#parts;
    if (!deck) return [];
    if (this.#rows?.deck !== deck || this.#rows.revision !== revision) this.#rows = { deck, revision, rows: extensions.missing(deck) };
    return this.#rows.rows;
  }

  /** Whether something looks wrong in the sections shown. */
  get #odd(): boolean {
    return (this.judged?.warnings.length ?? 0) > 0;
  }

  /** Whether the toolbar stands in for sections: the PDF has none, all of its outline is read. */
  get dimmed(): boolean {
    const { document, host } = this.#parts;
    const { model } = document;
    return host.missingFeatures !== 'hide' && document.status === 'ready' && document.structure === 1
      && model !== null && model.headings.length === 0;
  }

  /** The button in the place of the contents or the fold button. */
  button(of: 'toc' | 'fold'): TemplateResult | typeof nothing {
    // A narrow viewer has room for one.
    if (!this.dimmed || (of === 'fold' && this.#parts.view.state.narrow)) return nothing;
    const { testId, name, icon } = BUTTONS[of];
    const label = `${name}: not in this PDF. How to add it`;
    return html`<button class="tool missing" data-testid=${testId} data-missing aria-label=${label} title=${label}
      aria-expanded=${this.state.open === of ? 'true' : 'false'} @click=${() => this.toggle(of)}>${icon}</button>`;
  }

  /** The words of the line in "About this PDF" that opens the panel; null without one. */
  get line(): string | null {
    const { document, host } = this.#parts;
    const { facts } = this;
    if (host.missingFeatures === 'hide' || document.structure < 1 || !facts) return null;
    if (this.misfit) return 'Sections may not fit this PDF';
    if (this.given) return 'Sections from a text: save or remove';
    if (this.#odd) return 'Sections look odd';
    const needs = missingNeeds(facts);
    if (needs.includes('sections')) return 'No sections: how to add them';
    return needs.length > 0 || this.rows.length > 0 ? 'More this PDF could show' : null;
  }

  toggle(by: Opener): void {
    if (this.state.open === by) this.close();
    else this.#open(by);
  }

  #open(by: Opener): void {
    const { host, panels, tags } = this.#parts;
    // One thing to read at a time.
    panels.state.info = false;
    panels.state.options = false;
    tags.state.open = false;
    this.#used = true;
    this.#opener = by;
    this.state.open = by;
    void host.updateComplete.then(() => this.#find('structure')?.focus({ preventScroll: true }));
  }

  /** Closes the panel; false when it is closed. With `back` the focus returns to what opened it. */
  close(back = true): boolean {
    if (this.state.open === null) return false;
    this.state.open = null;
    if (back) void this.#parts.host.updateComplete.then(() => this.#find(OPENERS[this.#opener!])?.focus({ preventScroll: true }));
    return true;
  }

  #find(testId: string): HTMLElement | null {
    return this.#parts.host.renderRoot.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  }

  /** The file name of the PDF shown. */
  get #name(): string {
    const { fileName, src } = this.#parts.host;
    return fileName ?? fileNameOf(src);
  }

  panel(): TemplateResult | typeof nothing {
    const facts = this.#used ? this.facts : null;
    if (!facts) return nothing;
    return html`<sectile-structure class="popover structure-panel" data-testid="structure" role="group"
      aria-label="Sections for this PDF" tabindex="-1" ?hidden=${this.state.open === null} .facts=${facts}
      .name=${this.#name} .model=${this.#parts.document.model} .texts=${this.#parts.search.progress === 1 ? this.#parts.text.texts : null}
      .titles=${this.#parts.text.titles} .coming=${this.#titlesMayCome} .given=${this.given} .outline=${this.#parts.host.outline} .judged=${this.judged} .note=${this.given === 'pasted' ? this.#pasted!.note : null} .misfit=${this.misfit} .rows=${this.rows} @shift=${this.#shift}
      @say=${(event: CustomEvent<string>) => this.#parts.panels.say(event.detail)}
      @outline=${this.#onOutline} @remove=${this.#remove}></sectile-structure>`;
  }

  /** Whether titles read from the slides are to be expected: of a deck in landscape, unless switched off. */
  get #titlesMayCome(): boolean {
    return !this.#parts.host.noReadTitles && (this.#parts.previews.source?.aspect ?? 1) < 1;
  }

  #onOutline = (event: CustomEvent<PastedOutline>): void => {
    this.#pasted = event.detail;
    this.#give(event.detail.items);
  };

  #remove = (): void => {
    this.#give(null);
  };

  /** Sets what the reader asked for in the panel. The button pressed goes with it: the panel keeps the focus. */
  #give(outline: RawOutlineItem[] | null): void {
    const { host } = this.#parts;
    host.outline = outline;
    void host.updateComplete.then(() => this.#find('structure')?.focus({ preventScroll: true }));
  }

  /** Another `src`: what was pasted was for the PDF before. What the host set stays. */
  drop(): void {
    if (this.#pasted && this.#parts.host.outline === this.#pasted.items) this.#parts.host.outline = null;
    this.#pasted = null;
  }

  /** The outline for a new version of the PDF; a pasted one made for other pages goes, and it is said. */
  outlineFor(pages: number): RawOutlineItem[] | null {
    if (this.given === 'pasted' && this.#pasted!.pages !== pages) {
      this.#parts.panels.say(`These sections were made for ${this.#pasted!.pages} pages; this PDF has ${pages}. The PDF has changed since.`);
      this.#parts.host.outline = null;
    }
    return this.#parts.host.outline;
  }

  /** Forgets what was open, for another PDF. */
  reset(): void {
    this.#used = false;
    this.state.open = null;
  }
}

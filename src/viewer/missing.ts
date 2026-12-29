/*
 * What the PDF shown cannot give and what the reader does about it: what is known of the PDF
 * for that, and the buttons in the toolbar that stand in for what is missing.
 */
import { html, nothing, type ReactiveController, type TemplateResult } from 'lit';
import { pdfFacts, type PdfFacts } from '../core/features.js';
import type { DocumentModel, RawOutlineItem } from '../core/model.js';
import { judgeOutline, shiftPages, titleFit, type Judgement, type TitleFit } from '../core/sectionscheck.js';
import { headingsWords, type AskedPdf } from '../core/sections.js';
import type { OutlineCheckDetail, SectionsAnswerDetail } from './details.js';
import type { Deck } from './extension.js';
import type { ExtensionHost } from './host.js';
import { icons } from './icons.js';
import { deckPages } from './pages.js';
import { drawn, type ViewerParts } from './parts.js';
import { fileNameOf } from './util.js';
import type { ShownAnswer } from './ask.js';
import type { SourceInput } from './details.js';
import type { PastedOutline } from './structure.js';
import './structure.js';

/** What opened the panel: a button that stands for what is missing, or "About this PDF". */
export type Opener = 'toc' | 'fold' | 'add' | 'change';

/** The button that gets the focus back when the panel closes. */
const OPENERS: Record<Opener, string> = { toc: 'toc-toggle', fold: 'collapse-all', add: 'sections-add', change: 'toc-sections' };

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
    ? `The page numbers look like the numbers printed on the pages: the titles stand ${by} ${by === 1 ? 'page' : 'pages'} ${better.shift > 0 ? 'further on' : 'earlier'}.`
    : `${off.length === 1 ? '1 title is not on its page' : `${off.length} titles are not on their pages`} (first: page ${off[0]}). The page numbers of these sections may be wrong, or the PDF has changed since they were made.`;
  return { sentence, pages: off.slice(0, PAGES_NAMED), shift: better?.shift ?? null };
}

/** What an answer did, for the note: its headings were added, or replaced the sections that were there; `pdfs` where it was for several. */
function answerSaid(items: Parameters<typeof headingsWords>[0], replaced: boolean, pdfs = 0): string {
  const where = pdfs === 0 ? '' : ` ${replaced ? 'of' : 'to'} ${pdfs} ${pdfs === 1 ? 'PDF' : 'PDFs'}`;
  return `${headingsWords(items)} ${replaced ? 'replaced the sections' : 'added'}${where}.`;
}

export class Missing implements ReactiveController {
  readonly #parts: ViewerParts;

  /** `open`: the panel is shown, opened by this; null while it is closed. `steps`: it shows the steps for an assistant's answer, also where it could offer the two ways first. */
  readonly state: { open: Opener | null; steps: boolean };
  /** The steps were chosen among the two ways: they offer the way back. */
  #chose = false;
  /** The panel was opened for this PDF: it stays in the grid, hidden, and keeps what is typed. */
  #used = false;
  #opener: Opener | null = null;

  /** The outline the panel set, and the page count it was read for; another PDF drops it. */
  #pasted: PastedOutline | null = null;
  #judged: { model: DocumentModel; judgement: Judgement } | null = null;
  /** The given outline whose titles were looked for, and what was found. */
  /** The answer in the box of the dialog gave the sections shown: asked to change them, it is not offered again. Taken back, it is. */
  #applied = false;
  #fit: { outline: RawOutlineItem[]; misfit: Misfit | null } | null = null;

  #rows: { deck: Deck; revision: number; rows: ReturnType<ExtensionHost['missing']> } | null = null;

  /** Several PDFs: those the prompt names, as they were when the dialog was opened. */
  #asking: AskedPdf[] | null = null;
  /** A prompt was copied and no answer has been shown since. */
  #copied = false;
  /** Takes back the answer shown last; null once that is done or another PDF is shown. */
  #undo: { label: string; run(): void } | null = null;
  /** The PDFs are read anew with the sections of an answer: what is known of the dialog stays. */
  #stay = false;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, { open: null as Opener | null, steps: false });
    parts.host.addController(this);
  }

  get misfit(): Misfit | null {
    return this.#fit && this.#fit.outline === this.#parts.host.outline ? this.#fit.misfit : null;
  }

  /** Once all text is read: whether the titles of a given outline stand on their pages. */
  hostUpdated(): void {
    this.#syncDialog();
    const { host, document: { model }, search, text, panels } = this.#parts;
    const { outline } = host;
    if (this.#fit && this.#fit.outline !== outline) this.#dropFit();
    if (!outline || !model || search.progress < 1 || this.#fit) return;
    const pageTexts = Array.from({ length: model.numPages }, () => '');
    for (const frame of model.frames) for (const page of deckPages(model, frame)) pageTexts[page] = text.texts[frame.index] ?? '';
    const fit = titleFit(outline, pageTexts);
    this.#fit = { outline, misfit: misfitOf(fit) };
    host.dispatchEvent(new CustomEvent<OutlineCheckDetail>('outlinecheck', {
      detail: { share: fit.share, off: fit.off, shift: fit.better?.shift ?? null }, bubbles: true, composed: true,
    }));
    // Said in the place of the note about the answer: its "Undo" stays within reach.
    if (this.#fit.misfit) panels.say(this.#fit.misfit.sentence, this.#undo);
    // The panel and "About this PDF" say it too.
    host.requestUpdate();
  }

  /** The sections a note speaks of went or changed: the note goes with them. */
  #dropFit(): void {
    const { panels } = this.#parts;
    if (this.#fit?.misfit && panels.state.note === this.#fit.misfit.sentence) panels.say('');
    this.#fit = null;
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

  /** Of several PDFs: how many show sections that were given for them, not their own bookmarks. */
  get #given(): number {
    const { host, document } = this.#parts;
    return (document.model?.sources.length ?? 0) > 1 ? (host.sources ?? []).filter((source) => source.outline).length : 0;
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

  /**
   * The button with words that leads to sections: `ask` while there are none, `paste` while a
   * copied prompt waits for its answer, `have` (quiet) where sections can be changed or removed.
   */
  get #entry(): 'ask' | 'paste' | 'have' | null {
    const { document, host } = this.#parts;
    const { model } = document;
    if (host.missingFeatures === 'hide' || document.status !== 'ready' || document.structure < 1 || !model) return null;
    // Of several PDFs one without sections is enough: those that have theirs keep them.
    const lacking = model.sources.length > 1 ? this.#sectioned(model).includes(false) : model.headings.length === 0;
    if (lacking) return this.#copied ? 'paste' : 'ask';
    return this.given || this.#given > 0 || this.#odd || this.misfit ? 'have' : null;
  }

  /** What the dialog offers, in the words of the element's property. */
  get offer(): 'add' | 'answer' | 'change' | null {
    const entry = this.#entry;
    return entry === null ? null : ({ ask: 'add', paste: 'answer', have: 'change' } as const)[entry];
  }

  /** Opens the dialog for the host page; false where it has nothing to offer. With `change` it shows the steps at once: who asks so has chosen the assistant. */
  open(change = false): boolean {
    if (this.#entry === null) return false;
    if (this.state.open === null) this.#open(change && this.#entry === 'have' ? 'change' : 'add', change);
    return true;
  }

  /** What begins making sections by hand, where the PDF has none, no answer is awaited and an extension offers it: the dialog then offers both ways. */
  get #hand(): (() => void) | null {
    return this.#entry === 'ask' ? this.#parts.extensions.byHand() : null;
  }

  /** What the dialog shows: both ways until one is chosen, else the steps, with the way back where they were chosen; and how it is headed. */
  get #shows(): { ways: boolean; back: boolean; title: string } {
    const hand = this.#hand !== null;
    const ways = hand && !this.state.steps;
    return { ways, back: hand && this.#chose, title: ways ? 'Add sections' : `${this.offer === 'change' ? 'Change' : 'Add'} sections with an assistant` };
  }

  /** The reader chose among the two ways: by hand the dialog goes and editing begins; `ai` shows the steps, `choice` the two ways again. */
  #way = (event: CustomEvent<'hand' | 'ai' | 'choice'>): void => {
    const way = event.detail;
    const hand = this.#hand;
    if (way === 'hand') {
      this.close(false);
      // Once the dialog has closed, which gives the focus back to its opener.
      void this.#parts.host.updateComplete.then(() => hand?.());
      return;
    }
    this.state.steps = this.#chose = way === 'ai';
    const steps = event.currentTarget as HTMLElementTagNameMap['sectile-structure'];
    // Once it is told which of the two it shows.
    void this.#parts.host.updateComplete.then(() => steps.focusStep('ai'));
  };

  /** The button of its own, with icon and words, beside the contents. */
  addButton(): TemplateResult | typeof nothing {
    const entry = this.#entry;
    // Where the host page offers the way to change sections, the quiet button stays away.
    if (entry === null || (entry === 'have' && this.#parts.host.hostSections)) return nothing;
    const words = { ask: 'Add sections', paste: 'Paste the answer', have: 'Sections' }[entry];
    // Where nothing is missing a narrow viewer has room for the icon only.
    if (entry === 'have' && this.#parts.view.state.narrow) {
      return html`<button class="tool" data-testid="sections-add" aria-haspopup="dialog" aria-label=${words} title=${words}
        aria-expanded=${this.state.open === 'add' ? 'true' : 'false'} @click=${() => this.toggle('add')}>${icons.sections}</button>`;
    }
    // The longest of the words: in a narrow viewer it is said shorter and without the icon, so that the tools keep to their rows.
    const short = entry === 'paste' && this.#parts.view.state.narrow;
    return html`<button class="tool worded ${entry === 'have' ? '' : 'call'}" data-testid="sections-add" aria-haspopup="dialog" aria-label=${words}
      aria-expanded=${this.state.open === 'add' ? 'true' : 'false'} @click=${() => this.toggle('add')}>${short ? nothing : icons.sections}<span>${short ? 'Paste answer' : words}</span></button>`;
  }

  /** At the foot of the table of contents, where the reader sees the sections: the way to change those that can be. */
  tocFoot(): TemplateResult | typeof nothing {
    if (this.#entry !== 'have') return nothing;
    return html`<div class="toc-foot"><button data-testid="toc-sections" aria-haspopup="dialog"
      aria-expanded=${this.state.open === 'change' ? 'true' : 'false'} @click=${() => this.toggle('change')}>${icons.sections}<span>Change sections</span></button></div>`;
  }

  /** What else the PDF could carry, for "About this PDF". */
  others(): TemplateResult | typeof nothing {
    const { facts } = this;
    if (!facts || this.#parts.host.missingFeatures === 'hide' || this.#parts.document.structure < 1) return nothing;
    return html`<sectile-structure class="info-others" .only=${'others'} .facts=${facts} .rows=${this.rows}
      @say=${(event: CustomEvent<string>) => this.#parts.panels.say(event.detail)}></sectile-structure>`;
  }

  toggle(by: Opener): void {
    if (this.state.open === by) this.close();
    else this.#open(by);
  }

  #open(by: Opener, steps = false): void {
    const { panels } = this.#parts;
    this.state.steps = steps;
    this.#chose = false;
    // One thing to read at a time.
    panels.state.info = false;
    panels.state.options = false;
    panels.state.tags = false;
    this.#used = true;
    // Asked anew each time: which of them show sections that were given may have changed.
    this.#asking = this.#several ?? this.#asking;
    this.#opener = by;
    this.state.open = by;
  }

  /** Closes the panel; false when it is closed. With `back` the focus returns to what opened it. */
  close(back = true): boolean {
    if (this.state.open === null) return false;
    this.state.open = null;
    // Opened by the host page, the focus goes to the viewer.
    if (back) void this.#parts.host.updateComplete.then(() => (this.#find(OPENERS[this.#opener!]) ?? this.#parts.host).focus({ preventScroll: true }));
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

  /** Of several PDFs: whether each shows sections below its own heading. */
  #sectioned(model: DocumentModel): boolean[] {
    const has = model.sources.map(() => false);
    for (const heading of model.headings) {
      const source = model.frames[heading.frameIndex]?.source;
      if (heading.rank > 1 && source !== undefined) has[source] = true;
    }
    return has;
  }

  /** The PDFs shown, where they are several: what the prompt names of them. One that has sections of its own is asked for its header lines only. */
  get #several(): AskedPdf[] | null {
    const { host, document: { model, files } } = this.#parts;
    if (!model || model.sources.length < 2) return null;
    const has = this.#sectioned(model);
    return model.sources.map((source, i) => {
      const added = Boolean(host.sources?.[i]?.outline);
      return { name: files[i].name, pages: source.numPages, added, ...(has[i] && !added ? { sectioned: true } : {}) };
    });
  }

  /** Opens and closes the dialog as `state.open` says; the browser keeps the focus within it. */
  #syncDialog(): void {
    const dialog = this.#parts.host.renderRoot.querySelector<HTMLDialogElement>('dialog.sections-dialog');
    if (!dialog) return;
    if (this.state.open !== null && !dialog.open) {
      dialog.showModal();
      const steps = dialog.querySelector('sectile-structure');
      // Asked to change the sections: the steps are open.
      if (steps && this.#opener === 'change') steps.changing = true;
      // Sections are shown and others are asked for: the answer that gave them is not offered a second time.
      if (steps && this.#opener === 'change' && this.#applied) steps.fresh();
      this.#applied = false;
      // The browser does not look for what to focus inside the elements of the dialog.
      void steps?.focusStep();
    }
    else if (this.state.open === null && dialog.open) dialog.close();
  }

  /** The dialog with the steps: it stays in the page while closed, and keeps what was pasted. */
  panel(): TemplateResult | typeof nothing {
    const asked = this.#used ? this.#asking : null;
    const facts = this.#used && !asked ? this.facts : null;
    if (!asked && !facts) return nothing;
    // Where an extension asks an assistant for tags too, the dialog leads there.
    const tags = this.#parts.extensions.tags().find(({ part }) => part.ask)?.part;
    const { ways, back, title } = this.#shows;
    const byHand = this.#parts.surfaces.contents().some(({ part }) => part.sections);
    const copied = (event: CustomEvent<boolean>) => { this.#copied = event.detail; this.#parts.host.requestUpdate(); };
    return html`<dialog class="sections-dialog assist-dialog" data-testid="structure" aria-labelledby="sections-title"
      @close=${() => { this.close(); }}
      @click=${(event: Event) => { if (event.target === event.currentTarget) this.close(); }}>
      <h2 id="sections-title">${title}</h2>
      ${tags && !ways ? html`<div class="ask-kinds" role="group" aria-label="What the assistant writes">
        <button aria-pressed="true" data-testid="ask-sections">Sections</button>
        <button aria-pressed="false" data-testid="ask-tags" @click=${() => { this.close(false); tags.ask!(); }}>Tags</button>
      </div>` : nothing}
      ${asked ? html`<sectile-structure .pdfs=${asked} .byHand=${byHand} .ways=${ways} .back=${back} @way=${this.#way} .added=${this.#given} @asked=${copied} @answers=${this.#onAnswers} @remove=${this.#removeAll}></sectile-structure>`
        : html`<sectile-structure .facts=${facts} .byHand=${byHand} .ways=${ways} .back=${back} @way=${this.#way} .keeps=${this.#parts.host.hostSaves}
          .name=${this.#name} .model=${this.#parts.document.model} .texts=${this.#parts.search.progress === 1 ? this.#parts.text.texts : null}
          .titles=${this.#parts.text.titles} .coming=${this.#titlesMayCome} .given=${this.given} .outline=${this.#parts.host.outline} .judged=${this.judged} .note=${this.given === 'pasted' ? this.#pasted!.note : null} .misfit=${this.misfit} @shift=${this.#shift}
          @asked=${copied} @outline=${this.#onOutline} @remove=${this.#remove}></sectile-structure>`}
      <button class="dialog-close" data-testid="structure-close" aria-label="Close" title="Close" @click=${() => { this.close(); }}>${icons.close}</button>
    </dialog>`;
  }

  /** Tells the page around the viewer what was pasted: it may keep what is for other PDFs. */
  #answered(text: string, names: string[], undone = false, removed = false): void {
    this.#parts.host.dispatchEvent(new CustomEvent<SectionsAnswerDetail>('sectionsanswer', { detail: { text, names, undone, removed }, bubbles: true, composed: true }));
  }

  /** Several PDFs: the sections given for them go, and their own bookmarks show again; one press takes that back. */
  #removeAll = (): void => {
    const { host, document } = this.#parts;
    const before = host.sources;
    if (!before) return;
    const names = before.flatMap((source, i) => (source.outline ? [document.files[i]?.name ?? source.name ?? ''] : []));
    this.read(before.map((source) => ({ ...source, outline: null })));
    this.#answered('', names, false, true);
    this.close(false);
    this.#done(`Sections removed from ${names.length} ${names.length === 1 ? 'PDF' : 'PDFs'}.`, '', () => this.read(before));
  };

  /** An answer for several PDFs: those it fits are read anew with their sections, and one press takes that back. */
  #onAnswers = (event: CustomEvent<ShownAnswer>): void => {
    const { host } = this.#parts;
    const asked = this.#asking;
    const { text, fits } = event.detail;
    if (!asked || !host.sources || fits.length === 0) return;
    const before = host.sources;
    const had = this.#parts.document.model ? this.#sectioned(this.#parts.document.model) : [];
    const given = new Map(fits.map(({ name, items }) => [name, items]));
    this.#copied = false;
    this.read(before.map((source, i) => ({ ...source, outline: given.get(asked[i]?.name) ?? source.outline })));
    this.#answered(text, fits.map(({ name }) => name));
    this.close(false);
    this.#applied = true;
    this.#done(answerSaid(fits.map((fit) => fit.items), fits.some(({ name }) => had[asked.findIndex((pdf) => pdf.name === name)]), fits.length), text, () => { this.#applied = false; this.read(before); }, host.hostSaves ?? '');
    this.#showContents();
  };

  /** Another outline for the one PDF shown, from an extension; null brings its own bookmarks back. */
  adopt(outline: RawOutlineItem[] | null): void {
    // What was pasted stays what was pasted, changed.
    if (outline && this.given === 'pasted') this.#pasted = { ...this.#pasted!, items: outline };
    this.#parts.host.outline = outline;
  }

  /**
   * Shows the PDFs as this list gives them: in place where what was read of them is enough, so
   * that the reader keeps place and folded sections; else they are read anew. The dialog keeps what it holds.
   */
  read(sources: SourceInput[]): void {
    const { host, document } = this.#parts;
    const { place } = host;
    const { model } = document;
    host.sources = sources;
    void host.updateComplete.then(() => {
      // Taken in place, the model is another one by now.
      if (model !== null && document.model !== model) return undefined;
      this.#stay = true;
      const read = document.load();
      // The reader stays where they are: the place is set again for the PDFs as they are read anew.
      if (place) host.place = place;
      return read;
    });
  }

  /** Whether titles read from the slides are to be expected: of a deck in landscape, unless switched off. */
  get #titlesMayCome(): boolean {
    return !this.#parts.host.noReadTitles && (this.#parts.previews.source?.aspect ?? 1) < 1;
  }

  #onOutline = (event: CustomEvent<PastedOutline>): void => {
    const { host } = this.#parts;
    const before = { pasted: this.#pasted, outline: host.outline };
    const had = (this.#parts.document.model?.headings.length ?? 0) > 0;
    this.#pasted = event.detail;
    this.#copied = false;
    host.outline = event.detail.items;
    this.#answered(event.detail.text, [this.#name]);
    // The sections are there to be seen: the dialog goes, and one press takes them back.
    this.close(false);
    this.#applied = true;
    const back = () => {
      this.#applied = false;
      this.#pasted = before.pasted;
      host.outline = before.outline;
    };
    this.#done(answerSaid([event.detail.items], had), event.detail.text, back, host.hostSaves ?? 'A reload forgets them unless you save them as a file.');
    this.#showContents();
  };

  /** The dialog gave sections or took them away, which `back` undoes. An extension that takes this among its own steps says it
   *  and takes it back; else the note says it, with `more`, and its "Undo" takes it back. With `more` null nothing is said here. */
  #done(said: string, text: string, back: () => void, more: string | null = ''): void {
    this.#unoffer();
    const run = () => { this.#undo = null; back(); this.#answered(text, [], true); };
    const taken = this.#parts.extensions.answered(said, run);
    // What an answer before offered to take back is not offered over this one.
    if (taken) this.#undo = null;
    if (taken || more === null) return;
    this.#undo = { label: 'Undo', run };
    this.#parts.panels.say(more ? `${said} ${more}` : said, this.#undo);
  }

  /** The sections changed again, or the PDF: the note that stayed to take the answer before back goes. */
  #unoffer(): void {
    const { panels } = this.#parts;
    if (this.#undo && panels.state.noteAction === this.#undo) panels.say('');
  }

  /** Sections were added: the table of contents shows them. */
  #showContents(): void {
    const { panels, view } = this.#parts;
    // In a narrow viewer the contents would lie over the headings that have just come.
    if (!view.state.narrow && !panels.state.contents) panels.state.contents = true;
  }

  #remove = (): void => {
    const { host } = this.#parts;
    const before = host.outline;
    // The page around the viewer forgets them too.
    this.#answered('', [this.#name], false, true);
    this.#give(null);
    this.#done('The sections are removed.', '', () => { host.outline = before; }, null);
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
    if (this.#stay) {
      this.#stay = false;
      return;
    }
    this.#asking = null;
    this.#unoffer();
    this.#undo = null;
    this.#copied = false;
    this.#used = false;
    this.state.open = null;
  }
}

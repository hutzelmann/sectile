/*
 * `<sectile-structure>`: the panel that says what the PDF shown cannot give and what the reader
 * can do about it. The viewer draws it among its popovers; it says with events what the reader
 * asked for.
 */
import { titleOf } from './util.js';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { NEEDS, missingNeeds, type PdfFacts } from '../core/features.js';
import type { DocumentModel, RawOutlineItem } from '../core/model.js';
import { NAMES_FROM } from '../core/names.js';
import { askIntro, carried, carryLines, sectionsPrompt, type Carried } from '../core/prompt.js';
import { formatSections, type AskedPdf } from '../core/sections.js';
import type { Judgement } from '../core/sectionscheck.js';
import './ask.js';
import type { ShownAnswer } from './ask.js';
import { legacyCopy } from './clipboard.js';
import type { Misfit } from './missing.js';
import type { ExtensionHost } from './host.js';
import { structureStyles } from './styles/structure.js';

/** What the PDF has instead of sections. */
function bookmarkSentence({ bookmarks, levels, slides }: PdfFacts): string {
  if (bookmarks === 0) return 'It has no bookmarks.';
  if (levels > 1) return 'Its bookmarks form no sections.';
  if (bookmarks === slides) return 'It has a bookmark for every page, all on one level.';
  return `It has ${bookmarks} ${bookmarks === 1 ? 'bookmark' : 'bookmarks'}, all on one level.`;
}

type Choice = 'none' | Carried;

const CHOICES: Record<Choice, string> = {
  none: 'Attach the PDF yourself',
  titles: 'Only the page titles, in the prompt',
  text: 'Only the first words of every page, in the prompt',
};

/** What the reader pasted and asks to see: the entries, and the page count they were read for. */
export interface PastedOutline {
  items: RawOutlineItem[];
  pages: number;
  /** Which block was taken, when it was written for another name. */
  note: string | null;
  /** All that was pasted: it may speak of other PDFs too. */
  text: string;
}

export class SectileStructure extends LitElement {
  static properties = {
    facts: { attribute: false },
    name: { attribute: false },
    model: { attribute: false },
    texts: { attribute: false },
    titles: { attribute: false },
    coming: { attribute: false },
    carry: { state: true },
    given: { attribute: false },
    judged: { attribute: false },
    note: { attribute: false },
    misfit: { attribute: false },
    rows: { attribute: false },
    outline: { attribute: false },
    pdfs: { attribute: false },
    added: { attribute: false },
    only: { attribute: false },
    byHand: { attribute: false },
    ways: { attribute: false },
    back: { attribute: false },
    keeps: { attribute: false },
    changing: { state: true },
    saved: { state: true },
  };

  /** The name of the file the sections were saved as, once they were. */
  declare saved: string | null;
  declare facts: PdfFacts | null;
  /** The file name of the PDF, which the prompt and the answer name. */
  declare name: string;
  declare model: DocumentModel | null;
  /** The text of each slide; null until all is read. */
  declare texts: readonly string[] | null;
  /** Titles read from the slides, by their index; empty until all text is read. */
  declare titles: readonly (string | null)[];
  /** True when titles read from the slides are to be expected once the text is read. */
  declare coming: boolean;
  /** What of the slides the reader chose to put into the prompt. */
  declare carry: Choice;
  /** The headings shown come from a given outline; `pasted` when this panel gave it. */
  declare given: 'pasted' | 'host' | null;
  /** What looks wrong in the outline shown, and what it holds. */
  declare judged: Judgement | null;
  /** Said with the result of a pasted text, such as which block of it was taken. */
  declare note: string | null;
  /** Why the sections shown may not be those of this PDF. */
  declare misfit: Misfit | null;
  /** What installed extensions cannot give for this PDF. */
  declare rows: ReturnType<ExtensionHost['missing']>;
  /** The given outline that is shown. */
  declare outline: RawOutlineItem[] | null;
  /** Several PDFs are shown: the panel asks for the sections of all of them. */
  declare pdfs: readonly AskedPdf[] | null;
  /** Of several PDFs: how many show sections that were given for them. A new answer replaces them. */
  declare added: number;
  /** `others`: only what else a PDF can carry, for "About this PDF". */
  declare only: 'all' | 'others';
  /** The reader can change sections by hand here: a new answer replaces that too, and says so. */
  declare byHand: boolean;
  /** The two ways to sections, by hand and with an assistant, stand in the place of the steps. */
  declare ways: boolean;
  /** The steps were chosen among the two ways: "Back" leads to them again. */
  declare back: boolean;
  /** The page around the viewer keeps the sections, and this sentence says how; null: they are saved here, as a file. */
  declare keeps: string | null;
  /** The reader asked to replace the sections shown. */
  declare changing: boolean;
  /** The pasted text, kept while the panel stays. */
  #text = '';

  constructor() {
    super();
    this.facts = null;
    this.name = '';
    this.model = null;
    this.texts = null;
    this.titles = [];
    this.coming = false;
    this.carry = 'none';
    this.saved = null;
    this.given = null;
    this.judged = null;
    this.note = null;
    this.misfit = null;
    this.rows = [];
    this.outline = null;
    this.pdfs = null;
    this.added = 0;
    this.only = 'all';
    this.byHand = false;
    this.ways = false;
    this.back = false;
    this.keeps = null;
    this.changing = false;
  }

  protected render() {
    const { facts } = this;
    if (this.only === 'others') return facts ? this.#others(facts) : nothing;
    if (this.pdfs) return this.#several(this.pdfs);
    if (!facts) return nothing;
    // Asked to change them: the steps come first, as where there are none yet; what is there is said in one line.
    if (this.given && this.changing) {
      return html`<p data-testid="sections-replace">A new answer replaces the sections shown${this.#lost}.</p>
        ${this.#prompt(facts)}
        ${this.#kept(!this.byHand)}`;
    }
    if (this.given) {
      return html`${this.#result()}
        <div class="actions"><button data-testid="sections-change" @click=${() => { this.changing = true; void this.focusStep(); }}>Other sections with AI</button></div>`;
    }
    const lacking = missingNeeds(facts).includes('sections');
    return html`
      ${lacking ? html`
        <p data-testid="structure-lack"><strong>This PDF has no sections.</strong> ${bookmarkSentence(facts)}
          With sections you get a table of contents, a colour for each chapter, and sections you can collapse.</p>`
        : this.#warnings()}
      ${this.ways ? this.#ways() : html`${this.#back()}${this.#prompt(facts)}`}`;
  }

  /** The two ways to sections, of equal rank, each with what it takes. */
  #ways(): TemplateResult {
    return html`<div class="ways" role="group" aria-label="Two ways to add sections">
      <button data-testid="way-hand" @click=${() => this.#tell('way', 'hand')}><strong>By hand</strong>
        <span>Select a page, start a chapter or section there, type its name. Good for a few headings.</span></button>
      <button data-testid="way-ai" @click=${() => this.#tell('way', 'ai')}><strong>With AI</strong>
        <span>You give a prompt to an assistant of your choice and paste its answer. The PDF, or text from it, is sent there. Good for many pages.</span></button>
    </div>`;
  }

  /** From the steps back to the two ways, where they were chosen there. */
  #back(): TemplateResult | typeof nothing {
    return this.back ? html`<div class="actions"><button class="back" data-testid="ways-back" title="By hand or with AI" @click=${() => this.#tell('way', 'choice')}>‹ Back</button></div>` : nothing;
  }

  /** What a new answer takes with it, where the reader can change sections by hand. */
  get #lost(): string {
    return this.byHand ? ': what you changed in them by hand is lost' : '';
  }

  /** Puts the focus on the step to do, where the steps are shown; on the first of the two ways, or on `way`, where those are. */
  async focusStep(way: 'hand' | 'ai' = 'hand'): Promise<void> {
    await this.updateComplete;
    if (this.ways) this.renderRoot.querySelector<HTMLElement>(`[data-testid="way-${way}"]`)?.focus();
    else await this.renderRoot.querySelector('sectile-ask')?.focusStep();
  }

  /** Slides with a title of their own or one read from them: counted as the prompt holds them, so that both numbers agree. */
  get #titled(): number {
    return this.model ? carryLines('titles', this.model, [], this.titles).filter((line) => line.includes(' ')).length : 0;
  }

  /**
   * The choices offered, by what the PDF holds and what is read of it. What can only be chosen
   * once the text is read is there from the start, so that nothing moves under the pointer.
   */
  #choices({ leaves, slides }: PdfFacts): { value: Choice; ready: boolean }[] {
    const own = leaves * 2 >= slides;
    const titles = own || (this.texts ? this.#titled * 2 >= slides : this.coming);
    return [
      { value: 'none', ready: true },
      { value: 'text', ready: !!this.texts },
      ...(titles ? [{ value: 'titles' as const, ready: own || !!this.texts }] : []),
    ];
  }

  /** The prompt for the choice made, and the sentence about what of the PDF it holds. */
  #asked(facts: PdfFacts, choice: Choice): { prompt: string; holds: string } {
    const pdf = { name: this.name, facts };
    if (choice === 'none') return { prompt: sectionsPrompt([pdf]), holds: carried(choice) };
    const lines = carryLines(choice, this.model!, this.texts ?? [], this.titles);
    const fromSlides = this.model!.frames.some((frame) => titleOf(frame, this.titles) !== frame.title);
    return { prompt: sectionsPrompt([{ ...pdf, lines }], { has: 'text', carried: choice }), holds: carried(choice, lines, fromSlides) };
  }

  #prompt(facts: PdfFacts): TemplateResult {
    const choices = this.#choices(facts);
    const choice = choices.some(({ value, ready }) => ready && value === this.carry) ? this.carry : 'none';
    const { prompt, holds } = this.#asked(facts, choice);
    return html`
      <p class="quiet">${askIntro()}</p>
      <sectile-ask .prompt=${prompt} .pdfs=${[{ name: this.name, pages: facts.pages, slides: facts.slides, added: this.given !== null }]} .attach=${choice === 'none'} .choice=${choices.length > 1} .text=${this.#text}
        @copied=${(event: CustomEvent<boolean>) => this.#tell('asked', event.detail)}
        @show=${(event: CustomEvent<ShownAnswer>) => this.#show(facts, event.detail)}>
        <div slot="holds">
          <fieldset>
            <legend>What the assistant gets</legend>
            ${choices.map(({ value, ready }) => html`
              <label><input type="radio" name="carry" data-testid="carry-${value}" .checked=${value === choice} ?disabled=${!ready}
                @change=${() => { this.carry = value; }} /> <span>${CHOICES[value]}${value === 'titles' && ready ? ` (${this.#titled} of ${facts.slides} have one)` : ''}${value === 'none'
                  ? html` <span class="recommended">Recommended</span>` : nothing}</span></label>`)}
          </fieldset>
          ${choice === 'none' ? nothing : html`<p class="quiet" data-testid="names-from">${NAMES_FROM[choice]}</p>
          <p class="quiet" data-testid="prompt-carries">${holds}</p>`}
        </div>
      </sectile-ask>`;
  }

  /** The same steps for several PDFs: one prompt with their names and page counts, one answer for all. */
  #several(pdfs: readonly AskedPdf[]): TemplateResult {
    const of = this.added === pdfs.length ? 'these PDFs' : `${this.added} of these ${pdfs.length} PDFs`;
    if (this.ways) {
      const lacking = pdfs.filter((pdf) => !pdf.added && !pdf.sectioned).length;
      return html`<p data-testid="structure-lack"><strong>${lacking === pdfs.length ? 'These PDFs have' : `${lacking} of these ${pdfs.length} PDFs ${lacking === 1 ? 'has' : 'have'}`} no sections.</strong>
        With sections you get a table of contents, and sections you can collapse.</p>${this.#ways()}`;
    }
    return html`${this.#back()}
      ${this.added === 0 ? html`<p>Chapters and sections for these PDFs: a table of contents, and sections you can collapse.</p>` : html`
        <p data-testid="sections-replace">A new answer replaces the added sections of the PDFs it names${this.#lost}.</p>`}
      <p class="quiet">${askIntro(true)}</p>
      <sectile-ask .prompt=${sectionsPrompt(pdfs.map(({ name, pages, sectioned }) => ({ name, facts: { pages }, sectioned })))} .pdfs=${pdfs} .text=${this.#text}
        @copied=${(event: CustomEvent<boolean>) => this.#tell('asked', event.detail)}
        @show=${(event: CustomEvent<ShownAnswer>) => {
          this.#text = event.detail.text;
          this.#tell('answers', event.detail);
        }}></sectile-ask>
      ${this.added === 0 ? nothing : html`
        <p class="quiet">The sections of ${of} were added; they are not in the PDFs.</p>
        <div class="actions"><button data-testid="sections-remove" @click=${() => this.#tell('remove', null)}>Remove the added sections${this.added > 1 ? ` of ${this.added === 2 ? 'both' : `all ${this.added}`} PDFs` : ''}</button></div>`}`;
  }

  /** Copies a prompt an extension wrote. */
  async #copy(text: string): Promise<void> {
    let copied = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      copied = legacyCopy(text, this.renderRoot as ShadowRoot);
    }
    this.#tell('say', copied ? 'Copied' : 'The browser did not allow it: select the text and copy it.');
  }

  /** Says what the reader asked for. */
  #tell(name: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail }));
  }

  /** Asked to change sections that are shown: the steps begin anew, with nothing copied and nothing pasted. What was pasted stays while the answer can still be taken back or added again. */
  fresh(): void {
    this.#text = '';
    const ask = this.renderRoot.querySelector('sectile-ask');
    if (ask) Object.assign(ask, { copied: false, text: '' });
    this.requestUpdate();
  }

  #show(facts: PdfFacts, { text, fits: [fit] }: ShownAnswer): void {
    this.#text = text;
    this.changing = false;
    if (fit) this.#tell('outline', { items: fit.items, note: fit.note, pages: facts.pages, text } satisfies PastedOutline);
  }

  /** What the given outline holds, what looks wrong in it, and the ways on from it. */
  #result(): TemplateResult {
    return html`
      <p data-testid="sections-result" role="status">${this.judged?.summary}</p>
      ${this.note === null ? nothing : html`<p data-testid="sections-note">${this.note}</p>`}
      ${this.#warnings()}
      ${this.#misfit()}
      ${this.#kept(true)}`;
  }

  /** Where the sections shown come from and how they are kept; with `remove` the way to take them away, where no other place offers it. */
  #kept(remove: boolean): TemplateResult {
    // Where the reader can change them by hand, a file is not the only place they come from.
    const from = this.given === 'pasted' ? 'come from the text you pasted' : this.byHand ? 'were added or changed here' : 'come from a sections file';
    return html`
      <p class="quiet" data-testid="sections-kept">The sections shown ${from}. They are not in the PDF${this.keeps === null
        ? ' and sectile keeps nothing: save them as a file and add that file next time, together with the PDF.' : `. ${this.keeps}`}</p>
      ${this.keeps === null || remove ? html`<div class="actions">
        ${this.keeps === null ? html`<button class="primary" data-testid="sections-save" @click=${() => this.#save()}>Save as file</button>` : nothing}
        ${remove ? html`<button data-testid="sections-remove" @click=${() => this.#tell('remove', null)}>Remove sections</button>` : nothing}
      </div>` : nothing}
      ${this.keeps === null ? html`<p class="quiet" role="status" data-testid="sections-saved">${this.saved ? `Saved as “${this.saved}”. Add it next time together with the PDF.` : ''}</p>` : nothing}`;
  }

  /** Downloads the outline shown as a sections file, named after the PDF. */
  #save(): void {
    const file = formatSections({ files: [{ file: this.name, pages: this.facts!.pages, items: this.outline! }] });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([file], { type: 'text/plain' }));
    link.download = `${this.name.replace(/\.pdf$/i, '')}.sections.txt`;
    link.click();
    this.saved = link.download;
    // The download may still be reading the address.
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }

  #misfit(): TemplateResult | typeof nothing {
    const { misfit } = this;
    if (!misfit) return nothing;
    return html`
      <div class="warnings" data-testid="sections-misfit">
        <p>${misfit.sentence}</p>
        ${misfit.pages.length === 0 ? nothing : html`<p>${misfit.pages.length === 1 ? 'Page' : 'Pages'} ${misfit.pages.join(', ')}.</p>`}
        ${misfit.shift === null ? nothing : html`
          <button data-testid="sections-shift" @click=${() => this.#tell('shift', null)}>Shift by ${misfit.shift}</button>`}
      </div>`;
  }

  #warnings(): TemplateResult | typeof nothing {
    const warnings = this.judged?.warnings ?? [];
    return warnings.length === 0 ? nothing : html`
      <ul class="warnings" data-testid="sections-warnings">${warnings.map((warning) => html`<li>${warning}</li>`)}</ul>`;
  }

  /** The other things the PDF cannot give: it is information about the PDF. */
  #others(facts: PdfFacts): TemplateResult | typeof nothing {
    const needs = missingNeeds(facts).filter((need) => need !== 'sections');
    if (needs.length === 0 && this.rows.length === 0) return nothing;
    return html`
      <details data-testid="structure-others">
        <summary>What else a PDF can carry</summary>
        <ul>${needs.map((need) => html`
          <li><strong>${NEEDS[need].name}</strong>: ${NEEDS[need].gives}. ${NEEDS[need].holds}</li>`)}
        ${this.rows.flatMap(({ id, features }) => features.map(({ name, why, prompt }) => html`
          <li data-ext=${id}><strong>${id}</strong>: ${name}. ${why}
            ${prompt ? html`<button data-testid="ext-prompt-copy" @click=${() => this.#copy(prompt())}>Copy prompt</button>` : nothing}</li>`))}</ul>
      </details>`;
  }

  static styles = structureStyles;
}

customElements.define('sectile-structure', SectileStructure);

declare global {
  interface HTMLElementTagNameMap {
    'sectile-structure': SectileStructure;
  }
}

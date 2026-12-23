/*
 * `<sectile-structure>`: the panel that says what the PDF shown cannot give and what the reader
 * can do about it. The viewer draws it among its popovers; it says with events what the reader
 * asked for.
 */
import { titleOf } from './util.js';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { NEEDS, missingNeeds, type PdfFacts } from '../core/features.js';
import type { DocumentModel, RawOutlineItem } from '../core/model.js';
import { carried, carryLines, sectionsPrompt, type Carried } from '../core/prompt.js';
import { blockFor, formatSections, outlineOf, parseSections, versionProblem } from '../core/sections.js';
import type { Judgement } from '../core/sectionscheck.js';
import { legacyCopy } from './clipboard.js';
import type { Misfit } from './missing.js';
import type { ExtensionHost } from './host.js';
import { structureStyles } from './styles/structure.js';

/** What the PDF has instead of sections. */
function bookmarkSentence({ bookmarks, levels, slides }: PdfFacts): string {
  if (bookmarks === 0) return 'It has no bookmarks.';
  if (levels > 1) return 'Its bookmarks form no sections.';
  if (bookmarks === slides) return 'It has a bookmark for every slide, all on one level.';
  return `It has ${bookmarks} ${bookmarks === 1 ? 'bookmark' : 'bookmarks'}, all on one level.`;
}

type Choice = 'none' | Carried;

const CHOICES: Record<Choice, string> = {
  none: 'The PDF: I attach it there',
  titles: 'Only the slide titles, in the prompt',
  text: 'Only the first words of every slide, in the prompt',
};

/** What the reader pasted and asks to see: the entries, and the page count they were read for. */
export interface PastedOutline {
  items: RawOutlineItem[];
  pages: number;
  /** Which block was taken, when it was written for another name. */
  note: string | null;
}

/** The outline a pasted text gives for this PDF, or what is wrong with it. */
function readPasted(text: string, name: string, { pages, slides }: PdfFacts): { items: RawOutlineItem[]; note: string | null } | { problems: string[] } {
  const file = parseSections(text);
  const version = versionProblem(file);
  if (version) return { problems: [version.message] };
  // A text without an entry has no block: it is told what a line looks like.
  const chosen = file.files.length === 0
    ? { block: { file: null, pages: null, title: null, lines: [] }, note: null }
    : blockFor(file, { name, pages });
  if (!chosen.block) return { problems: [chosen.why] };
  const { items, problems } = outlineOf(chosen.block, { pages, slides });
  return problems.length > 0 ? { problems: problems.map(({ message }) => message) } : { items, note: chosen.note };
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
    problems: { state: true },
  };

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
  /** Why the pasted text is not shown. */
  declare problems: readonly string[];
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
    this.given = null;
    this.judged = null;
    this.note = null;
    this.misfit = null;
    this.rows = [];
    this.outline = null;
    this.problems = [];
  }

  protected render() {
    const { facts } = this;
    if (!facts) return nothing;
    if (this.given) return html`<h2>Sections for this PDF</h2>${this.#result()}${this.#others(facts, false)}`;
    const lacking = missingNeeds(facts).includes('sections');
    // Sections of the PDF's own that look wrong can be replaced the same way.
    const remedy = lacking || (this.judged?.warnings.length ?? 0) > 0;
    return html`
      <h2>Sections for this PDF</h2>
      ${lacking ? html`
        <p data-testid="structure-lack"><strong>This PDF has no sections.</strong> ${bookmarkSentence(facts)}
          With sections you get a table of contents, a colour for each chapter, sections that fold, and numbers per chapter.</p>`
        : this.#warnings()}
      ${remedy ? html`${this.#prompt(facts)}${this.#paste(facts)}` : nothing}
      ${this.#others(facts, !remedy)}`;
  }

  /** Slides with a title of their own or one read from them. */
  get #titled(): number {
    return this.model?.frames.filter((frame) => titleOf(frame, this.titles)).length ?? 0;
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
      ...(titles ? [{ value: 'titles' as const, ready: own || !!this.texts }] : []),
      { value: 'text', ready: !!this.texts },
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
      <p>An AI assistant can work ${missingNeeds(facts).includes('sections') ? 'them' : 'sections'} out. sectile does not contact one: copy the prompt, give it to an assistant, and paste its
        answer below. The PDF is not changed.</p>
      <fieldset>
        <legend>What the assistant gets</legend>
        ${choices.map(({ value, ready }) => html`
          <label><input type="radio" name="carry" data-testid="carry-${value}" .checked=${value === choice} ?disabled=${!ready}
            @change=${() => { this.carry = value; }} /> ${CHOICES[value]}${value === 'titles' && ready ? ` (${this.#titled} titles)` : ''}</label>`)}
      </fieldset>
      <p class="quiet" data-testid="prompt-carries">${holds}</p>
      <textarea class="prompt" data-testid="prompt" aria-label="The prompt" readonly rows="7" .value=${prompt}></textarea>
      <button class="primary" data-testid="prompt-copy" @click=${() => this.#copy(prompt)}>Copy prompt</button>`;
  }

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

  #paste(facts: PdfFacts): TemplateResult {
    return html`
      <label class="stacked" for="pasted">Paste the answer</label>
      <textarea id="pasted" data-testid="sections-text" rows="5" spellcheck="false" .value=${this.#text}
        placeholder=${'sectile: 1\nfile: …\npages: …\n1 First chapter\n  2 First section'}
        @input=${(event: Event) => { this.#text = (event.target as HTMLTextAreaElement).value; }}></textarea>
      <div class="actions">
        <button class="primary" data-testid="sections-show" @click=${() => this.#show(facts)}>Show sections</button>
        <span class="quiet">or add a sections file together with the PDF</span>
      </div>
      ${this.problems.length === 0 ? nothing : html`
        <ul class="problems" data-testid="sections-problems" role="alert">${this.problems.map((problem) => html`<li>${problem}</li>`)}</ul>`}`;
  }

  #show(facts: PdfFacts): void {
    const read = readPasted(this.#text, this.name, facts);
    this.problems = 'problems' in read ? read.problems : [];
    if ('items' in read) this.#tell('outline', { ...read, pages: facts.pages } satisfies PastedOutline);
  }

  /** What the given outline holds, what looks wrong in it, and the ways on from it. */
  #result(): TemplateResult {
    const from = this.given === 'pasted' ? 'from the text you pasted' : 'with the PDF, from outside it';
    return html`
      <p data-testid="sections-result" role="status">${this.judged?.summary}</p>
      ${this.note === null ? nothing : html`<p data-testid="sections-note">${this.note}</p>`}
      ${this.#warnings()}
      ${this.#misfit()}
      <p class="quiet">These sections come ${from}. They are not in the PDF and sectile keeps nothing: save them as a file and add
        that file next time, together with the PDF.</p>
      <div class="actions">
        <button class="primary" data-testid="sections-save" @click=${() => this.#save()}>Save as file</button>
        <button data-testid="sections-remove" @click=${() => this.#tell('remove', null)}>Remove</button>
      </div>`;
  }

  /** Downloads the outline shown as a sections file, named after the PDF. */
  #save(): void {
    const file = formatSections({ files: [{ file: this.name, pages: this.facts!.pages, items: this.outline! }] });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([file], { type: 'text/plain' }));
    link.download = `${this.name.replace(/\.pdf$/i, '')}.sections.txt`;
    link.click();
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

  /** The other things the PDF cannot give, closed at first where there is more to read above. */
  #others(facts: PdfFacts, open: boolean): TemplateResult | typeof nothing {
    const needs = missingNeeds(facts).filter((need) => need !== 'sections');
    if (needs.length === 0 && this.rows.length === 0) return nothing;
    return html`
      <details data-testid="structure-others" ?open=${open}>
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

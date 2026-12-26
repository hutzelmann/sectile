/*
 * `<sectile-ask>`: the way to sections through an AI assistant, as three steps in one place:
 * copy the prompt, paste it into the assistant, paste the answer here. The step to do next
 * stands out. What is pasted is checked at once; `show` says what of it fits. The viewer shows
 * the element for one PDF and for several, a page for the PDFs it lists.
 */
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { BETTER_NAMES, repeatedNames } from '../core/names.js';
import { answerSummary, mendSentence, readAnswer, type Answer, type AskedPdf } from '../core/sections.js';
import { legacyCopy } from './clipboard.js';
import { askStyles } from './styles/ask.js';
import { theme } from './theme.js';

/** Detail of `show`: the text pasted, and what of it fits which PDF. */
export interface ShownAnswer extends Answer { text: string }

export class SectileAsk extends LitElement {
  static properties = {
    prompt: { attribute: false },
    pdfs: { attribute: false },
    attach: { type: Boolean },
    choice: { type: Boolean },
    text: { attribute: false },
    copied: { state: true },
    refused: { state: true },
    mended: { state: true },
    named: { state: true },
  };

  /** The prompt that is copied. */
  declare prompt: string;
  /** The PDFs the prompt asks about. */
  declare pdfs: readonly AskedPdf[];
  /** The PDFs go to the assistant with the prompt; else the prompt holds what it needs. */
  declare attach: boolean;
  /** The reader can choose that the prompt carries text of the PDF instead. */
  declare choice: boolean;
  /** What stands in the box. */
  declare text: string;
  declare copied: boolean;
  /** The browser did not copy: the prompt is shown to be selected. */
  declare refused: boolean;
  /** The sentence for the assistant was copied. */
  declare mended: boolean;
  /** The sentence that asks for better names was copied. */
  declare named: boolean;

  constructor() {
    super();
    this.prompt = '';
    this.pdfs = [];
    this.attach = true;
    this.choice = false;
    this.text = '';
    this.copied = false;
    this.refused = false;
    this.mended = false;
    this.named = false;
  }

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('focus', this.#back);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('focus', this.#back);
  }

  /** Back from the assistant: the box is ready for the answer. */
  #back = (): void => {
    if (this.copied && this.text.trim() === '' && this.getClientRects().length > 0) this.#box?.focus({ preventScroll: true });
  };

  /** Puts the focus on the step to do: the button that copies, or the box once that is done. */
  async focusStep(): Promise<void> {
    await this.updateComplete;
    (this.copied ? this.#box : this.renderRoot.querySelector<HTMLElement>('[data-testid="prompt-copy"]'))?.focus({ preventScroll: true });
  }

  get #box(): HTMLTextAreaElement | null {
    return this.renderRoot.querySelector('textarea#pasted');
  }

  protected willUpdate(changed: PropertyValues): void {
    // Another prompt has not been copied yet.
    if (changed.has('prompt') && changed.get('prompt') !== undefined && changed.get('prompt') !== '') this.copied = false;
    if (changed.has('text')) this.mended = this.named = false;
  }

  /** What the text in the box gives the PDFs; null while the box is empty. */
  get #read(): Answer | null {
    return this.text.trim() === '' ? null : readAnswer(this.text, this.pdfs);
  }

  protected render() {
    const several = this.pdfs.length > 1;
    const pdfs = several ? `the ${this.pdfs.length} PDFs` : 'the PDF';
    const read = this.#read;
    // The step to do next: copy, then carry it over, then the answer.
    const now = read ? 3 : this.copied ? 2 : 1;
    // A tick says what was done: an answer pasted without the prompt copied here ticks nothing.
    const step = (n: number) => (n === now ? 'now' : n < now && this.copied ? 'done' : '');
    return html`
      <ol>
        <li class=${step(1)} data-testid="step-1" aria-current=${now === 1 ? 'step' : nothing}>
          <strong>Copy the prompt</strong>
          <slot name="holds"></slot>
          <div class="actions">
            <button class=${now === 1 ? 'primary' : ''} data-testid="prompt-copy" @click=${() => this.#copy()}>${this.copied ? 'Copied' : 'Copy prompt'}</button>
            <span class="quiet" role="status" data-testid="prompt-copied">${this.copied ? 'It is in the clipboard.' : ''}</span>
          </div>
          ${this.refused ? html`<p class="problems" role="alert">The browser did not allow it: select the text below and copy it.</p>` : nothing}
          <details ?open=${this.refused}>
            <summary>Read the prompt</summary>
            <textarea class="prompt" data-testid="prompt" aria-label="The prompt" readonly rows="7" .value=${this.prompt}></textarea>
          </details>
        </li>
        <li class=${step(2)} data-testid="step-2" aria-current=${now === 2 ? 'step' : nothing}>
          <strong>Paste it into an AI chat assistant you use</strong>
          <span data-testid="step-attach">${this.attach
            ? `Attach ${pdfs} there too. ${several ? 'They are' : 'It is'} sent to the assistant and may leave your device.`
            : `Do not attach ${pdfs}: the prompt holds what the assistant needs. That text is sent to the assistant and may leave your device.`}</span>
        </li>
        <li class=${step(3)} data-testid="step-3" aria-current=${now === 3 ? 'step' : nothing}>
          <label for="pasted">Paste the answer here</label>
          <textarea id="pasted" data-testid="sections-text" rows="4" spellcheck="false" .value=${this.text}
            placeholder="Paste the assistant's whole answer. It is checked at once."
            @input=${(event: Event) => { this.text = (event.target as HTMLTextAreaElement).value; }}></textarea>
          ${read ? this.#feedback(read) : nothing}
        </li>
      </ol>`;
  }

  /** What the pasted text gives, what of it does not fit and how to mend it. */
  #feedback(read: Answer) {
    const found = answerSummary(read, this.pdfs);
    // Sections that were given before are replaced, and the button says so.
    const replaces = read.fits.some((fit) => this.pdfs.find((pdf) => pdf.name === fit.name)?.added);
    return html`
      ${found === null ? nothing : html`
        <div class="found" data-testid="answer-found">
          <span role="status">${found}</span>
          <button class="primary" data-testid="sections-show" @click=${() => this.#show(read)}>${read.fits.length === 0 ? 'Add these titles' : replaces ? 'Replace the sections' : 'Add these sections'}</button>
        </div>`}
      ${found === null && read.problems.length === 0 ? html`<p class="quiet" role="status" data-testid="answer-none">The answer names no chapters or sections.</p>` : nothing}
      ${read.warnings.length === 0 ? nothing : html`
        <ul class="warnings" data-testid="answer-warnings" role="status">${read.warnings.map((warning) => html`<li>${warning}</li>`)}</ul>`}
      ${this.#repeats(read)}
      ${read.problems.length === 0 ? nothing : html`
        <div class="problems" data-testid="sections-problems" role="alert">
          ${found === null ? nothing : html`<p>The rest does not fit yet. Add what fits now, or have it mended first:</p>`}
          <ul>${read.problems.map((problem) => html`<li>${problem}</li>`)}</ul>
          ${this.attach && this.choice && read.fits.length === 0
            ? html`<p data-testid="answer-unread">If the assistant could not read the PDF, choose in step 1 that the prompt carries the text, and copy it again.</p>` : nothing}
          <div class="mend">
            <span>To send to the assistant:</span>
            <q data-testid="mend-text">${mendSentence(read.problems)}</q>
            <button data-testid="mend-copy" @click=${() => this.#mend(read)}>${this.mended ? 'Copied' : 'Copy for the assistant'}</button>
          </div>
        </div>`}`;
  }

  /** Names that repeat in what fits: said once, with a sentence that asks the assistant for better ones. */
  #repeats(read: Answer) {
    const finding = read.fits.map((fit) => repeatedNames(fit.items).finding).find((each) => each !== null);
    if (!finding) return nothing;
    return html`
      <div class="warnings names" data-testid="answer-names" role="status">
        <span>${finding} You can add the sections as they are.</span>
        <button data-testid="names-copy" @click=${async () => { this.named = await this.#write(BETTER_NAMES); }}>${this.named ? 'Copied' : 'Copy the request for better names'}</button>
      </div>`;
  }

  async #write(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return legacyCopy(text, this.renderRoot as ShadowRoot);
    }
  }

  async #copy(): Promise<void> {
    const copied = await this.#write(this.prompt);
    this.copied = copied;
    this.refused = !copied;
    this.dispatchEvent(new CustomEvent('copied', { detail: copied }));
  }

  async #mend(read: Answer): Promise<void> {
    this.mended = await this.#write(mendSentence(read.problems));
  }

  #show(read: Answer): void {
    this.dispatchEvent(new CustomEvent<ShownAnswer>('show', { detail: { text: this.text, ...read } }));
  }

  static styles = [theme, askStyles];
}

customElements.define('sectile-ask', SectileAsk);

declare global {
  interface HTMLElementTagNameMap {
    'sectile-ask': SectileAsk;
  }
}

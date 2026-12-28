/*
 * The dialog that asks an assistant for tags: the reader copies a prompt, gives it to a chat
 * assistant they use, and pastes the answer, which adds tags and changes nothing else.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { ASK_STEP, askIntro, askSends, carryLines } from '../core/prompt.js';
import { readTagAnswer, tagAnswerSummary, tagsPrompt, wantedTags, type TagAnswer } from '../core/tagprompt.js';
import type { Deck } from '../viewer/extension.js';
import type { TagWork } from './tags.js';

/** What the dialog holds while it is open, and from one opening to the next. */
interface Ask {
  /** The tags wanted, as typed; empty: the assistant proposes. */
  wanted: string;
  /** What the assistant gets: the PDF from the reader, or the first words of every page in the prompt. */
  carry: 'none' | 'text';
  /** The text of every slide, once read. */
  texts: readonly string[] | null;
  copied: boolean;
  refused: boolean;
  /** The answer pasted. It stays while the dialog is closed, until its tags are added or another PDF is shown. */
  text: string;
  /** The PDFs the answer was pasted for. */
  pdfs: string;
}

const asks = new WeakMap<TagWork, Ask>();

function askOf(work: TagWork): Ask {
  let ask = asks.get(work);
  if (!ask) asks.set(work, ask = { wanted: '', carry: 'none', texts: null, copied: false, refused: false, text: '', pdfs: '' });
  return ask;
}

/** Opens the dialog; the text of the pages is read for the choice that carries it. */
export function showAsk(work: TagWork): void {
  const ask = askOf(work);
  const { deck, ctx } = work.edit;
  if (!deck) return;
  const pdfs = deck.sources.map((source) => source.url).join('\n');
  if (ask.pdfs !== pdfs) Object.assign(ask, { pdfs, copied: false, text: '' });
  ask.refused = false;
  ask.texts = null;
  work.open = false;
  work.asking = true;
  work.focus = 'ask';
  void deck.texts().then((texts) => {
    if (!work.asking || work.edit.deck?.model.frames.length !== texts.length) return;
    ask.texts = texts;
    ctx?.refresh();
  }, () => {});
  ctx?.refresh();
}

function closeAsk(work: TagWork): void {
  if (!work.asking) return;
  work.asking = false;
  work.focus = 'button';
  work.edit.ctx?.refresh();
}

/** The prompt for the tags wanted and for what the assistant gets. */
function promptOf(deck: Deck, ask: Ask): string {
  const text = ask.carry === 'text' && ask.texts !== null;
  const pdfs = deck.sources.map((source, at) => {
    // The text of the deck's slides that are of this PDF, in the order of its own.
    const texts = text ? deck.model.frames.filter((frame) => frame.source === at).map((frame) => ask.texts![frame.index] ?? '') : [];
    return {
      name: source.name, facts: { pages: source.pages }, chapters: source.model.chapters.map((chapter) => chapter.title),
      ...(text ? { lines: carryLines('text', source.model, texts) } : {}),
    };
  });
  return tagsPrompt(pdfs, { has: text ? 'text' : 'pdfs', wanted: wantedTags(ask.wanted), inUse: deck.model.tags.map((tag) => tag.label) });
}

function readOf(deck: Deck, ask: Ask): TagAnswer | null {
  if (ask.text.trim() === '') return null;
  return readTagAnswer(ask.text, deck.sources.map((source) => ({ name: source.name, pages: source.pages, headings: source.model.headings.map((heading) => heading.title) })));
}

async function copy(work: TagWork, prompt: string, event: Event): Promise<void> {
  const ask = askOf(work);
  const dialog = (event.currentTarget as HTMLElement).closest('dialog');
  try {
    await navigator.clipboard.writeText(prompt);
    ask.copied = true;
    ask.refused = false;
  } catch {
    // Without the clipboard the prompt is shown selected, to be copied by hand.
    ask.refused = true;
    const area = dialog?.querySelector<HTMLTextAreaElement>('.tag-prompt');
    dialog?.querySelector('details')?.setAttribute('open', '');
    area?.focus();
    area?.select();
  }
  work.edit.ctx?.refresh();
}

function feedback(work: TagWork, read: TagAnswer): TemplateResult {
  const summary = tagAnswerSummary(read);
  return html`
    ${summary === null ? nothing : read.fits.length === 0 ? html`<p class="quiet" role="status" data-testid="tag-answer-fits">${summary}</p>` : html`
      <div class="tag-found"><span role="status" data-testid="tag-answer-fits">${summary}</span>
        <button class="primary" data-testid="tag-answer-add" @click=${() => { Object.assign(askOf(work), { copied: false, text: '' }); work.merge(read); }}>Use these tags</button></div>`}
    ${read.warnings.length > 0 ? html`<ul class="tag-warnings" data-testid="tag-answer-warnings">${read.warnings.map((warning) => html`<li>${warning}</li>`)}</ul>` : nothing}
    ${read.problems.length > 0 ? html`<ul class="tag-problems" role="alert" data-testid="tag-answer-problems">${read.problems.map((problem) => html`<li>${problem}</li>`)}</ul>` : nothing}`;
}

/** What the assistant is to look for and what it gets: said in the first step, where the prompt is made of it. */
function wanted(deck: Deck, ask: Ask, set: (change: Partial<Ask>) => void): TemplateResult {
  const several = deck.sources.length > 1;
  return html`
      <label class="tag-wanted-label" for="tag-wanted">Tags you want <span class="quiet">(leave empty and the assistant proposes a few)</span></label>
      <input id="tag-wanted" class="tag-wanted" data-testid="tag-wanted" placeholder="example, exercise, definition" autocomplete="off" .value=${ask.wanted}
        @input=${(event: Event) => set({ wanted: (event.target as HTMLInputElement).value })} />
      <fieldset>
        <legend>What the assistant gets</legend>
        <label><input type="radio" name="tag-carry" data-testid="tag-carry-none" .checked=${ask.carry === 'none' || !ask.texts}
          @change=${() => set({ carry: 'none' })} /> <span>Attach the ${several ? 'PDFs' : 'PDF'} yourself <span class="recommended">Recommended</span></span></label>
        <label><input type="radio" name="tag-carry" data-testid="tag-carry-text" .checked=${ask.carry === 'text' && !!ask.texts} ?disabled=${!ask.texts}
          @change=${() => set({ carry: 'text' })} /> <span>Only the first words of every page, in the prompt</span></label>
      </fieldset>`;
}

function steps(work: TagWork, deck: Deck, ask: Ask, set: (change: Partial<Ask>) => void, refresh: () => void): TemplateResult {
  const prompt = promptOf(deck, ask);
  const read = readOf(deck, ask);
  const attach = !(ask.carry === 'text' && ask.texts !== null);
  const now = read ? 3 : ask.copied ? 2 : 1;
  const step = (n: number) => (n === now ? 'now' : n < now && ask.copied ? 'done' : '');
  return html`<ol>
    <li class=${step(1)} data-testid="tag-step-1">
      <strong>Copy the prompt</strong>
      ${wanted(deck, ask, set)}
      <div class="tag-ask-actions">
        <button class=${now === 1 ? 'primary' : ''} data-testid="tag-prompt-copy" @click=${(event: Event) => void copy(work, prompt, event)}>${ask.copied ? 'Copied' : 'Copy prompt'}</button>
        <span class="quiet" role="status">${ask.copied ? 'It is in the clipboard.' : ''}</span>
      </div>
      ${ask.refused ? html`<p class="tag-problems" role="alert">The browser did not allow it: select the text below and copy it.</p>` : nothing}
      <details><summary>Read the prompt</summary>
        <textarea class="tag-prompt" data-testid="tag-prompt" aria-label="The prompt" readonly rows="7" .value=${prompt}></textarea></details>
    </li>
    <li class=${step(2)} data-testid="tag-step-2"><strong>${ASK_STEP}</strong>
      <span data-testid="tag-step-attach">${askSends(attach, deck.sources.length)}</span></li>
    <li class=${step(3)} data-testid="tag-step-3">
      <label for="tag-answer"><strong>Paste the answer here</strong></label>
      <textarea id="tag-answer" data-testid="tag-answer" rows="4" spellcheck="false" .value=${ask.text}
        placeholder="Paste the assistant's whole answer. It is checked at once."
        @input=${(event: Event) => { ask.text = (event.target as HTMLTextAreaElement).value; refresh(); }}></textarea>
      <p class="quiet" data-testid="tag-may-miss">An answer may miss pages. Add them by hand.</p>
      ${read ? feedback(work, read) : nothing}
    </li>
  </ol>`;
}

const CROSS = '<svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

type Sections = HTMLElement & { sectionsOffer?: string | null; openSections?(change?: boolean): boolean };

/** The dialog, in the shape of the one for sections; shown as a modal once it is drawn. */
export function askDialog(work: TagWork): TemplateResult | typeof nothing {
  const { deck, ctx } = work.edit;
  if (!deck) return nothing;
  const ask = askOf(work);
  const refresh = () => ctx?.refresh();
  const set = (change: Partial<Ask>) => {
    Object.assign(ask, change, { copied: false });
    refresh();
  };
  const element = ctx?.element as Sections | undefined;
  const toSections = () => {
    closeAsk(work);
    element?.openSections?.(true);
  };
  // What is typed in the dialog is not a key of the viewer.
  return html`<dialog class="tag-ask assist-dialog" data-testid="tag-ask" aria-labelledby="tag-ask-title" @close=${() => closeAsk(work)}
    @click=${(event: Event) => { if (event.target === event.currentTarget) closeAsk(work); }}
    @keydown=${(event: KeyboardEvent) => event.stopPropagation()}>
    <h2 id="tag-ask-title">Add tags with an assistant</h2>
    ${element?.sectionsOffer ? html`<div class="ask-kinds" role="group" aria-label="What the assistant writes">
      <button aria-pressed="false" data-testid="ask-sections" @click=${toSections}>Sections</button>
      <button aria-pressed="true" data-testid="ask-tags">Tags</button>
    </div>` : nothing}
    <p class="quiet">${askIntro(deck.sources.length > 1)} An answer adds tags and takes none away.</p>
    ${steps(work, deck, ask, set, refresh)}
    <button class="dialog-close" data-testid="tag-ask-close" aria-label="Close" title="Close" @click=${() => closeAsk(work)}>${unsafeHTML(CROSS)}</button>
  </dialog>`;
}

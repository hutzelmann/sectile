import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import type { Pages } from '../../pdf/joined.js';
import { pageIfAny } from '../pages.js';
import { cardWord, headingPath, type DocumentModel, type Frame } from '../../core/model.js';
import { titleOf } from '../util.js';
import { isField } from '../lightboxkeys.js';
import type { ThumbnailSource } from '../../pdf/thumbs.js';
import { icons } from '../icons.js';
import type { Deck, LightboxPart } from '../extension.js';
import { adoptSheets } from '../host.js';
import type { LightboxPosition, LinkBox } from '../lightbox.types.js';
import { fillParts, offerKey, otherPicture, partElements, slideClasses } from '../lightboxparts.js';

export type { LightboxPosition };

import { lightboxStyles } from './lightbox.styles.js';
import { theme } from '../theme.js';
import { SlidePicture } from './picture.js';
import { Presentation } from './present.js';
import { SlideText } from './text.js';
import type { LightboxView, OtherSlide } from './view.js';

/** The element as its parts see it: its properties, and what of it is private. */
function viewOf(element: SectileLightbox, inner: {
  stage(): HTMLElement | null;
  dialog(): HTMLDialogElement | null;
  frame(): Frame | null;
  presenting(): boolean;
  picture(): OtherSlide | null;
  shownPicture(): LightboxView['shownPicture'];
  go: LightboxView['go'];
  neighbour: LightboxView['neighbour'];
}): LightboxView {
  return {
    get root() { return element.renderRoot; },
    get stage() { return inner.stage(); },
    get dialog() { return inner.dialog(); },
    get model() { return element.model; },
    get doc() { return element.doc; },
    get thumbs() { return element.thumbs; },
    get position() { return element.position; },
    get order() { return element.order; },
    get frame() { return inner.frame(); },
    get presenting() { return inner.presenting(); },
    get picture() { return inner.picture(); },
    get shownPicture() { return inner.shownPicture(); },
    get size() { return element._size; },
    set size(size) { element._size = size; },
    get aspect() { return element._aspect; },
    set aspect(aspect) { element._aspect = aspect; },
    get links() { return element._links; },
    set links(links) { element._links = links; },
    go: inner.go,
    neighbour: inner.neighbour,
    step: (direction) => element.step(direction),
    stepFrame: (direction) => element.stepFrame(direction),
    touch: (key, was) => element.requestUpdate(key, was),
  };
}

/**
 * Shows one slide large in a modal dialog. Steps through overlay steps and frames and
 * makes the links on the slide work. The presentation shows its stage on the full screen.
 */
export class SectileLightbox extends LitElement {
  static properties = {
    model: { attribute: false },
    read: { attribute: false },
    doc: { attribute: false },
    thumbs: { attribute: false },
    order: { attribute: false },
    greyed: { attribute: false },
    resume: { attribute: false },
    position: { attribute: false },
    copyLinks: { type: Boolean },
    note: { type: String },
    pictureOf: { attribute: false },
    revision: { attribute: false },
    parts: { attribute: false },
    extensionStyles: { attribute: false },
    _links: { state: true },
    _size: { state: true },
    _aspect: { state: true },
  };

  declare model: DocumentModel | null;
  /** Titles read from the slides, by their index. */
  declare read: readonly (string | null)[];
  declare doc: Pages | null;
  declare thumbs: ThumbnailSource | null;
  /** Frame indices that stepping moves through, in order (the frames shown in the grid). */
  declare order: readonly number[];
  /** The frames outside `order` stand in the grid too, greyed. */
  declare greyed: boolean;
  /** The frame of `order` a presentation showed last: where a talk goes on after a frame outside it; null for none. */
  declare resume: number | null;
  declare position: LightboxPosition | null;
  declare copyLinks: boolean;
  /** A short message to show over the slide, such as "Link copied". */
  declare note: string;
  /** Renders the slides of another deck large, for a picture of an extension. */
  declare pictureOf: ((deck: Deck) => ThumbnailSource | null) | null;
  /** Counts up when what the extensions draw changed. */
  declare revision: number;
  /** What extensions add, and the sheets of their styles. */
  declare parts: readonly LightboxPart[];
  declare extensionStyles: readonly CSSStyleSheet[];
  declare _links: LinkBox[];
  declare _size: { width: number; height: number };
  /** Height by width of the page shown; pages of one PDF may differ. */
  declare _aspect: number | null;
  #resize: ResizeObserver | null = null;
  #swipe: { id: number; x: number; y: number } | null = null;
  #pointers = 0;
  /** True when the last press began on the slide: its click is not one beside the slide. */
  #pressOnSlide = false;
  readonly #view: LightboxView = viewOf(this, {
    stage: () => this.#stage,
    dialog: () => this.#dialog,
    frame: () => this.#frame,
    presenting: () => this.#presentation.state.presenting,
    picture: () => this.#picture,
    shownPicture: () => this.#shownPicture,
    go: (position) => this.#go(position),
    neighbour: (frame, direction) => this.#neighbour(frame, direction),
  });
  readonly #text = new SlideText(this.#view);
  readonly #slidePicture = new SlidePicture(this.#view);
  readonly #presentation = new Presentation(this.#view);

  constructor() {
    super();
    this.model = null;
    this.read = [];
    this.doc = null;
    this.thumbs = null;
    this.order = [];
    this.greyed = false;
    this.resume = null;
    this.position = null;
    this.copyLinks = false;
    this.note = '';
    this.pictureOf = null;
    this.revision = 0;
    this.parts = [];
    this.extensionStyles = [];
    // On whenever the page is opened: turning it off is for a look at the plain slide, not a
    // setting. An "off" that outlived the visit would hide the feature.
    this._links = [];
    this._size = { width: 0, height: 0 };
    this._aspect = null;
  }

  /** True while the slide is shown alone on the full screen. */
  get presenting(): boolean {
    return this.#presentation.state.presenting;
  }

  /** Shows the slide alone on the full screen; needs a click or key of the reader shortly before. */
  present(): void {
    this.#presentation.start();
  }

  get #stage(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.stage');
  }

  get #dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  get #frame(): Frame | null {
    return this.position && this.model ? (this.model.frames[this.position.frame] ?? null) : null;
  }

  connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.#observe();
  }

  protected firstUpdated(): void {
    this.#observe();
  }

  #observe(): void {
    const stage = this.renderRoot.querySelector('.stage');
    if (!stage || this.#resize) return;
    this.#resize = new ResizeObserver(() => this.#slidePicture.fit());
    this.#resize.observe(stage);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this.#onWindowKey, true);
    this.#resize?.disconnect();
    this.#resize = null;
    // The browser ends fullscreen with the removal, but tells the document, not the stage.
    this.#presentation.setPresenting(false);
    this.#forget();
    // A dialog removed while open keeps its "open" attribute and would come back non-modal.
    const dialog = this.#dialog;
    if (dialog?.open) dialog.close();
  }

  /** Drops what belongs to the slide shown, so nothing of it appears for the next one. */
  #forget(): void {
    this.#slidePicture.forget();
    this.#swipe = null;
    this.#text.drop();
    if (this._links.length) this._links = [];
    if (this._aspect !== null) this._aspect = null;
  }

  /** The slide an extension shows in place of this one, or holds ready; not in the presentation. */
  #picture: OtherSlide | null = null;
  /** A number for each other deck, so that its pictures are told apart. */
  readonly #decks = new WeakMap<Deck, number>();
  #deckCount = 0;

  #askPicture(): void {
    this.#picture = null;
    const picture = this.presenting ? null : otherPicture(this.parts, this.position);
    const thumbs = picture && this.pictureOf?.(picture.deck);
    const page = picture ? pageIfAny(picture.deck.model, picture.frame, picture.step) : undefined;
    if (!picture || !thumbs || page === undefined) return;
    let id = this.#decks.get(picture.deck);
    if (id === undefined) this.#decks.set(picture.deck, id = ++this.#deckCount);
    this.#picture = { thumbs, page, name: `deck${id}:${page}`, held: picture.held === true };
  }

  /** The other slide on the screen, if one is. */
  get #shownPicture(): { thumbs: ThumbnailSource; page: number; name: string } | null {
    return this.#picture && !this.#picture.held ? this.#picture : null;
  }

  protected willUpdate(changed: PropertyValues): void {
    if (!this.position && changed.get('position')) for (const part of this.parts) part.closed?.();
    this.#askPicture();
  }

  protected updated(changed: PropertyValues): void {
    const dialog = this.#dialog;
    if (!dialog) return;
    if (this.position && !dialog.open) {
      dialog.showModal();
      // Not on a button of the header, which Space and Enter would press instead of stepping.
      dialog.focus({ preventScroll: true });
      this.#slidePicture.fit();
      // Keys are taken from the whole window while the lightbox is open. Not every browser
      // moves focus into a dialog when it opens, and the reader may click outside it.
      window.addEventListener('keydown', this.#onWindowKey, true);
    } else if (!this.position && dialog.open) {
      dialog.close();
    }
    if (!this.position) {
      this.#presentation.type('');
      window.removeEventListener('keydown', this.#onWindowKey, true);
      if (this.presenting) this.#presentation.leave();
    }
    if (changed.has('presenting')) {
      // The viewer tells its host of the page shown, and in which way.
      this.dispatchEvent(new CustomEvent('presenting'));
      // The button that started it is off the screen; afterwards it has the focus again.
      if (this.presenting) this.#stage?.focus({ preventScroll: true });
      else if (changed.get('presenting') === true && this.position) {
        this.renderRoot.querySelector<HTMLElement>('.present')?.focus({ preventScroll: true });
      }
    }
    // A rebuild: the slide shown keeps its picture until the new version's is drawn.
    if (this.position && ((changed.has('doc') && changed.get('doc')) || (changed.has('thumbs') && changed.get('thumbs')))) {
      this.#slidePicture.keepShown = true;
    }
    if (changed.has('doc') || (changed.has('position') && !this.position)) this.#forget();
    if (changed.has('thumbs')) this.#slidePicture.dropSharp();
    if (changed.has('position')) {
      const old = changed.get('position') as LightboxPosition | null | undefined;
      const now = this.position;
      if (old && now) this.#slidePicture.direction = now.frame < old.frame || (now.frame === old.frame && now.step < old.step) ? -1 : 1;
    }
    if (changed.has('_aspect')) this.#slidePicture.fit();
    if (['position', '_size', 'presenting', 'thumbs', 'revision'].some((key) => changed.has(key))) this.#slidePicture.show();
    this.#text.sync();
    adoptSheets(this.renderRoot as ShadowRoot, this.extensionStyles);
    fillParts(this.renderRoot, this.parts, this.position, this._size);
  }

  #go(position: LightboxPosition): void {
    // Going elsewhere drops a label begun.
    if (this.#presentation.state.typed !== '') this.#presentation.type('');
    this.dispatchEvent(new CustomEvent<LightboxPosition>('navigate', { detail: position }));
  }

  /**
   * The neighbouring frame in the stepping order, or null at the end. From a frame outside the
   * order, the talk goes on where it left off: forward to the frame after the one remembered,
   * back to that one itself; with none remembered, by the place of the frame shown.
   */
  #neighbour(frame: number, direction: 1 | -1): number | null {
    const order = this.order;
    const left = this.resume === null ? -1 : order.indexOf(this.resume);
    if (left >= 0 && !order.includes(frame)) return direction === 1 ? order[left + 1] ?? null : order[left];
    if (direction === 1) {
      for (const index of order) if (index > frame) return index;
      return null;
    }
    for (let i = order.length - 1; i >= 0; i--) if (order[i] < frame) return order[i];
    return null;
  }

  /** Moves by one step; past the ends of a frame to the neighbouring frame. */
  step(direction: 1 | -1): void {
    const frame = this.#frame;
    if (!frame || !this.position || !this.model) return;
    const step = this.position.step + direction;
    if (step >= 0 && step < frame.pages.length) {
      this.#go({ frame: frame.index, step });
      return;
    }
    const other = this.#neighbour(frame.index, direction);
    if (other === null) return;
    this.#go({ frame: other, step: direction === 1 ? 0 : this.model.frames[other].pages.length - 1 });
  }

  /** Moves by one frame, to its fully built slide. */
  stepFrame(direction: 1 | -1): void {
    const frame = this.#frame;
    if (!frame || !this.model) return;
    const other = this.#neighbour(frame.index, direction);
    if (other !== null) this.#go({ frame: other, step: this.model.frames[other].pages.length - 1 });
  }

  // ---------------------------------------------------------------- keys and pointer

  #onWindowKey = (event: KeyboardEvent): void => {
    if (!this.position) return;
    if (this.presenting) this.#presentation.onMoveKey(event);
    else if (event.key === 'Escape' && (event.repeat || event.timeStamp < this.#presentation.endedAt)) event.preventDefault();
    else if (offerKey(this, event)) event.preventDefault();
    else this.#onKey(event);
    // Escape closes also where the browser's own handling of the dialog does not get it.
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      this.#requestClose();
    }
    // Handled here; the page behind must not act on the same key.
    if (event.defaultPrevented) event.stopPropagation();
  };

  #onKey(event: KeyboardEvent): void {
    const target = event.composedPath()[0];
    if ((event.key === 'a' || event.key === 'A') && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
      // The text of the slide, not the page behind the dialog. A field keeps its own.
      if (!isField(target) && this.#text.selectAll()) event.preventDefault();
      return;
    }
    // A field keeps its own keys.
    if (!isField(target)) this.#presentation.onMoveKey(event);
  }

  #onPointerDown(event: PointerEvent): void {
    this.#presentation.pointerType = event.pointerType;
    if (event.pointerType === 'mouse') return;
    this.#pointers++;
    // Two fingers are a pinch, not a swipe.
    this.#swipe = this.#pointers === 1 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  }

  #onPointerUp(event: PointerEvent): void {
    if (event.pointerType === 'mouse') return;
    this.#pointers = Math.max(0, this.#pointers - 1);
    const start = this.#swipe;
    this.#swipe = null;
    if (event.type === 'pointercancel') return;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const swiped = Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5;
    if (!this.presenting) {
      if (swiped) this.step(dx < 0 ? 1 : -1);
    } else if (!swiped) this.#presentation.wake();
    else this.#presentation.perform(this.#presentation.state.blank !== null ? { kind: 'resume' } : { kind: 'step', direction: dx < 0 ? 1 : -1 });
  }

  #requestClose(): void {
    this.dispatchEvent(new CustomEvent('close'));
  }

  #onCancel(event: Event): void {
    event.preventDefault();
    if (this.presenting) this.#presentation.leave();
    else this.#requestClose();
  }

  #onDialogClick(event: MouseEvent): void {
    if (this.presenting) {
      this.#presentation.onClick(event);
      return;
    }
    // A click on the dark area around the slide closes; the slide and controls do not. Nor
    // does a press on the slide released beside it, as when selecting its text.
    const target = event.target as HTMLElement;
    if (this.#pressOnSlide) return;
    if (target === this.#dialog || target.classList.contains('stage')) this.#requestClose();
  }

  #onPress(event: PointerEvent): void {
    this.#pressOnSlide = event.target instanceof Element && event.target.closest('.slide') !== null;
  }

  /** What is shown is called a slide while presenting, and where slides build up over pages; else a page. */
  get #words(): { word: 'slide' | 'page'; Word: string } {
    const word = this.#presentation.state.presenting ? 'slide' : cardWord(this.model);
    return { word, Word: word === 'slide' ? 'Slide' : 'Page' };
  }

  /** The place among the slides of the PDF of the one shown, as [3, 62]. None in a PDF of one slide and while presenting. */
  get #place(): [number, number] | null {
    const frame = this.#frame;
    if (!frame || !this.model || this.#presentation.state.presenting) return null;
    const own = this.model.frames.filter((other) => other.source === frame.source);
    return own.length < 2 ? null : [own.indexOf(frame) + 1, own.length];
  }

  /** While a search or a filter shows only some: which of those this one is, as "2 of the 3 shown". Next and Previous stay among them. */
  get #among(): string {
    const frame = this.#frame;
    if (!frame || !this.model || this.#presentation.state.presenting || this.order.length >= this.model.frames.length) return '';
    const at = this.order.indexOf(frame.index);
    const { length } = this.order;
    // The others are in the grid too, greyed: these are found, not shown.
    const word = this.greyed ? 'found' : 'shown';
    if (at < 0) return length === 0 ? '' : length === 1 ? `not the one ${word}` : `not among the ${length} ${word}`;
    return length === 1 ? `the only one ${word}` : `${at + 1} of the ${length} ${word}`;
  }

  /**
   * The name of Previous and Next. On a frame outside the order it says where the button leads,
   * as "Next: 2:11"; into another PDF with its name, as "Next: Storage, page 18".
   */
  #leadsTo(name: string, direction: 1 | -1): string {
    const frame = this.#frame;
    if (!frame || !this.model || this.order.includes(frame.index)) return name;
    const other = this.#neighbour(frame.index, direction);
    if (other === null) return name;
    const to = this.model.frames[other];
    const title = to.source === frame.source ? null : this.model.sources[to.source].title;
    return `${name}: ${title ? `${title}, ${this.#words.word} ${to.label}` : to.label}`;
  }

  /** "step 3 of 3" while the slide shown is built up, else nothing. */
  get #stepWords(): string {
    const frame = this.#frame;
    return frame && this.position && frame.pages.length > 1 ? `step ${this.position.step + 1} of ${frame.pages.length}` : '';
  }

  /**
   * Where one is, to read by itself: "5 of 54", the step in words while a slide is built up, and
   * the number of the card only where it says something else than the place.
   */
  #where(trail: string): TemplateResult {
    const place = this.#place;
    const label = this.#frame?.label ?? '';
    const step = this.#stepWords;
    return html`
          <div class="where" aria-live="polite">
            ${place ? html`<span class="place" data-testid="lightbox-place">${place[0]} of ${place[1]}</span>` : nothing}
            ${this.#among ? html`<span class="among ${this.#among.startsWith('not') ? 'outside' : ''}" data-testid="lightbox-among">${this.#among}</span>` : nothing}
            ${step ? html`<span class="steps">${step}</span>${partElements(this.parts, 'steps')}` : nothing}
            <span class="label" data-testid="lightbox-label" ?hidden=${place !== null && label === String(place[0])}>${label}</span>
            <span class="path" data-testid="lightbox-path">${trail}</span>
          </div>`;
  }

  /** All of it for the accessible name: "Slide 0:03, 5 of 54, step 3 of 3". */
  #named(word: string): string {
    const place = this.#place;
    const frame = this.#frame;
    return [frame ? `${word} ${frame.label}` : word, ...(place ? [`${place[0]} of ${place[1]}`] : []), ...(this.#stepWords ? [this.#stepWords] : [])].join(', ');
  }

  protected render(): TemplateResult {
    const frame = this.#frame;
    const position = this.position;
    const path = frame ? headingPath(frame.heading).map((h) => h.title) : [];
    const steps = frame ? frame.pages.length : 1;
    const first = frame !== null && position !== null && position.step === 0 && this.#neighbour(frame.index, -1) === null;
    const last = frame !== null && position !== null && position.step === steps - 1
      && this.#neighbour(frame.index, 1) === null;
    const { presenting, awake, blank, typed, message } = this.#presentation.state;
    const title = frame ? titleOf(frame, this.read) : null;
    // A slide while presenting, and where slides build up over pages; else a page.
    const { word, Word } = this.#words;
    const name = frame ? `${Word} ${frame.label}${title ? `: ${title}` : ''}` : Word;
    const note = typed !== '' ? `Go to ${word} ${typed}` : message || (presenting ? '' : this.note);
    return html`
      <dialog
        tabindex="-1"
        aria-label=${this.#named(Word)}
        @cancel=${this.#onCancel}
        @click=${this.#onDialogClick}
        @pointerdown=${this.#onPress}
      >
        <header ?inert=${presenting}>
          ${this.#where([...path, ...(title ? [title] : [])].join(' › '))}
          ${partElements(this.parts, 'header')}
          ${this.copyLinks && frame ? html`
            <button class="tool" title="Copy link to this ${word}" aria-label="Copy link to this ${word}"
              @click=${() => this.dispatchEvent(new CustomEvent('copy-link', { detail: frame.index }))}>
              ${icons.link}
            </button>` : nothing}
          ${document.fullscreenEnabled ? html`
            <button class="tool present" title="Present on the full screen (F)" aria-label="Present"
              data-testid="lightbox-present" @click=${() => this.#presentation.start()}>${icons.present}</button>` : nothing}
          <button class="tool" title="Close (Esc)" aria-label="Close" data-testid="lightbox-close"
            @click=${this.#requestClose}>${icons.close}</button>
        </header>
        <div class="stage ${presenting && !awake ? 'idle' : ''}" tabindex=${presenting ? '-1' : nothing}
          @fullscreenchange=${() => this.#presentation.onFullscreenChange()}
          @pointermove=${(event: PointerEvent) => this.#presentation.onPointerMove(event)}
          @pointerdown=${this.#onPointerDown} @pointerup=${this.#onPointerUp} @pointercancel=${this.#onPointerUp}>
          <div class="slide ${presenting ? '' : slideClasses(this.parts, position)}"
            style="width:${this._size.width}px;height:${this._size.height}px">
            <canvas role="img" aria-label=${name}></canvas>
            ${presenting ? nothing : partElements(this.parts, 'overlay')}
            <div class="text textLayer" data-testid="lightbox-text" @pointerdown=${(event: PointerEvent) => this.#text.onDown(event)}></div>
            ${(this.#shownPicture ? [] : this._links).map((link) => {
              const style = `left:${link.left}%;top:${link.top}%;width:${link.width}%;height:${link.height}%`;
              return link.url
                ? html`<a class="pdf-link" style=${style} href=${link.url} target="_blank"
                    rel="noopener noreferrer" title=${link.url}></a>`
                : html`<a class="pdf-link" style=${style} href="#" title="Go to linked ${word}"
                    @click=${(event: Event) => this.#slidePicture.follow(event, link.dest)}></a>`;
            })}
          </div>
          ${presenting ? html`
            ${blank !== null ? html`<div class="blank ${blank}" data-testid="present-blank"></div>` : nothing}
            <div class="spoken" aria-live="polite">${blank !== null ? `Screen is ${blank}`
              : `${name}${steps > 1 && position ? `, step ${position.step + 1} of ${steps}` : ''}`}</div>
            <button class="tool leave" title="Leave the presentation (Esc)" aria-label="Leave the presentation"
              data-testid="present-leave" @click=${() => this.#presentation.leave()}>${icons.leave}</button>` : html`
          <button class="nav prev" aria-label=${this.#leadsTo('Previous', -1)} title=${this.#leadsTo('Previous', -1)} aria-disabled=${first ? 'true' : 'false'}
            @click=${() => this.step(-1)}>${icons.prev}</button>
          <button class="nav next" aria-label=${this.#leadsTo('Next', 1)} title=${this.#leadsTo('Next', 1)} aria-disabled=${last ? 'true' : 'false'}
            @click=${() => this.step(1)}>${icons.next}</button>`}
          <div class="note" role="status" data-testid="lightbox-note" ?hidden=${note === ''}>${note}</div>
        </div>
      </dialog>
    `;
  }

  static styles = [theme, ...lightboxStyles];
}

customElements.define('sectile-lightbox', SectileLightbox);

declare global {
  interface HTMLElementTagNameMap {
    'sectile-lightbox': SectileLightbox;
  }
}

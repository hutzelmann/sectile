/*
 * The text of the slide shown, laid over it: invisible, selectable and copied as any text.
 */
import { TextLayer } from 'pdfjs-dist';
import { pageAt } from '../../core/model.js';
import type { Pages } from '../../pdf/joined.js';
import type { LightboxView } from './view.js';

export class SlideText {
  readonly #view: LightboxView;
  /** The selectable text over the slide: which page of which PDF it is for, and its page width in points. */
  #text: { doc: Pages; page: number; layer: TextLayer | null; width: number } | null = null;

  constructor(view: LightboxView) {
    this.#view = view;
  }

  /**
   * Lays the text of the page shown over the slide, invisible but selectable, so that it can
   * be copied. Only the current version has it, and not while presenting: there a click steps.
   */
  sync(): void {
    const box = this.#view.root.querySelector<HTMLElement>('.text');
    const frame = this.#view.frame;
    const doc = this.#view.doc;
    const page = frame && this.#view.position && doc && !this.#view.shownPicture && !this.#view.presenting
      ? pageAt(this.#view.model!, frame, this.#view.position.step) : undefined;
    if (!box || page === undefined || !doc) {
      this.drop();
      return;
    }
    const text = this.#text;
    if (text && text.doc === doc && text.page === page) {
      this.#scaleText(box);
      return;
    }
    this.drop();
    const mine = { doc, page, layer: null as TextLayer | null, width: 0 };
    this.#text = mine;
    void (async () => {
      try {
        const proxy = await doc.getPage(page);
        const content = await proxy.getTextContent();
        if (this.#text !== mine) return;
        const viewport = proxy.getViewport({ scale: 1 });
        mine.width = viewport.width;
        const layer = new TextLayer({ textContentSource: content, container: box, viewport });
        mine.layer = layer;
        // Sized by the slide around it, scaled by a variable: a resize needs no new layer.
        box.style.width = '';
        box.style.height = '';
        this.#scaleText(box);
        await layer.render();
        if (this.#text !== mine) return;
        // Closes the text: while selecting, it covers the gaps between the runs, so that the
        // selection follows the pointer instead of running to the end of the slide.
        const end = document.createElement('div');
        end.className = 'endOfContent';
        box.append(end);
      } catch {
        // A slide whose text cannot be read is still a slide.
      }
    })();
  }

  #scaleText(box: HTMLElement): void {
    const width = this.#text?.width ?? 0;
    if (width > 0 && this.#view.size.width > 0) box.style.setProperty('--total-scale-factor', String(this.#view.size.width / width));
  }

  /** Removes the selectable text and a selection in it. */
  drop(): void {
    const text = this.#text;
    if (!text) return;
    this.#text = null;
    text.layer?.cancel();
    const box = this.#view.root.querySelector<HTMLElement>('.text');
    if (box) {
      if (this.#selectionIn(box)) window.getSelection()?.removeAllRanges();
      box.replaceChildren();
      box.classList.remove('selecting');
    }
  }

  /** The shadow roots from the document down to the lightbox's own. */
  get #shadowRoots(): ShadowRoot[] {
    const roots: ShadowRoot[] = [];
    let root: Node = this.#view.root;
    while (root instanceof ShadowRoot) {
      roots.push(root);
      root = root.host.getRootNode();
    }
    return roots;
  }

  /**
   * The selection's range as nodes inside the lightbox. Some browsers report a selection
   * inside a shadow root on a host outside it; `getComposedRanges` tells where it really is.
   */
  #selectionRange(): AbstractRange | null {
    const selection = window.getSelection() as (Selection & {
      getComposedRanges?(options: { shadowRoots: ShadowRoot[] }): StaticRange[];
    }) | null;
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
    if (selection.getComposedRanges) {
      try {
        return selection.getComposedRanges({ shadowRoots: this.#shadowRoots })[0] ?? null;
      } catch {
        // An older form of the method: the range as the selection reports it.
      }
    }
    return selection.getRangeAt(0);
  }

  /** True when the selection of the page lies (partly) in the element. */
  #selectionIn(element: HTMLElement): boolean {
    const range = this.#selectionRange();
    return range !== null && (element.contains(range.startContainer) || element.contains(range.endContainer));
  }

  /** Selects the whole text of the slide shown. */
  selectAll(): boolean {
    const box = this.#view.root.querySelector<HTMLElement>('.text');
    if (!box || !this.#text || !box.firstChild) return false;
    const selection = window.getSelection();
    if (!selection) return false;
    const range = document.createRange();
    range.selectNodeContents(box);
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }

  onDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    const box = event.currentTarget as HTMLElement;
    // Where the selection begins, for a drag that leaves the slide (see #extendSelection).
    const anchor = this.#caretAt(event.clientX, event.clientY);
    box.classList.add('selecting');
    // A drag beyond the slide would otherwise select the page behind the dialog: only the
    // text of the slide stays selectable until the button is released.
    const root = document.documentElement.style;
    const before = root.getPropertyValue('user-select');
    root.setProperty('user-select', 'none');
    this.#view.dialog?.classList.add('selecting');
    let frame = 0;
    const move = (moved: PointerEvent): void => {
      const { clientX: x, clientY: y } = moved;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => this.#extendSelection(box, anchor, x, y));
    };
    const end = (ended: PointerEvent): void => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      cancelAnimationFrame(frame);
      const { clientX: x, clientY: y } = ended;
      requestAnimationFrame(() => {
        if (ended.type === 'pointerup') this.#extendSelection(box, anchor, x, y);
        box.classList.remove('selecting');
        this.#view.dialog?.classList.remove('selecting');
        if (before) root.setProperty('user-select', before);
        else root.removeProperty('user-select');
      });
    };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
  }

  /** The place in the text under a point of the screen. */
  #caretAt(x: number, y: number): { node: Node; offset: number } | null {
    const doc = document as Document & {
      caretPositionFromPoint?(x: number, y: number, options?: { shadowRoots?: ShadowRoot[] }): { offsetNode: Node; offset: number } | null;
    };
    if (doc.caretPositionFromPoint) {
      const caret = doc.caretPositionFromPoint(x, y, { shadowRoots: this.#shadowRoots });
      return caret ? { node: caret.offsetNode, offset: caret.offset } : null;
    }
    const range = document.caretRangeFromPoint?.(x, y);
    return range ? { node: range.startContainer, offset: range.startOffset } : null;
  }

  /**
   * Beside the slide the browser finds no text and lets the selection jump. After its own
   * update, the end of the selection goes to the text nearest to the point instead: on the
   * line at that height, its end or start; above or below the slide, the first or last line.
   */
  #extendSelection(box: HTMLElement, anchor: { node: Node; offset: number } | null, x: number, y: number): void {
    const rect = box.getBoundingClientRect();
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return;
    if (!anchor || !box.contains(anchor.node)) return;
    const runs = [...box.querySelectorAll('span')]
      .map((span) => ({ text: span.firstChild, rect: span.getBoundingClientRect() }))
      .filter((run): run is { text: Text; rect: DOMRect } => run.text instanceof Text && run.rect.width > 0);
    if (runs.length === 0) return;
    const atY = Math.min(Math.max(y, rect.top), rect.bottom);
    const gap = (run: { rect: DOMRect }): number => Math.max(run.rect.top - atY, atY - run.rect.bottom, 0);
    const nearest = Math.min(...runs.map(gap));
    const line = runs.filter((run) => gap(run) === nearest);
    let node: Text;
    let offset: number;
    if (x > rect.right || (x >= rect.left && y > rect.bottom)) {
      const run = line.reduce((a, b) => (b.rect.right > a.rect.right ? b : a));
      [node, offset] = [run.text, run.text.length];
    } else if (x < rect.left || y < rect.top) {
      const run = line.reduce((a, b) => (b.rect.left < a.rect.left ? b : a));
      [node, offset] = [run.text, 0];
    } else return;
    try {
      window.getSelection()?.setBaseAndExtent(anchor.node, anchor.offset, node, offset);
    } catch {
      // A browser that cannot place the selection leaves it as it is.
    }
  }
}

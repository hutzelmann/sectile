/*
 * The page's address, with deep links on: the slide shown and the selection are read from its
 * fragment and written back, and a link to a slide is copied.
 */
import { cardWord } from '../core/model.js';
import type { ReactiveController } from 'lit';
import { readFragment, writeFragment, type LinkFragment } from '../core/fileparam.js';
import { parseRanges } from '../core/selection.js';
import { legacyCopy } from './clipboard.js';
import type { ViewerParts } from './parts.js';

export class Address implements ReactiveController {
  readonly #parts: ViewerParts;

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    parts.host.addController(this);
  }

  hostConnected(): void {
    window.addEventListener('hashchange', this.#onHashChange);
  }

  hostDisconnected(): void {
    window.removeEventListener('hashchange', this.#onHashChange);
  }

  #onHashChange = (): void => {
    if (this.#parts.host.deepLinks && this.#parts.document.status === 'ready') this.apply();
  };

  /** Shows what the address names: a slide, a selection or both. */
  apply(): void {
    const { host, document: { model } } = this.#parts;
    if (!model) return;
    const { slide, selection } = readFragment(window.location.hash, this.#style);
    const selected = selection === null ? new Set<number>() : parseRanges(selection, model.frames.map((f) => f.name));
    // From the address, not from a click: no need to write it back.
    const changed = this.#parts.selection.replace(selected);
    if (slide !== null) {
      if (!host.goTo(slide)) this.#parts.panels.say(`${cardWord(model) === 'slide' ? 'Slide' : 'Page'} ${slide} was not found.`);
    } else if (selected.size > 0 && changed) {
      this.#parts.navigate.reveal(Math.min(...selected));
    }
  }

  get #style(): LinkFragment {
    return this.#parts.host.linkFragment === 'query' ? 'query' : 'own';
  }

  /** Address of this page with a link to one slide, keeping the selection out of it. */
  #linkTo(label: string): string {
    const url = new URL(window.location.href);
    url.hash = writeFragment(url.hash, { slide: label, selection: null }, this.#style);
    return url.href;
  }

  /** Changes the slide or the selection in the address, leaving the other part as it is. */
  write(change: { slide?: string | null; selection?: string | null }): void {
    try {
      const url = new URL(window.location.href);
      url.hash = writeFragment(url.hash, { ...readFragment(url.hash, this.#style), ...change }, this.#style);
      history.replaceState(history.state, '', url.href);
    } catch {
      // Some embedding contexts forbid changing the address; the link button still works.
    }
  }

  async copyLink(frameIndex: number): Promise<void> {
    const frame = this.#parts.document.model?.frames[frameIndex];
    if (!frame) return;
    const link = this.#linkTo(frame.name);
    let copied = false;
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
    } catch {
      // While the lightbox is open the rest of the page is inert: work inside the dialog.
      const dialog = this.#parts.opening.state.position
        ? this.#parts.host.renderRoot.querySelector('sectile-lightbox')?.renderRoot.querySelector('dialog')
        : null;
      copied = legacyCopy(link, dialog ?? document.body);
    }
    this.#parts.panels.say(copied ? `Link to ${cardWord(this.#parts.document.model)} ${frame.label} copied.` : link);
  }
}

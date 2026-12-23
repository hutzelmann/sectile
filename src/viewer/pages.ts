/*
 * The pages of slides as everything that draws or reads a page takes them: deck pages, counted
 * through all PDFs of the deck. `Frame.pages` are pages within the slide's own PDF, and only
 * this module turns one into the other.
 */
import { pageAt, type DocumentModel, type Frame } from '../core/model.js';

/** The deck pages of a slide's steps. */
export function deckPages(model: DocumentModel, frame: Frame): number[] {
  return frame.pages.map((_, step) => pageAt(model, frame, step));
}

/** The deck page of a slide's last step: the one that shows it whole. */
export function lastPage(model: DocumentModel, frame: Frame): number {
  return pageAt(model, frame, frame.pages.length - 1);
}

/** The deck page of a step, or undefined where there is no such slide or step. */
export function pageIfAny(model: DocumentModel, frame: number, step: number): number | undefined {
  const found = model.frames[frame];
  return found && step >= 0 && step < found.pages.length ? pageAt(model, found, step) : undefined;
}

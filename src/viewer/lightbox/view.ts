/* What the lightbox's parts see of the element. */
import type { DocumentModel, Frame } from '../../core/model.js';
import type { ThumbnailSource } from '../../pdf/thumbs.js';
import type { LightboxPosition, LinkBox } from '../lightbox.types.js';
import type { PDFDocumentProxy } from 'pdfjs-dist';

/** A slide an extension shows in place of this one, or holds ready. */
export interface OtherSlide { thumbs: ThumbnailSource; page: number; name: string; held: boolean }

export interface LightboxView {
  readonly root: HTMLElement | DocumentFragment;
  readonly stage: HTMLElement | null;
  readonly dialog: HTMLDialogElement | null;
  readonly model: DocumentModel | null;
  readonly doc: PDFDocumentProxy | null;
  readonly thumbs: ThumbnailSource | null;
  readonly position: LightboxPosition | null;
  readonly order: readonly number[];
  readonly frame: Frame | null;
  readonly presenting: boolean;
  /** Another slide an extension shows or holds; `shownPicture` only when it is on the screen. */
  readonly picture: OtherSlide | null;
  readonly shownPicture: { thumbs: ThumbnailSource; page: number; name: string } | null;
  /** The size of the slide on the screen. */
  size: { width: number; height: number };
  /** Height by width of the page shown; null until known. */
  aspect: number | null;
  links: LinkBox[];
  go(position: LightboxPosition): void;
  neighbour(frame: number, direction: 1 | -1): number | null;
  step(direction: 1 | -1): void;
  stepFrame(direction: 1 | -1): void;
  /** A drawn value of a part changed; `was` is what it was. */
  touch(key: string, was: unknown): void;
}

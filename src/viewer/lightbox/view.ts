/* What the lightbox's parts see of the element. */
import type { DocumentModel, Frame } from '../../core/model.js';
import type { ThumbnailSource } from '../../pdf/thumbs.js';
import type { LightboxPosition, LinkBox } from '../lightbox.types.js';
import type { Pages } from '../../pdf/joined.js';

/** A slide an extension shows in place of this one, or holds ready. */
export interface OtherSlide { thumbs: ThumbnailSource; page: number; name: string; held: boolean }

export interface LightboxView {
  readonly root: HTMLElement | DocumentFragment;
  readonly stage: HTMLElement | null;
  readonly dialog: HTMLDialogElement | null;
  readonly model: DocumentModel | null;
  readonly doc: Pages | null;
  readonly thumbs: ThumbnailSource | null;
  readonly position: LightboxPosition | null;
  readonly order: readonly number[];
  /** The pages outside `order` stand in the grid too, greyed. */
  readonly greyed: boolean;
  /** Whether the presentation says which page of how many is shown. */
  readonly talkLine: boolean;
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
  /** False where no step leads on. */
  step(direction: 1 | -1): boolean;
  stepFrame(direction: 1 | -1): void;
  /** A drawn value of a part changed; `was` is what it was. */
  touch(key: string, was: unknown): void;
}

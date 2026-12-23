/* What the lightbox is told and tells, as plain data. */

export interface LightboxPosition {
  frame: number;
  step: number;
}

/** A link of the slide shown, in percent of its size. */
export interface LinkBox {
  left: number;
  top: number;
  width: number;
  height: number;
  url: string | null;
  dest: string | unknown[] | null;
}

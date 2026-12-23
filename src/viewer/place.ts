/* Where the grid is scrolled to, once or for as long as it settles. */
import { findFrame, type DocumentModel } from '../core/model.js';
import type { Place } from './details.js';

/**
 * Where to scroll once the layout is known. With `lane`, an anchor in a row of tiles is kept by
 * the top of its tiles, below any lane, as a pile always is: the lane of that row may come or go.
 */
export type Pending =
  | { kind: 'frame'; id: number; align: 'reveal' | 'anchor' | 'centre'; focus?: boolean; fraction?: number; offset?: number; lane?: boolean }
  | { kind: 'heading'; id: number; align: 'top' | 'anchor'; fraction?: number; offset?: number; lane?: boolean }
  /** The pile of a heading's own slides; where it is gone, the first of those slides. */
  | { kind: 'pile'; id: number; align: 'anchor'; fraction?: number; offset?: number };

/** How long a place that was set keeps its slide at the top while the grid settles, in ms. */
export const HOLD_MS = 1500;

/** Where to scroll for a place, in this model; null when it names no slide of it. */
export function pendingFor(model: DocumentModel, place: Place): Pending | null {
  const frame = findFrame(model, place.slide);
  if (!frame) return null;
  const number = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
  return { kind: 'frame', id: frame.index, align: 'anchor', fraction: number(place.fraction), offset: number(place.offset) };
}

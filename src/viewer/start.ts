/* Presenting from the overview: where it starts, and the way there. */
import type { ViewerParts } from './parts.js';

/**
 * Where a presentation begun from the overview starts: at the one page selected, else at the
 * first of the pages it steps through that is in view or after it, else at the last of them.
 * `top` is the page at the top of the view.
 */
export function presentStart(found: readonly number[], selected: ReadonlySet<number>, top: number | null): number | null {
  if (selected.size === 1) return [...selected][0];
  if (found.length === 0) return null;
  return found.find((index) => index >= (top ?? 0)) ?? found[found.length - 1];
}

/**
 * Presents from the overview; leaving the presentation leads back to it. False where the browser
 * has no full screen. `chosen` is the page to begin at.
 */
export function presentFound(parts: ViewerParts, chosen: number | null = null): boolean {
  const model = parts.document.model;
  if (!model || !globalThis.document.fullscreenEnabled) return false;
  const start = chosen ?? presentStart(parts.search.order(), parts.selection.state.selected, parts.scroll.topFrame());
  const frame = start === null ? undefined : model.frames[start];
  if (!frame) return false;
  // The first step: a talk builds the page up.
  parts.opening.activate({ frame, step: 0, whole: true });
  const lightbox = parts.host.renderRoot.querySelector('sectile-lightbox');
  // Within the reader's click still, which the browser asks for before it gives the full screen.
  void parts.host.updateComplete.then(() => lightbox?.updateComplete).then(() => {
    if (!parts.opening.state.position) return;
    parts.opening.fromOverview = true;
    lightbox?.present();
  });
  return true;
}

/*
 * Which key press the lightbox takes to move through the slides, and as what: the same keys
 * in the lightbox and in the presentation.
 */
import { presentKey, type PresentAction, type PresentState } from '../core/present.js';

/** A control that takes text: its keys are its own. */
export const isField = (target: EventTarget | undefined): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** Whether Enter or Space belongs to the focused control of the lightbox. */
function pressesControl(event: KeyboardEvent, root: Node, presenting: boolean): boolean {
  const target = event.composedPath()[0];
  const on = target instanceof HTMLElement && root.contains(target) ? target.tagName : '';
  if (event.key === 'Enter') return on === 'A' || on === 'BUTTON';
  return event.key === ' ' && (on === 'BUTTON' || (on === 'A' && !presenting));
}

/**
 * The action of a key press, or null for one that is not the lightbox's: outside the
 * presentation the screen is not blanked, Escape closes and F, which starts the presentation,
 * is "leave" only where the browser allows the full screen.
 */
export function moveAction(
  event: KeyboardEvent, root: Node, presenting: boolean, state: PresentState,
): PresentAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  // While a label is typed or the screen is blank, Enter and Space are the presentation's.
  if (state.blank === null && state.typed === '' && pressesControl(event, root, presenting)) return null;
  const action = presentKey(event.key, event.shiftKey, state);
  if (presenting || !action) return action;
  if (action.kind === 'blank') return null;
  return action.kind === 'leave' && (event.key === 'Escape' || !document.fullscreenEnabled) ? null : action;
}

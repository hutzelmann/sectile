/* What extensions add to the lightbox: drawing in its header and over the slide, and keys. */
import { html } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import type { LightboxPart, Position } from './extension.js';

type Place = 'steps' | 'header' | 'overlay';

/** One element per part that draws there, to be filled by {@link fillParts}. */
export function partElements(parts: readonly LightboxPart[], place: Place): unknown {
  return repeat(parts.filter((part) => part[place]), (part) => part, () => html`<div class="ext-${place}" data-ext-part></div>`);
}

/** The elements the parts of a lightbox have drawn into. */
const drawn = new WeakMap<ParentNode, Set<HTMLElement>>();

/** Lets each part draw into its elements, for the slide shown and its size on the screen. */
export function fillParts(root: ParentNode, parts: readonly LightboxPart[], at: Position | null, size: { width: number; height: number }): void {
  const held = drawn.get(root) ?? new Set<HTMLElement>();
  drawn.set(root, held);
  // A place that went (the steps of a slide of one step, the layer while presenting) is emptied.
  for (const element of held) {
    if (element.isConnected) continue;
    element.replaceChildren();
    held.delete(element);
  }
  if (!at) return;
  const fill = (place: Place, draw: (part: LightboxPart, host: HTMLElement) => void) => {
    const elements = root.querySelectorAll<HTMLElement>(`.ext-${place}`);
    // Without its element a part is not called.
    parts.filter((part) => part[place]).forEach((part, i) => {
      const element = elements[i];
      if (!element) return;
      held.add(element);
      draw(part, element);
    });
  };
  fill('steps', (part, host) => part.steps!(host, at));
  fill('header', (part, host) => part.header!(host, at));
  fill('overlay', (part, host) => part.overlay!(host, at, size));
}

/** Offers a key to the viewer's extensions; true when one took it. A field keeps its keys. */
export function offerKey(lightbox: HTMLElement, event: KeyboardEvent): boolean {
  const target = event.composedPath()[0];
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return false;
  return !lightbox.dispatchEvent(new CustomEvent<KeyboardEvent>('ext-key', { detail: event, cancelable: true }));
}

/** The classes the parts give the element that holds the slide. */
export function slideClasses(parts: readonly LightboxPart[], at: Position | null): string {
  return at ? parts.map((part) => part.slideClass?.(at) ?? '').join(' ').trim() : '';
}

/** The first picture a part wants in place of the slide, or beside it. */
export function otherPicture(parts: readonly LightboxPart[], at: Position | null): ReturnType<NonNullable<LightboxPart['picture']>> {
  if (!at) return null;
  for (const part of parts) {
    const found = part.picture?.(at);
    if (found) return found;
  }
  return null;
}

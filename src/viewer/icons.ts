import { svg, type SVGTemplateResult } from 'lit';

const icon = (path: SVGTemplateResult) => svg`<svg class="icon" viewBox="0 0 24 24" width="18" height="18"
  fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
  aria-hidden="true">${path}</svg>`;

/** Names the type of the icons as `lit` has it, so that the emitted types need no other package. */
const typed = <Name extends string>(all: Record<Name, SVGTemplateResult>): Record<Name, SVGTemplateResult> => all;

export const icons = typed({
  arrowOut: icon(svg`<path d="M5 12h13M13 6l6 6-6 6"/>`),
  arrowIn: icon(svg`<path d="M19 12H6M11 6l-6 6 6 6"/>`),
  focus: icon(svg`<path d="M4 6h16M7 12h10M10 18h4"/>`),
  /** Added and removed: a plus over a minus, in the stroke of the others. */
  changes: icon(svg`<path d="M12 4.5v8M8 8.5h8"/><path d="M8 18h8"/>`),
  selection: icon(svg`<rect x="4" y="5" width="16" height="14" rx="1" stroke-dasharray="3 2.5"/><path d="M9 12l2.2 2.2L15 10"/>`),
  search: icon(svg`<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>`),
  toc: icon(svg`<path d="M4 6h16M4 12h16M4 18h10"/>`),
  /** A heading over pages: sections. Three shapes, on whole pixels at the size shown. */
  sections: icon(svg`<path d="M4 5.33h10.67"/><rect x="4" y="10.67" width="6.67" height="8" rx="1" fill="currentColor"/><rect x="13.33" y="10.67" width="6.67" height="8" rx="1" fill="currentColor"/>`),
  /** An answer to paste: a clipboard with an arrow into it. */
  paste: icon(svg`<path d="M9 5H6v16h12V5h-3"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M12 10.5v6M9 14l3 3 3-3"/>`),
  plus: icon(svg`<path d="M12 5v14M5 12h14"/>`),
  minus: icon(svg`<path d="M5 12h14"/>`),
  close: icon(svg`<path d="M6 6l12 12M18 6L6 18"/>`),
  present: icon(svg`<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>`),
  leave: icon(svg`<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>`),
  link: icon(svg`<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>`),
  download: icon(svg`<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>`),
  flag: icon(svg`<path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6"/>`),
  chevron: icon(svg`<path d="M9 6l6 6-6 6"/>`),
  prev: icon(svg`<path d="M15 5l-7 7 7 7"/>`),
  next: icon(svg`<path d="M9 5l7 7-7 7"/>`),
  layers: icon(svg`<path d="M12 4l9 5-9 5-9-5 9-5z"/><path d="M3 14l9 5 9-5"/>`),
  /** The settings: a gear of six teeth. */
  settings: icon(svg`<path d="M9.9 5.8L10.2 2.8L13.8 2.8L14.1 5.8A6.6 6.6 0 0 1 16.3 7L19.1 5.8L20.9 8.9L18.5 10.7A6.6 6.6 0 0 1 18.5 13.3L20.9 15.1L19.1 18.2L16.3 17A6.6 6.6 0 0 1 14.1 18.2L13.8 21.2L10.2 21.2L9.9 18.2A6.6 6.6 0 0 1 7.7 17L4.9 18.2L3.1 15.1L5.5 13.3A6.6 6.6 0 0 1 5.5 10.7L3.1 8.9L4.9 5.8L7.7 7A6.6 6.6 0 0 1 9.9 5.8z"/><circle cx="12" cy="12" r="2.6"/>`),
  /** Tags of the deck: a label with a hole. */
  tag: icon(svg`<path d="M4 4h7l9 9-7 7-9-9V4z"/><circle cx="8.5" cy="8.5" r="1.3"/>`),
  /** Pinning a tag: its slides get an edge in its colour. */
  pin: icon(svg`<path d="M9 4h6l-1 5 3 3H7l3-3-1-5z"/><path d="M12 12v8"/>`),
  options: icon(svg`<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>`),
  collapse: icon(svg`<path d="M7 5l5 4 5-4M7 19l5-4 5 4"/>`),
  /** Folding the groups: the same arrows, closing on one card. */
  foldGroups: icon(svg`<path d="M8.5 3.5l3.5 2.8 3.5-2.8M8.5 20.5l3.5-2.8 3.5 2.8"/><rect x="6" y="9.5" width="12" height="5" rx="1"/>`),
  expand: icon(svg`<path d="M7 9l5-4 5 4M7 15l5 4 5-4"/>`),
  info: icon(svg`<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.6v.1"/>`),
});

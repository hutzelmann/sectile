import { svg, type SVGTemplateResult } from 'lit';

const icon = (path: SVGTemplateResult) => svg`<svg class="icon" viewBox="0 0 24 24" width="18" height="18"
  fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
  aria-hidden="true">${path}</svg>`;

export const icons = {
  toc: icon(svg`<path d="M4 6h16M4 12h16M4 18h10"/>`),
  plus: icon(svg`<path d="M12 5v14M5 12h14"/>`),
  minus: icon(svg`<path d="M5 12h14"/>`),
  close: icon(svg`<path d="M6 6l12 12M18 6L6 18"/>`),
  link: icon(svg`<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>`),
  download: icon(svg`<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>`),
  chevron: icon(svg`<path d="M9 6l6 6-6 6"/>`),
  prev: icon(svg`<path d="M15 5l-7 7 7 7"/>`),
  next: icon(svg`<path d="M9 5l7 7-7 7"/>`),
  layers: icon(svg`<path d="M12 4l9 5-9 5-9-5 9-5z"/><path d="M3 14l9 5 9-5"/>`),
  collapse: icon(svg`<path d="M7 5l5 4 5-4M7 19l5-4 5 4"/>`),
  expand: icon(svg`<path d="M7 9l5-4 5 4M7 15l5 4 5-4"/>`),
};

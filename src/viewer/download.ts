/*
 * The download control: a link to the PDF, or, with several PDFs shown as one, a list of
 * them. No PDF is merged: the file a reader keeps is the author's.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { formatSize } from '../core/statistics.js';
import { icons } from './icons.js';
import type { ViewerParts } from './parts.js';

export function downloadControl(parts: ViewerParts): TemplateResult | typeof nothing {
  const { host: { noDownload }, document: { bytes, files }, panels } = parts;
  if (files.length === 0 || noDownload) return nothing;
  if (files.length === 1) {
    const name = bytes === null ? 'Download PDF' : `Download PDF (${formatSize(bytes)})`;
    return html`
            <a class="tool" href=${files[0].url} download=${files[0].name} aria-label=${name} title=${name}
              data-testid="download">${icons.download}<span class="word">Download</span></a>`;
  }
  return html`
            <button class="tool" aria-label="Download the PDFs" title="Download the PDFs" data-testid="download"
              aria-expanded=${panels.state.downloads ? 'true' : 'false'}
              @click=${() => panels.show('downloads')}>${icons.download}<span class="word">Download</span></button>`;
}

export function downloadList(parts: ViewerParts): TemplateResult | typeof nothing {
  const { host: { noDownload }, document: { files }, panels } = parts;
  if (!panels.state.downloads || noDownload || files.length < 2) return nothing;
  return html`
          <nav class="popover downloads" data-testid="downloads" aria-label="Download the PDFs" tabindex="-1">
            <ul>${files.map(({ url, name }) => html`
              <li><a href=${url} download=${name}>${name}</a></li>`)}</ul>
          </nav>`;
}

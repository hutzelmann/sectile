/*
 * The panels that pop out of the toolbar, at the top right of the grid: which of them are
 * drawn, and in which order.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { guard } from 'lit/directives/guard.js';
import type { DocumentModel } from '../core/model.js';
import { downloadList } from './download.js';
import type { ViewerParts } from './parts.js';

export function renderPopovers(parts: ViewerParts, model: DocumentModel | null): TemplateResult {
  const { host, selection, surfaces, missing, panels, tags, map, document } = parts;
  const tagged = (model?.tags.length ?? 0) > 0;
  return html`
          <!-- Panels that pop out of the toolbar share one row at the top right of the grid:
               same distance from the toolbar, same gap, never on top of each other. -->
          <div class="popovers ${map.state.map ? 'beside-map' : ''}">
          ${selection.state.selected.size > 0 && model && selection.state.panelOpen ? selection.panel() : nothing}
        ${surfaces.renderPanel()}
          ${missing.panel()}
          ${panels.state.options ? panels.options() : nothing}
          ${downloadList(parts)}
          ${tags.state.open && tagged ? tags.panel(model!) : nothing}
          ${panels.state.info && model
            ? guard([model, document.bytes, document.structure, host.src, missing.line], () => panels.info(model))
            : nothing}
          </div>
`;
}

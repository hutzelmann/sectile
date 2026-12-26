/*
 * What exists once and an extension draws itself: its section of the bar under the toolbar and
 * its panels. Also the button of the bar, which the viewer draws from the sections.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import type { BarSection, Extension, Surface } from './extension.js';
import type { ExtensionHost } from './host.js';
import { iconOf } from './pieces.js';

/** One share of the bar's button and of its name. */
export interface BarEntry {
  /** The name of the button where this is all the bar holds. */
  label: string;
  /** Its word in that name where the bar holds several. */
  name: string;
  icon: unknown;
  count: number | null;
  countId?: string;
  /** Words after the name. */
  note?: string;
}

/** What the bar holds, as its name. */
export function barName(entries: readonly BarEntry[]): string {
  const [first, second] = entries;
  if (!first) return 'Changes against the earlier version';
  return second ? `${first.name} and ${second.name.toLowerCase()}` : first.label;
}

export function renderBarButton(entries: readonly BarEntry[], open: boolean, toggle: () => void): TemplateResult {
  const names = entries.length === 1
    ? entries[0].label
    : entries.map((entry, i) => (i === 0 ? entry.name : entry.name.toLowerCase())).join(' and ');
  const label = `${names}: show or hide the bar${entries.map((entry) => entry.note ?? '').join('')}`;
  return html`
    <button class="tool counted" data-testid="changes-toggle" aria-expanded=${open ? 'true' : 'false'}
      aria-label=${label} title=${label} @click=${toggle}>${entries.map((entry) => html`${entry.icon}${entry.count === null
        ? nothing : html`<span class="count" data-testid=${entry.countId ?? nothing}>${entry.count}</span>`}`)}</button>`;
}

/** What the sections and panels need of the element. */
export interface SurfaceElement {
  readonly shadowRoot: ShadowRoot | null;
  requestUpdate(): void;
}

interface Panel { extension: Extension; name: string }

/**
 * The bar is named after the comparison, which was there first: its group needs another test
 * id, and alone in the bar its things lie in the bar itself.
 */
const BAR = 'changes';

export class Surfaces {
  readonly #element: SurfaceElement;
  readonly #host: ExtensionHost;
  /** Names of the slots of the bar that the page filled. */
  readonly #slotted = new Set<string>();
  #panel: Panel | null = null;
  /** What had the focus when the panel opened. */
  #from: HTMLElement | null = null;
  readonly #drawn = new Set<HTMLElement>();

  constructor(element: SurfaceElement, host: ExtensionHost) {
    this.#element = element;
    this.#host = host;
  }

  #filled(id: string): boolean {
    return this.#slotted.has(`${id}-start`) || this.#slotted.has(`${id}-actions`);
  }

  /** The shares of the extensions in the bar: those with something to show or with the page's content. */
  entries(): BarEntry[] {
    const present = new Set(this.#host.sections().map(({ ext }) => ext));
    return this.#host.bars().filter(({ ext, bar }) => !bar.always && (present.has(ext) || this.#filled(ext.id)))
      .map(({ ext, bar }) => this.#host.guard(ext, () => entryOf(ext, bar, present.has(ext)), {
        label: ext.id, name: ext.id, icon: nothing, count: null,
      }));
  }

  #slot(name: string): TemplateResult {
    return html`<slot name=${name} @slotchange=${(event: Event) => {
      if ((event.target as HTMLSlotElement).assignedElements().length > 0) this.#slotted.add(name);
      else this.#slotted.delete(name);
      this.#element.requestUpdate();
    }}></slot>`;
  }

  /**
   * Each extension's section, its start slot first in it; while it has nothing to show, the
   * slot alone. Each section is a group, apart by a line from the one before it.
   */
  renderSections(open: boolean): unknown {
    // With the bar closed, only what shows always.
    const present = new Set(this.#host.sections().filter(({ bar }) => open || bar.always).map(({ ext }) => ext));
    let grouped = false;
    return repeat(this.#host.bars(), ({ ext }) => ext, ({ ext, bar }) => {
      const slot = this.#slot(`${ext.id}-start`);
      if (!present.has(ext)) return slot;
      const loose = ext.id === BAR && present.size === 1;
      const kind = loose ? 'bar-contents' : grouped ? 'bar-group grouped' : 'bar-group';
      grouped = true;
      // The extension gets an element of its own, which takes no part in the layout.
      return html`<div class=${kind} data-testid=${ext.id === BAR ? `${ext.id}-group` : ext.id}
        role=${loose ? nothing : 'group'} aria-label=${loose ? nothing : bar.label}>${slot}
        <div class="bar-contents" data-section=${ext.id}></div></div>`;
    });
  }

  /** The extensions that add to the table of contents, and the one that draws its entries now. */
  contents(): ReturnType<ExtensionHost['contents']> { return this.#host.contents(); }
  contentsBy(): Extension | null { return this.#host.contentsBy(); }

  /** The label of the first section that shows whether or not the bar is open; null without one. */
  always(): string | null {
    return this.#host.sections().find(({ bar }) => bar.always)?.bar.label ?? null;
  }

  renderActions(): unknown {
    return repeat(this.#host.bars(), ({ ext }) => ext, ({ ext }) => this.#slot(`${ext.id}-actions`));
  }

  /** The name of the extension's panel that is open. */
  openPanel(extension: Extension): string | null {
    return this.#panel?.extension === extension ? this.#panel.name : null;
  }

  panel(extension: Extension, name: string | null): void {
    if (name === null) {
      // The focus goes back only from inside the panel: elsewhere it is where the reader put it.
      const inside = this.#element.shadowRoot?.activeElement?.closest('.ext-panel') != null;
      if (this.#panel?.extension === extension) this.closePanel(inside);
      return;
    }
    if (!this.#panel) this.#from = this.#element.shadowRoot?.activeElement as HTMLElement | null;
    this.#panel = { extension, name };
    this.#element.requestUpdate();
  }

  /** Closes the panel that was opened from the bar, which goes. */
  closeBarPanel(): void {
    if (this.#from?.closest('.changes')) this.closePanel(false);
  }

  /** Closes the panel that is open, if one is. */
  closePanel(focus: boolean): boolean {
    if (!this.#panel) return false;
    this.#panel = null;
    const from = this.#from;
    this.#from = null;
    this.#element.requestUpdate();
    if (focus && from) {
      // The grid may have drawn the control anew since.
      const key = from.getAttribute('data-fk');
      const now = from.isConnected || key === null ? from : this.#element.shadowRoot?.querySelector<HTMLElement>(`[data-fk="${key}"]`);
      now?.focus({ preventScroll: true });
    }
    return true;
  }

  renderPanel(): unknown {
    return repeat(this.#panel ? [this.#panel] : [], ({ extension, name }) => `${extension.id}/${name}`, ({ extension, name }) => html`
      <div class="popover ext-panel" data-ext=${extension.id} data-panel=${name}></div>`);
  }

  #fill(extension: Extension, surface: Surface, element: HTMLElement | null | undefined): void {
    if (!element) return;
    this.#drawn.add(element);
    this.#host.draw(extension, surface, element);
  }

  /** What extensions draw in the tag panel and in the table of contents. */
  #fillParts(root: ShadowRoot | null): void {
    for (const { ext, part } of this.#host.tags()) {
      if (part.foot) this.#fill(ext, part.foot, root?.querySelector<HTMLElement>(`[data-tags-foot="${ext.id}"]`));
    }
    for (const { ext, part } of this.#host.contents()) {
      if (part.foot) this.#fill(ext, part.foot, root?.querySelector<HTMLElement>(`[data-contents-foot="${ext.id}"]`));
      if (part.entries) this.#fill(ext, part.entries, root?.querySelector<HTMLElement>(`[data-contents="${ext.id}"]`));
    }
  }

  /** Lets the sections and the panel draw, after each update of the element. */
  draw(): void {
    const root = this.#element.shadowRoot;
    for (const element of this.#drawn) {
      if (element.isConnected) continue;
      element.replaceChildren();
      this.#drawn.delete(element);
    }
    for (const { ext, bar } of this.#host.sections()) {
      this.#fill(ext, (element) => bar.render(element), root?.querySelector<HTMLElement>(`[data-section="${ext.id}"]`));
    }
    this.#fillParts(root);
    const panel = this.#panel;
    if (!panel) return;
    const surface = panel.extension.panels?.[panel.name];
    if (surface) this.#fill(panel.extension, surface, root?.querySelector<HTMLElement>('.ext-panel'));
  }

  /** Forgets what an extension that was removed had open. */
  forget(extension: Extension): void {
    if (this.#panel?.extension === extension) this.closePanel(true);
    this.#slotted.delete(`${extension.id}-start`);
    this.#slotted.delete(`${extension.id}-actions`);
  }
}

function entryOf(extension: Extension, bar: BarSection, present: boolean): BarEntry {
  return {
    label: bar.label,
    name: bar.name ?? bar.label,
    icon: iconOf(bar.icon),
    count: present ? bar.count?.() ?? null : null,
    countId: `${extension.id}-count`,
    note: present ? bar.note?.() ?? '' : '',
  };
}

/*
 * The settings of the reader: what each is, where it is kept in the browser, and their panel.
 * Each holds what the host page's attribute says, else what the reader chose, else its default.
 */
import { html, nothing, type PropertyValues, type ReactiveController, type TemplateResult } from 'lit';
import { icons } from './icons.js';
import { drawn, type ViewerParts } from './parts.js';
import { forgetStored, readStored, readStoredFlag, store, storeFlag } from './util.js';

/** Said at the window when a setting changed, so that every viewer of the page holds it at once; its detail is true after "Reset settings". */
const SETTINGS_EVENT = 'sectile-settings';
/** The switches: the attribute of the host page, and the key in the browser. */
const SWITCHES = { talkLine: 'sectile.talk-line', map: 'sectile.minimap' } as const;
type Switch = keyof typeof SWITCHES;
/** What becomes of the pages a search did not find, as the reader chose last: no row, the line of the results sets it. */
const GREYED = 'sectile.greyed';
/** The colours: one of three, kept unless it is that of the device. */
const APPEARANCE = 'sectile.appearance';
const LOOKS = { device: 'Like the device', light: 'Light', dark: 'Dark' } as const;
type Look = keyof typeof LOOKS;
const look = (value: unknown): Look | null => (typeof value === 'string' && Object.hasOwn(LOOKS, value) ? value as Look : null);
const fixed = (given: unknown): given is 'on' | 'off' => given === 'on' || given === 'off';

export class Settings implements ReactiveController {
  readonly #parts: ViewerParts;
  /** `talkLine`: a presentation says which page of how many is shown; `map`: the map at the right edge; `appearance`: the colours. */
  readonly state: Record<Switch, boolean> & { appearance: Look };

  constructor(parts: ViewerParts) {
    this.#parts = parts;
    this.state = drawn(parts, this.#read());
    parts.host.addController(this);
  }

  hostConnected(): void {
    window.addEventListener(SETTINGS_EVENT, this.#changed);
    // What another viewer of the page changed meanwhile.
    this.#apply();
  }

  hostDisconnected(): void {
    window.removeEventListener(SETTINGS_EVENT, this.#changed);
  }

  #given(name: Switch): unknown {
    return name === 'map' ? this.#parts.host.minimap : this.#parts.host.talkLine;
  }

  #read(): Settings['state'] {
    const on = (name: Switch): boolean => {
      const given = this.#given(name);
      return fixed(given) ? given === 'on' : readStoredFlag(SWITCHES[name]) ?? true;
    };
    return { talkLine: on('talkLine'), map: on('map'), appearance: look(this.#parts.host.appearance) ?? look(readStored(APPEARANCE)) ?? 'device' };
  }

  /** Each setting as it is to be now; `reset` after "Reset settings", when nothing is kept. The host page's attribute `unmatched` decides too. */
  #apply(reset = false): void {
    const { host } = this.#parts;
    Object.assign(this.state, this.#read());
    // Light or dark is the element's colour scheme; that of the device leaves the element as the page has it.
    host.style.setProperty('--_scheme', this.state.appearance === 'device' ? '' : this.state.appearance);
    const grey = readStoredFlag(GREYED);
    if (!host.hasAttribute('unmatched') && (grey !== null || reset)) host.unmatched = grey ? 'grey' : 'hide';
  }

  /** Takes over the attributes of the host page. */
  fromHost(changed: PropertyValues): void {
    if (['minimap', 'talkLine', 'appearance'].some((name) => changed.has(name))) this.#apply();
  }

  /** The reader chose "Hidden" or "Greyed" for the other pages under a search. */
  greyed(grey: boolean): void {
    storeFlag(GREYED, grey);
    this.#tell();
  }

  /** A setting changed, here or in another viewer of the page; after "Reset settings" what else the viewer remembers is as at a first visit. */
  readonly #changed = (event: Event): void => {
    const { scroll, zoom, panels, toolbar } = this.#parts;
    const reset = (event as CustomEvent<boolean>).detail;
    scroll.holdTop();
    this.#apply(reset);
    if (!reset) return;
    zoom.reset();
    panels.state.selection = false;
    toolbar.setOpen(true);
  };

  #tell(reset = false): void {
    window.dispatchEvent(new CustomEvent(SETTINGS_EVENT, { detail: reset }));
  }

  #reset(): void {
    forgetStored();
    this.#tell(true);
    this.#parts.panels.say('Settings are reset.');
  }

  /** The gear in the toolbar; none where the host page has `no-settings`. */
  button(): TemplateResult | typeof nothing {
    return this.#parts.host.noSettings ? nothing : html`<button class="tool" data-testid="settings-toggle" aria-expanded=${this.#parts.panels.state.settings ? 'true' : 'false'}
            aria-label="Settings" title="Settings" @click=${() => this.#parts.panels.show('settings')}>${icons.settings}</button>`;
  }

  #switch(name: Switch, label: string, hint: string): TemplateResult {
    return html`
      <div class="set-row"><span id="set-${name}">${label}<small>${hint}</small></span>
        <button class="set-switch" role="switch" data-testid="set-${name}" aria-labelledby="set-${name}" aria-checked=${this.state[name] ? 'true' : 'false'}
          ?disabled=${fixed(this.#given(name))} @click=${() => { storeFlag(SWITCHES[name], !this.state[name]); this.#tell(); }}><span></span></button></div>`;
  }

  /** As radio buttons: an arrow goes to the next choice and chooses it. */
  readonly #arrows = (event: KeyboardEvent): void => {
    const step = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    event.stopPropagation();
    const all = [...(event.currentTarget as Element).children] as HTMLElement[];
    const next = all[(all.indexOf(event.target as HTMLElement) + step + all.length) % all.length];
    next.click();
    next.focus();
  };

  #looks(): TemplateResult {
    const { appearance } = this.state;
    return html`
      <div class="set-row set-look"><span id="set-look">Appearance</span>
        <span class="set-choice" role="radiogroup" aria-labelledby="set-look" @keydown=${this.#arrows}>${(Object.keys(LOOKS) as Look[]).map((name) => html`
          <button role="radio" data-testid="look-${name}" aria-checked=${name === appearance ? 'true' : 'false'} tabindex=${name === appearance ? 0 : -1}
            ?disabled=${look(this.#parts.host.appearance) !== null} @click=${() => { store(APPEARANCE, name === 'device' ? null : name); this.#tell(); }}>${LOOKS[name]}</button>`)}</span></div>`;
  }

  /** The panel: a row for each setting, and at its foot where they are kept and the way back. */
  panel(): TemplateResult | typeof nothing {
    if (!this.#parts.panels.state.settings || this.#parts.host.noSettings) return nothing;
    return html`
    <div class="popover settings" data-testid="settings" role="group" aria-label="Settings" tabindex="-1">
      <div class="info-head"><span class="info-name">Settings</span></div>
      ${this.#looks()}
      ${this.#switch('talkLine', 'Line while presenting', 'Which page of how many, and the end.')}
      ${this.#parts.view.state.narrow ? nothing : this.#switch('map', 'Map beside the pages', 'The small picture of all pages at the right.')}
      <div class="set-row"><small>Remembered in this browser, with the zoom. They hold nothing of your PDFs.</small>
        <button class="set-reset" data-testid="settings-reset" @click=${() => this.#reset()}>Reset settings</button></div>
    </div>`;
  }
}

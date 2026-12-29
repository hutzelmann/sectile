/*
 * The settings of the reader: what each is, where it is kept in the browser, and their panel.
 * Each starts with what the host page's attribute says, else with what the reader chose, else with its default.
 */
import { html, nothing, type PropertyValues, type ReactiveController, type TemplateResult } from 'lit';
import { icons } from './icons.js';
import { drawn, type ViewerParts } from './parts.js';
import { forgetStored, readStored, readStoredFlag, store, storeFlag } from './util.js';

/** Said at the window when a setting changed, so that every viewer of the page holds it at once; its detail names the setting, or says `reset` after "Reset settings". */
const SETTINGS_EVENT = 'sectile-settings';
/** The switches: the key in the browser, and whether each is on without a choice. */
const SWITCHES = {
  talkLine: { key: 'sectile.talk-line', unset: true },
  map: { key: 'sectile.minimap', unset: true },
  buttonWords: { key: 'sectile.button-words', unset: false },
} as const;
type Switch = keyof typeof SWITCHES;
/** What becomes of the pages a search did not find, as the reader chose last: no row, the panel of the search sets it. */
const UNMATCHED = 'sectile.unmatched';
/** The colours: one of three, kept unless it is that of the device. */
const APPEARANCE = 'sectile.appearance';
const LOOKS = { device: 'Like the device', light: 'Light', dark: 'Dark' } as const;
type Look = keyof typeof LOOKS;
const look = (value: unknown): Look | null => (typeof value === 'string' && Object.hasOwn(LOOKS, value) ? value as Look : null);
const NAMES = ['talkLine', 'map', 'appearance', 'buttonWords'] as const;
type Name = typeof NAMES[number];

export class Settings implements ReactiveController {
  readonly #parts: ViewerParts;
  /** `talkLine`: a presentation says which page of how many is shown; `map`: the map at the right edge; `appearance`: the colours;
   *  `buttonWords`: the buttons of the toolbar show their words. */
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

  /** Each setting as kept in the browser, else its default; with `start`, as at loading: what the host page's attribute says comes first. */
  #read(start = true): Settings['state'] {
    const { minimap = null, talkLine = null, appearance = null, buttonWords = null } = start ? this.#parts.host : {};
    const on = (given: unknown, name: Switch): boolean => (given === 'on' || given === 'off' ? given === 'on' : readStoredFlag(SWITCHES[name].key) ?? SWITCHES[name].unset);
    return {
      talkLine: on(talkLine, 'talkLine'), map: on(minimap, 'map'), buttonWords: on(buttonWords, 'buttonWords'),
      appearance: look(appearance) ?? look(readStored(APPEARANCE)) ?? 'device',
    };
  }

  /**
   * Takes these settings anew. The host page's attribute is what the viewer starts with; what the reader switches
   * after that holds for the visit (`start` false). `reset` after "Reset settings", when nothing is kept. The
   * attribute `unmatched` decides.
   */
  #apply(names: readonly Name[] = NAMES, start = true, reset = false): void {
    const { host } = this.#parts;
    const read = this.#read(start);
    Object.assign(this.state, Object.fromEntries(names.map((name) => [name, read[name]])));
    // Light or dark is the element's colour scheme; that of the device leaves the element as the page has it.
    host.style.setProperty('--_scheme', this.state.appearance === 'device' ? '' : this.state.appearance);
    // An earlier key held "greyed or not".
    const kept = readStored(UNMATCHED) ?? (readStoredFlag('sectile.greyed') ? 'grey' : null);
    if (!host.hasAttribute('unmatched') && (kept !== null || reset)) host.unmatched = kept === 'grey' || kept === 'headings' ? kept : 'hide';
  }

  /** Takes over the attributes of the host page that changed. */
  fromHost(changed: PropertyValues): void {
    const names = NAMES.filter((name) => changed.has(name === 'map' ? 'minimap' : name));
    if (names.length > 0) this.#apply(names);
  }

  /** The reader chose what becomes of the pages a search does not find. */
  unmatched(value: string): void {
    store(UNMATCHED, value);
    this.#tell('unmatched');
  }

  /** A setting changed, here or in another viewer of the page; after "Reset settings" what else the viewer remembers is as at a first visit. */
  readonly #changed = (event: Event): void => {
    const { scroll, zoom, panels, toolbar } = this.#parts;
    const what = (event as CustomEvent<Name | 'unmatched' | 'reset'>).detail;
    scroll.holdTop();
    // What the reader switched holds, whatever the host page's attribute began with; a reset begins anew.
    if (what !== 'reset') return this.#apply(what === 'unmatched' ? [] : [what], false);
    this.#apply(NAMES, true, true);
    zoom.reset();
    panels.state.selection = false;
    toolbar.setOpen(true);
  };

  #tell(what: Name | 'unmatched' | 'reset'): void {
    window.dispatchEvent(new CustomEvent(SETTINGS_EVENT, { detail: what }));
  }

  #reset(): void {
    forgetStored();
    this.#tell('reset');
    this.#parts.panels.say('Settings are reset.');
  }

  /** The gear in the toolbar; none where the host page has `no-settings`. */
  button(): TemplateResult | typeof nothing {
    return this.#parts.host.noSettings ? nothing : html`<button class="tool" data-testid="settings-toggle" aria-expanded=${this.#parts.panels.state.settings ? 'true' : 'false'}
            aria-label="Settings" title="Settings" @click=${() => this.#parts.panels.show('settings')}>${icons.settings}<span class="word">Settings</span></button>`;
  }

  #switch(name: Switch, label: string, hint?: string): TemplateResult {
    return html`
      <div class="set-row"><span id="set-${name}">${label}${hint ? html`<small>${hint}</small>` : nothing}</span>
        <button class="set-switch" role="switch" data-testid="set-${name}" aria-labelledby="set-${name}" aria-checked=${this.state[name] ? 'true' : 'false'}
          @click=${() => { storeFlag(SWITCHES[name].key, !this.state[name]); this.#tell(name); }}><span></span></button></div>`;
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
            @click=${() => { store(APPEARANCE, name === 'device' ? null : name); this.#tell('appearance'); }}>${LOOKS[name]}</button>`)}</span></div>`;
  }

  /** The panel: a row for each setting, and at its foot where they are kept and the way back. */
  panel(): TemplateResult | typeof nothing {
    if (!this.#parts.panels.state.settings || this.#parts.host.noSettings) return nothing;
    return html`
    <div class="popover settings" data-testid="settings" role="group" aria-label="Settings" tabindex="-1">
      <div class="info-head"><span class="info-name">Settings</span></div>
      ${this.#looks()}
      ${this.#switch('talkLine', 'Line while presenting', 'Which page of how many, and the end.')}
      ${this.#parts.view.state.narrow ? nothing : html`${this.#switch('map', 'Map beside the pages', 'The small picture of all pages at the right.')}
      ${this.#switch('buttonWords', 'Words on buttons', this.#parts.toolbar.state.unfit ? 'The window is too narrow for them now.' : undefined)}`}
      <div class="set-row"><small>Remembered in this browser, with the zoom. They hold nothing of your PDFs.</small>
        <button class="set-reset" data-testid="settings-reset" @click=${() => this.#reset()}>Reset settings</button></div>
    </div>`;
  }
}

/* What the viewer draws for its extensions on cards, piles and headings. */
import { html, noChange, nothing, render, type ElementPart, type TemplateResult } from 'lit';
import { Directive, directive, type DirectiveParameters } from 'lit/directive.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { framesUnder, type Heading } from '../core/model.js';
import type { Decoration, Piece, Target } from './extension.js';
import { icons } from './icons.js';

/** Keeps the attributes of an element as an object names them, each under `prefix`. */
class Attributes extends Directive {
  #set: string[] = [];

  render(_values: Readonly<Record<string, string | undefined>> | undefined, _prefix: string) {
    return noChange;
  }

  override update(part: ElementPart, [values, prefix]: DirectiveParameters<this>) {
    const element = part.element;
    for (const name of this.#set) if (values?.[name] === undefined) element.removeAttribute(prefix + name);
    this.#set = Object.keys(values ?? {}).filter((name) => values![name] !== undefined);
    for (const name of this.#set) element.setAttribute(prefix + name, values![name]!);
    return noChange;
  }
}

const attributes = directive(Attributes);

/** Keeps the `data-*` attributes of an element as an object names them. */
const dataAttributes = (data: Readonly<Record<string, string>> | undefined) => attributes(data, 'data-');

export function iconOf(icon: string): unknown {
  if (icon.startsWith('<')) return unsafeHTML(icon);
  return Object.hasOwn(icons, icon) ? icons[icon as keyof typeof icons] : nothing;
}

const markup = new Map<string, string>();

/** The SVG markup of one of the viewer's icons, for an extension's own drawing; "" for none. */
export function iconMarkup(name: string): string {
  let found = markup.get(name);
  if (found === undefined) {
    const holder = document.createElement('div');
    if (Object.hasOwn(icons, name)) render(icons[name as keyof typeof icons], holder);
    // Without the comments lit marks its place with.
    const comments = document.createNodeIterator(holder, NodeFilter.SHOW_COMMENT);
    for (let node = comments.nextNode(); node; node = comments.nextNode()) (node as Comment).remove();
    found = holder.innerHTML.trim();
    markup.set(name, found);
  }
  return found;
}

function press(piece: Piece, event: MouseEvent): void {
  // The press is the piece's own: the card below it is not selected.
  event.stopPropagation();
  try {
    piece.press!(event);
  } catch (error) {
    console.error(`sectile: pressing the piece "${piece.class}" failed`, error);
  }
}

/* A template names its element: one per element a still piece may be. */
const STILL = {
  span: (own: unknown, data: unknown, content: unknown) => html`<span ${own} ${data}>${content}</span>`,
  i: (own: unknown, data: unknown, content: unknown) => html`<i ${own} ${data}>${content}</i>`,
  b: (own: unknown, data: unknown, content: unknown) => html`<b ${own} ${data}>${content}</b>`,
};

function renderPiece(piece: Piece): TemplateResult {
  const content = html`${piece.icon ? iconOf(piece.icon) : nothing}${piece.text ?? nothing}${piece.parts?.map(renderPiece) ?? nothing}`;
  if (!piece.press) {
    const own = attributes({
      class: piece.class, title: piece.title, 'aria-label': piece.label,
      'aria-hidden': piece.label === undefined ? 'true' : undefined, style: piece.style,
    }, '');
    return STILL[piece.element ?? 'span'](own, dataAttributes(piece.data), content);
  }
  const open = piece.expanded === undefined ? nothing : String(piece.expanded);
  return html`<button type="button" class=${piece.class} title=${piece.title ?? nothing} aria-label=${piece.label ?? nothing}
    aria-haspopup=${piece.expanded === undefined ? nothing : 'true'} aria-expanded=${open} style=${piece.style ?? nothing}
    ${dataAttributes(piece.data)} @click=${(event: MouseEvent) => press(piece, event)}>${content}</button>`;
}

function renderPieces(pieces: readonly Piece[], at: Piece['at']): TemplateResult[] {
  return pieces.filter((piece) => piece.at === at).map(renderPiece);
}

/** What all extensions add to one card, pile or heading. */
export interface Decorated {
  class: string;
  data: Readonly<Record<string, string>>;
  /** Words for the accessible name, each after a comma. */
  label: string;
  at(place: Piece['at']): TemplateResult[];
}

export function decorated(decorations: readonly Decoration[]): Decorated {
  const pieces = decorations.flatMap((decoration) => decoration.pieces ?? []);
  return {
    class: decorations.map((decoration) => decoration.class ?? '').join(' ').trim(),
    data: Object.assign({}, ...decorations.map((decoration) => decoration.data)) as Record<string, string>,
    label: decorations.map((decoration) => (decoration.label ? `, ${decoration.label}` : '')).join(''),
    at: (place) => renderPieces(pieces, place),
  };
}

export { dataAttributes };

/** A pile, tab, name or row of a heading, standing for its own slides (a pile) or all under it. */
export function groupTarget(heading: Heading, as: 'pile' | 'tab' | 'name' | 'row', folded: boolean): Target {
  return {
    kind: 'group', heading, folded, as,
    get frames() { return as === 'pile' ? heading.frames : framesUnder(heading); },
  };
}

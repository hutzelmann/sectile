/*
 * Tags the reader adds while editing: what the tag field knows, and what it does to the PDFs.
 * A tag the PDF brings is held: the reader adds to it and cannot take it away or rename it.
 */
import { cardWord, type Frame } from '../core/model.js';
import { addTag, dropTag, mergeTags, nameProblem, offerTags, removeTag, renameTag, tagKey, tagName, type PageTag, type TagOffer } from '../core/pagetags.js';
import { addTagTerm, removeTagTerms } from '../core/query.js';
import type { TagAnswer } from '../core/tagprompt.js';
import type { EditState } from './state.js';

/** A tag as the field lists it for the pages selected. */
export interface TagRow {
  key: string;
  label: string;
  /** How many of the selected carry it. */
  state: 'all' | 'some' | 'none';
  /** All that carry it have it from the PDF: it cannot be taken off them. */
  fixed: boolean;
  /** The reader added it somewhere: it can be renamed and removed. */
  own: boolean;
  /** The PDF brings it on some page. */
  held: boolean;
  /** How many slides carry it. */
  total: number;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export class TagWork {
  /** The field is open. */
  open = false;
  typed = '';
  /** The entry of the list that Enter takes. */
  at = 0;
  /** The tag whose "Rename" and "Remove" show, and the one whose name is typed, by key. */
  more: string | null = null;
  renaming: string | null = null;
  /** The dialog that asks an assistant is open. */
  asking = false;
  /** The field was open since editing began: the pages selected were selected for it. */
  used = false;
  /** What gets the focus once the field is drawn. */
  focus: 'field' | 'button' | 'name' | 'ask' | 'acts' | 'more' | null = null;
  /** The tag whose menu was closed with Escape: its button gets the focus. */
  closed = '';
  /** Why the last thing asked for was not done, and for how many selected that was said. */
  problem: string | null = null;
  #problemFor = 0;

  constructor(readonly edit: EditState) {}

  get #frames(): readonly Frame[] {
    return this.edit.deck?.model.frames ?? [];
  }

  /** "page" or "slide", as the PDFs shown have them. */
  get word(): 'slide' | 'page' {
    return cardWord(this.edit.deck?.model);
  }

  /** The slides selected, in order. */
  selected(): Frame[] {
    const chosen = this.edit.ctx?.selection ?? new Set<number>();
    return this.#frames.filter((frame) => chosen.has(frame.index));
  }

  /** For each tag the reader added, the slides that carry it by that. */
  #added(): Map<string, Set<number>> {
    const { deck } = this.edit;
    const added = new Map<string, Set<number>>();
    if (!deck) return added;
    const pages = deck.sources.map((source) => new Map(source.tags.map((tag) => [tagKey(tag.name), new Set(tag.pages)])));
    for (const frame of this.#frames) {
      for (const [key, tagged] of pages[frame.source] ?? []) {
        if (!frame.pages.some((page) => tagged.has(page))) continue;
        const frames = added.get(key) ?? new Set<number>();
        added.set(key, frames.add(frame.index));
      }
    }
    return added;
  }

  /** Every tag of the PDFs shown, with what the selection has of it. */
  rows(): TagRow[] {
    const { deck } = this.edit;
    if (!deck) return [];
    const selected = this.selected();
    const added = this.#added();
    return deck.model.tags.map((tag) => {
      const mine = added.get(tag.key) ?? new Set<number>();
      const carrying = this.#frames.filter((frame) => frame.tags.includes(tag.key));
      const chosen = selected.filter((frame) => frame.tags.includes(tag.key));
      const state = chosen.length === 0 ? 'none' : chosen.length === selected.length ? 'all' : 'some';
      return {
        key: tag.key, label: tag.label, state, total: carrying.length, own: mine.size > 0,
        held: carrying.some((frame) => !mine.has(frame.index)),
        fixed: chosen.length > 0 && chosen.every((frame) => !mine.has(frame.index)),
      };
    });
  }

  /** What the list holds for what is typed: the tags in use that match, then a new one. */
  offer(): TagOffer<TagRow> {
    return offerTags(this.rows(), this.typed);
  }

  /** The tags of each PDF as they would be after `change` to those of the frames' PDFs. */
  #perPdf(frames: readonly Frame[], change: (tags: readonly PageTag[], pages: number[]) => PageTag[]): Map<number, PageTag[]> {
    const { deck } = this.edit;
    const changes = new Map<number, PageTag[]>();
    if (!deck) return changes;
    deck.sources.forEach((source, at) => {
      const pages = frames.filter((frame) => frame.source === at).flatMap((frame) => frame.pages);
      if (pages.length > 0) changes.set(at, change(source.tags, pages));
    });
    return changes;
  }

  /** What is said of the last thing asked for; nothing once the selection is another. */
  get refused(): string | null {
    return this.#problemFor === (this.edit.ctx?.selection.size ?? 0) ? this.problem : null;
  }

  #refuse(why: string): void {
    this.problem = why;
    this.#problemFor = this.edit.ctx?.selection.size ?? 0;
    this.edit.ctx?.refresh();
  }

  #done(): void {
    this.problem = null;
    this.typed = '';
    this.at = 0;
    this.more = this.renaming = null;
    this.focus = 'field';
  }

  /** Puts a tag on all the pages selected; where all carry it, takes it off them. */
  toggle(row: Pick<TagRow, 'key' | 'label' | 'state'>): void {
    const selected = this.selected();
    const { word } = this;
    if (selected.length === 0) return this.#refuse(`Select ${word}s first.`);
    const added = this.#added().get(row.key) ?? new Set<number>();
    if (row.state !== 'all') {
      const frames = selected.filter((frame) => !frame.tags.includes(row.key));
      this.#done();
      this.edit.tagStep(this.#perPdf(frames, (tags, pages) => addTag(tags, row.label, pages)),
        `Tagged ${plural(frames.length, word)} “${row.label}”.`, `${plural(frames.length, word)} ${frames.length === 1 ? 'is' : 'are'} no longer tagged “${row.label}”.`);
      return;
    }
    const frames = selected.filter((frame) => added.has(frame.index));
    if (frames.length === 0) return this.#refuse(`“${row.label}” comes from the PDF and stays on ${selected.length === 1 ? `this ${word}` : `these ${word}s`}.`);
    const stays = selected.length - frames.length;
    this.#done();
    this.edit.tagStep(this.#perPdf(frames, (tags, pages) => removeTag(tags, row.key, pages)),
      `Took “${row.label}” off ${plural(frames.length, word)}.${stays > 0 ? ` On ${stays} it comes from the PDF and stays.` : ''}`,
      `“${row.label}” is on ${plural(frames.length, word)} again.`);
  }

  /** Makes a tag of the name typed and puts it on the pages selected. */
  add(typed: string): void {
    const why = nameProblem(typed);
    if (why) return this.#refuse(why);
    const known = this.rows().find((row) => row.key === tagKey(typed));
    if (known) return this.toggle(known.state === 'all' ? { ...known, state: 'some' } : known);
    this.toggle({ key: tagKey(typed), label: tagName(typed), state: 'none' });
  }

  /** Enter in the field: the entry highlighted, which is the first unless the arrows moved. */
  take(): void {
    const { matches, add } = this.offer();
    const row = matches[this.at];
    if (row) this.toggle(row);
    else if (add !== null) this.add(add);
  }

  /** The tags of every PDF that has the key, changed. */
  #everywhere(key: string, change: (tags: readonly PageTag[]) => PageTag[]): Map<number, PageTag[]> {
    const changes = new Map<number, PageTag[]>();
    this.edit.deck?.sources.forEach((source, at) => {
      if (source.tags.some((tag) => tagKey(tag.name) === key)) changes.set(at, change(source.tags));
    });
    return changes;
  }

  /** A search for a tag that is renamed asks for its new name; for one that is gone it asks no longer: the grid is not left empty. */
  #follow(key: string, into: string | null): void {
    const element = this.edit.ctx?.element as (HTMLElement & { search?(query: string): void }) | undefined;
    const typed = element?.shadowRoot?.querySelector<HTMLInputElement>('.search > input')?.value ?? '';
    const rest = removeTagTerms(typed, key);
    if (rest !== typed) element?.search?.(into === null ? rest : addTagTerm(rest, into));
  }

  /** Calls a tag anew on every page. A name another tag has makes the two one. */
  rename(row: TagRow, typed: string): void {
    const name = tagName(typed);
    this.renaming = null;
    this.focus = 'field';
    if (name === '' || name === row.label) return this.edit.ctx?.refresh();
    if (row.held) return this.#refuse(`“${row.label}” comes from the PDF: it keeps its name.`);
    const into = this.rows().find((each) => each.key === tagKey(name) && each.key !== row.key);
    this.#done();
    this.edit.tagStep(this.#everywhere(row.key, (tags) => renameTag(tags, row.key, into?.label ?? name)),
      into ? `“${row.label}” is now part of “${into.label}”.` : `“${row.label}” is called “${name}”.`,
      into ? `“${row.label}” is a tag of its own again.` : `“${name}” is called “${row.label}” again.`);
    this.#follow(row.key, into?.key ?? tagKey(name));
  }

  /** Takes a tag off every page the reader put it on. */
  remove(row: TagRow): void {
    const added = this.#added().get(row.key)?.size ?? 0;
    if (added === 0) return this.#refuse(`“${row.label}” comes from the PDF and stays.`);
    this.#done();
    this.edit.tagStep(this.#everywhere(row.key, (tags) => dropTag(tags, row.key)),
      `“${row.label}” is removed from ${plural(added, this.word)}.${row.held ? ' Where the PDF brings it, it stays.' : ''}`,
      `“${row.label}” is back on ${plural(added, this.word)}.`);
    if (!row.held) this.#follow(row.key, null);
  }

  /** Adds what an answer gives: no page loses a tag, no section changes. One step. */
  merge(answer: TagAnswer): void {
    const { deck } = this.edit;
    if (!deck || answer.fits.length === 0) return;
    const changes = new Map<number, PageTag[]>();
    const names = new Set<string>();
    let pages = 0;
    for (const fit of answer.fits) {
      const at = deck.sources.findIndex((source) => source.name === fit.name);
      if (at < 0) continue;
      // A tag in use keeps its name, also one the PDF brings.
      const known = new Map(deck.model.tags.map((tag) => [tag.key, tag.label]));
      const tags = fit.tags.map((tag) => ({ ...tag, name: known.get(tagKey(tag.name)) ?? tag.name }));
      changes.set(at, mergeTags(deck.sources[at].tags, tags));
      for (const tag of tags) names.add(tagKey(tag.name));
      pages += new Set(tags.flatMap((tag) => tag.pages)).size;
    }
    this.#done();
    this.asking = false;
    this.focus = 'button';
    this.edit.tagStep(changes, `${plural(names.size, 'tag')} on ${plural(pages, 'page')} added.`, `The ${plural(names.size, 'tag')} of the answer ${names.size === 1 ? 'is' : 'are'} gone again.`);
  }
}

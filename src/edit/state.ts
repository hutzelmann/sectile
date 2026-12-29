/* What the editing of one viewer knows: whether it is on, the rows it works on, what can be taken back. */
import type { DocumentModel, Frame, Heading, RawOutlineItem } from '../core/model.js';
import {
  canStart, cleanName, entriesOf, levelChoices, levelWord, loneTop, outlineOfEntries, ownHeadings, reachOf, removeHeading, renameEntry, shiftLevel, startHeading, startPart,
  type Edited, type OutlineEntry,
} from '../core/outlineedit.js';
import type { PageTag } from '../core/pagetags.js';
import { formatSections } from '../core/sections.js';
import type { Deck, ViewerContext } from '../viewer/extension.js';

/** Detail of the `sectionsedit` event: one PDF's sections, title or tags were changed, or a change was taken back. */
export interface SectionsEditDetail {
  /** What was done; `undo` when a change was taken back. */
  change: 'rename' | 'level' | 'remove' | 'start' | 'title' | 'sections' | 'tags' | 'undo';
  /** The PDF: its file name and page count. */
  name: string;
  pages: number;
  /** What the PDF is called, where that was set among several PDFs; null where it was not. */
  title: string | null;
  /** Its sections now; null where it shows its own bookmarks. */
  outline: RawOutlineItem[] | null;
  /** The tags added to its pages, by position from 0; those the PDF brings are not among them. */
  tags: PageTag[];
  /** Both as the text of a sections file for this PDF. */
  text: string;
  /** How many changes can still be taken back. */
  undoable: number;
}

/** One of the PDFs shown, as a list to work on; `entries` null where it cannot be edited. */
interface Pdf {
  entries: OutlineEntry[] | null;
  /** The heading of the overview to its entry. */
  ofHeading: Map<number, number>;
  /** The heading that stands for the PDF among several; null for the only PDF. */
  top: Heading | null;
  /** True where that heading is also the one heading of the PDF itself. */
  merged: boolean;
}

/** A heading of the table of contents as editing sees it. */
export interface Row {
  heading: Heading;
  source: number;
  /** `pdf`: the heading of a PDF among several. */
  kind: 'own' | 'pdf';
  /** Its entry in the PDF's list; -1 where it has none. */
  at: number;
  /** Tells the row apart across changes. */
  key: string;
  /** False: the PDF cannot be edited. */
  editable: boolean;
}

/** What a PDF is given to bring a state back. */
interface Back { outline?: RawOutlineItem[] | null; title?: string | null; tags?: PageTag[] | null }

/** One step that can be taken back. `back` is anything that undoes it, not only a change of headings. */
interface Step { undone: string; back(): void }

export type Action = 'rename' | 'up' | 'down' | 'remove' | 'part';

/** The key of the menu of levels beside "Section here", where a row's menu has the row's key. */
export const LEVELS = 'levels';
/** The key of the menu of "With AI" likewise. */
export const AI = 'ai';

/** One level a heading started at a page can have, as the menu shows it. */
export interface LevelItem {
  /** The level in the PDF's list; 0 for a part. */
  level: number;
  /** What the heading will be: "Part", "Chapter", "Section". */
  word: string;
  /** Where it lands and what it holds; null where it cannot be. */
  note: string | null;
  /** Why it cannot be; null where it can. */
  why: string | null;
  /** True for the level "Section here" takes. */
  usual: boolean;
  /** True: not among the choices; "Section here" may still take it. */
  hidden?: true;
}

/** Among several PDFs each PDF is the first level and has the colour: no part and no chapter is made there. */
const AMONG = 'Among several PDFs each PDF is the first level.';

/** Names as a menu says them: one, two, or two and how many more. */
function named(names: readonly string[]): string {
  const quoted = names.slice(0, 2).map((name) => `“${name}”`);
  if (names.length <= 2) return quoted.join(' and ');
  return `${quoted.join(', ')} and ${names.length - 2} more`;
}

/** Below this width the viewer is as narrow as a phone, and the table of contents lies over the pages. */
const NARROW = 640;

const HINT = 'The PDF itself is not changed.';
/** Said with the first change of sections a PDF brought itself: how they come back. `RESTORE` is the button for it where one PDF is shown. */
export const RESTORE = 'Restore the PDF’s own sections';
const OWN = (one: boolean) => ` The PDF file stays as it is. “${one ? RESTORE : 'Remove sections…'}” below the table of contents brings back what it had.`;

function pdfOf(deck: Deck, source: number): Pdf {
  const several = deck.sources.length > 1;
  const alone = deck.sources[source].model;
  const none: Pdf = { entries: null, ofHeading: new Map(), top: null, merged: false };
  // Several parts of one page: their names are not headings.
  const editable = alone.leafBookmarks !== 'part';
  const { entries, ofHeading } = entriesOf(alone);
  if (!several) return editable ? { ...none, entries, ofHeading } : none;
  const own = ownHeadings(deck.model, source, alone);
  if (!own) return none;
  const map = new Map([...own.own].map(([id, ownId]) => [id, ofHeading.get(ownId) ?? -1]));
  return { entries: editable ? entries : null, ofHeading: map, top: own.top, merged: own.merged };
}

export class EditState {
  ctx: ViewerContext | null = null;
  #on = false;
  /** The row whose menu is open, and the row whose name is typed, by their keys. */
  menu: string | null = null;
  renaming: string | null = null;
  /** The page the menu of levels was opened at with a key, and what gets the focus back then; else it is for the first page selected. */
  menuAt: number | undefined = undefined;
  menuBack: HTMLElement | null = null;
  /** What happened last, for the line; null: the hint. */
  said: string | null = null;
  /** What gets the focus once the rows are drawn anew: a row's key and which of its controls. */
  focus: { key: string; what: 'entry' | 'more' | 'name' } | null = null;
  /** The tag field of this editing, which closes with it. */
  tagging: { open: boolean; asking: boolean; used: boolean } | null = null;
  /** What the page says once editing ends, given by the page; null: nothing. */
  afterDone: (() => string | null) | null = null;
  /** Changes and changes taken back since editing began. */
  acts = 0;
  /** Editing opened the table of contents: it closes with "Done". */
  #opened = false;
  /** The row of the section started last, until its name is given. */
  #started: string | null = null;
  /** The one PDF shown brought sections of its own, which were changed here: removing the changed ones restores them. */
  restores = false;
  readonly #steps: Step[] = [];
  /** A step is being taken back: what the viewer tells of it is this editing's own doing. */
  #undoing = false;
  #pdfs: { model: DocumentModel; list: Pdf[] } | null = null;
  #urls = '';
  /** Titles read from the pages, for the name of a section started there. */
  #read: readonly (string | null)[] = [];

  /** Editing is on. Tags can be added to any PDF; headings only where `offered`. */
  get on(): boolean {
    return this.#on && this.deck !== null;
  }

  set on(on: boolean) {
    this.#on = on;
  }

  get deck(): Deck | null {
    return this.ctx?.deck ?? null;
  }

  get undoable(): number {
    return this.#steps.length;
  }

  /** What the line says: what happened last, else that the PDF is safe. */
  get line(): string {
    return this.said ?? HINT;
  }

  /** The PDF shown is another one: reading again, and nothing to take back. The same PDFs with other headings stay. */
  document(deck: Deck | null): void {
    if (!deck) return;
    const urls = deck.sources.map((source) => source.url).join('\n');
    void deck.readTitles().then((titles) => { if (urls === this.#urls) this.#read = titles; });
    if (urls === this.#urls) return;
    this.#urls = urls;
    this.#read = [];
    this.restores = false;
    this.forget();
    this.on = false;
    this.#opened = false;
    this.menu = this.renaming = this.said = null;
    if (this.tagging) this.tagging.open = this.tagging.asking = false;
  }

  /** Forgets what could be taken back: the sections came anew from elsewhere. */
  forget(): void {
    if (!this.#undoing) this.#steps.length = 0;
  }

  /** The viewer's dialog gave sections or took them away. While editing that is a step like any other: the line says it, and
   *  "Undo" takes it back. In reading the viewer's note does both, and what was done before cannot be taken back over it. */
  answered(said: string, back: () => void): boolean {
    if (!this.on) {
      this.forget();
      return false;
    }
    this.#steps.push({ undone: 'The sections are as they were before.', back });
    this.menu = this.renaming = this.focus = null;
    this.acts++;
    this.said = said;
    this.ctx?.refresh();
    return true;
  }

  #pdf(source: number): Pdf | null {
    const { deck } = this;
    if (!deck) return null;
    if (this.#pdfs?.model !== deck.model) this.#pdfs = { model: deck.model, list: deck.sources.map((_, i) => pdfOf(deck, i)) };
    return this.#pdfs.list[source] ?? null;
  }

  /** Whether sections can be edited: in a PDF that can be edited, also where it has none yet and the first is started at a page. */
  get offered(): boolean {
    const { deck } = this;
    return !!deck && deck.sources.some((_, i) => this.#pdf(i)?.entries);
  }

  /** The headings in the order of the table of contents. */
  rows(): Row[] {
    const { deck } = this;
    if (!deck) return [];
    const { frames, headings } = deck.model;
    return headings.map((heading) => {
      // A heading belongs to the PDF of the page it stands before.
      const source = (frames[heading.frameIndex] ?? frames[frames.length - 1])?.source ?? 0;
      const pdf = this.#pdf(source)!;
      const top = pdf.top === heading;
      const at = pdf.ofHeading.get(heading.id) ?? -1;
      return { heading, source, kind: top ? 'pdf' : 'own', at, key: top ? `${source}:pdf` : `${source}:${at}`, editable: pdf.entries !== null && (top || at >= 0) };
    });
  }

  row(key: string | null): Row | null {
    return key === null ? null : this.rows().find((row) => row.key === key) ?? null;
  }

  /** Why an action is not possible for a row; null where it is. */
  why(row: Row, action: Action): string | null {
    const pdf = this.#pdf(row.source);
    if (!pdf?.entries || !row.editable) return 'The headings of this PDF cannot be changed.';
    if (action === 'rename') return null;
    if (action === 'part') return this.#part(row)?.why ?? null;
    if (row.kind === 'pdf') return this.#whyPdf(pdf, action);
    const result = this.#changed(pdf.entries, row.at, action);
    if (!('why' in result)) return null;
    // Among several PDFs the first level of a PDF lies below the PDF's heading.
    return pdf.top && action === 'up' && pdf.entries[row.at].level === 1 ? 'It stands directly below its PDF.' : result.why;
  }

  #whyPdf(pdf: Pdf, action: Action): string | null {
    if (action !== 'remove') return 'Each PDF stands on the first level.';
    if (pdf.merged) return 'Each PDF keeps one heading.';
    return loneTop(pdf.entries!) >= 0 ? null : 'Each PDF keeps one heading, and this one has several chapters below it. Rename it instead.';
  }

  /** What an action does, said in the menu before it is done: removing the heading of a PDF or a part, starting a part; null where nothing is to say. */
  note(row: Row, action: Action): string | null {
    const pdf = this.#pdf(row.source);
    if (!pdf?.entries || this.why(row, action)) return null;
    if (action === 'part') return this.#part(row)?.note ?? null;
    if (action !== 'remove') return null;
    if (row.kind === 'pdf') return `The PDF is then called “${pdf.entries[loneTop(pdf.entries)].title}”.`;
    return row.heading.rank === 0 ? 'Its chapters stay.' : null;
  }

  /** "Start a part here" stands in the menu of a chapter of the one PDF shown: a part begins where a chapter begins. */
  partOffered(row: Row): boolean {
    return row.kind === 'own' && row.heading.rank === 1 && this.deck?.sources.length === 1;
  }

  /** The part that can start where a row's heading begins. */
  #part(row: Row): LevelItem | null {
    const frame = this.deck?.model.frames[row.heading.frameIndex];
    return (frame && this.#choices(frame).find((each) => each.level === 0)) ?? null;
  }

  #changed(entries: readonly OutlineEntry[], at: number, action: Action): Edited {
    if (action === 'remove') return removeHeading(entries, at);
    return shiftLevel(entries, at, action === 'up' ? -1 : 1);
  }

  /** Moves a heading one level, or removes it. */
  act(row: Row, action: Exclude<Action, 'rename'>): void {
    const pdf = this.#pdf(row.source);
    if (!pdf?.entries || this.why(row, action)) return;
    const { title } = row.heading;
    if (action === 'part') return this.startHere(row.heading.frameIndex, 0);
    if (row.kind === 'pdf') {
      const name = pdf.entries[loneTop(pdf.entries)].title;
      this.#apply(row.source, { title: name }, 'title', `“${title}” is removed: the PDF is called “${name}”.`, `“${title}” heads the PDF again.`, `${row.source}:pdf`);
      return;
    }
    const result = this.#changed(pdf.entries, row.at, action);
    if ('why' in result) return;
    const said = action === 'remove' ? `“${title}” is removed. Its ${row.heading.rank === 0 ? 'chapters' : 'pages'} stay.` : `“${title}” is one level ${action}.`;
    const key = action === 'remove' ? this.#keyNear(row) : `${row.source}:${result.at}`;
    this.#apply(row.source, { outline: outlineOfEntries(result.entries), ...this.#named(pdf, result.entries) }, action === 'remove' ? 'remove' : 'level', said,
      action === 'remove' ? `“${title}” is a heading again.` : `“${title}” is back on the level it had.`, key);
  }

  /**
   * Among several PDFs one chapter that holds a whole PDF gives the PDF its name. A change that
   * makes a PDF gain or lose such a chapter would call it otherwise: it keeps the name it shows.
   */
  #named({ top, entries }: Pdf, changed: readonly OutlineEntry[]): Back {
    return top && (loneTop(entries!) >= 0) !== (loneTop(changed) >= 0) ? { title: top.title } : {};
  }

  /** The row before one that goes: where the focus is then. */
  #keyNear(row: Row): string {
    const rows = this.rows();
    const at = rows.findIndex((each) => each.key === row.key);
    return (rows[at - 1] ?? rows[at + 1] ?? row).key;
  }

  /** The viewer is as narrow as a phone: the table of contents lies over the pages. */
  get narrow(): boolean {
    return (this.ctx?.element.clientWidth ?? NARROW) < NARROW;
  }

  /** Calls a heading anew; an empty name and the same name change nothing. */
  rename(row: Row, name: string): void {
    const started = row.key === this.#started;
    this.#started = null;
    this.#rename(row, name);
    // The name of a section just started is given: contents that lie over the pages give way to them, for the next section.
    if (!started || !this.narrow) return;
    this.focus = null;
    this.#opened = false;
    this.ctx?.contents(false);
  }

  #rename(row: Row, name: string): void {
    const pdf = this.#pdf(row.source);
    const title = cleanName(name);
    this.renaming = null;
    this.focus = { key: row.key, what: 'entry' };
    if (!pdf?.entries || title === '' || title === row.heading.title) return this.ctx?.refresh();
    const said = `“${row.heading.title}” is called “${title}”.`;
    const undone = `“${title}” is called “${row.heading.title}” again.`;
    if (row.kind === 'pdf') {
      // Where the PDF's heading is also its one chapter, both are that heading.
      const entries = pdf.merged ? renameEntry(pdf.entries, loneTop(pdf.entries), title) : null;
      this.#apply(row.source, { title, ...(entries ? { outline: outlineOfEntries(entries) } : {}) }, 'title', said, undone, row.key, 'entry');
      return;
    }
    const entries = renameEntry(pdf.entries, row.at, title);
    if (entries) this.#apply(row.source, { outline: outlineOfEntries(entries) }, 'rename', said, undone, row.key, 'entry');
  }

  /** Opens the table of contents, where the headings are worked on. */
  showContents(): void {
    const { ctx } = this;
    if (!ctx) return;
    if (!ctx.contents()) this.#opened = true;
    ctx.contents(true);
  }

  /** Editing ends: the table of contents it opened closes with it; one the reader had open stays. */
  leaveContents(): void {
    if (this.#opened) this.ctx?.contents(false);
    this.#opened = false;
  }

  /** Why no section can be started at a page; null where one can. */
  #whyNot(frame: Frame): string | null {
    const pdf = this.#pdf(frame.source);
    if (!pdf?.entries) return 'The headings of this PDF cannot be changed.';
    // The first page of a PDF among several begins that PDF.
    return canStart(pdf.entries, frame.pages[0]) && pdf.top?.frameIndex !== frame.index ? null : `A section begins at page ${frame.label} already.`;
  }

  /** The page a new heading is for: the one a key was pressed on or a menu was opened at, else the first selected. */
  #frameFor(at?: number): Frame | undefined {
    return this.deck?.model.frames.find((each) => (at === undefined ? this.ctx?.selection.has(each.index) : each.index === at));
  }

  /** Where a heading started lands and what it holds, in the words of a menu: "In “Flour”, pages 12–19, over “Types” and “Rye”". */
  #reach(frame: Frame, pdf: Pdf, entries: readonly OutlineEntry[], at: number): string {
    const { deck } = this;
    const { last, under, over } = reachOf(entries, at, deck!.sources[frame.source].pages);
    const end = deck!.model.frames.findLast((each) => each.source === frame.source && each.pages[0] <= last) ?? frame;
    const pages = end === frame ? `page ${frame.label}` : `pages ${frame.label}–${end.label}`;
    const within = under ?? pdf.top?.title ?? null;
    const where = within === null ? pages.replace('p', 'P') : `In “${within}”, ${pages}`;
    return over.length > 0 ? `${where}, over ${named(over)}` : where;
  }

  /** Every level a heading at a page can have, with those that cannot be and why. */
  #choices(frame: Frame): LevelItem[] {
    const pdf = this.#pdf(frame.source);
    if (!pdf) return [];
    const several = pdf.top !== null;
    // Among several PDFs the first level of a PDF lies below the PDF's heading, unless that heading is its one chapter.
    const below = several && !pdf.merged ? 1 : 0;
    const word = (rank: number) => levelWord(rank + below);
    const blocked = !pdf.entries ? 'The headings of this PDF cannot be changed.' : pdf.top?.frameIndex === frame.index ? 'This page begins its PDF.' : null;
    return levelChoices(pdf.entries ?? [], frame.pages[0], 'x', below === 1 ? 2 : 3, word).flatMap(({ level, rank, usual, result }): LevelItem[] => {
      if (several && level === 0) return [0, 1].map((each) => ({ level: -each, word: levelWord(each), note: null, why: AMONG, usual: false }));
      const why = blocked ?? ('why' in result ? result.why : null);
      const note = 'why' in result || why ? null : this.#reach(frame, pdf, result.entries, result.at);
      // The level of a PDF's one chapter is the PDF's own.
      return [{ level, word: word(rank), note, why, usual: usual && !blocked, ...(pdf.merged && level === 1 ? { hidden: true as const } : {}) }];
    });
  }

  /** The levels to choose from for a heading at a page; null while no page is selected. */
  levels(at?: number): { frame: Frame; items: LevelItem[] } | null {
    const frame = this.#frameFor(at);
    return frame ? { frame, items: this.#choices(frame).filter((each) => !each.hidden) } : null;
  }

  /**
   * "Section here": starts a heading at the page `at` (the one a key was pressed on), else at the first page selected; its name
   * is the page's title, ready to be typed over. On `level` where one was chosen (0: a part), else on the level the page lies under.
   */
  startHere(at?: number, level?: number): void {
    const { ctx } = this;
    const frame = this.#frameFor(at);
    const item = frame && this.#choices(frame).find((each) => (level === undefined ? each.usual : each.level === level));
    const why = !frame ? 'Select a page first: the section starts there.' : level === undefined ? this.#whyNot(frame) : item?.why ?? null;
    if (!frame || why) {
      this.said = why;
      this.menu = null;
      return ctx?.refresh();
    }
    this.#start(frame, (item?.word ?? 'Section').toLowerCase(), level, at === undefined);
  }

  /** Starts a heading at a page, called by the page's title or by `word`, with its name ready to be typed over. `selected`: the page was selected for it. */
  #start(frame: Frame, word: string, level: number | undefined, selected: boolean): void {
    const pdf = this.#pdf(frame.source)!;
    const name = cleanName(frame.title ?? this.#read[frame.index] ?? '') || `New ${word}`;
    const result = level === 0 ? startPart(pdf.entries!, frame.pages[0], name) : startHeading(pdf.entries!, frame.pages[0], name, level);
    if ('why' in result) return;
    const key = `${frame.source}:${result.at}`;
    // The page was selected for this: the next section starts at another.
    if (selected) this.ctx!.select([]);
    this.#apply(frame.source, { outline: outlineOfEntries(result.entries), ...this.#named(pdf, result.entries) }, 'start', `A ${word} begins at page ${frame.label}. Type its name.`,
      `No ${word} begins at page ${frame.label} any more.`, key);
    this.renaming = this.#started = key;
    this.focus = { key, what: 'name' };
    this.showContents();
  }

  /** The PDFs that show sections given from outside: "Remove sections" is for them. */
  get given(): number[] {
    return (this.deck?.sources ?? []).flatMap((source, i) => (source.given ? [i] : []));
  }

  /** The one PDF shown gets its own bookmarks back. */
  removeSections(): void {
    if (this.deck?.sources.length !== 1 || this.given.length === 0) return;
    this.#apply(0, { outline: null }, 'sections', 'The sections are removed: the PDF shows its own headings.', 'The sections you removed are back.', null);
  }

  /** What the PDF is given now, to bring it back later. */
  #now(source: number, change: Back): Back {
    const { deck, ctx } = this;
    const pdf = this.#pdf(source);
    const back: Back = {};
    if ('tags' in change) back.tags = [...deck!.sources[source].tags];
    if ('outline' in change) back.outline = deck!.sources[source].given && pdf?.entries ? outlineOfEntries(pdf.entries) : null;
    if ('title' in change) {
      const given = (ctx!.element as HTMLElement & { sources?: { name?: string; url: string; title?: string | null }[] | null }).sources ?? [];
      const { name } = deck!.sources[source];
      back.title = (given.find((each) => each.name === name) ?? given[source])?.title ?? null;
    }
    return back;
  }

  #apply(source: number, change: Back, kind: SectionsEditDetail['change'], said: string, undone: string, focus: string | null, what: 'entry' | 'more' = 'more'): void {
    const { deck, ctx } = this;
    if (!deck || !ctx) return;
    const back = this.#now(source, change);
    // The first change of sections the PDF brought itself; one that had none has nothing to bring back.
    const first = 'outline' in change && change.outline !== null && !deck.sources[source].given && deck.sources[source].model.headings.length > 0;
    this.#steps.push({ undone, back: () => this.#give(source, back, 'undo') });
    this.menu = null;
    this.acts++;
    this.said = first ? said + OWN(deck.sources.length === 1) : said;
    if (first) this.restores = true;
    this.focus = focus === null ? null : { key: focus, what };
    this.#give(source, change, kind);
  }

  /** Gives a PDF its sections or title and tells the page. */
  #give(source: number, change: Back, kind: SectionsEditDetail['change']): void {
    const { deck, ctx } = this;
    if (!deck || !ctx) return;
    const { name, pages } = deck.sources[source];
    // What is not changed is said as it stands.
    const kept = this.#now(source, { outline: null, title: null });
    const outline = 'outline' in change ? change.outline ?? null : kept.outline ?? null;
    const title = deck.sources.length > 1 ? ('title' in change ? change.title ?? null : kept.title ?? null) : null;
    const tags = 'tags' in change ? change.tags ?? [] : [...deck.sources[source].tags];
    ctx.restructure(source, change);
    const text = formatSections({ files: [{ file: name, pages, title, tags, items: outline ?? [] }] });
    ctx.emit('sectionsedit', { change: kind, name, pages, title, outline, tags, text, undoable: this.#steps.length } satisfies SectionsEditDetail);
    // The viewer keeps the place itself while it builds the headings anew.
    ctx.refresh();
  }

  /** Gives PDFs other tags, as one step that one "Undo" takes back in all of them. */
  tagStep(changes: ReadonlyMap<number, PageTag[]>, said: string, undone: string): void {
    if (!this.deck || changes.size === 0) return;
    const backs = [...changes.keys()].map((source) => ({ source, back: this.#now(source, { tags: null }) }));
    this.#steps.push({ undone, back: () => { for (const { source, back } of backs) this.#give(source, back, 'undo'); } });
    this.menu = null;
    this.acts++;
    this.said = said;
    for (const [source, tags] of changes) this.#give(source, { tags }, 'tags');
  }

  /** Takes back the last change; false where there is none. */
  undo(): boolean {
    const step = this.#steps.pop();
    if (!step) return false;
    this.menu = this.renaming = null;
    this.acts++;
    this.said = `Undone: ${step.undone}`;
    this.#undoing = true;
    step.back();
    this.#undoing = false;
    if (!this.on) this.ctx?.say(this.said);
    return true;
  }
}

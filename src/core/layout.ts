import { chapterOf, type DocumentModel, type Frame, type Heading } from './model.js';

/** One tile: a frame, or a single overlay step of an unfolded frame. */
export interface TileSpec {
  frame: Frame;
  /** Step shown on the tile (index into `frame.pages`). */
  step: number;
  /** True when the tile stands for the whole frame, false for a single unfolded step. */
  whole: boolean;
}

/**
 * What stands in one column of a row of tiles: a tile, a pile, or the placeholder of a group
 * none of whose slides match the filter. A pile is the stub of a folded group, or with `own`
 * the slides a heading holds itself, folded into one pile without a name below its row.
 */
export type Cell =
  | { kind: 'tile'; tile: TileSpec }
  | { kind: 'stub'; heading: Heading; own: boolean }
  | { kind: 'ghost'; heading: Heading };

/** The stretch of a group's tray in one row, or of the folder of a section that lies in one. */
export interface TrayPart {
  heading: Heading;
  /** A group's tray, or the folder of a section (see {@link inFolder}). */
  kind: 'tray' | 'folder';
  /** First and last column of the stretch. */
  from: number;
  to: number;
  /** The group starts in this stretch: it carries the name. */
  first: boolean;
  /** The group ends in this stretch. */
  last: boolean;
  /**
   * Column from which the stretch is joined to that of the same group in the row above,
   * where the two stand above each other; -1 where they do not, or there is none.
   */
  joined: number;
  /** The stretch of the same group in the row below is joined to this one. */
  joinsNext: boolean;
}

/**
 * A row of tiles. `height` is the lane plus the height of a tile; the tiles start `lane`
 * below `top`. `tiles` are the tiles among the cells, in order.
 */
export interface TilesRow {
  kind: 'tiles';
  top: number;
  height: number;
  tiles: TileSpec[];
  /** One entry per column taken. */
  cells: Cell[];
  /**
   * Height of the lane for the names of groups above the tiles. A row has one when a group
   * starts in it, or goes on in it without standing below its part in the row above. A row
   * that holds a pile without a name and needs no names has the narrower lane for the tab of
   * its folder. 0 otherwise, also for a row wholly inside one group.
   */
  lane: number;
  /** The trays of groups in this row, from left to right. */
  parts: TrayPart[];
}

export type Row =
  | { kind: 'heading'; top: number; height: number; heading: Heading; collapsed: boolean }
  | TilesRow
  /** A divider where the frames that follow leave the section above without a new heading. */
  | { kind: 'break'; top: number; height: number }
  /** A placeholder, the size of a tile, for a section none of whose own slides match the filter. */
  | { kind: 'ghost'; top: number; height: number; heading: Heading };

export interface LayoutInput {
  model: DocumentModel;
  rowWidth: number;
  tileWidth: number;
  gap: number;
  /** Page height divided by page width. */
  aspect: number;
  /**
   * Height of the slide picture on a tile. Defaults to the tile width times `aspect`,
   * rounded; a viewer that renders previews at device pixels passes the exact value.
   */
  imageHeight?: number;
  /** Height of the caption below a tile. */
  captionHeight: number;
  /**
   * Height of a heading row by rank: index 0 the divider of a part, 1 a chapter, 2 a section;
   * the last entry serves deeper ranks.
   */
  headingHeights: readonly number[];
  /** Height of the divider row; 0 leaves dividers out. */
  breakHeight?: number;
  /** Height of the lane above the tiles of a row that names a group; 0 by default. */
  laneHeight?: number;
  /**
   * How much closer a row with a lane stands to a row of tiles above it than the gap: the
   * lane brings its own space above the names. 0 by default, at most the gap.
   */
  lanePull?: number;
  /** Ids of collapsed headings. */
  collapsed: ReadonlySet<number>;
  /**
   * Ids of headings whose own slides lie in one pile without a name (see {@link hasOwnPile}).
   * Empty by default.
   */
  piled?: ReadonlySet<number>;
  /**
   * Height of the lane above a row that holds a pile without a name and no names of groups:
   * room for the tab of the pile's folder. 0 by default. It does not pull the row up.
   */
  tabLane?: number;
  /**
   * Sections whose slides all lie in piles lie in folders, side by side, without rows of their
   * own (see {@link inFolder}). A folder starts in the rest of a row when its piles fit there or
   * at least two places are left, and goes on in the next row. False by default.
   */
  folders?: boolean;
  /** Indices of unfolded frames. */
  unfolded: ReadonlySet<number>;
  /** True when every step is its own tile. */
  expandAll: boolean;
  /** Frames that pass the search filter, or null for no filter. */
  matches: ReadonlySet<number> | null;
  /** Headings shown under the filter, or null for no filter. */
  shownHeadings: ReadonlySet<number> | null;
  /**
   * Under a filter, keep every heading and put a placeholder where a section's own slides
   * all fail the filter. Without it, such sections disappear.
   */
  keepEmptySections?: boolean;
}

export interface Layout {
  rows: Row[];
  height: number;
  columns: number;
  tileHeight: number;
  /** Row index of each frame's first tile; -1 when the frame is hidden. */
  rowOfFrame: Int32Array;
  /** Row index of each heading, for a group the row in which it starts; -1 when the heading is hidden. */
  rowOfHeading: Int32Array;
  /** Row index of the pile of each heading's own slides; -1 where there is none. */
  rowOfPile: Int32Array;
  /** The stretch of the grid each chapter (heading of rank 1) takes, top to bottom. */
  bands: Band[];
}

/** The rows of one chapter: from its heading to the start of whatever follows. */
export interface Band {
  top: number;
  height: number;
  chapter: Heading;
  /** Position of the chapter among the chapters of the document (`model.chapters`), from 0. */
  index: number;
}

/**
 * A group: a heading of rank 3 or deeper (a subsection, also below a part) with frames of its own and no sub-headings. It takes
 * no row; its tiles follow what stands before them, under its name.
 */
export function isGroup(heading: Heading): boolean {
  return heading.rank >= 3 && heading.children.length === 0 && heading.frames.length > 0;
}

/**
 * A heading whose own slides can fold into one pile without a name below its row: rank 2
 * or deeper, not a group, with frames of its own. A chapter's own slides stay open; a group
 * folds into its stub instead.
 */
export function hasOwnPile(heading: Heading): boolean {
  return heading.rank >= 2 && !isGroup(heading) && heading.frames.length > 0;
}

/**
 * A heading that can lie in a folder when its slides are folded into piles: rank 2 or deeper,
 * not a group, every sub-heading a group, with slides of its own or groups.
 */
export function fitsFolder(heading: Heading): boolean {
  return heading.rank >= 2 && !isGroup(heading)
    && (heading.frames.length > 0 || heading.children.length > 0)
    && heading.children.every(isGroup);
}

/**
 * Whether a section lies in a folder: it fits one, it is in `piled` (the fold step put it there,
 * also when it has no slides of its own), it is not folded itself, and all its groups are.
 * Such a section takes no row; its piles stand side by side in one folder.
 */
export function inFolder(heading: Heading, collapsed: ReadonlySet<number>, piled: ReadonlySet<number>): boolean {
  return fitsFolder(heading) && piled.has(heading.id) && !collapsed.has(heading.id)
    && heading.children.every((child) => collapsed.has(child.id));
}

/**
 * A title split into its leading number and the rest: "2.1.1 B Knots" gives "2.1.1" and
 * "B Knots". A title without a number gives null and the whole title.
 */
export function titleNumber(title: string): { number: string | null; rest: string } {
  const match = /^(\d+(?:\.\d+)*\.?)\s+(\S.*)$/.exec(title.trim());
  return match ? { number: match[1], rest: match[2] } : { number: null, rest: title.trim() };
}

/** The heading a cell belongs to; null for a slide before any heading. */
export function cellOwner(cell: Cell): Heading | null {
  return cell.kind === 'tile' ? cell.tile.frame.heading : cell.heading;
}

/** The heading the first thing in a row belongs to; null for a divider and for slides before any heading. */
export function rowOwner(row: Row): Heading | null {
  if (row.kind === 'break') return null;
  if (row.kind !== 'tiles') return row.heading;
  return row.cells.length > 0 ? cellOwner(row.cells[0]) : null;
}

function computeBands(rows: readonly Row[], height: number, chapters: readonly Heading[]): Band[] {
  const bands: Band[] = [];
  const state: { open: Band | null } = { open: null };
  const close = (at: number) => {
    if (state.open) state.open.height = at - state.open.top;
    state.open = null;
  };
  for (let i = 0; i < rows.length; i++) {
    // A divider belongs to what follows it.
    let content = i;
    while (content < rows.length && rows[content].kind === 'break') content++;
    const row = rows[content];
    const chapter = row ? chapterOf(rowOwner(row)) : null;
    if ((state.open?.chapter ?? null) !== chapter) {
      close(rows[i].top);
      if (chapter) {
        state.open = { top: rows[i].top, height: 0, chapter, index: chapters.indexOf(chapter) };
        bands.push(state.open);
      }
    }
    i = Math.max(i, content);
  }
  close(height);
  return bands;
}

function hiddenByCollapse(heading: Heading | null, collapsed: ReadonlySet<number>): boolean {
  for (let h = heading; h; h = h.parent) if (collapsed.has(h.id)) return true;
  return false;
}

/** Places headings and tiles into rows with pixel positions. */
export function computeLayout(input: LayoutInput): Layout {
  const { model, rowWidth, tileWidth, gap } = input;
  const columns = Math.max(1, Math.floor((rowWidth + gap) / (tileWidth + gap)));
  const tileHeight = (input.imageHeight ?? Math.round(tileWidth * input.aspect)) + input.captionHeight;
  const rows: Row[] = [];
  const rowOfFrame = new Int32Array(model.frames.length).fill(-1);
  const rowOfHeading = new Int32Array(model.headings.length).fill(-1);
  const rowOfPile = new Int32Array(model.headings.length).fill(-1);
  const piled = input.piled ?? new Set<number>();
  let top = 0;
  let open: TilesRow | null = null;
  const laneHeight = input.laneHeight ?? 0;
  const tabLane = Math.max(0, input.tabLane ?? 0);
  // The stretches of each group's tray, in the order they are placed.
  const trays = new Map<number, TrayPart[]>();
  // What the next frame follows: the heading of the row above it, or the heading the last
  // placed frame is listed under. `undefined` at the very start.
  let lastOwner: Heading | null | undefined;
  const breakHeight = input.breakHeight ?? 0;
  const keepEmpty = input.matches !== null && input.keepEmptySections === true;
  // Sections that got their placeholder, and sections with a slide of their own that matches.
  const ghosted = new Set<number>();
  const alive = new Set<number>();
  if (keepEmpty) {
    for (const index of input.matches!) {
      const owner = model.frames[index]?.heading;
      if (owner) alive.add(owner.id);
    }
  }

  // Sections in folders: no row of their own, their piles side by side on one folder.
  const filed = new Set<number>();
  if (input.folders) {
    for (const heading of model.headings) if (inFolder(heading, input.collapsed, piled)) filed.add(heading.id);
  }
  /** The section in a folder a heading's cells were placed on: itself, or a group's section. */
  const folderOf = (heading: Heading): Heading | null => {
    if (filed.has(heading.id)) return heading;
    return heading.parent && isGroup(heading) && filed.has(heading.parent.id) ? heading.parent : null;
  };
  const passes = (frame: Frame) => input.matches === null || input.matches.has(frame.index);
  /** How many places the folder of a section takes: its pile or placeholder, and its groups shown. */
  const placesOf = (section: Heading): number => {
    let count = hasOwnPile(section) && (keepEmpty || section.frames.some(passes)) ? 1 : 0;
    for (const child of section.children) {
      if (keepEmpty || !input.shownHeadings || input.shownHeadings.has(child.id)) count++;
    }
    return count;
  };

  const lanePull = Math.min(gap, Math.max(0, input.lanePull ?? 0));
  const closeRow = () => {
    if (open) {
      // A group goes on at the start of the next row: its two stretches stand above each
      // other from where the upper one begins, if the lower one reaches that far.
      for (const part of open.parts) {
        if (part.first) continue;
        const parts = trays.get(part.heading.id)!;
        const above = parts[parts.length - 2];
        if (above.from <= part.to) {
          part.joined = Math.max(above.from, part.from);
          above.joinsNext = true;
        }
      }
      // Names are needed where a group starts, and where it goes on apart from its start.
      // A row wholly below its group's part above needs none: the tray says where it belongs.
      if (open.parts.some((part) => part.first || part.joined < 0)) {
        open.lane = laneHeight;
        if (laneHeight > 0 && rows[rows.length - 2]?.kind === 'tiles') {
          open.top -= lanePull;
          top -= lanePull;
        }
      } else if (open.cells.some((cell, column) => cell.kind === 'stub' && cell.own
        && !open!.parts.some((part) => part.kind === 'folder' && part.from <= column && column <= part.to))) {
        // No names here, but the folder of a pile without a name needs room for its tab.
        open.lane = tabLane;
      }
      open.height = open.lane + tileHeight;
      top += open.height + gap;
    }
    open = null;
  };
  /**
   * Puts a cell into the next free column, for a group on its tray, for a section in a folder on
   * its folder. Returns the index of its row.
   */
  const place = (cell: Cell, group: Heading | null): number => {
    if (!open || open.cells.length >= columns) {
      closeRow();
      open = { kind: 'tiles', top, height: tileHeight, tiles: [], cells: [], lane: 0, parts: [] };
      rows.push(open);
    }
    const column = open.cells.length;
    open.cells.push(cell);
    if (cell.kind === 'tile') open.tiles.push(cell.tile);
    if (group) {
      const last = open.parts[open.parts.length - 1];
      if (last && last.heading === group && last.to === column - 1) {
        last.to = column;
      } else {
        const parts = trays.get(group.id) ?? [];
        const part: TrayPart = {
          heading: group, kind: filed.has(group.id) ? 'folder' : 'tray',
          from: column, to: column, first: parts.length === 0, last: false, joined: -1, joinsNext: false,
        };
        parts.push(part);
        trays.set(group.id, parts);
        open.parts.push(part);
      }
      if (rowOfHeading[group.id] === -1) rowOfHeading[group.id] = rows.length - 1;
    }
    return rows.length - 1;
  };

  for (const item of model.flow) {
    if (item.kind === 'heading') {
      const { heading } = item;
      if (!keepEmpty && input.shownHeadings && !input.shownHeadings.has(heading.id)) continue;
      if (hiddenByCollapse(heading.parent, input.collapsed)) continue;
      if (filed.has(heading.id)) {
        // A section in a folder takes no row. Its folder goes on after the slides of its parent
        // or the folder of the section before. It starts in the rest of the row when it fits
        // there or at least two places are left; a single place that cannot hold it stays free.
        const folder = lastOwner ? folderOf(lastOwner) : null;
        const follows = lastOwner === heading.parent || (folder !== null && folder.parent === heading.parent);
        if (!follows) closeRow();
        const count = placesOf(heading);
        // `open` is set inside `place`, out of sight of the compiler's narrowing.
        const taken = (open as TilesRow | null)?.cells.length ?? 0;
        if (taken > 0 && count > columns - taken && columns - taken < 2) closeRow();
        lastOwner = heading;
        continue;
      }
      if (isGroup(heading) && heading.parent && filed.has(heading.parent.id)) {
        // In its section's folder: a pile on the folder, no tray and no name of its own.
        const index = place({ kind: 'stub', heading, own: false }, heading.parent);
        if (rowOfHeading[heading.id] === -1) rowOfHeading[heading.id] = index;
        lastOwner = heading;
        continue;
      }
      if (isGroup(heading)) {
        // A group goes on in the row of its section's own slides or of the group before it.
        // After anything else (the groups of a deeper heading) it starts a row.
        const follows = lastOwner === heading.parent
          || (lastOwner != null && lastOwner.parent === heading.parent && isGroup(lastOwner));
        if (!follows) closeRow();
        // Folded, it keeps one place in the row.
        if (input.collapsed.has(heading.id)) place({ kind: 'stub', heading, own: false }, heading);
        lastOwner = heading;
        continue;
      }
      closeRow();
      const height = input.headingHeights[Math.min(heading.rank, input.headingHeights.length - 1)];
      rowOfHeading[heading.id] = rows.length;
      rows.push({ kind: 'heading', top, height, heading, collapsed: input.collapsed.has(heading.id) });
      top += height;
      lastOwner = heading;
      continue;
    }
    const { frame } = item;
    if (input.matches && !input.matches.has(frame.index)) {
      const owner = frame.heading;
      if (keepEmpty && owner && !alive.has(owner.id) && !ghosted.has(owner.id)
        && !hiddenByCollapse(owner, input.collapsed)) {
        // The first slide of a section that has no match of its own: one placeholder for all.
        ghosted.add(owner.id);
        if (isGroup(owner) || filed.has(owner.id)) {
          // A group keeps its place in the row, under its name; a section in its folder.
          place({ kind: 'ghost', heading: owner }, owner);
        } else {
          closeRow();
          if (lastOwner !== undefined && lastOwner !== owner && breakHeight > 0) {
            rows.push({ kind: 'break', top, height: breakHeight });
            top += breakHeight;
          }
          rows.push({ kind: 'ghost', top, height: tileHeight, heading: owner });
          top += tileHeight + gap;
        }
        lastOwner = owner;
      }
      continue;
    }
    if (hiddenByCollapse(frame.heading, input.collapsed)) continue;
    const owner = frame.heading;
    if (owner && piled.has(owner.id) && hasOwnPile(owner)) {
      // The heading's own slides lie in one pile, where the first of them would stand. The
      // others, also those that return after its sub-headings, are in it already.
      if (rowOfPile[owner.id] === -1) {
        // In a folder the pile stays on it, wherever its first slide comes.
        const folded = filed.has(owner.id);
        if (!folded && lastOwner !== undefined && lastOwner !== owner) {
          closeRow();
          if (breakHeight > 0) {
            rows.push({ kind: 'break', top, height: breakHeight });
            top += breakHeight;
          }
        }
        lastOwner = owner;
        rowOfPile[owner.id] = place({ kind: 'stub', heading: owner, own: true }, folded ? owner : null);
      }
      continue;
    }
    if (lastOwner !== undefined && lastOwner !== frame.heading) {
      // These frames belong to an outer section again (or to none), with no heading to say
      // so: a slide after the last subsection (also a collapsed one), or a top-level slide
      // after the last chapter.
      closeRow();
      if (breakHeight > 0) {
        rows.push({ kind: 'break', top, height: breakHeight });
        top += breakHeight;
      }
    }
    lastOwner = frame.heading;
    const separate = frame.pages.length > 1 && (input.expandAll || input.unfolded.has(frame.index));
    const specs: TileSpec[] = separate
      ? frame.pages.map((_, step) => ({ frame, step, whole: false }))
      : [{ frame, step: frame.pages.length - 1, whole: true }];
    const group = frame.heading && isGroup(frame.heading) ? frame.heading : null;
    for (const spec of specs) {
      const index = place({ kind: 'tile', tile: spec }, group);
      if (rowOfFrame[frame.index] === -1) rowOfFrame[frame.index] = index;
    }
  }
  closeRow();
  for (const parts of trays.values()) parts[parts.length - 1].last = true;
  const bands = computeBands(rows, top, model.chapters);
  return { rows, height: top, columns, tileHeight, rowOfFrame, rowOfHeading, rowOfPile, bands };
}

/** Index of the last row that starts at or above `y` (binary search). */
export function rowAt(rows: readonly Row[], y: number): number {
  let lo = 0;
  let hi = rows.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (rows[mid].top <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

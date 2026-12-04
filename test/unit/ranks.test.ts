import { describe, expect, it } from 'vitest';
import { buildModel, type DocumentModel } from '../../src/core/model.js';
import { computeLayout, fitsFolder, hasOwnPile, isGroup, type Layout } from '../../src/core/layout.js';
import { rawFixture } from './helpers.js';

/**
 * Heights of heading rows by rank, a part first. The snapshots were taken from the code before
 * ranks, which read the same heights by depth (set SECTILE_BY_DEPTH to run that code again).
 */
const HEIGHTS = process.env.SECTILE_BY_DEPTH ? [40, 30, 20] : [24, 40, 30, 20];

const lay = (model: DocumentModel, columns: number, piles: boolean): Layout => computeLayout({
  model, rowWidth: columns * 110 - 10, tileWidth: 100, gap: 10, aspect: 0.5, captionHeight: 20,
  headingHeights: HEIGHTS, breakHeight: 10, laneHeight: 24, lanePull: 4, tabLane: 8, folders: true,
  collapsed: new Set(piles ? model.headings.filter(isGroup).map((h) => h.id) : []),
  piled: new Set(piles ? model.headings.filter((h) => hasOwnPile(h) || fitsFolder(h)).map((h) => h.id) : []),
  unfolded: new Set(), expandAll: false, matches: null, shownHeadings: null,
});

/** Every row with its place, its cells, its trays and folders, and the bands of the chapters. */
const describeLayout = (layout: Layout): string[] => [
  ...layout.rows.map((row) => {
    const at = `${row.top}+${row.height}`;
    if (row.kind === 'heading') return `${at} H ${row.heading.title}`;
    if (row.kind === 'break') return `${at} --`;
    if (row.kind === 'ghost') return `${at} ghost ${row.heading.title}`;
    const cells = row.cells.map((cell) => (cell.kind === 'tile' ? cell.tile.frame.label
      : `${cell.kind}${cell.kind === 'stub' && cell.own ? '*' : ''}(${cell.heading.title})`));
    const parts = row.parts.map((part) => `${part.kind}(${part.heading.title}) ${part.from}-${part.to}`
      + `${part.first ? ' first' : ''}${part.last ? ' last' : ''} joined ${part.joined}${part.joinsNext ? ' joins' : ''}`);
    return `${at} lane ${row.lane} | ${cells.join(' ')} | ${parts.join('; ')}`;
  }),
  ...layout.bands.map((band) => `band ${band.index} ${band.top}+${band.height} ${band.chapter.title}`),
  `height ${layout.height}`,
];

describe('decks without parts are laid out as by depth (scenario: Deck without parts)', () => {
  for (const name of ['deck.pdf', 'groups.pdf', 'sections.pdf']) {
    for (const columns of [3, 5, 8]) {
      for (const piles of [false, true]) {
        it(`${name} at ${columns} per row, ${piles ? 'folded into piles' : 'open'}`, async () => {
          const model = buildModel(await rawFixture(name));
          expect(describeLayout(lay(model, columns, piles))).toMatchSnapshot();
        });
      }
    }
  }
});

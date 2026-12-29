import { shell } from './styles/shell.js';
import { toolbar } from './styles/toolbar.js';
import { panels } from './styles/panels.js';
import { zoom } from './styles/zoom.js';
import { contents } from './styles/contents.js';
import { sections } from './styles/sections.js';
import { trays } from './styles/trays.js';
import { grid } from './styles/grid.js';
import { folds } from './styles/folds.js';
import { tags } from './styles/tags.js';
import { waysStyles } from './ways.js';
import { changes } from './styles/changes.js';
import { tones } from './styles/tones.js';
import { barGroups } from './styles/bar-groups.js';
import { note } from './styles/note.js';
import { selection } from './styles/selection.js';
import { missing } from './styles/missing.js';
import { notFound } from './styles/notfound.js';
import { settings } from './styles/settings.js';

/*
 * Layout notes. Spacing follows steps of 4 px. Three text sizes carry the interface
 * (13 px body, 12 px secondary, 11 px for counts and labels); headings in the grid step up
 * from there. Heights of rows in the grid are fixed in viewer.ts, because the grid is laid
 * out by arithmetic; the styles here must stay within them.
 */
/** The styles of the viewer, one sheet per feature; their order is the cascade. */
export const viewerStyles = [
  shell,
  toolbar,
  panels,
  zoom,
  contents,
  sections,
  trays,
  grid,
  folds,
  tags, waysStyles,
  changes,
  tones,
  barGroups,
  note,
  selection,
  missing,
  notFound,
  settings,
];

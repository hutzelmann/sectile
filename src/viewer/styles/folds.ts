import { css } from 'lit';

/** Placeholders, piles and folders. */
export const folds = css`
  .ghost {
    /* Positioned, as tiles are: in a row with groups it stands on a tray, not under it. */
    position: relative;
    flex: none;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px;
    border: 1.5px dashed color-mix(in srgb, var(--_muted) 55%, transparent);
    border-radius: var(--_card-radius);
    color: var(--_muted);
    font-size: var(--_text-small);
    text-align: center;
    overflow: hidden;
  }
  /*
   * A folded group: one place in the row. A pile with one slide of the group on top, in full
   * colour like any tile, the edges of further sheets behind it, its pages and their number below.
   */
  .stub {
    position: relative;
    flex: none;
    min-width: 0;
    display: flex;
    flex-direction: column;
    border-radius: var(--_card-radius);
    background: var(--_card);
    /* The sheets behind are shadows, set per pile; they take no room. */
    box-shadow: var(--_card-ring), var(--_pile, 0 0 transparent), var(--_shadow);
    cursor: pointer;
    transition: box-shadow 0.16s ease;
  }
  /* Pointed at: as a card, a deeper shadow behind its sheets, no lift. */
  .stub:hover {
    box-shadow: var(--_card-ring), var(--_pile, 0 0 transparent), var(--_shadow-raised);
  }
  .stub-picture {
    position: relative;
    flex: none;
    background: #fff;
    overflow: hidden;
  }
  .stub .label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .stub-count {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 20px;
    padding: 0 7px 0 5px;
    border-radius: 999px;
    background: var(--_hover);
    color: var(--_muted);
    font-size: 11px;
    font-weight: var(--_bold);
    font-variant-numeric: tabular-nums;
  }
  .stub-count .icon {
    width: 12px;
    height: 12px;
  }
  .stub.small .stub-count {
    height: 18px;
    padding: 0 5px;
  }
  .stub.small .stub-count .icon {
    display: none;
  }
  /* The pile of a heading's own slides: no name above it, so it is a button itself. */
  button.stub {
    margin: 0;
    padding: 0;
    border: 0;
    color: inherit;
    font: inherit;
    text-align: inherit;
  }
  /*
   * Its folder: a surface in the hue of its chapter, as far beyond the pile as a tray reaches,
   * with a tab without text at its top left. The tab overlaps the top edge by a pixel, so it
   * joins the folder without a line.
   */
  .folder {
    --_folder: color-mix(in oklab, var(--_strong) 22%, var(--_card));
    --_folder-edge: color-mix(in oklab, var(--_strong) 45%, var(--_card));
    position: absolute;
    box-sizing: border-box;
    border-radius: 0 var(--_radius-small) var(--_radius-small) var(--_radius-small);
    background: var(--_folder);
    box-shadow: inset 0 0 0 1px var(--_folder-edge);
    pointer-events: none;
  }
  .folder::before {
    content: '';
    position: absolute;
    left: 0;
    bottom: calc(100% - 1px);
    width: 40%;
    height: calc(var(--_tab) + 1px);
    box-sizing: border-box;
    border-radius: var(--_radius-small) var(--_radius-small) 0 0;
    background: var(--_folder);
    box-shadow: inset 1px 1px 0 var(--_folder-edge), inset -1px 0 0 var(--_folder-edge);
  }
  /*
   * The folder of a section that lies in one: the same surface, as long as the section's piles
   * in a row, with corners set per part. Its tab is an element of its own that holds the name;
   * between two rows of one folder a join fills the space, with an edge on its sides only, and
   * covers the edges of the two parts it joins.
   */
  .folder.section::before {
    content: none;
  }
  .folder.section.joined::before {
    content: '';
    left: var(--_join-left);
    right: 0;
    bottom: calc(100% - 1px);
    width: auto;
    height: calc(var(--_join-height) + 2px);
    border-radius: 0;
    box-shadow: inset 1px 0 0 var(--_folder-edge), inset -1px 0 0 var(--_folder-edge);
  }
  /* The tab with the section's name: as wide as the name needs, joined to the folder below. */
  .folder-tab {
    --_folder: color-mix(in oklab, var(--_strong) 22%, var(--_card));
    --_folder-edge: color-mix(in oklab, var(--_strong) 45%, var(--_card));
    position: absolute;
    top: 0;
    z-index: 1;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    /* As wide as the name needs; the inline max-width keeps it on its folder. */
    width: max-content;
    margin: 0;
    padding: 0 4px 1px 3px;
    border-radius: var(--_radius-small) var(--_radius-small) 0 0;
    background: var(--_folder);
    box-shadow: inset 1px 1px 0 var(--_folder-edge), inset -1px 0 0 var(--_folder-edge);
    font-size: 13px;
    font-weight: var(--_bold);
    white-space: nowrap;
    overflow: hidden;
  }
  .folder-tab.small {
    font-size: var(--_text-small);
  }
  /* No negative margin here: it would take as much off the width the tab takes for its name. */
  .folder-tab .heading-button {
    gap: 3px;
    min-width: 0;
    margin-left: 0;
    padding: 0 3px 0 0;
  }
  .folder-tab .heading-button::after {
    margin-left: 2px;
    padding: 0 6px;
    font-size: 11px;
  }
  .folder-tab.no-count .heading-button::after {
    display: none;
  }
  .folder-tab .chevron .icon {
    width: 12px;
    height: 12px;
  }
  .folder-tab.again {
    display: block;
    color: var(--_muted);
    font-weight: 400;
    text-overflow: ellipsis;
  }
  /* A group's pile in a section's folder: its number where a slide shows its label, its name where a title. */
  .stub.in-folder .label {
    flex: none;
  }
`;

import { css } from 'lit';

/** The trays of groups, their names and the chevrons. */
export const trays = css`
  /*
   * The tray of a group: a lighter surface behind its name and its slides. It uses the space
   * between tiles and never moves one. Corners and open ends are set per part.
   */
  .tray {
    position: absolute;
    top: 0;
    box-sizing: border-box;
    background: var(--_tray);
    pointer-events: none;
  }
  /* Joined across the space between rows to the part of the same group above. */
  .tray.joined::before {
    content: '';
    position: absolute;
    left: var(--_join-left);
    right: 0;
    bottom: 100%;
    height: var(--_join-height);
    background: var(--_tray);
  }
  /* The group that was jumped to: one line around its whole tray, in the colour of a marked slide. */
  .ring {
    position: absolute;
    left: 0;
    width: 100%;
    overflow: visible;
    pointer-events: none;
  }
  .ring path {
    fill: none;
    stroke: var(--_mark);
    stroke-width: 2px;
  }
  /* The name of a group: in the lane above its first tiles, not in a row of its own. */
  .group-name {
    position: absolute;
    top: 0;
    z-index: 1;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    margin: 0;
    padding: 0 3px;
    font-size: 13px;
    font-weight: var(--_bold);
    white-space: nowrap;
  }
  .group-name.small {
    font-size: var(--_text-small);
  }
  .group-name.rank-4, .group-name.rank-5, .group-name.rank-6 {
    color: var(--_muted);
  }
  .group-name .heading-button {
    gap: 3px;
    min-width: 0;
    margin-left: -3px;
    padding: 1px 6px 1px 0;
  }
  .group-name .heading-button::after {
    margin-left: 2px;
    padding: 0 6px;
    font-size: 11px;
  }
  .group-name.no-count .heading-button::after {
    display: none;
  }
  /* After a line break: the name again, set back. */
  .group-name.again {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--_muted);
    font-weight: 400;
  }
  .chevron {
    display: inline-flex;
    color: var(--_muted);
    transition: transform 0.14s ease;
  }
  .chevron.open {
    transform: rotate(90deg);
  }
  .rank-1 .chevron .icon {
    width: 20px;
    height: 20px;
  }
  .rank-3 .chevron .icon, .rank-4 .chevron .icon, .rank-5 .chevron .icon, .rank-6 .chevron .icon {
    width: 14px;
    height: 14px;
  }
  .group-name .chevron .icon {
    width: 12px;
    height: 12px;
  }
`;

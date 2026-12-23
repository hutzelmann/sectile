import { css } from 'lit';

/** The groups of the bar under the toolbar. */
export const barGroups = css`
  /* Several share the bar: groups, apart by a line. */
  .bar-contents {
    display: contents;
  }
  .bar-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    min-width: 0;
    max-width: 100%;
  }
  /* The line keeps its place on a line of its own too, unseen, so the groups wrap alike either way. */
  .bar-group.grouped::before {
    content: '';
    align-self: stretch;
    width: 1px;
    margin: 2px 6px 2px 0;
    background: var(--_border);
  }
  .bar-group.grouped[data-wrapped]::before {
    background: transparent;
  }
`;

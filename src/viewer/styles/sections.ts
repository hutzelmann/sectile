import { css } from 'lit';

/** Rows and headings. */
export const sections = css`
  /* ---------------------------------------------------------------- rows */
  .row {
    position: absolute;
    margin: 0;
  }
  .row.tiles {
    display: flex;
  }
  .row.break::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 5px;
    border-top: 1px dashed var(--_border);
  }
  .heading {
    display: flex;
    align-items: flex-end;
    box-sizing: border-box;
    padding-bottom: 10px;
    font-weight: var(--_bold);
  }
  .heading.rank-1 {
    padding-bottom: 14px;
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.015em;
  }
  /*
   * The divider of a part: its name in small capitals, muted, and a thin rule to the right
   * edge. It stands on the plain background between the bands of two chapters, near the
   * chapter it opens: the row leaves its space above the name.
   */
  .heading.rank-0 {
    align-items: center;
    padding-top: 18px;
    padding-bottom: 0;
    color: var(--_muted);
    font-size: var(--_text-small);
    font-weight: var(--_bold);
    letter-spacing: 0.09em;
    text-transform: uppercase;
  }
  .heading.rank-0::after {
    content: '';
    flex: 1;
    min-width: 12px;
    margin-left: 8px;
    border-top: 1px solid var(--_border);
  }
  .heading.rank-0 .heading-button {
    /* A button does not take the capitals of its heading by itself. */
    text-transform: inherit;
    flex: none;
    max-width: calc(100% - 20px);
  }
  .rank-0 .chevron .icon {
    width: 14px;
    height: 14px;
  }
  .heading.rank-2 {
    font-size: 17px;
    font-weight: var(--_bold);
    letter-spacing: -0.005em;
  }
  .heading.rank-3 {
    padding-bottom: 8px;
    font-size: 14px;
  }
  .heading.rank-4, .heading.rank-5, .heading.rank-6 {
    padding-bottom: 8px;
    font-size: 13px;
    color: var(--_muted);
  }
  .heading-button {
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    border: 0;
    background: transparent;
    margin-left: -6px;
    padding: 3px 8px 3px 2px;
    border-radius: var(--_radius-small);
    font-weight: inherit;
    font-size: inherit;
    letter-spacing: inherit;
    cursor: pointer;
    text-align: left;
    transition: background-color 0.12s;
  }
  .heading-button:hover {
    background: var(--_hover);
  }
  .heading-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* Number of slides in the section. Generated, so it is no part of the heading's text. */
  .heading-button::after {
    content: attr(data-count);
    flex: none;
    margin-left: 4px;
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--_hover);
    color: var(--_muted);
    font-size: 11px;
    font-weight: var(--_bold);
    letter-spacing: 0;
    font-variant-numeric: tabular-nums;
  }
  .heading-button[data-count='0']::after {
    display: none;
  }
`;

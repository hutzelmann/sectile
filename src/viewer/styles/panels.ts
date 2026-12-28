import { css } from 'lit';

/** The panel about the PDF. */
export const panels = css`
  /* ---------------------------------------------------------------- about this PDF */
  .downloads ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .downloads a {
    display: block;
    padding: 6px 4px;
    color: inherit;
    overflow-wrap: anywhere;
  }
  .info-panel {
    width: min(500px, 100%);
  }
  .info-keys {
    margin-top: 10px;
    padding-top: 9px;
    border-top: 1px solid var(--_border);
  }
  .info-keys summary {
    cursor: pointer;
  }
  /* Where a finger points, what a finger can do stands in the place of the keys. */
  .by-touch {
    display: none;
  }
  @media (pointer: coarse) {
    .by-keys {
      display: none;
    }
    .by-touch {
      display: revert;
    }
  }
  .info-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--_border);
  }
  .info-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: var(--_bold);
  }
  .info-size {
    flex: none;
    color: var(--_muted);
    font-size: var(--_text-small);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .info-line {
    margin: 10px 0 0;
    font-variant-numeric: tabular-nums;
  }
  .info-table {
    width: 100%;
    margin-top: 4px;
    border-collapse: collapse;
    font-size: var(--_text-small);
    font-variant-numeric: tabular-nums;
  }
  .info-table th, .info-table td {
    padding: 5px 0 5px 14px;
    font-weight: 400;
    text-align: end;
    white-space: nowrap;
  }
  /* The first column takes the room the numbers leave, and cuts long titles short. */
  .info-table th:first-child {
    width: 100%;
    max-width: 0;
    padding-left: 8px;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: start;
    border-left: 4px solid transparent;
  }
  .info-table thead th {
    padding-top: 8px;
    color: var(--_muted);
    font-size: 11px;
    font-weight: var(--_bold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .info-table tbody th, .info-table tbody td {
    border-top: 1px solid var(--_border);
  }
  .info-table tfoot th, .info-table tfoot td {
    border-top: 2px solid var(--_border);
    font-weight: var(--_bold);
  }
  /* A phone: the numbers move closer, so the titles keep a few words. */
  .narrow .info-table th, .narrow .info-table td {
    padding-left: 8px;
  }
  .narrow .info-table thead th {
    font-size: 10px;
    letter-spacing: 0.02em;
  }
  .narrow .info-table th:first-child {
    padding-left: 6px;
  }
  .info-table .outside th {
    color: var(--_muted);
  }
  /* The row of a part, above those of its chapters: its name as on its divider, sums in muted figures. */
  .info-table .part th, .info-table .part td {
    padding-top: 9px;
    color: var(--_muted);
  }
  .info-table .part .info-go {
    text-transform: inherit;
  }
  .info-table .part th {
    font-size: 11px;
    font-weight: var(--_bold);
    letter-spacing: 0.09em;
    text-transform: uppercase;
  }
  .info-table .none {
    opacity: 0.35;
  }
  .info-go {
    display: block;
    max-width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }
  .info-go:hover {
    color: var(--_accent);
  }
  .info-line-more {
    display: block;
    width: 100%;
    margin-top: 10px;
    padding: 9px 0 0;
    border: 0;
    border-top: 1px solid var(--_border);
    background: none;
    color: var(--_accent);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  code {
    font-family: var(--_mono);
    font-size: 11px;
    padding: 2px 5px;
    border-radius: 4px;
    background: var(--_hover);
  }
`;

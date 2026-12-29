// The styles of the watch page: its controls beside the viewer, and its list of PDFs.

/** Styles of the watch page's own controls; they use the viewer's theme, which they inherit. */
export function addStyles() {
  if (document.getElementById('sectile-watch-styles')) return;
  const style = document.createElement('style');
  style.id = 'sectile-watch-styles';
  style.textContent = `
    /* The word of the way back to the list: while the viewer's buttons show theirs. */
    .sw-word { display: none; font-weight: 600; white-space: nowrap; }
    sectile-viewer[data-words] > a:has(.sw-word) { width: auto; gap: 6px; padding: 0 10px; }
    sectile-viewer[data-words] .sw-word { display: inline; }
    .sw-menu { display: inline-flex; flex: none; min-width: 0; }
    .sw-menu-button { display: inline-flex; align-items: center; gap: 6px; height: 34px; max-width: 44vw; padding: 0 8px 0 10px;
      border: 0; border-radius: 8px; background: transparent; color: var(--_fg); font: inherit; font-size: 13.5px;
      font-weight: 650; white-space: nowrap; cursor: pointer; }
    .sw-menu-button > .text { overflow: hidden; text-overflow: ellipsis; }
    .sw-menu-button:hover, .sw-menu-button[aria-expanded="true"] { background: var(--_hover); }
    .sw-menu-button:focus-visible { outline: 2px solid var(--_accent); outline-offset: 2px; }
    .sw-menu-button .sep { color: var(--_muted); font-weight: 400; margin: 0 1px; }
    .sw-menu-button .caret { flex: none; color: var(--_muted); }
    .sw-menu-list { position: fixed; inset: auto; margin: 0; padding: 6px 0; min-width: 250px;
      max-width: min(380px, calc(100vw - 16px)); max-height: calc(100vh - 24px); overflow: auto; box-sizing: border-box;
      border: 0; border-radius: 10px; background: var(--_card); color: var(--_fg); font-size: 13px;
      box-shadow: 0 12px 32px -8px rgb(16 24 40 / 0.38), 0 0 0 1px var(--_border); }
    .sw-menu-list [role^="menuitem"] { position: relative; display: flex; align-items: center; gap: 12px; width: 100%;
      box-sizing: border-box; padding: 6px 14px 6px 30px; border: 0; background: none; color: inherit; font: inherit;
      text-align: left; cursor: pointer; }
    .sw-menu-list [role^="menuitem"]:hover, .sw-menu-list [role^="menuitem"]:focus-visible { background: var(--_hover); outline: none; }
    .sw-menu-list [role^="menuitem"]:disabled { opacity: 0.45; cursor: default; background: none; }
    .sw-menu-list [role="menuitemradio"][aria-checked="true"] { font-weight: 650; }
    .sw-menu-list [role="menuitemradio"][aria-checked="true"]::before { content: '\\2713'; position: absolute; left: 11px;
      color: var(--_accent); font-weight: 700; }
    .sw-menu-list .detail { margin-left: auto; color: var(--_muted); font-size: 12px; font-weight: 400;
      font-variant-numeric: tabular-nums; white-space: nowrap; }
    .sw-menu-list .hint { display: block; color: var(--_muted); font-size: 11.5px; font-weight: 400; }
    /* Course names keep their own spelling ("LinAlg", "OS-Lab"). */
    .sw-menu-list .heading { padding: 9px 14px 3px; color: var(--_muted); font-size: 12px; font-weight: 700; }
    .sw-menu-list [role="separator"] { height: 1px; margin: 5px 0; background: var(--_border); }
    .sw-switch { position: relative; flex: none; width: 28px; height: 16px; margin-left: auto; border-radius: 999px;
      background: var(--_border); transition: background-color 0.12s; }
    .sw-switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%;
      background: #fff; box-shadow: 0 1px 2px rgb(0 0 0 / 0.3); transition: left 0.12s; }
    [aria-checked="true"] > .sw-switch { background: var(--_accent); }
    [aria-checked="true"] > .sw-switch::after { left: 14px; }
    .sw-status { display: inline-flex; flex: none; align-items: center; gap: 6px; margin: 0 4px; padding: 3px 9px;
      border-radius: 999px; background: var(--_hover); color: var(--_muted); font-size: 12px; white-space: nowrap; }
    .sw-since { display: inline-flex; flex: none; align-items: center; gap: 2px; margin-right: 6px; color: var(--_muted);
      font-size: 12.5px; white-space: nowrap; }
    .sw-since .sw-menu-button { height: 28px; padding: 0 6px 0 8px; font-size: 12.5px; box-shadow: inset 0 0 0 1px var(--_border); margin-left: 4px; }
    .sw-since .sw-note { margin-left: 6px; color: var(--_muted); }
    .sw-since > a { margin-left: 8px; color: var(--_accent); }
    .sw-status .live { width: 7px; height: 7px; border-radius: 50%; background: var(--_link-to);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--_link-to) 22%, transparent); }`;
  document.head.append(style);
}

/** Of the list, with the gap between cards and the width of a card. */
export const indexStyles = (GAP, CARD_WIDTH) => `
    body { background: light-dark(oklch(0.935 0.004 250), #0b0c0f); color: light-dark(#161a1f, #eceef1); font-size: 13px; }
    #watch-index { max-width: 1800px; margin: 0 auto; padding: 20px 20px 40px;
      --sheet: light-dark(#fff, #1e2126); --edge: light-dark(rgb(22 26 31 / 0.3), rgb(255 255 255 / 0.24));
      --page-edge: light-dark(rgb(22 26 31 / 0.16), rgb(255 255 255 / 0.12));
      --rule: light-dark(rgb(22 26 31 / 0.14), rgb(255 255 255 / 0.13)); --mat: light-dark(#dfe3e9, #14161a);
      --strip: light-dark(#eceff3, #2a2e35); --tray: light-dark(#d8dde4, #17191e); --accent: light-dark(#0f5fd0, #74adff); --fresh: light-dark(#946200, #f5c211);
      --lift: 0 1px 2px rgb(16 24 40 / 0.12); }
    #watch-index header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; margin: 0 0 18px; }
    #watch-index h1 { font-size: 18px; margin: 0; }
    #watch-index .folder { flex: 1; min-width: 0; opacity: 0.7; overflow-wrap: anywhere; }
    #watch-index .follow { flex: none; padding: 7px 12px; border-radius: 8px; background: var(--accent);
      color: light-dark(#fff, #0b0c0f); font-weight: 600; text-decoration: none; }
    /* Each course on a tray; trays as wide as their cards, side by side where they fit. */
    #watch-index .shelves { display: flex; flex-wrap: wrap; align-items: flex-start; gap: ${GAP}px; }
    #watch-index .shelf { flex: 0 1 auto; min-width: 0; max-width: 100%; box-sizing: border-box;
      padding: 9px 14px 16px 12px; border-radius: 12px; background: var(--tray); }
    #watch-index .shelf.bare { padding: 0; background: none; }
    /* The heading takes the tray's width and never widens it. */
    #watch-index .shelf-head { display: flex; align-items: baseline; gap: 8px; width: 0; min-width: 100%; margin: 0 0 9px; }
    #watch-index .shelf-head h2 { flex: none; font-size: 15px; margin: 0; }
    #watch-index .shelf-head .about { flex: 1; min-width: 0; opacity: 0.7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #watch-index .shelf-head .shelf-fresh { flex: none; color: var(--fresh); font-size: 11.5px; font-weight: 600; }
    #watch-index ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: ${GAP}px; }
    #watch-index ul > li { flex: none; width: ${CARD_WIDTH}px; }
    /* A card is a pile of pages, thicker for more pages; set per card. Shadows take no room. */
    #watch-index li { --pile: 0 0 transparent; }
    #watch-index li > a { display: flex; flex-direction: column; color: inherit; text-decoration: none;
      background: var(--sheet); box-shadow: 0 0 0 1px var(--edge), var(--pile), var(--lift);
      transition: box-shadow 0.16s ease, transform 0.16s ease; }
    #watch-index li > a:hover { transform: translateY(-2px);
      box-shadow: 0 0 0 1px var(--edge), var(--pile), 0 8px 20px -4px rgb(16 24 40 / 0.3); }
    #watch-index li > a:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--accent), var(--pile); }
    #watch-index .cover { aspect-ratio: 16 / 9; display: flex; justify-content: center; overflow: hidden; background: var(--mat); }
    #watch-index .cover canvas { display: block; height: 100%; width: auto; max-width: 100%; object-fit: contain;
      box-shadow: 0 0 0 1px var(--rule); }
    #watch-index .cover.upright canvas { width: 100%; height: auto; align-self: flex-start; box-shadow: none; }
    #watch-index .caption { display: flex; flex-direction: column; gap: 2px; padding: 7px 9px 8px;
      border-top: 1px solid var(--rule); background: var(--strip); }
    #watch-index .name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #watch-index .info { opacity: 0.75; font-size: 11.5px; font-variant-numeric: tabular-nums;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* Built within the hour: the label strip says so, in the colour the viewer uses for changes. */
    #watch-index .fresh .caption { background: color-mix(in srgb, var(--fresh) 18%, var(--sheet)); }
    #watch-index .fresh .info { color: var(--fresh); opacity: 1; font-weight: 600; }
    #watch-index li > a.came-from { outline: 3px solid var(--accent); outline-offset: 3px; }`;

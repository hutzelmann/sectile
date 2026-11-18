import { css } from 'lit';

/**
 * Colours and sizes. A host page overrides the `--sectile-*` properties; the `--_*`
 * properties are internal and fall back to a light or dark default by system setting.
 */
export const theme = css`
  :host {
    color-scheme: light dark;
    --_bg: var(--sectile-bg, light-dark(#f4f5f7, #16181c));
    --_fg: var(--sectile-fg, light-dark(#1b1f24, #e6e8eb));
    --_muted: var(--sectile-muted, light-dark(#5c6670, #9aa3ad));
    --_bar-bg: var(--sectile-bar-bg, light-dark(#ffffff, #1f2227));
    --_border: var(--sectile-border, light-dark(#d5d9de, #353a41));
    --_accent: var(--sectile-accent, light-dark(#0b62d6, #6aa9ff));
    --_accent-fg: var(--sectile-accent-fg, light-dark(#ffffff, #0d1117));
    --_hover: var(--sectile-hover, light-dark(rgb(0 0 0 / 0.07), rgb(255 255 255 / 0.09)));
    --_tile-shadow: var(--sectile-tile-shadow, light-dark(0 1px 3px rgb(0 0 0 / 0.25), 0 1px 3px rgb(0 0 0 / 0.7)));
    --_mark: var(--sectile-mark, light-dark(#e8590c, #ffa94d));
    --_lightbox-bg: var(--sectile-lightbox-bg, rgb(12 13 16 / 0.96));
    --_lightbox-fg: var(--sectile-lightbox-fg, #f1f3f5);
    --_gap: var(--sectile-gap, 12px);
    --_font: var(--sectile-font, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
    font-family: var(--_font);
    font-size: 14px;
  }
  .icon {
    flex: none;
  }
`;

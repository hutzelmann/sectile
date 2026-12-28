import { css } from 'lit';

/**
 * Colours, type and sizes. A host page overrides the `--sectile-*` properties; the `--_*`
 * properties are internal and fall back to a light or dark default by system setting.
 *
 * The palette is deliberately small: neutral surfaces, one accent for what can be acted on
 * and for the current position, and six quiet chapter tints.
 */
export const theme = css`
  :host {
    /* The viewer sets --_scheme where the reader or the host page chose light or dark; its dialogs and its map inherit it. */
    color-scheme: var(--_scheme, light dark);

    /* Surfaces, from back to front: canvas behind the cards, bars and panels, cards. */
    --_bg: var(--sectile-bg, light-dark(oklch(0.935 0.004 250), #0b0c0f));
    --_bar-bg: var(--sectile-bar-bg, light-dark(#fbfbfc, #17191d));
    --_card: var(--sectile-card, light-dark(#ffffff, #1e2126));

    /* The tray of a group: a lighter surface behind its name and slides; each chapter's tint shows through. */
    --_tray: var(--sectile-tray, light-dark(rgb(255 255 255 / 0.7), rgb(255 255 255 / 0.07)));

    /* The label strip under a slide: a quiet step away from the card, so a white slide ends where its label begins. */
    --_caption: var(--sectile-caption, light-dark(#eceff3, #2a2e35));

    --_fg: var(--sectile-fg, light-dark(#161a1f, #eceef1));
    --_muted: var(--sectile-muted, light-dark(#4d5661, #a0a8b3));
    --_border: var(--sectile-border, light-dark(rgb(22 26 31 / 0.14), rgb(255 255 255 / 0.13)));
    --_hover: var(--sectile-hover, light-dark(rgb(22 26 31 / 0.07), rgb(255 255 255 / 0.09)));

    --_accent: var(--sectile-accent, light-dark(#0f5fd0, #74adff));
    --_accent-fg: var(--sectile-accent-fg, light-dark(#ffffff, #0b0c0f));
    --_accent-soft: color-mix(in srgb, var(--_accent) 13%, transparent);
    --_mark: var(--sectile-mark, light-dark(#d9480f, #ffa94d));
    /* Relations of the selected slides: what they link to, and what links to them. */
    --_link-to: var(--sectile-link-to, light-dark(#0a7d5a, #4fd1a5));
    --_link-from: var(--sectile-link-from, light-dark(#8b3fc7, #c99bff));

    /* Against an earlier version: changed, new, moved, gone. Hues the other marks do not use. */
    --_change-changed: var(--sectile-change-changed, light-dark(#946200, #f5c211));
    --_change-added: var(--sectile-change-added, light-dark(#c2255c, #ff8fb3));
    --_change-moved: var(--sectile-change-moved, light-dark(#0b7285, #5fd4e6));
    --_change-removed: var(--sectile-change-removed, light-dark(#c92a2a, #ff8787));
    /* Text on these colours. */
    --_change-fg: light-dark(#ffffff, #0b0c0f);

    /*
     * Tones of the marks a host page lays over slides, one per kind. They keep their common
     * meanings; a mark is told from a change by its place (left edge) and its outlined tag.
     */
    --_tone-neutral: var(--sectile-tone-neutral, light-dark(#5c6773, #a7b1bc));
    --_tone-info: var(--sectile-tone-info, light-dark(#3b5bdb, #91a7ff));
    --_tone-success: var(--sectile-tone-success, light-dark(#2f7d32, #8ce99a));
    --_tone-warning: var(--sectile-tone-warning, light-dark(#b35900, #ffc078));
    --_tone-error: var(--sectile-tone-error, light-dark(#c92a2a, #ffa8a8));

    /* Elevation: a hairline ring plus a soft shadow; cards rise a little on hover. */
    --_ring: 0 0 0 1px var(--_border);
    /* The line around a card: a little stronger than other hairlines, so the card reads as an object. */
    --_card-border: var(--sectile-card-border, light-dark(rgb(22 26 31 / 0.3), rgb(255 255 255 / 0.24)));
    --_card-ring: 0 0 0 1px var(--_card-border);
    /* light-dark() takes colours only, so it stands inside each shadow, not around it. */
    --_shadow: var(--sectile-tile-shadow, 0 1px 2px light-dark(rgb(16 24 40 / 0.12), rgb(0 0 0 / 0.5)));
    --_shadow-raised: 0 8px 20px -4px light-dark(rgb(16 24 40 / 0.24), rgb(0 0 0 / 0.75));
    --_shadow-panel: 0 12px 32px -8px rgb(0 0 0 / 0.3), 0 2px 6px rgb(0 0 0 / 0.12);

    --_lightbox-bg: var(--sectile-lightbox-bg, rgb(11 12 15 / 0.96));
    --_lightbox-fg: var(--sectile-lightbox-fg, #f1f3f5);
    --_map-slide: var(--sectile-map-slide, light-dark(#ffffff, #c9ced6));
    --_map-view: var(--sectile-map-view, color-mix(in srgb, var(--_accent) 22%, transparent));

    /*
     * Chapter backgrounds, in turn: whisper tints. All six have the same lightness and the
     * same low strength (OKLCH, so they look equally light and equally coloured), a step
     * off the neutral canvas. The colour is a hint; the slides carry the page, and the spine
     * beside a chapter shows its colour at full strength.
     */
    --_chapter-0: var(--sectile-chapter-0, light-dark(oklch(0.94 0.018 250), oklch(0.235 0.022 250)));
    --_chapter-1: var(--sectile-chapter-1, light-dark(oklch(0.94 0.018 70), oklch(0.235 0.022 70)));
    --_chapter-2: var(--sectile-chapter-2, light-dark(oklch(0.94 0.018 160), oklch(0.235 0.022 160)));
    --_chapter-3: var(--sectile-chapter-3, light-dark(oklch(0.94 0.018 0), oklch(0.235 0.022 0)));
    --_chapter-4: var(--sectile-chapter-4, light-dark(oklch(0.94 0.018 300), oklch(0.235 0.022 300)));
    --_chapter-5: var(--sectile-chapter-5, light-dark(oklch(0.94 0.018 200), oklch(0.235 0.022 200)));
    /* The same hues, strong: the spine beside a chapter and its entries in the contents. */
    --_chapter-strong-0: light-dark(hsl(214 62% 50%), hsl(214 70% 66%));
    --_chapter-strong-1: light-dark(hsl(36 78% 45%), hsl(36 78% 60%));
    --_chapter-strong-2: light-dark(hsl(152 50% 38%), hsl(152 46% 55%));
    --_chapter-strong-3: light-dark(hsl(340 58% 52%), hsl(340 68% 68%));
    --_chapter-strong-4: light-dark(hsl(266 50% 56%), hsl(266 68% 72%));
    --_chapter-strong-5: light-dark(hsl(184 60% 34%), hsl(184 50% 52%));

    /* Cards have square corners, like the slides they hold; panels and controls are rounded. */
    --_card-radius: var(--sectile-radius, 0px);
    --_radius: 8px;
    --_radius-small: 7px;
    /* Three heights of buttons: a tool of the toolbar, a small one in a line or a panel, a large one over a page. */
    --_tool: 34px;
    --_small: 28px;
    --_large: 44px;
    /* Beside the 13 px of the text one small size, and one bold weight. */
    --_text-small: 12px;
    --_bold: 600;
    /* The note: dark on a light viewer, and raised from a dark one, not a light bar. */
    --_note: var(--sectile-note, light-dark(#1c2024, #2c3138));
    --_note-fg: var(--sectile-note-fg, light-dark(#f6f7f9, #e8eaed));
    --_font: var(--sectile-font, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif);
    --_mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-family: var(--_font);
    font-size: 13px;
  }
  /* The one rule for a finger: no button is under 40. A mouse keeps the compact sizes. */
  @media (pointer: coarse) {
    :host {
      --_tool: 40px;
      --_small: 40px;
    }
    /* What keeps its height in its row takes the finger on 40 around it. Not the names on a pile or a group of pages: they lie on their pages. */
    summary, .heading .heading-button {
      position: relative;
    }
    summary::before, .heading .heading-button::before {
      content: '';
      position: absolute;
      inset: min(0px, calc((100% - var(--_small)) / 2)) 0;
    }
    /* Names one under another, as the chapters in "About this PDF", have no room around them: their rows are 40. */
    .info-go {
      min-width: var(--_small);
      min-height: var(--_small);
      margin: -5px 0;
    }
  }
  .icon {
    flex: none;
  }
`;

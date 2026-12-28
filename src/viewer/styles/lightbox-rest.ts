import { css } from 'lit';

/** Links, text, arrows, presentation and note. */
export const lightboxRest = css`
    .pdf-link {
      position: absolute;
      border-radius: 2px;
    }
    /*
     * The selectable text: transparent runs over the glyphs of the picture, as in the viewer of
     * PDF.js (its pdf_viewer.css, which a shadow root does not see). Over the picture and the
     * veil of the spotlight, under the links.
     */
    .textLayer {
      color-scheme: only light;
      position: absolute;
      inset: 0;
      overflow: clip;
      text-align: initial;
      line-height: 1;
      letter-spacing: normal;
      word-spacing: normal;
      text-size-adjust: none;
      -webkit-text-size-adjust: none;
      forced-color-adjust: none;
      transform-origin: 0 0;
      caret-color: CanvasText;
      z-index: 0;
      --total-scale-factor: 1;
      --min-font-size: 1;
      --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size));
      --min-font-size-inv: calc(1 / var(--min-font-size));
    }
    .textLayer :is(span, br) {
      color: transparent;
      position: absolute;
      white-space: pre;
      cursor: text;
      transform-origin: 0% 0%;
      -webkit-user-select: text;
      user-select: text;
    }
    .textLayer > :not(.markedContent),
    .textLayer .markedContent span:not(.markedContent) {
      z-index: 1;
      --font-height: 0;
      font-size: calc(var(--text-scale-factor) * var(--font-height));
      --scale-x: 1;
      --rotate: 0deg;
      transform: rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv));
    }
    .textLayer .markedContent {
      display: contents;
    }
    .textLayer span[role='img'] {
      -webkit-user-select: none;
      user-select: none;
      cursor: default;
    }
    .textLayer ::selection {
      background: rgb(0 0 255 / 0.25);
      background: color-mix(in srgb, AccentColor, transparent 50%);
      color: transparent;
    }
    .textLayer br::selection {
      background: transparent;
    }
    .textLayer .endOfContent {
      display: block;
      position: absolute;
      inset: 100% 0 0;
      z-index: 0;
      cursor: default;
      -webkit-user-select: none;
      user-select: none;
    }
    .textLayer.selecting .endOfContent {
      top: 0;
    }
    dialog.selecting {
      -webkit-user-select: none;
      user-select: none;
    }
    .pdf-link:hover {
      background: rgb(60 130 255 / 0.18);
      outline: 1px solid rgb(60 130 255 / 0.6);
    }
    .nav {
      position: absolute;
      top: 50%;
      width: var(--_large);
      height: var(--_large);
      margin-top: calc(var(--_large) / -2);
      border-radius: 50%;
      background: rgb(20 22 26 / 0.6);
      color: #fff;
      backdrop-filter: blur(6px);
      box-shadow: 0 0 0 1px rgb(255 255 255 / 0.14);
    }
    .nav.prev { left: 34px; }
    .nav.next { right: 34px; }
    .nav[aria-disabled='true'] {
      opacity: 0.25;
      cursor: default;
    }
    @media (hover: none) {
      /* On touch a swipe turns the page, and so do the buttons: in the lower corners, where a
         page in landscape leaves room on a screen held upright. */
      .nav {
        top: auto;
        bottom: max(12px, env(safe-area-inset-bottom));
        margin-top: 0;
      }
      .nav.prev { left: 12px; }
      .nav.next { right: 12px; }
    }
    /* The presentation: the slide alone, on black, to the edges of the screen. */
    .stage:fullscreen {
      padding: 0;
      background: #000;
      outline: none;
    }
    .stage:fullscreen .slide {
      box-shadow: none;
    }
    .stage.idle {
      cursor: none;
    }
    .blank {
      position: absolute;
      z-index: 2;
      inset: 0;
    }
    .blank.black { background: #000; }
    .blank.white { background: #fff; }
    .spoken {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    /* One strip at the top: the exit button, and before it the line, which takes no click. */
    .talk {
      position: absolute;
      z-index: 3;
      inset: 16px 16px auto;
      display: flex;
      flex-direction: row-reverse;
      gap: 8px;
      pointer-events: none;
    }
    .leave, .line {
      height: var(--_large);
      box-sizing: border-box;
      padding: 0 12px;
      border-radius: var(--_radius);
      background: rgb(20 22 26 / 0.75);
      color: #fff;
      box-shadow: 0 0 0 1px rgb(255 255 255 / 0.3);
      transition: opacity 0.2s;
    }
    .leave {
      width: auto;
      gap: 6px;
      pointer-events: auto;
    }
    .leave:hover {
      background: rgb(60 64 72 / 0.9);
    }
    .line {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      line-height: var(--_large);
      font-variant-numeric: tabular-nums;
    }
    .keys {
      font: inherit;
      opacity: 0.7;
    }
    /* Without a keyboard nothing names its keys. */
    @media (hover: none) {
      .keys { display: none; }
    }
    /* Out of reach too: a tap where the button was steps and brings it back, and does not leave. */
    .idle .leave:not(:hover, :focus-visible), .idle .leave:not(:hover, :focus-visible) + .line {
      opacity: 0;
      pointer-events: none;
    }
    @media (prefers-reduced-motion: reduce) {
      .leave, .line { transition: none; }
    }
    .note {
      position: absolute;
      z-index: 3;
      left: 50%;
      bottom: 18px;
      transform: translateX(-50%);
      max-width: 90%;
      padding: 8px 14px;
      border-radius: var(--_radius);
      background: #f1f3f5;
      color: #16181c;
      box-shadow: 0 2px 12px rgb(0 0 0 / 0.4);
      overflow-wrap: anywhere;
    }
    .note[hidden] {
      display: none;
    }
    /* What an extension draws there stands in the header like the rest. */
    .ext-header, .ext-steps { display: contents; }
    .ext-overlay { position: absolute; inset: 0; pointer-events: none; }
`;

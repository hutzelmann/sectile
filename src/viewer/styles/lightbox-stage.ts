import { css } from 'lit';

/** The path, the tools and the slide. */
export const lightboxStage = css`
    .path {
      overflow: hidden;
      text-overflow: ellipsis;
      opacity: 0.85;
    }
    .tool, .nav {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 0;
      border-radius: var(--_radius-small);
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    .tool {
      width: var(--_tool);
      height: var(--_tool);
      flex: none;
      border-radius: var(--_radius);
    }
    .tool:hover, .nav:hover:not([aria-disabled='true']) {
      background: rgb(255 255 255 / 0.16);
    }
    .tool:focus-visible, .nav:focus-visible, .pdf-link:focus-visible {
      outline: 2px solid var(--_accent);
      outline-offset: 1px;
    }
    .stage {
      position: relative;
      flex: 1;
      min-height: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 24px 24px;
      touch-action: pan-y pinch-zoom;
    }
    @media (max-width: 640px) {
      .stage { padding: 0 8px 8px; }
      header { padding-left: 12px; }
    }
    .slide {
      position: relative;
      flex: none;
      background: #fff;
      /* Square, like the slide: rounded corners would cut off what is drawn into them. */
      overflow: hidden;
      box-shadow: 0 0 0 1px rgb(255 255 255 / 0.08), 0 16px 48px rgb(0 0 0 / 0.6);
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
`;

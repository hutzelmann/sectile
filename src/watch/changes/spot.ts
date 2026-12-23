/*
 * The spotlight of the lightbox: a dark veil over a changed slide with soft-edged holes where
 * it changed, and half-open ones where something only moved.
 */
import {
  SPOTLIGHT_DIM, SPOTLIGHT_GROW, SPOTLIGHT_MOVED_GROW, SPOTLIGHT_MOVED_LEVEL, SPOTLIGHT_MOVED_SOFT, SPOTLIGHT_SOFT,
  type SpotlightBox,
} from '../logic/spotlight.js';

export interface SpotSide {
  boxes: readonly SpotlightBox[];
  moved: readonly SpotlightBox[];
  /** Of the page the boxes are on, in points. */
  size: { width: number; height: number };
}

/** Draws the veil on a canvas of the slide's size; without a side the canvas is emptied. */
export function drawSpot(canvas: HTMLCanvasElement, side: SpotSide | null, of: string, on: { width: number; height: number }): void {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.round(on.width * ratio);
  const height = Math.round(on.height * ratio);
  const key = side ? `${of}:${width}x${height}` : '';
  if (key === (canvas.dataset.key ?? '')) return;
  canvas.dataset.key = key;
  canvas.toggleAttribute('data-lit', side !== null);
  const context = canvas.getContext('2d');
  if (!side || !context || width === 0) {
    canvas.width = canvas.height = 0;
    return;
  }
  canvas.width = width;
  canvas.height = height;
  const scale = width / side.size.width;
  context.fillStyle = `rgb(0 0 0 / ${1 - SPOTLIGHT_DIM})`;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = 'destination-out';
  const open = (boxes: readonly SpotlightBox[], grow: number, soft: number, level: number): void => {
    if (boxes.length === 0) return;
    const g = grow * scale;
    context.filter = `blur(${(soft * scale).toFixed(1)}px)`;
    context.fillStyle = `rgb(0 0 0 / ${level})`;
    // One path, so that areas that overlap are opened once.
    context.beginPath();
    for (const [x0, y0, x1, y1] of boxes) {
      context.roundRect(x0 * scale - g, y0 * scale - g, (x1 - x0) * scale + 2 * g, (y1 - y0) * scale + 2 * g, g);
    }
    context.fill('nonzero');
  };
  open(side.moved, SPOTLIGHT_MOVED_GROW, SPOTLIGHT_MOVED_SOFT, SPOTLIGHT_MOVED_LEVEL);
  open(side.boxes, SPOTLIGHT_GROW, SPOTLIGHT_SOFT, 1);
  context.filter = 'none';
  context.globalCompositeOperation = 'source-over';
}

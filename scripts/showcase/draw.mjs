// Drawing for the showcase deck: what a page shows, as PDF operators for `draw` of the PDF writer.
// Text is Helvetica (/F1) and Helvetica-Bold (/F2), in Latin-1.

export const W = 453.543;
export const H = 255.118;

export const INK = '#1f2933';
export const MUTED = '#6b7785';
export const LINE = '#d5dbe1';
export const SOFT = '#f3f5f7';
export const WHITE = '#ffffff';

const n = (value) => String(Math.round(value * 100) / 100);
const hex = (color) => [1, 3, 5].map((i) => n(Number.parseInt(color.slice(i, i + 2), 16) / 255)).join(' ');
const esc = (s) => String(s).replace(/([\\()])/g, '\\$1');

/** Widths of Helvetica in thousandths of the size, near enough to centre a line or align numbers. */
const WIDTHS = new Map();
for (const c of 'ijl\'|') WIDTHS.set(c, 222);
for (const c of ' .,:;!Ift/[]') WIDTHS.set(c, 278);
for (const c of 'r()-') WIDTHS.set(c, 333);
for (const c of 'mMw') WIDTHS.set(c, 833);
for (const c of 'W%') WIDTHS.set(c, 920);
for (const c of 'ABCDEGHKNOPQRSUVXY') WIDTHS.set(c, 700);
for (const c of 'ckszvxy') WIDTHS.set(c, 500);
const widthOf = (s, size, bold = false) =>
  String(s).split('').reduce((sum, c) => sum + (WIDTHS.get(c) ?? 556), 0) / 1000 * size * (bold ? 1.06 : 1);

/** A line of text; `align` says what `x` is: its left end, its centre or its right end. */
export function text(x, y, s, size = 14, { bold = false, color = INK, align = 'left' } = {}) {
  const shift = align === 'left' ? 0 : widthOf(s, size, bold) * (align === 'center' ? 0.5 : 1);
  return `${hex(color)} rg BT /${bold ? 'F2' : 'F1'} ${size} Tf ${n(x - shift)} ${n(y)} Td (${esc(s)}) Tj ET\n`;
}

export const rect = (x, y, w, h, color) => `${hex(color)} rg ${n(x)} ${n(y)} ${n(w)} ${n(h)} re f\n`;

const path = (points) => points.map(([x, y], i) => `${n(x)} ${n(y)} ${i ? 'l' : 'm'}`).join(' ');

/** A line through the points, with round ends and corners. */
export const line = (points, color, width = 1.5) => `${hex(color)} RG ${width} w 1 J 1 j ${path(points)} S\n`;

/** A filled shape with the points as corners. */
export const shape = (points, color) => `${hex(color)} rg ${path(points)} h f\n`;

/** A filled ellipse, or with `width` only its outline. */
export function ellipse(cx, cy, rx, ry, color, width = 0) {
  const kx = rx * 0.5523;
  const ky = ry * 0.5523;
  const curve = (...v) => `${v.map(n).join(' ')} c`;
  const outline = [
    `${n(cx + rx)} ${n(cy)} m`,
    curve(cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry),
    curve(cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy),
    curve(cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry),
    curve(cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy),
  ].join(' ');
  return width ? `${hex(color)} RG ${width} w ${outline} S\n` : `${hex(color)} rg ${outline} f\n`;
}

/** A line with an arrow head at its end. */
export function arrow([x1, y1], [x2, y2], color, width = 2) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const [dx, dy] = [(x2 - x1) / length, (y2 - y1) / length];
  const head = 4 + width * 1.5;
  const [bx, by] = [x2 - dx * head, y2 - dy * head];
  return line([[x1, y1], [bx, by]], color, width) +
    shape([[x2, y2], [bx - dy * head / 2, by + dx * head / 2], [bx + dy * head / 2, by - dx * head / 2]], color);
}

/** The top of the area below a slide's title, and its left edge. */
const TOP = H - 74;
export const LEFT = 30;

/** Lines with a dot each. An item `[text, note]` has a second, quieter line. */
export function bullets(items, accent, { x = LEFT + 2, y = TOP - 10, size = 19, shown = items.length } = {}) {
  let out = '';
  let at = y;
  for (const item of items.slice(0, shown)) {
    const [main, note] = Array.isArray(item) ? item : [item];
    out += ellipse(x + 4, at + size * 0.33, 3.6, 3.6, accent) + text(x + 18, at, main, size);
    if (note) out += text(x + 18, at - size * 1.0, note, size * 0.7, { color: MUTED });
    at -= size * (note ? 2.75 : 1.9);
  }
  return out;
}

/** A table: a head row on the accent, rows with hairlines. `widths` are the columns; numbers stand right. */
export function table(head, rows, accent, { x = LEFT, y = TOP + 4, widths, size = 14, row = 29 } = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  const cells = (values, top, style) => {
    let left = x;
    let out = '';
    values.forEach((value, i) => {
      const number = /^[\d.,\u2013 %:\xb0Cgminh-]+$/.test(value) && i > 0;
      out += number
        ? text(left + widths[i] - 10, top, value, size, { ...style, align: 'right' })
        : text(left + 10, top, value, size, style);
      left += widths[i];
    });
    return out;
  };
  let out = rect(x, y - row + 9, total, row, accent) + cells(head, y - row + 19, { bold: true, color: WHITE });
  rows.forEach((values, i) => {
    const top = y - row * (i + 2) + 19;
    if (i % 2 === 1) out += rect(x, top - 10, total, row, SOFT);
    out += cells(values, top, {}) + line([[x, top - 10], [x + total, top - 10]], LINE, 0.6);
  });
  return out;
}

/** Bars standing on a base line, each with its value above and its name below. */
export function bars(data, accent, { unit = '', max, x = 48, y = 44, width = W - 96, height = 112, colors = [] } = {}) {
  const top = max ?? Math.max(...data.map(([, value]) => value));
  const step = width / data.length;
  let out = line([[x - 8, y], [x + width + 8, y]], INK, 1);
  data.forEach(([name, value], i) => {
    const tall = value / top * height;
    const centre = x + step * (i + 0.5);
    out += rect(centre - step * 0.3, y, step * 0.6, tall, colors[i] ?? accent) +
      text(centre, y + tall + 6, `${value}${unit}`, 14, { bold: true, align: 'center' }) +
      text(centre, y - 17, name, 12, { color: MUTED, align: 'center' });
  });
  return out;
}

/** Bars lying, each from its name to its value. */
export function lyingBars(data, accent, { unit = '', max, x = 132, y = TOP - 6, width = W - 210, row = 28 } = {}) {
  const top = max ?? Math.max(...data.map(([, value]) => value));
  let out = '';
  data.forEach(([name, value, color], i) => {
    const at = y - i * row;
    out += text(x - 10, at, name, 14, { align: 'right' }) +
      rect(x, at - 5, value / top * width, row - 9, color ?? accent) +
      text(x + value / top * width + 7, at, `${value}${unit}`, 14, { bold: true });
  });
  return out;
}

/**
 * Curves over two axes. `xs` and `ys` are the ends of the axes and the ticks named on them;
 * a curve has a colour, a name at its end and its points.
 */
export function chart({ xs, ys, xLabel, yLabel, curves, shown = curves.length }, { x = 58, y = 46, width = W - 150, height = 118 } = {}) {
  const px = (value) => x + (value - xs.from) / (xs.to - xs.from) * width;
  const py = (value) => y + (value - ys.from) / (ys.to - ys.from) * height;
  let out = '';
  for (const tick of ys.ticks) {
    out += line([[x, py(tick)], [x + width, py(tick)]], LINE, 0.6) +
      text(x - 7, py(tick) - 3.5, tick, 10, { color: MUTED, align: 'right' });
  }
  for (const tick of xs.ticks) out += text(px(tick), y - 14, tick, 10, { color: MUTED, align: 'center' });
  out += line([[x, y + height], [x, y], [x + width, y]], INK, 1) +
    text(x + width, y - 27, xLabel, 10, { color: MUTED, align: 'right' }) +
    text(x - 28, y + height + 9, yLabel, 10, { color: MUTED });
  for (const { color, name, points } of curves.slice(0, shown)) {
    const [endX, endY] = points.at(-1);
    out += line(points.map(([a, b]) => [px(a), py(b)]), color, 2.6) +
      text(px(endX) + 7, py(endY) - 4, name, 11, { bold: true, color });
  }
  return out;
}

/** A formula in a tinted box, with what its letters mean below. */
export function formula(lines, accent, notes = []) {
  const box = lines.length * 30 + 30;
  const top = TOP + 8;
  let out = rect(LEFT, top - box, W - LEFT * 2, box, SOFT) + rect(LEFT, top - box, 4, box, accent);
  lines.forEach((value, i) => {
    out += text(W / 2, top - 39 - i * 30, value, 22, { bold: true, align: 'center' });
  });
  notes.forEach((value, i) => {
    out += text(LEFT + 4, top - box - 28 - i * 21, value, 14, { color: MUTED });
  });
  return out;
}

/** Rows of bars over a line of hours: who is busy when. A task is `[name, from, to, colour]`. */
export function schedule(tasks, hours, { x = 122, y = TOP - 6, width = W - 158, row = 28 } = {}) {
  const px = (hour) => x + (hour - hours.from) / (hours.to - hours.from) * width;
  const base = y - tasks.length * row + 12;
  let out = line([[x, base], [x + width, base]], INK, 1);
  for (const tick of hours.ticks) {
    out += line([[px(tick), base], [px(tick), y + 14]], LINE, 0.6) +
      text(px(tick), base - 13, `${tick}:00`, 10, { color: MUTED, align: 'center' });
  }
  tasks.forEach(([name, from, to, color], i) => {
    const at = y - i * row;
    out += text(x - 10, at, name, 14, { align: 'right' }) + rect(px(from), at - 5, px(to) - px(from), row - 9, color);
  });
  return out;
}

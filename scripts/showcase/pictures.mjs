// The drawings of the showcase deck.
import { H, INK, LEFT, LINE, MUTED, SOFT, W, WHITE, arrow, ellipse, line, rect, shape, text } from './draw.mjs';

const CRUST = '#b9742f';
const CRUMB = '#f4dfb3';
const WHEAT = '#e2b04a';
const GERM = '#d9622b';
const WOOD = '#d8c3a0';

/** A loaf seen from the side, on a board, with its cuts. */
export function loaf(cx, cy, size = 1) {
  const [rx, ry] = [78 * size, 42 * size];
  let out = rect(cx - rx - 14 * size, cy - ry * 0.62 - 7 * size, (rx + 14 * size) * 2, 7 * size, WOOD) +
    ellipse(cx, cy, rx, ry, CRUST) + rect(cx - rx, cy - ry - 1, rx * 2, ry * 0.38 + 1, WHITE) +
    rect(cx - rx - 14 * size, cy - ry * 0.62 - 7 * size, (rx + 14 * size) * 2, 7 * size, WOOD);
  for (const shift of [-0.5, -0.1, 0.3]) {
    out += line([[cx + rx * shift, cy + ry * 0.1], [cx + rx * (shift + 0.22), cy + ry * 0.72]], CRUMB, 5 * size);
  }
  return out;
}

/** A grain cut open: bran around the endosperm, the germ at its foot; the parts named beside it. */
export function grain() {
  const [cx, cy] = [118, 100];
  const label = (y, toX, toY, name, share, color) =>
    line([[toX, toY], [236, y + 5]], MUTED, 0.8) + ellipse(toX, toY, 2.4, 2.4, MUTED) +
    rect(242, y - 2, 12, 12, color) + text(260, y, name, 14, { bold: true }) + text(260, y - 14, share, 11, { color: MUTED });
  return ellipse(cx, cy, 58, 78, CRUST) + ellipse(cx, cy + 2, 50, 69, CRUMB) + ellipse(cx, cy - 46, 22, 17, GERM) +
    line([[cx, cy + 62], [cx, cy - 20]], WHEAT, 2.5) +
    label(150, cx + 54, cy + 30, 'Bran', '14 %: fibre, minerals', CRUST) +
    label(104, cx + 22, cy + 10, 'Endosperm', '83 %: starch, protein', CRUMB) +
    label(58, cx + 14, cy - 48, 'Germ', '3 %: oil, vitamins', GERM);
}

/** Stations in a row with arrows between them. */
export function flow(steps, accent, y = 104) {
  const width = (W - LEFT * 2 - (steps.length - 1) * 26) / steps.length;
  let out = '';
  steps.forEach(([name, note], i) => {
    const x = LEFT + i * (width + 26);
    out += rect(x, y - 28, width, 56, i === steps.length - 1 ? accent : SOFT) +
      text(x + width / 2, y + 3, name, 14, { bold: true, align: 'center', color: i === steps.length - 1 ? WHITE : INK }) +
      text(x + width / 2, y - 14, note, 10, { align: 'center', color: i === steps.length - 1 ? WHITE : MUTED });
    if (i) out += arrow([x - 22, y], [x - 4, y], MUTED, 1.6);
  });
  return out;
}

/** One number, large, with what it says beside it. */
export function bigNumber(value, lines, accent) {
  let out = text(LEFT, 84, value, 76, { bold: true, color: accent });
  lines.forEach((value_, i) => {
    out += text(214, 132 - i * 22, value_, 15, i === 0 ? { bold: true } : { color: MUTED });
  });
  return out;
}

/** Strands of gluten: loose after mixing, a net after kneading. */
export function network(accent) {
  let out = '';
  const frame = (x, name) => rect(x, 40, 176, 124, SOFT) + text(x + 88, 22, name, 12, { color: MUTED, align: 'center' });
  out += frame(LEFT, 'after mixing') + frame(W - LEFT - 176, 'after kneading');
  for (let i = 0; i < 16; i++) {
    const x = LEFT + 18 + (i * 53) % 132;
    const y = 54 + (i * 37) % 92;
    const turn = i * 1.9;
    out += line([[x, y], [x + Math.cos(turn) * 24, y + Math.sin(turn) * 16]], MUTED, 2);
  }
  const x0 = W - LEFT - 176;
  for (let i = 0; i < 7; i++) {
    out += line([[x0 + 10 + i * 26, 46], [x0 + 10 + i * 26, 158]], accent, 2) +
      (i < 5 ? line([[x0 + 6, 56 + i * 23], [x0 + 170, 56 + i * 23]], accent, 2) : '');
  }
  return out + arrow([LEFT + 184, 102], [W - LEFT - 184, 102], INK, 2);
}

/** Dough pulled thin between four fingers until light shows through. */
export function windowpane(accent) {
  const [cx, cy] = [128, 100];
  let out = shape([[cx - 70, cy + 52], [cx + 70, cy + 60], [cx + 62, cy - 58], [cx - 64, cy - 50]], CRUMB) +
    shape([[cx - 34, cy + 24], [cx + 36, cy + 30], [cx + 30, cy - 28], [cx - 30, cy - 24]], '#fff6dc');
  for (const [x, y] of [[cx - 70, cy + 52], [cx + 70, cy + 60], [cx + 62, cy - 58], [cx - 64, cy - 50]]) {
    out += ellipse(x, y, 11, 11, '#e9b99a');
  }
  return out + text(232, 132, 'Stretch a small piece.', 14, { bold: true }) +
    text(232, 108, 'Light shows through', 13) + text(232, 91, 'and it does not tear:', 13) +
    text(232, 66, 'kneaded enough', 15, { bold: true, color: accent });
}

/** The dough as a square, a numbered arrow from each side to the middle. */
export function stretchFold(accent) {
  const [cx, cy, r] = [124, 100, 52];
  let out = rect(cx - r, cy - r, r * 2, r * 2, CRUMB);
  [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(([dx, dy], i) => {
    out += arrow([cx + dx * (r + 22), cy + dy * (r + 22)], [cx + dx * 14, cy + dy * 14], accent, 2.4) +
      ellipse(cx + dx * (r + 24) + dy * 14, cy + dy * (r + 16) + dx * 12, 8, 8, INK) +
      text(cx + dx * (r + 24) + dy * 14, cy + dy * (r + 16) + dx * 12 - 4, i + 1, 11, { bold: true, color: WHITE, align: 'center' });
  });
  return out + text(246, 136, 'Every 30 minutes', 15, { bold: true }) + text(246, 114, 'wet your hand,', 13) +
    text(246, 97, 'pull one side up,', 13) + text(246, 80, 'fold it to the middle,', 13) + text(246, 63, 'turn and repeat.', 13);
}

/** Three loaves from above with their cuts. */
export function scoring() {
  const loaves = [
    ['One slash', [[[-20, -26], [16, 28]]]],
    ['Cross', [[[-26, 0], [26, 0]], [[0, -26], [0, 26]]]],
    ['Wheat ear', [-24, -8, 8, 24].flatMap((y) => [[[-2, y - 8], [-18, y + 8]], [[2, y - 8], [18, y + 8]]])],
  ];
  let out = '';
  loaves.forEach(([name, cuts], i) => {
    const cx = 92 + i * 135;
    out += ellipse(cx, 104, 50, 50, CRUST) + text(cx, 30, name, 13, { bold: true, align: 'center' });
    for (const [[x1, y1], [x2, y2]] of cuts) out += line([[cx + x1, 104 + y1], [cx + x2, 104 + y2]], CRUMB, 4.5);
  });
  return out;
}

/** A pot with its lid lifted, the loaf inside, steam above. */
export function pot(accent) {
  const cx = 122;
  let out = rect(cx - 74, 36, 148, 66, '#39424e') + rect(cx - 92, 82, 184, 9, '#39424e') +
    ellipse(cx, 70, 52, 30, CRUST) + rect(cx - 60, 36, 120, 22, '#39424e') +
    rect(cx - 82, 126, 164, 11, '#566070') + rect(cx - 12, 137, 24, 9, '#566070');
  for (const x of [cx - 34, cx, cx + 34]) {
    out += line([[x, 104], [x + 6, 109], [x - 6, 115], [x, 121]], LINE, 2.4);
  }
  return out + text(246, 136, 'Lid on: 25 min', 15, { bold: true }) + text(246, 116, 'the loaf steams itself', 12, { color: MUTED }) +
    text(246, 86, 'Lid off: 20 min', 15, { bold: true, color: accent }) + text(246, 66, 'the crust dries and browns', 12, { color: MUTED });
}

/** Three slices with their holes: tight, open, uneven. */
export function crumb() {
  const kinds = [['Tight', 2.4, 26], ['Open', 6, 12], ['Uneven', 0, 9]];
  let out = '';
  kinds.forEach(([name, size, count], i) => {
    const cx = 92 + i * 135;
    out += ellipse(cx, 112, 54, 46, CRUST) + rect(cx - 54, 52, 108, 62, CRUST) +
      ellipse(cx, 112, 47, 39, CRUMB) + rect(cx - 47, 59, 94, 55, CRUMB) + text(cx, 30, name, 13, { bold: true, align: 'center' });
    for (let hole = 0; hole < count; hole++) {
      const r = size || 2 + (hole * 7) % 11;
      out += ellipse(cx - 36 + (hole * 29) % 72, 68 + (hole * 17) % 66, r, r * 0.8, WHITE);
    }
  });
  return out;
}

/** A glass of water with a spoonful of starter that floats. */
export function floatTest(accent) {
  const cx = 118;
  return rect(cx - 46, 36, 92, 100, '#d6ebf7') + line([[cx - 48, 150], [cx - 48, 34], [cx + 48, 34], [cx + 48, 150]], MUTED, 2.4) +
    ellipse(cx + 6, 134, 20, 11, CRUMB) +
    text(232, 132, 'A spoonful in water', 14, { bold: true }) + text(232, 106, 'It floats: full of gas,', 13) +
    text(232, 89, 'ready to bake with.', 13) + text(232, 60, 'It sinks: feed again.', 13, { color: accent, bold: true });
}

/** The first page of the deck. */
export function titlePage(title, subtitle, accent) {
  return rect(0, 0, W, 16, accent) + text(LEFT, H - 92, title, 38, { bold: true }) +
    text(LEFT, H - 120, subtitle, 15, { color: MUTED }) + rect(LEFT, H - 138, 46, 4, accent) +
    text(LEFT, 44, 'An evening course in four parts', 11, { color: MUTED }) + loaf(338, 92, 1.08);
}

/** The page that opens a chapter: its number, its name, what it holds. */
export function divider(number, title, sections, accent) {
  let out = rect(0, 0, 150, H, accent) + text(75, 92, number, 96, { bold: true, color: WHITE, align: 'center' }) +
    text(178, 158, title, 30, { bold: true });
  sections.forEach((name, i) => {
    out += text(178, 122 - i * 21, `${number}.${i + 1}`, 13, { bold: true, color: accent }) + text(210, 122 - i * 21, name, 13, { color: MUTED });
  });
  return out;
}

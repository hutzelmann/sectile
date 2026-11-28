/**
 * The outline of a group's tray: one line around all its parts, however many rows it takes.
 * Pure geometry, no DOM.
 */

/** The part of a tray in one row, in the coordinates the outline is drawn in. */
export interface TrayRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** The group began in an earlier row: the left end is cut, its corners are square. */
  openLeft: boolean;
  /** The group goes on in a later row: the right end is cut, its corners are square. */
  openRight: boolean;
  /** The part is joined to the one above, across the space between the rows. */
  joined: boolean;
}

interface Corner {
  x: number;
  y: number;
  round: boolean;
}

/**
 * The outline of a tray as the path data of an SVG: a closed line around each shape its
 * parts make, clockwise. Parts that are joined make one shape with steps where one row is
 * shorter than the next. Corners are rounded where the group begins and ends, square where
 * it is cut at a line break. `parts` are the rows of one group from top to bottom.
 */
export function trayOutline(parts: readonly TrayRect[], radius: number): string {
  const out: string[] = [];
  for (let start = 0; start < parts.length;) {
    // A run of parts that are joined: one shape.
    let end = start;
    while (end + 1 < parts.length && parts[end + 1].joined) end++;
    const first = parts[start];
    const last = parts[end];
    const single = start === end;
    const corners: Corner[] = [
      { x: first.left, y: first.top, round: !first.openLeft },
      { x: first.right, y: first.top, round: single && !first.openRight },
    ];
    // Down the right side: a step where the next row ends elsewhere.
    for (let i = start; i < end; i++) {
      const upper = parts[i];
      const lower = parts[i + 1];
      if (lower.right === upper.right) continue;
      const y = lower.right < upper.right ? upper.bottom : lower.top;
      corners.push({ x: upper.right, y, round: false }, { x: lower.right, y, round: false });
    }
    corners.push(
      { x: last.right, y: last.bottom, round: !last.openRight },
      { x: last.left, y: last.bottom, round: single && !last.openLeft },
    );
    // Up the left side: a step where the row above begins elsewhere.
    for (let i = end; i > start; i--) {
      const lower = parts[i];
      const upper = parts[i - 1];
      if (upper.left === lower.left) continue;
      const y = upper.left > lower.left ? lower.top : upper.bottom;
      corners.push({ x: lower.left, y, round: false }, { x: upper.left, y, round: false });
    }
    const room = Math.min(first.bottom - first.top, first.right - first.left, last.bottom - last.top, last.right - last.left) / 2;
    out.push(closedPath(corners, Math.max(0, Math.min(radius, room))));
    start = end + 1;
  }
  return out.join('');
}

/** A closed path through corners joined by level and upright lines, some of them rounded. */
function closedPath(corners: readonly Corner[], radius: number): string {
  const n = (value: number) => String(Math.round(value * 100) / 100);
  const count = corners.length;
  let path = '';
  for (let i = 0; i < count; i++) {
    const at = corners[i];
    const command = i === 0 ? 'M' : 'L';
    if (!at.round || radius <= 0) {
      path += `${command}${n(at.x)} ${n(at.y)}`;
      continue;
    }
    const before = corners[(i + count - 1) % count];
    const after = corners[(i + 1) % count];
    // Leave the line into the corner a radius early, arrive on the line out of it a radius on.
    const from = { x: at.x - Math.sign(at.x - before.x) * radius, y: at.y - Math.sign(at.y - before.y) * radius };
    const to = { x: at.x + Math.sign(after.x - at.x) * radius, y: at.y + Math.sign(after.y - at.y) * radius };
    path += `${command}${n(from.x)} ${n(from.y)}A${n(radius)} ${n(radius)} 0 0 1 ${n(to.x)} ${n(to.y)}`;
  }
  return `${path}Z`;
}

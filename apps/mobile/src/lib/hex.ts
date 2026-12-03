// Hexagon maths for the hive cells (HexCell).

/** A pointy-top hexagon is about 15% taller than it is wide. */
export function hexHeight(width: number): number {
  return (width * 2) / Math.sqrt(3);
}

/**
 * The six corners of a pointy-top hexagon in a `w` × `h` box, as an SVG "points" string.
 * `inset` pulls the corners in a little so the outline isn't cut off at the edges.
 */
export function hexPoints(w: number, h: number, inset: number): string {
  const i = inset;
  return [
    [w / 2, i], // top
    [w - i, h / 4], // upper right
    [w - i, (3 * h) / 4], // lower right
    [w / 2, h - i], // bottom
    [i, (3 * h) / 4], // lower left
    [i, h / 4], // upper left
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');
}

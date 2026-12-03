/**
 * Curved lanes between map nodes (star map, sector map): a quadratic curve that bows sideways
 * by `bow` × its length, to the side `side` (+1 or −1), so neighbouring lanes do not overlap.
 */

export interface LaneStroke {
  readonly color: string;
  readonly width: number;
  readonly dash?: readonly number[];
}

export interface LaneEnds {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
}

/** Strokes one lane once per stroke (e.g. a wide glow under a thin core). */
export function strokeLane(
  ctx: CanvasRenderingContext2D, ends: LaneEnds, bow: number, side: 1 | -1, strokes: readonly LaneStroke[],
): void {
  const { ax, ay, bx, by } = ends;
  const cx = (ax + bx) / 2 - (by - ay) * bow * side;
  const cy = (ay + by) / 2 + (bx - ax) * bow * side;
  ctx.save();
  ctx.lineCap = 'round';
  for (const s of strokes) {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.setLineDash(s.dash ?? []);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(cx, cy, bx, by);
    ctx.stroke();
  }
  ctx.restore();
}

/** Bow side of the lane between nodes a and b, fixed by their ids. */
export function laneSide(a: number, b: number): 1 | -1 {
  return (a + b) % 2 === 0 ? 1 : -1;
}

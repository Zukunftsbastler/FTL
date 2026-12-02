/** Pixel gap between consecutive shots of one volley (at 600 px/s ≈ 0.07 s apart). */
export const VOLLEY_SHOT_SPACING = 40;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * Start points for the shots of one volley. Shot 0 starts at `origin`; each further shot starts
 * `spacing` pixels further back on the line target → origin, so the shots fly in a row and
 * reach the target (and its shields) one after another.
 *
 * Returns at least one point (count < 1 is treated as 1).
 */
export function volleyStartPoints(origin: Point, target: Point, count: number, spacing = VOLLEY_SHOT_SPACING): Point[] {
  const dx  = target.x - origin.x;
  const dy  = target.y - origin.y;
  const len = Math.hypot(dx, dy);
  const ux  = len > 0 ? dx / len : 1;
  const uy  = len > 0 ? dy / len : 0;

  const shots = Math.max(1, Math.floor(count));
  const points: Point[] = [];
  for (let i = 0; i < shots; i++) {
    points.push({ x: origin.x - ux * spacing * i, y: origin.y - uy * spacing * i });
  }
  return points;
}

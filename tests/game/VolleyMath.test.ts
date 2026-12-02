import { describe, expect, it } from 'vitest';
import { volleyStartPoints } from '../../src/game/logic/VolleyMath.ts';

describe('volleyStartPoints', () => {
  it('returns one point per shot, lined up behind the origin', () => {
    const pts = volleyStartPoints({ x: 100, y: 50 }, { x: 500, y: 50 }, 3, 40);
    expect(pts).toEqual([{ x: 100, y: 50 }, { x: 60, y: 50 }, { x: 20, y: 50 }]);
  });

  it('keeps every point on the origin→target line', () => {
    const pts = volleyStartPoints({ x: 0, y: 0 }, { x: 30, y: 40 }, 2, 10);
    expect(pts[1].x).toBeCloseTo(-6);
    expect(pts[1].y).toBeCloseTo(-8);
  });

  it('fires at least one shot', () => {
    expect(volleyStartPoints({ x: 1, y: 2 }, { x: 1, y: 2 }, 0)).toEqual([{ x: 1, y: 2 }]);
  });
});

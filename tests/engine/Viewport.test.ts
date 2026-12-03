import { describe, expect, it } from 'vitest';
import { MIN_VIEW_H, MIN_VIEW_W, fitViewport } from '../../src/engine/Viewport.ts';

describe('fitViewport', () => {
  it('large windows keep their size at scale 1', () => {
    expect(fitViewport(1920, 1080)).toEqual({ width: 1920, height: 1080, scale: 1 });
    expect(fitViewport(MIN_VIEW_W, MIN_VIEW_H)).toEqual({ width: MIN_VIEW_W, height: MIN_VIEW_H, scale: 1 });
  });

  it('narrow windows get the minimum logical width, scaled down uniformly', () => {
    const v = fitViewport(1100, 800);
    expect(v.width).toBe(MIN_VIEW_W);
    expect(v.height).toBeGreaterThanOrEqual(MIN_VIEW_H);
    expect(v.scale).toBeCloseTo(1100 / MIN_VIEW_W);
    expect(v.height * v.scale).toBeCloseTo(800, 0);
  });

  it('low windows get the minimum logical height', () => {
    const v = fitViewport(1800, 600);
    expect(v.height).toBe(MIN_VIEW_H);
    expect(v.width).toBeGreaterThanOrEqual(MIN_VIEW_W);
  });

  it('a zero-sized window does not divide by zero', () => {
    expect(fitViewport(0, 0)).toEqual({ width: MIN_VIEW_W, height: MIN_VIEW_H, scale: 1 });
  });
});

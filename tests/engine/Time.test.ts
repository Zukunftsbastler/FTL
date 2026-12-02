import { describe, it, expect } from 'vitest';
import { Time, MAX_DELTA_TIME } from '../../src/engine/Time.ts';

describe('Time.tick', () => {
  it('reports the real frame time for normal frames', () => {
    Time.tick(1016, 1000);
    expect(Time.deltaTime).toBeCloseTo(0.016, 6);
  });

  it('clamps a huge gap (e.g. tab was in the background) to MAX_DELTA_TIME', () => {
    Time.tick(61000, 1000);
    expect(Time.deltaTime).toBe(MAX_DELTA_TIME);
  });

  it('never reports a negative delta', () => {
    Time.tick(1000, 2000);
    expect(Time.deltaTime).toBe(0);
  });

  it('reports zero when paused (now === last)', () => {
    Time.tick(5000, 5000);
    expect(Time.deltaTime).toBe(0);
  });
});

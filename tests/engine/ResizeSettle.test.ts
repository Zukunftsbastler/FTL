import { describe, expect, it } from 'vitest';
import { ResizeSettle } from '../../src/engine/ui/ResizeSettle.ts';

/** P1-25: a size-dependent image is rebuilt once the window stops changing, not every frame. */
describe('ResizeSettle', () => {
  it('asks for the first build at once', () => {
    expect(new ResizeSettle(3).shouldRebuild(800, 600)).toBe(true);
  });

  it('waits until the size has been stable for the given number of frames', () => {
    const settle = new ResizeSettle(3);
    settle.shouldRebuild(800, 600);
    const answers = [801, 802, 803, 803, 803, 803, 803].map((w) => settle.shouldRebuild(w, 600));
    // Changing every frame: no rebuild; then 3 stable frames after the last change → one rebuild.
    expect(answers).toEqual([false, false, false, false, false, true, false]);
  });

  it('does nothing while the size does not change', () => {
    const settle = new ResizeSettle(2);
    settle.shouldRebuild(800, 600);
    expect([1, 2, 3, 4].map(() => settle.shouldRebuild(800, 600))).toEqual([false, false, false, false]);
  });
});

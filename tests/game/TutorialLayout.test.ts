import { describe, expect, it } from 'vitest';
import { computeTutorialLayout } from '../../src/game/systems/TutorialLayout.ts';
import type { UiRect } from '../../src/game/resources/UiAnchors.ts';

const W = 1460, H = 913;
const overlaps = (a: UiRect, b: UiRect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const onScreen = (r: UiRect): boolean => r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H;

/** P3-4: the tutorial modal is as tall as its text and never covers what it explains. */
describe('tutorial layout (P3-4)', () => {
  it('grows with the text; the button sits inside at the bottom', () => {
    const short = computeTutorialLayout(W, H, 2 * 25, null);
    const long  = computeTutorialLayout(W, H, 6 * 25, null);
    expect(long.panel.h - short.panel.h).toBe(4 * 25);
    expect(short.panel.h).toBeLessThan(200);
    for (const { panel, button } of [short, long]) {
      expect(button.y + button.h).toBeLessThanOrEqual(panel.y + panel.h);
      expect(button.y).toBeGreaterThan(panel.y);
    }
  });

  it('without an anchor it is centred', () => {
    const { panel } = computeTutorialLayout(W, H, 50, null);
    expect(Math.abs(panel.x + panel.w / 2 - W / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(panel.y + panel.h / 2 - H / 2)).toBeLessThanOrEqual(1);
  });

  const anchors: Record<string, UiRect> = {
    'centre (FTL map beacon)': { x: 700, y: 430, w: 40, h: 40 },
    'top-left (resources)':    { x: 0, y: 0, w: 520, h: 50 },
    'bottom bar (weapons)':    { x: 560, y: 820, w: 340, h: 80 },
    'left edge (fleet)':       { x: 0, y: 400, w: 90, h: 30 },
    'top bar (FTL button)':    { x: 992, y: 5, w: 160, h: 40 },
  };
  it.each(Object.entries(anchors))('never covers an anchor at the %s', (_name, anchor) => {
    const { panel } = computeTutorialLayout(W, H, 3 * 25, anchor);
    expect(overlaps(panel, anchor)).toBe(false);
    expect(onScreen(panel)).toBe(true);
  });
});

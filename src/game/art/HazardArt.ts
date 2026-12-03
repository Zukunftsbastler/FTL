import { el, g, svgDoc } from '../../engine/svg/Svg';
import { HAZARD_ART } from './ArtPalette';

/** Size of a flame picture; it stands on its bottom edge. */
export const FLAME_W = 22;
export const FLAME_H = 26;
/** Size of a breach picture (centred on a tile). */
export const BREACH_SIZE = 30;

/** Flicker frames of a flame. */
export type FlameFrame = 0 | 1 | 2;

const FLAMES: Record<FlameFrame, { lean: number; height: number }> = {
  0: { lean: 0, height: 1 },
  1: { lean: -2.5, height: 0.9 },
  2: { lean: 2.5, height: 0.95 },
};

/** A tongue of fire: three nested teardrops that lean a little with each frame. */
export function buildFlameArt(frame: FlameFrame): string {
  const { lean, height } = FLAMES[frame];
  const tongue = (w: number, h: number, colour: string): string => {
    const base = FLAME_H - 2;
    const top  = base - h * height;
    const cx   = FLAME_W / 2;
    return el('path', {
      d: `M${cx - w / 2} ${base} Q${cx - w / 2} ${base - h * 0.45} ${cx + lean} ${top} Q${cx + w / 2} ${base - h * 0.45} ${cx + w / 2} ${base} Z`,
      fill: colour,
    });
  };
  return svgDoc(FLAME_W, FLAME_H,
    tongue(18, 23, HAZARD_ART.flameOuter),
    tongue(12, 16, HAZARD_ART.flameMid),
    tongue(6, 9, HAZARD_ART.flameCore),
  );
}

/** A hull breach: a torn hole with bent plating and a glimpse of stars. */
export function buildBreachArt(): string {
  const c = BREACH_SIZE / 2;
  const jag = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    const r = i % 2 === 0 ? 11 : 7.5;
    return `${i === 0 ? 'M' : 'L'}${c + Math.cos(a) * r} ${c + Math.sin(a) * r}`;
  }).join('') + 'Z';
  return svgDoc(BREACH_SIZE, BREACH_SIZE,
    g({ transform: `rotate(12 ${c} ${c})` },
      el('path', { d: jag, fill: HAZARD_ART.breachHole, stroke: HAZARD_ART.breachRim, 'stroke-width': 3, 'stroke-linejoin': 'round' })),
    el('circle', { cx: c - 3, cy: c + 1, r: 0.9, fill: HAZARD_ART.star }),
    el('circle', { cx: c + 3, cy: c - 3, r: 0.7, fill: HAZARD_ART.star }),
  );
}

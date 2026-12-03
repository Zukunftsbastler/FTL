import { el, g, polyD, svgDoc } from '../../engine/svg/Svg';
import type { CrewRace } from '../data/CrewRace';
import type { FactionComponent } from '../components/FactionComponent';

/** Size of a crew picture in user units; the figure's feet touch the bottom edge. */
export const CREW_ART_W = 32;
export const CREW_ART_H = 40;

/** Walk cycle: 0 = standing, 1 and 2 = stepping with the left / right leg forward. */
export type CrewFrame = 0 | 1 | 2;

/** Faction colour of uniforms and armbands. */
const UNIFORM: Record<FactionComponent['id'], { cloth: string; trim: string }> = {
  PLAYER: { cloth: '#3e7fa8', trim: '#9fe3f0' },
  ENEMY:  { cloth: '#8c3a31', trim: '#f0b29a' },
};
const OUTLINE = '#141a20';
const SW = 1.4; // outline width

/** Leg and arm swing (degrees) of a frame. */
function swing(frame: CrewFrame): number {
  return frame === 0 ? 0 : frame === 1 ? 16 : -16;
}

/** A limb as a rounded line rotated about its joint. */
function limb(x: number, y: number, len: number, angle: number, width: number, color: string): string {
  return g({ transform: `rotate(${angle} ${x} ${y})` },
    el('line', { x1: x, y1: y, x2: x, y2: y + len, stroke: OUTLINE, 'stroke-width': width + SW * 2, 'stroke-linecap': 'round' }),
    el('line', { x1: x, y1: y, x2: x, y2: y + len, stroke: color, 'stroke-width': width, 'stroke-linecap': 'round' }),
  );
}

function human(f: FactionComponent['id'], s: number): string {
  const u = UNIFORM[f];
  return g({},
    limb(13, 26, 11, s, 4.5, '#2b3138'), limb(19, 26, 11, -s, 4.5, '#2b3138'),
    limb(9, 15, 10, -s * 0.8 + 8, 3.6, u.cloth), limb(23, 15, 10, s * 0.8 - 8, 3.6, u.cloth),
    el('rect', { x: 9, y: 13, width: 14, height: 15, rx: 4, fill: u.cloth, stroke: OUTLINE, 'stroke-width': SW }),
    el('rect', { x: 9.7, y: 24, width: 12.6, height: 2.2, fill: '#20262c' }),
    el('path', { d: 'M13 13 L16 18 L19 13', fill: 'none', stroke: u.trim, 'stroke-width': 1.3 }),
    el('circle', { cx: 16, cy: 8, r: 5.6, fill: '#e2b48f', stroke: OUTLINE, 'stroke-width': SW }),
    el('path', { d: 'M10.6 7.4 Q11 2 16 2.2 Q21 2 21.4 7.4 Q19 5 16 5.2 Q13 5 10.6 7.4Z', fill: '#4a3424' }),
    el('circle', { cx: 14, cy: 8.6, r: 0.8, fill: OUTLINE }), el('circle', { cx: 18, cy: 8.6, r: 0.8, fill: OUTLINE }),
  );
}

function engi(f: FactionComponent['id'], s: number): string {
  const u = UNIFORM[f];
  return g({},
    limb(12.5, 27, 9, s, 4, '#6d7782'), limb(19.5, 27, 9, -s, 4, '#6d7782'),
    limb(8, 17, 8, -s * 0.6 + 14, 3.2, '#8a96a2'), limb(24, 17, 8, s * 0.6 - 14, 3.2, '#8a96a2'),
    el('rect', { x: 8, y: 12, width: 16, height: 17, rx: 5, fill: '#a9b4be', stroke: OUTLINE, 'stroke-width': SW }),
    el('rect', { x: 10.5, y: 19, width: 11, height: 6, rx: 2, fill: '#7d8893' }),
    el('rect', { x: 8, y: 16, width: 3, height: 5, fill: u.cloth }),
    el('line', { x1: 16, y1: 6, x2: 18.5, y2: 1.5, stroke: OUTLINE, 'stroke-width': 1.3 }),
    el('circle', { cx: 18.7, cy: 1.6, r: 1.3, fill: u.trim }),
    el('rect', { x: 9.5, y: 4.5, width: 13, height: 9, rx: 4.5, fill: '#c3ccd4', stroke: OUTLINE, 'stroke-width': SW }),
    el('circle', { cx: 16, cy: 9, r: 2.6, fill: '#ff9a3c', stroke: OUTLINE, 'stroke-width': 1 }),
    el('circle', { cx: 15.3, cy: 8.3, r: 0.8, fill: '#fff4e0' }),
  );
}

function mantis(f: FactionComponent['id'], s: number): string {
  const u = UNIFORM[f];
  const skin = '#7f9c3c';
  return g({},
    limb(13.5, 25, 13, s, 3, '#5f7a2b'), limb(18.5, 25, 13, -s, 3, '#5f7a2b'),
    // Folded blade forelimbs.
    el('path', { d: 'M11 15 L5 20 L9 12', fill: 'none', stroke: OUTLINE, 'stroke-width': 4.6, 'stroke-linejoin': 'round' }),
    el('path', { d: 'M11 15 L5 20 L9 12', fill: 'none', stroke: skin, 'stroke-width': 2.6, 'stroke-linejoin': 'round' }),
    el('path', { d: 'M21 15 L27 20 L23 12', fill: 'none', stroke: OUTLINE, 'stroke-width': 4.6, 'stroke-linejoin': 'round' }),
    el('path', { d: 'M21 15 L27 20 L23 12', fill: 'none', stroke: skin, 'stroke-width': 2.6, 'stroke-linejoin': 'round' }),
    el('ellipse', { cx: 16, cy: 19.5, rx: 5, ry: 8, fill: skin, stroke: OUTLINE, 'stroke-width': SW }),
    el('rect', { x: 11.4, y: 17, width: 9.2, height: 2.4, fill: u.cloth }),
    el('path', { d: 'M13 4 L10 0.5 M19 4 L22 0.5', stroke: OUTLINE, 'stroke-width': 1.1 }),
    el('path', { d: polyD([{ x: 9.5, y: 4 }, { x: 22.5, y: 4 }, { x: 16, y: 13 }]), fill: skin, stroke: OUTLINE, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
    el('ellipse', { cx: 12.6, cy: 6, rx: 2.4, ry: 1.8, fill: '#f2c14a', stroke: OUTLINE, 'stroke-width': 0.9 }),
    el('ellipse', { cx: 19.4, cy: 6, rx: 2.4, ry: 1.8, fill: '#f2c14a', stroke: OUTLINE, 'stroke-width': 0.9 }),
  );
}

function rockman(f: FactionComponent['id'], s: number): string {
  const u = UNIFORM[f];
  const stone = '#a5683b';
  return g({},
    limb(12, 28, 8, s * 0.6, 6, '#7d4c2a'), limb(20, 28, 8, -s * 0.6, 6, '#7d4c2a'),
    limb(6.5, 15, 10, -s * 0.5 + 6, 5.5, stone), limb(25.5, 15, 10, s * 0.5 - 6, 5.5, stone),
    el('path', { d: 'M6 14 Q16 9 26 14 L24 30 Q16 33 8 30 Z', fill: stone, stroke: OUTLINE, 'stroke-width': SW }),
    el('path', { d: 'M11 17 L14 21 L12 25 M20 16 L18 20 L21 24', fill: 'none', stroke: '#6e4021', 'stroke-width': 1.2 }),
    el('rect', { x: 6.6, y: 21, width: 3.4, height: 4, fill: u.cloth }),
    el('path', { d: 'M11 12 Q11 4 16 4 Q21 4 21 12 Z', fill: '#b77a49', stroke: OUTLINE, 'stroke-width': SW }),
    el('rect', { x: 12.5, y: 8, width: 7, height: 1.8, rx: 0.9, fill: '#ffcf6a' }),
  );
}

function zoltan(f: FactionComponent['id'], s: number): string {
  const u = UNIFORM[f];
  const body = '#b7a3ff';
  return g({},
    el('ellipse', { cx: 16, cy: 18, rx: 13, ry: 17, fill: body, opacity: 0.18 }),
    limb(13, 26, 11, s, 3.6, body), limb(19, 26, 11, -s, 3.6, body),
    limb(9.5, 15, 10, -s * 0.8 + 8, 3, body), limb(22.5, 15, 10, s * 0.8 - 8, 3, body),
    el('path', { d: 'M10 13 Q16 11 22 13 L20.5 28 L11.5 28 Z', fill: body, stroke: OUTLINE, 'stroke-width': SW }),
    el('path', { d: 'M16 14 L16 26 M12.5 18 L19.5 18', stroke: '#f4f0ff', 'stroke-width': 1.2 }),
    el('rect', { x: 10.5, y: 15, width: 2.6, height: 4, fill: u.cloth }),
    el('circle', { cx: 16, cy: 7.5, r: 5.4, fill: body, stroke: OUTLINE, 'stroke-width': SW }),
    el('ellipse', { cx: 16, cy: 7.5, rx: 8.5, ry: 2.4, fill: 'none', stroke: '#f4f0ff', 'stroke-width': 0.9, opacity: 0.8 }),
  );
}

function slug(f: FactionComponent['id'], s: number): string {
  const u = UNIFORM[f];
  const skin = '#c99d8c';
  const sway = s * 0.12;
  return g({},
    el('path', { d: `M7 39 Q5 24 11 14 Q16 9 21 14 Q27 24 25 39 Z`, fill: skin, stroke: OUTLINE, 'stroke-width': SW }),
    el('path', { d: 'M9 31 Q16 34 23 31', fill: 'none', stroke: '#a77a6a', 'stroke-width': 1.2 }),
    limb(9.5, 21, 7, 30 - s * 0.5, 2.6, skin), limb(22.5, 21, 7, -30 + s * 0.5, 2.6, skin),
    el('rect', { x: 10, y: 24, width: 12, height: 2.4, fill: u.cloth }),
    el('path', { d: `M13 13 Q${11 + sway} 7 ${10 + sway} 3 M19 13 Q${21 + sway} 7 ${22 + sway} 3`, fill: 'none', stroke: OUTLINE, 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    el('path', { d: `M13 13 Q${11 + sway} 7 ${10 + sway} 3 M19 13 Q${21 + sway} 7 ${22 + sway} 3`, fill: 'none', stroke: skin, 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
    el('circle', { cx: 10 + sway, cy: 3, r: 2.2, fill: '#f6f1e6', stroke: OUTLINE, 'stroke-width': 1 }),
    el('circle', { cx: 22 + sway, cy: 3, r: 2.2, fill: '#f6f1e6', stroke: OUTLINE, 'stroke-width': 1 }),
    el('circle', { cx: 10.4 + sway, cy: 3.2, r: 0.9, fill: OUTLINE }), el('circle', { cx: 22.4 + sway, cy: 3.2, r: 0.9, fill: OUTLINE }),
  );
}

function lanius(f: FactionComponent['id'], s: number): string {
  const u = UNIFORM[f];
  const metal = '#626a76';
  return g({},
    limb(13.5, 25, 13, s, 3, '#4a515b'), limb(18.5, 25, 13, -s, 3, '#4a515b'),
    limb(10, 14, 12, -s * 0.8 + 6, 2.6, metal), limb(22, 14, 12, s * 0.8 - 6, 2.6, metal),
    el('path', { d: 'M10.5 13 L21.5 13 L19.5 27 L12.5 27 Z', fill: metal, stroke: OUTLINE, 'stroke-width': SW }),
    el('path', { d: 'M13 16 L19 16 M13.5 20 L18.5 20', stroke: '#8a929d', 'stroke-width': 1 }),
    el('rect', { x: 11, y: 14.5, width: 2.6, height: 4.5, fill: u.cloth }),
    el('ellipse', { cx: 16, cy: 6.5, rx: 4.6, ry: 6.3, fill: '#6f7884', stroke: OUTLINE, 'stroke-width': SW }),
    el('circle', { cx: 14.2, cy: 6.8, r: 1, fill: '#ff5a4a' }), el('circle', { cx: 17.8, cy: 6.8, r: 1, fill: '#ff5a4a' }),
  );
}

function crystal(f: FactionComponent['id'], s: number): string {
  const u = UNIFORM[f];
  const c1 = '#9fdcef';
  const c2 = '#5fb3d1';
  return g({},
    limb(13, 26, 11, s, 4.4, c2), limb(19, 26, 11, -s, 4.4, c2),
    limb(8.5, 15, 10, -s * 0.8 + 8, 4, c2), limb(23.5, 15, 10, s * 0.8 - 8, 4, c2),
    el('path', { d: polyD([{ x: 9, y: 14 }, { x: 16, y: 11 }, { x: 23, y: 14 }, { x: 21, y: 28 }, { x: 11, y: 28 }]), fill: c1, stroke: OUTLINE, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
    el('path', { d: 'M16 11 L14 20 L16 28 M14 20 L23 14', fill: 'none', stroke: '#e8fbff', 'stroke-width': 1 }),
    el('rect', { x: 9.5, y: 17, width: 2.8, height: 4, fill: u.cloth }),
    el('path', { d: polyD([{ x: 16, y: 1 }, { x: 21, y: 6 }, { x: 19, y: 11.5 }, { x: 13, y: 11.5 }, { x: 11, y: 6 }]), fill: c1, stroke: OUTLINE, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
    el('path', { d: 'M13.5 7 L18.5 7', stroke: '#1f5d73', 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
  );
}

const BUILDERS: Record<CrewRace, (f: FactionComponent['id'], s: number) => string> = {
  HUMAN: human, ENGI: engi, MANTIS: mantis, ROCKMAN: rockman,
  ZOLTAN: zoltan, SLUG: slug, LANIUS: lanius, CRYSTAL: crystal,
};

/**
 * A crew member as a small standing figure (feet at the bottom edge), in the colours of its
 * side: uniforms for humans, an armband for everyone else. `frame` animates walking.
 */
export function buildCrewArt(race: CrewRace, faction: FactionComponent['id'], frame: CrewFrame = 0): string {
  // A soft shadow under the feet grounds the figure on the floor.
  const shadow = el('ellipse', { cx: 16, cy: 38.5, rx: 8, ry: 1.6, fill: OUTLINE, opacity: 0.35 });
  return svgDoc(CREW_ART_W, CREW_ART_H, shadow, BUILDERS[race](faction, swing(frame)));
}

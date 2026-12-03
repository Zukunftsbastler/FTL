import { el, g, svgDoc } from '../../engine/svg/Svg';
import type { SystemType } from '../data/SystemType';

/** Icons are drawn on a 24 × 24 grid. */
export const ICON_SIZE = 24;

type IconBody = (c: string) => string;

const line = (d: string, c: string, w = 2): string =>
  el('path', { d, fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

const ICONS: Record<SystemType, IconBody> = {
  SHIELDS:  (c) => line('M12 2.5 L20 5.5 V11.5 Q20 18 12 21.5 Q4 18 4 11.5 V5.5 Z', c) + line('M12 6.5 V17.5', c, 1.4),
  ENGINES:  (c) => line('M4 8 H13 L18 5 V19 L13 16 H4 Z', c) + line('M20 9.5 L22.5 8.5 M20 12 H23 M20 14.5 L22.5 15.5', c, 1.4),
  WEAPONS:  (c) => el('circle', { cx: 12, cy: 12, r: 7, fill: 'none', stroke: c, 'stroke-width': 2 })
                + line('M12 2 V7 M12 17 V22 M2 12 H7 M17 12 H22', c) + el('circle', { cx: 12, cy: 12, r: 1.6, fill: c }),
  OXYGEN:   (c) => el('circle', { cx: 9, cy: 14, r: 5.2, fill: 'none', stroke: c, 'stroke-width': 2 })
                + el('circle', { cx: 17, cy: 8, r: 3.4, fill: 'none', stroke: c, 'stroke-width': 1.8 })
                + el('circle', { cx: 18, cy: 17, r: 2, fill: 'none', stroke: c, 'stroke-width': 1.6 }),
  MEDBAY:   (c) => el('path', { d: 'M9.5 3.5 H14.5 V9.5 H20.5 V14.5 H14.5 V20.5 H9.5 V14.5 H3.5 V9.5 H9.5 Z', fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'round' }),
  PILOTING: (c) => el('circle', { cx: 12, cy: 12, r: 8.5, fill: 'none', stroke: c, 'stroke-width': 2 })
                + line('M3.8 12 H9 M15 12 H20.2 M12 14.5 V20.4', c) + el('circle', { cx: 12, cy: 12, r: 2.6, fill: 'none', stroke: c, 'stroke-width': 2 }),
  SENSORS:  (c) => line('M2.5 12 Q12 3 21.5 12 Q12 21 2.5 12 Z', c) + el('circle', { cx: 12, cy: 12, r: 3.2, fill: c }),
  DOORS:    (c) => el('rect', { x: 5, y: 3, width: 14, height: 18, rx: 1.5, fill: 'none', stroke: c, 'stroke-width': 2 })
                + line('M12 3 V21', c, 1.6) + line('M9.5 12 H10.5 M13.5 12 H14.5', c, 2),
  CLOAKING: (c) => line('M2.5 12 Q12 3 21.5 12 Q12 21 2.5 12 Z', c) + el('circle', { cx: 12, cy: 12, r: 3, fill: 'none', stroke: c, 'stroke-width': 1.8 })
                + line('M4 20 L20 4', c),
  TELEPORTER: (c) => el('ellipse', { cx: 12, cy: 18.5, rx: 8, ry: 2.6, fill: 'none', stroke: c, 'stroke-width': 2 })
                + line('M7 16 V7 M12 16 V3 M17 16 V7', c, 1.6),
  DRONE_CONTROL: (c) => el('rect', { x: 9, y: 9, width: 6, height: 6, rx: 1.5, fill: 'none', stroke: c, 'stroke-width': 2 })
                + line('M9 9 L5.5 5.5 M15 9 L18.5 5.5 M9 15 L5.5 18.5 M15 15 L18.5 18.5', c, 1.6)
                + [[5, 5], [19, 5], [5, 19], [19, 19]].map(([x, y]) => el('circle', { cx: x, cy: y, r: 2.2, fill: 'none', stroke: c, 'stroke-width': 1.5 })).join(''),
  HACKING:  (c) => el('rect', { x: 3, y: 4, width: 18, height: 13, rx: 2, fill: 'none', stroke: c, 'stroke-width': 2 })
                + line('M7 9 L10 11 L7 13 M12 13 H16 M9 20.5 H15', c, 1.6),
};

/** Icon of a system as an SVG document in one colour (state colours come from the caller). */
export function buildSystemIcon(type: SystemType, color: string, size: number = ICON_SIZE): string {
  return svgDoc(size, size, g({ transform: `scale(${size / ICON_SIZE})` }, ICONS[type](color)));
}

/** Icon body only (for composing into a larger picture), placed at (x, y) with the given size. */
export function systemIconGroup(type: SystemType, color: string, x: number, y: number, size: number): string {
  const k = size / ICON_SIZE;
  return g({ transform: `translate(${x} ${y}) scale(${k})` }, ICONS[type](color));
}

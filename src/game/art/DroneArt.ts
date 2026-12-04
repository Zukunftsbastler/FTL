import { el, g, linearGradient, svgDoc } from '../../engine/svg/Svg';
import { HULL, ITEM_ART } from './ArtPalette';
import type { DroneComponent } from '../components/DroneComponent';
import type { FactionComponent } from '../components/FactionComponent';

/** Size of a drone picture (drawn centred on the drone). */
export const DRONE_ART_SIZE = 26;

/**
 * Drones as small machines in their faction's hull colours, one silhouette per role:
 * combat (gun pod), defence (sensor dish), repair (arm and wrench), anti-personnel
 * (spiked sphere), boarding (armoured pod with a ram). `mark: 2` adds twin barrels / gold trim.
 */
export function buildDroneArt(
  type: DroneComponent['droneType'],
  faction: FactionComponent['id'],
  mark: 1 | 2 = 1,
): string {
  const p = HULL[faction];
  const c = DRONE_ART_SIZE / 2;
  const trim = mark === 2 ? ITEM_ART.scrapGold : p.accent;
  const body = (d: string): string => el('path', { d, fill: 'url(#plate)', stroke: p.edge, 'stroke-width': 1.2, 'stroke-linejoin': 'round' });
  const eye = (x: number, y: number, r = 2): string => el('circle', { cx: x, cy: y, r, fill: mark === 2 ? ITEM_ART.scrapGold : p.glowHalo, stroke: p.edge, 'stroke-width': 0.6 });
  let shape: string;
  switch (type) {
    case 'EXTERNAL_COMBAT':
      shape = g({},
        mark === 2
          ? g({},
            el('rect', { x: c + 4, y: c - 3.6, width: 9, height: 2.4, fill: p.edge }),
            el('rect', { x: c + 4, y: c + 1.2, width: 9, height: 2.4, fill: p.edge }))
          : el('rect', { x: c + 4, y: c - 1.5, width: 9, height: 3, fill: p.edge }),
        body(`M${c - 9} ${c - 7} L${c + 5} ${c - 5} L${c + 7} ${c} L${c + 5} ${c + 5} L${c - 9} ${c + 7} L${c - 6} ${c} Z`),
        el('path', { d: `M${c - 9} ${c - 7} L${c - 12} ${c - 10} M${c - 9} ${c + 7} L${c - 12} ${c + 10}`, stroke: trim, 'stroke-width': 2, 'stroke-linecap': 'round' }),
        eye(c + 1, c));
      break;
    case 'EXTERNAL_DEFENSE':
      shape = g({},
        body(`M${c - 7} ${c - 6} H${c + 3} L${c + 6} ${c} L${c + 3} ${c + 6} H${c - 7} Z`),
        el('path', { d: `M${c + 5} ${c - 9} Q${c + 13} ${c} ${c + 5} ${c + 9}`, fill: 'none', stroke: trim, 'stroke-width': 2.2, 'stroke-linecap': 'round' }),
        mark === 2 ? el('path', { d: `M${c + 3} ${c - 6} Q${c + 9} ${c} ${c + 3} ${c + 6}`, fill: 'none', stroke: p.accent, 'stroke-width': 1.4, 'stroke-linecap': 'round' }) : '',
        eye(c - 1, c, 2.4));
      break;
    case 'INTERNAL_SUPPORT':
      shape = g({},
        body(`M${c - 7} ${c - 7} H${c + 7} V${c + 5} L${c + 4} ${c + 8} H${c - 4} L${c - 7} ${c + 5} Z`),
        el('path', { d: `M${c + 7} ${c - 2} L${c + 11} ${c - 6} M${c + 9} ${c - 8} L${c + 13} ${c - 4}`, stroke: p.accent, 'stroke-width': 2, 'stroke-linecap': 'round' }),
        el('path', { d: `M${c - 4} ${c - 3} H${c + 4} M${c} ${c - 7} V${c + 1}`, stroke: p.accent, 'stroke-width': 2 }),
        eye(c, c + 4, 1.6));
      break;
    case 'INTERNAL_COMBAT':
      shape = g({},
        el('path', {
          d: Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return `M${(c + Math.cos(a) * 6).toFixed(1)} ${(c + Math.sin(a) * 6).toFixed(1)} L${(c + Math.cos(a) * 11).toFixed(1)} ${(c + Math.sin(a) * 11).toFixed(1)}`;
          }).join(' '),
          stroke: p.edge, 'stroke-width': 1.6, 'stroke-linecap': 'round',
        }),
        el('circle', { cx: c, cy: c, r: 7, fill: 'url(#plate)', stroke: p.edge, 'stroke-width': 1.2 }),
        eye(c, c, 2.6));
      break;
    case 'BOARDING':
      shape = g({},
        body(`M${c - 10} ${c - 6} H${c + 4} L${c + 11} ${c} L${c + 4} ${c + 6} H${c - 10} Z`),
        el('path', { d: `M${c - 6} ${c - 6} V${c + 6} M${c - 1} ${c - 6} V${c + 6}`, stroke: p.seam, 'stroke-width': 1 }),
        el('path', { d: `M${c + 6} ${c - 3} L${c + 11} ${c} L${c + 6} ${c + 3}`, fill: p.accent }));
      break;
  }
  return svgDoc(DRONE_ART_SIZE, DRONE_ART_SIZE,
    el('defs', {}, linearGradient('plate', [[0, p.plateLight], [1, p.plateDark]])),
    shape,
  );
}

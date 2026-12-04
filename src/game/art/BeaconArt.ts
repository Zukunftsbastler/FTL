import { el, g, radialGradient, svgDoc } from '../../engine/svg/Svg';

/** What a beacon on the star map holds, as far as the player knows. */
export type BeaconKind = 'UNKNOWN' | 'EVENT' | 'COMBAT' | 'STORE' | 'DISTRESS' | 'QUEST' | 'EXIT' | 'VISITED';

/** Size of a beacon picture; the beacon is centred in it. */
export const BEACON_SIZE = 48;

const C = BEACON_SIZE / 2;
const DARK = '#0a0f18';

/**
 * A navigation beacon: a glowing core in a halo, an orbit ring, and a small mark for what is
 * there (a station for a store, a reticle for a hostile ship, signal arcs for a distress call,
 * a chevron for the exit). Unknown beacons are a dim core in a dashed ring; visited ones are
 * spent and grey.
 */
export function buildBeaconArt(kind: BeaconKind, color: string): string {
  const id = `beacon-${kind.toLowerCase()}`;
  const dim = kind === 'VISITED' || kind === 'UNKNOWN';
  const ring = el('ellipse', {
    cx: C, cy: C, rx: 17, ry: 6.5, fill: 'none', stroke: color, 'stroke-width': 1.4,
    'stroke-opacity': dim ? 0.5 : 0.85, 'stroke-dasharray': kind === 'UNKNOWN' ? '3 3' : undefined,
    transform: `rotate(-18 ${C} ${C})`,
  });
  const core = g({},
    el('circle', { cx: C, cy: C, r: 20, fill: `url(#${id}-halo)` }),
    el('circle', { cx: C, cy: C, r: 9, fill: `url(#${id}-core)`, stroke: DARK, 'stroke-width': 1.2 }),
    el('circle', { cx: C - 3, cy: C - 3, r: 2.6, fill: '#ffffff', opacity: dim ? 0.25 : 0.7 }),
  );
  return svgDoc(BEACON_SIZE, BEACON_SIZE,
    el('defs', {},
      radialGradient(`${id}-halo`, [[0, color, dim ? 0.18 : 0.55], [0.5, color, dim ? 0.06 : 0.18], [1, color, 0]]),
      radialGradient(`${id}-core`, [[0, '#ffffff', dim ? 0.4 : 0.95], [0.45, color, 1], [1, DARK, 1]]),
    ),
    core, ring, mark(kind, color),
  );
}

function mark(kind: BeaconKind, color: string): string {
  const s = { fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
  switch (kind) {
    case 'STORE':
      // A small station on the ring.
      return g({ transform: `translate(${C + 13} ${C - 13})` },
        el('path', { d: 'M0 -5 L4.3 -2.5 V2.5 L0 5 L-4.3 2.5 V-2.5 Z', fill: DARK, stroke: color, 'stroke-width': 1.6 }),
        el('line', { x1: -8, y1: 0, x2: 8, y2: 0, stroke: color, 'stroke-width': 1.4 }));
    case 'COMBAT':
      return g({}, el('circle', { cx: C, cy: C, r: 14, ...s, 'stroke-width': 1.6 }),
        el('path', { d: `M${C} ${C - 21} V${C - 15} M${C} ${C + 15} V${C + 21} M${C - 21} ${C} H${C - 15} M${C + 15} ${C} H${C + 21}`, ...s }));
    case 'DISTRESS':
      return g({},
        el('path', { d: `M${C + 12} ${C - 9} Q${C + 17} ${C} ${C + 12} ${C + 9}`, ...s, 'stroke-width': 1.6 }),
        el('path', { d: `M${C + 16} ${C - 13} Q${C + 23} ${C} ${C + 16} ${C + 13}`, ...s, 'stroke-width': 1.6, 'stroke-opacity': 0.6 }));
    case 'QUEST':
      return g({},
        el('path', { d: `M${C} ${C - 19} L${C + 5} ${C - 13} L${C} ${C - 7} L${C - 5} ${C - 13} Z`, fill: color, stroke: DARK, 'stroke-width': 1 }));
    case 'EXIT':
      return g({},
        el('path', { d: `M${C + 13} ${C - 7} L${C + 19} ${C} L${C + 13} ${C + 7}`, ...s }),
        el('path', { d: `M${C + 7} ${C - 7} L${C + 13} ${C} L${C + 7} ${C + 7}`, ...s, 'stroke-opacity': 0.6 }));
    default:
      return '';
  }
}

/** Width of the drawn edge of the rebel fleet's front. */
export const FLEET_FRONT_W = 90;

/**
 * The edge of the rebel fleet's advance, `height` tall: a ragged glowing front with the dark
 * red of the occupied zone behind it and a few warship silhouettes on patrol.
 */
export function buildFleetFrontArt(height: number, color: string): string {
  const w = FLEET_FRONT_W;
  const steps = Math.max(4, Math.round(height / 40));
  // The ragged front line, top to bottom, and the zone behind it.
  let edge = '';
  for (let i = 0; i <= steps; i++) {
    const y = (i / steps) * height;
    const x = w - 30 + (i % 2 === 0 ? 10 : -6) + ((i * 37) % 11) - 5;
    edge += `${i === 0 ? 'M' : ' L'}${x} ${y}`;
  }
  const d = `${edge} L0 ${height} L0 0 Z`;
  const ships = Array.from({ length: Math.max(2, Math.floor(height / 160)) }, (_, i) => {
    const y = ((i + 0.5) / Math.max(2, Math.floor(height / 160))) * height;
    const x = w - 52 + ((i * 23) % 17);
    return el('path', { d: `M${x + 12} ${y} L${x - 6} ${y - 6} L${x - 2} ${y} L${x - 6} ${y + 6} Z`, fill: color, opacity: 0.85 });
  });
  return svgDoc(w, height,
    el('defs', {},
      el('linearGradient', { id: 'fleet-fill', x1: 0, y1: 0, x2: 1, y2: 0 },
        // Starts at the opacity of the flat zone tint the caller paints left of it (0.16).
        el('stop', { offset: 0, 'stop-color': color, 'stop-opacity': 0.16 }),
        el('stop', { offset: 1, 'stop-color': color, 'stop-opacity': 0.28 })),
      el('filter', { id: 'fleet-glow', x: '-20%', y: '-5%', width: '140%', height: '110%' },
        el('feGaussianBlur', { stdDeviation: 3 })),
    ),
    el('path', { d, fill: 'url(#fleet-fill)' }),
    el('path', { d: edge, fill: 'none', stroke: color, 'stroke-width': 5, opacity: 0.5, filter: 'url(#fleet-glow)' }),
    el('path', { d: edge, fill: 'none', stroke: color, 'stroke-width': 1.8 }),
    ...ships,
  );
}

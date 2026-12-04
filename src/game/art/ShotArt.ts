import { el, g, linearGradient, radialGradient, svgDoc } from '../../engine/svg/Svg';
import { SHOT_ART } from './ArtPalette';
import type { FactionComponent } from '../components/FactionComponent';

/**
 * Weapon fire as small pictures, all pointing right (+x) so they can be rotated to their
 * flight direction: a laser bolt, an ion orb and a missile with its exhaust flame.
 */

export const BOLT_W = 34;
export const BOLT_H = 16;
export const ION_SIZE = 24;
export const MISSILE_W = 34;
export const MISSILE_H = 14;
export const FLAK_SIZE = 22;
export const ASTEROID_SIZE = 28;

/** A laser bolt: a long glowing capsule with a white-hot core, brightest at its head. */
export function buildBoltArt(faction: FactionComponent['id']): string {
  const c = SHOT_ART.laser[faction];
  const cy = BOLT_H / 2;
  return svgDoc(BOLT_W, BOLT_H,
    el('defs', {},
      linearGradient('tail', [[0, c, 0], [0.55, c, 0.75], [1, c, 1]], { x1: 0, y1: 0, x2: 1, y2: 0 }),
      linearGradient('core', [[0, SHOT_ART.boltCore, 0.2], [1, SHOT_ART.boltCore, 1]], { x1: 0, y1: 0, x2: 1, y2: 0 }),
      el('filter', { id: 'blur', x: '-20%', y: '-60%', width: '140%', height: '220%' }, el('feGaussianBlur', { stdDeviation: 2.2 }))),
    el('rect', { x: 3, y: cy - 5, width: BOLT_W - 6, height: 10, rx: 5, fill: 'url(#tail)', filter: 'url(#blur)' }),
    el('rect', { x: 6, y: cy - 2.4, width: BOLT_W - 10, height: 4.8, rx: 2.4, fill: 'url(#tail)' }),
    el('rect', { x: 10, y: cy - 1.4, width: BOLT_W - 14, height: 2.8, rx: 1.4, fill: 'url(#core)' }),
  );
}

/** An ion orb: a pale core inside two crackling rings. `frame` turns the rings. */
export function buildIonArt(frame: 0 | 1): string {
  const c = ION_SIZE / 2;
  const turn = frame === 0 ? 0 : 45;
  return svgDoc(ION_SIZE, ION_SIZE,
    el('defs', {}, radialGradient('halo', [[0, SHOT_ART.ion, 0.9], [0.5, SHOT_ART.ion, 0.35], [1, SHOT_ART.ion, 0]])),
    el('circle', { cx: c, cy: c, r: c, fill: 'url(#halo)' }),
    g({ transform: `rotate(${turn} ${c} ${c})` },
      el('ellipse', { cx: c, cy: c, rx: 8, ry: 3.5, fill: 'none', stroke: SHOT_ART.ion, 'stroke-width': 1.3 }),
      el('ellipse', { cx: c, cy: c, rx: 3.5, ry: 8, fill: 'none', stroke: SHOT_ART.ion, 'stroke-width': 1.3, 'stroke-dasharray': '4 2' })),
    el('circle', { cx: c, cy: c, r: 3.6, fill: SHOT_ART.ionCore }),
  );
}

/** A missile: pointed body with a dark band and fins, and a flame from its tail. */
export function buildMissileArt(faction: FactionComponent['id']): string {
  const cy = MISSILE_H / 2;
  const band = SHOT_ART.laser[faction];
  return svgDoc(MISSILE_W, MISSILE_H,
    el('defs', {}, linearGradient('body', [[0, SHOT_ART.missileBody], [1, SHOT_ART.missileDark]])),
    // Exhaust.
    el('path', { d: `M12 ${cy - 3} Q2 ${cy} 12 ${cy + 3} Z`, fill: SHOT_ART.exhaust, opacity: 0.85 }),
    el('path', { d: `M12 ${cy - 1.6} Q6 ${cy} 12 ${cy + 1.6} Z`, fill: SHOT_ART.exhaustCore }),
    // Fins.
    el('path', { d: `M12 ${cy - 2} L10 ${cy - 6} L16 ${cy - 2} Z M12 ${cy + 2} L10 ${cy + 6} L16 ${cy + 2} Z`, fill: SHOT_ART.missileDark }),
    // Body and nose.
    el('path', { d: `M12 ${cy - 2.6} H27 Q33 ${cy} 27 ${cy + 2.6} H12 Z`, fill: 'url(#body)' }),
    el('rect', { x: 22, y: cy - 2.6, width: 2.2, height: 5.2, fill: band }),
  );
}

/** A tumbling flak scrap cluster (two rotation variants). */
export function buildFlakArt(frame: 0 | 1 = 0): string {
  const c = FLAK_SIZE / 2;
  const turn = frame === 0 ? 0 : 90;
  return svgDoc(FLAK_SIZE, FLAK_SIZE,
    g({ transform: `rotate(${turn} ${c} ${c})` },
      el('path', { d: 'M5 6 L11 4 L12 9 L6 10 Z', fill: SHOT_ART.flak, stroke: SHOT_ART.flakDark, 'stroke-width': 1 }),
      el('path', { d: 'M12 11 L18 9 L19 15 L13 16 Z', fill: SHOT_ART.missileBody, stroke: SHOT_ART.flakDark, 'stroke-width': 1 }),
      el('path', { d: 'M4 14 L9 12 L10 18 L5 19 Z', fill: SHOT_ART.flakDark, stroke: SHOT_ART.flak, 'stroke-width': 0.8 }),
      el('circle', { cx: 15, cy: 6, r: 1.5, fill: SHOT_ART.exhaust }),
    ),
  );
}

/** A jagged cratered asteroid boulder with a hot leading rim. */
export function buildAsteroidArt(frame: 0 | 1 = 0): string {
  const c = ASTEROID_SIZE / 2;
  const turn = frame === 0 ? 0 : 60;
  return svgDoc(ASTEROID_SIZE, ASTEROID_SIZE,
    el('defs', {}, linearGradient('rock', [[0, SHOT_ART.asteroid], [1, SHOT_ART.asteroidDark]])),
    g({ transform: `rotate(${turn} ${c} ${c})` },
      el('path', {
        d: 'M7 5 L15 3 L23 7 L25 15 L20 23 L11 25 L4 19 L3 11 Z',
        fill: 'url(#rock)', stroke: SHOT_ART.asteroidDark, 'stroke-width': 1.6, 'stroke-linejoin': 'round',
      }),
      el('circle', { cx: 11, cy: 11, r: 3.2, fill: SHOT_ART.asteroidDark, opacity: 0.6 }),
      el('circle', { cx: 18, cy: 16, r: 2.3, fill: SHOT_ART.asteroidDark, opacity: 0.5 }),
      el('circle', { cx: 10, cy: 19, r: 1.6, fill: SHOT_ART.asteroidDark, opacity: 0.5 }),
      el('path', { d: 'M16 4 L23 8 L24 14', fill: 'none', stroke: SHOT_ART.exhaust, 'stroke-width': 1.5, opacity: 0.75, 'stroke-linecap': 'round' }),
    ),
  );
}

import { el, radialGradient, svgDoc } from '../../engine/svg/Svg';
import { SHIELD_ART } from './ArtPalette';
import type { FactionComponent } from '../components/FactionComponent';

/** Space around the ellipse so the rim stroke is not clipped. */
const PAD = 3;
/** Hexagon cell size of the energy lattice. */
const HEX = 14;

/**
 * One shield layer: a clear bubble that thickens towards its rim, with a faint hexagonal
 * lattice that shows only near the edge. `width × height` is the ellipse's bounding box.
 */
export function buildShieldArt(width: number, height: number, faction: FactionComponent['id']): string {
  const c   = SHIELD_ART[faction];
  const id  = `shield-${faction.toLowerCase()}`;
  const w   = width + PAD * 2;
  const h   = height + PAD * 2;
  const cx  = w / 2, cy = h / 2, rx = width / 2, ry = height / 2;
  const hx  = HEX * Math.sqrt(3);
  const hexPath =
    `M${hx / 2} 0L${hx} ${HEX / 2}L${hx} ${HEX * 1.5}L${hx / 2} ${HEX * 2}L0 ${HEX * 1.5}L0 ${HEX / 2}Z` +
    `M${hx / 2} ${HEX * 2}V${HEX * 3}`;
  return svgDoc(w, h,
    el('defs', {},
      radialGradient(`${id}-fill`, [[0, c, 0], [0.7, c, 0.04], [0.93, c, 0.22], [1, c, 0.5]]),
      radialGradient(`${id}-fade`, [[0, '#000000', 0], [0.72, '#000000', 0], [1, '#ffffff', 1]]),
      el('pattern', { id: `${id}-hex`, width: hx, height: HEX * 3, patternUnits: 'userSpaceOnUse' },
        el('path', { d: hexPath, fill: 'none', stroke: c, 'stroke-width': 1 })),
      el('mask', { id: `${id}-mask` }, el('ellipse', { cx, cy, rx, ry, fill: `url(#${id}-fade)` })),
    ),
    el('ellipse', { cx, cy, rx, ry, fill: `url(#${id}-fill)` }),
    el('ellipse', { cx, cy, rx, ry, fill: `url(#${id}-hex)`, mask: `url(#${id}-mask)`, opacity: 0.55 }),
    el('ellipse', { cx, cy, rx, ry, fill: 'none', stroke: c, 'stroke-width': 1.6, 'stroke-opacity': 0.8 }),
  );
}

/** Padding the picture adds around the ellipse on each side. */
export const SHIELD_ART_PAD = PAD;

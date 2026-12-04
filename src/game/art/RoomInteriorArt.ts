import { TILE_SIZE } from '../constants';
import { el, g, svgDoc } from '../../engine/svg/Svg';
import { INTERIOR_ART } from './ArtPalette';
import type { SystemType } from '../data/SystemType';

const T = TILE_SIZE;
const C = INTERIOR_ART;

/**
 * Top-down room hardware drawn along the walls/corners of a system room so the centre stays
 * clear for the system icon, power pips and walking crew. Pure SVG, cached via SvgRaster.
 */
export function buildRoomInteriorArt(
  type: SystemType,
  tilesW: number,
  tilesH: number,
  powered: boolean,
): string {
  const w = tilesW * T;
  const h = tilesH * T;
  const glowOp = powered ? 0.85 : 0.22;
  const body = drawSystemInterior(type, w, h, glowOp);
  return svgDoc(w, h, body);
}

/** Subtle deck hatch / cargo markings for an empty (unbuilt) system slot room. */
export function buildEmptyRoomArt(tilesW: number, tilesH: number): string {
  const w = tilesW * T;
  const h = tilesH * T;
  return svgDoc(w, h, g({ opacity: 0.45 },
    el('rect', { x: 4, y: 4, width: 10, height: 8, rx: 1.5, fill: C.crate, stroke: C.edge, 'stroke-width': 0.9 }),
    el('line', { x1: 6, y1: 8, x2: 12, y2: 8, stroke: C.edge, 'stroke-width': 0.8 }),
    w >= T * 2 ? el('rect', { x: w - 15, y: h - 13, width: 11, height: 9, rx: 1.5, fill: C.crate, stroke: C.edge, 'stroke-width': 0.9 }) : '',
  ));
}

function drawSystemInterior(type: SystemType, w: number, h: number, glowOp: number): string {
  switch (type) {
    case 'PILOTING':
      return g({},
        // Forward curved flight console along the right/top edge.
        el('rect', { x: w - 11, y: 5, width: 7, height: Math.max(18, h - 10), rx: 2, fill: C.chassis, stroke: C.edge, 'stroke-width': 1 }),
        el('rect', { x: w - 9, y: 9, width: 3.2, height: Math.max(10, h - 18), rx: 1, fill: C.screenGlow, opacity: glowOp }),
        el('circle', { cx: 8, cy: 8, r: 2.2, fill: C.chassisDark }),
      );

    case 'SHIELDS':
      return g({},
        // Dual shield capacitor banks on top & bottom walls.
        el('rect', { x: 5, y: 3, width: Math.max(16, w - 10), height: 7, rx: 2, fill: C.chassis, stroke: C.edge, 'stroke-width': 1 }),
        el('rect', { x: 9, y: 5, width: Math.max(8, w - 18), height: 3, rx: 1, fill: C.shieldGlow, opacity: glowOp }),
        h >= T * 2 ? g({},
          el('rect', { x: 5, y: h - 10, width: Math.max(16, w - 10), height: 7, rx: 2, fill: C.chassis, stroke: C.edge, 'stroke-width': 1 }),
          el('rect', { x: 9, y: h - 8, width: Math.max(8, w - 18), height: 3, rx: 1, fill: C.shieldGlow, opacity: glowOp }),
        ) : '',
      );

    case 'WEAPONS':
      return g({},
        // Fire-control desk (top) + ordnance rack (left wall).
        el('rect', { x: 5, y: 3, width: Math.max(16, w - 10), height: 7, rx: 1.5, fill: C.chassis, stroke: C.edge, 'stroke-width': 1 }),
        el('rect', { x: 8, y: 4.8, width: 8, height: 3.4, rx: 0.8, fill: C.screen, stroke: C.edge, 'stroke-width': 0.6 }),
        el('rect', { x: 9, y: 5.5, width: 6, height: 2, fill: C.engineCore, opacity: glowOp }),
        el('rect', { x: 3, y: 14, width: 6, height: Math.max(12, h - 19), rx: 1.5, fill: C.chassisDark, stroke: C.edge, 'stroke-width': 0.9 }),
      );

    case 'ENGINES':
      return g({},
        // Thruster manifold pipes running across the top edge + reactor core glow.
        el('rect', { x: 4, y: 3, width: Math.max(20, w - 8), height: 8, rx: 2, fill: C.chassisDark, stroke: C.edge, 'stroke-width': 1 }),
        el('line', { x1: 8, y1: 7, x2: w - 8, y2: 7, stroke: C.engineCore, 'stroke-width': 2.6, 'stroke-dasharray': '5 3', opacity: glowOp }),
        el('rect', { x: 4, y: h - 9, width: 10, height: 6, rx: 1.5, fill: C.chassis, stroke: C.edge, 'stroke-width': 0.9 }),
      );

    case 'OXYGEN':
      return g({},
        // Twin pressurized O2 cylinders + intake grate.
        el('circle', { cx: 8.5, cy: 8.5, r: 4.2, fill: C.o2Tank, stroke: C.edge, 'stroke-width': 1 }),
        el('circle', { cx: 8.5, cy: 8.5, r: 1.6, fill: C.screenGlow, opacity: glowOp }),
        el('circle', { cx: w - 8.5, cy: 8.5, r: 4.2, fill: C.o2Tank, stroke: C.edge, 'stroke-width': 1 }),
        el('circle', { cx: w - 8.5, cy: 8.5, r: 1.6, fill: C.screenGlow, opacity: glowOp }),
        el('rect', { x: 5, y: h - 8, width: Math.max(14, w - 10), height: 4.5, rx: 1, fill: C.chassisDark, stroke: C.edge, 'stroke-width': 0.8 }),
      );

    case 'MEDBAY':
      return g({},
        // Medical pods along left & right walls with green heal glow.
        el('rect', { x: 3, y: 5, width: 7, height: Math.max(16, h - 10), rx: 2, fill: C.chassis, stroke: C.edge, 'stroke-width': 1 }),
        el('rect', { x: 4.6, y: 8, width: 3.8, height: Math.max(10, h - 16), rx: 1, fill: C.medGlow, opacity: glowOp }),
        w >= T * 2 ? g({},
          el('rect', { x: w - 10, y: 5, width: 7, height: Math.max(16, h - 10), rx: 2, fill: C.chassis, stroke: C.edge, 'stroke-width': 1 }),
          el('rect', { x: w - 8.4, y: 8, width: 3.8, height: Math.max(10, h - 16), rx: 1, fill: C.medGlow, opacity: glowOp }),
        ) : '',
      );

    case 'TELEPORTER': {
      // Glowing circular teleport pads centred on every tile of the room!
      const pads: string[] = [];
      for (let ty = 0; ty < h / T; ty++) {
        for (let tx = 0; tx < w / T; tx++) {
          const cx = (tx + 0.5) * T;
          const cy = (ty + 0.5) * T;
          pads.push(g({},
            el('circle', { cx, cy, r: 12, fill: C.padRim, stroke: C.edge, 'stroke-width': 1.1, opacity: 0.72 }),
            el('circle', { cx, cy, r: 8.5, fill: 'none', stroke: C.padGlow, 'stroke-width': 1.8, opacity: glowOp }),
            el('circle', { cx, cy, r: 4, fill: C.padGlow, opacity: glowOp * 0.45 }),
          ));
        }
      }
      return g({}, ...pads);
    }

    case 'CLOAKING':
      return g({},
        // Phase-field emitter rails on top & bottom corners.
        el('rect', { x: 4, y: 3, width: Math.max(14, w - 8), height: 6.5, rx: 2, fill: C.chassisDark, stroke: C.edge, 'stroke-width': 1 }),
        el('line', { x1: 8, y1: 6.2, x2: w - 8, y2: 6.2, stroke: C.cloakGlow, 'stroke-width': 2.2, opacity: glowOp }),
        el('circle', { cx: 8, cy: h - 8, r: 3.5, fill: C.chassis, stroke: C.edge, 'stroke-width': 0.9 }),
        el('circle', { cx: 8, cy: h - 8, r: 1.5, fill: C.cloakGlow, opacity: glowOp }),
      );

    case 'DRONE_CONTROL':
      return g({},
        // Drone assembly rail + control console.
        el('rect', { x: 4, y: 3, width: Math.max(14, w - 8), height: 7, rx: 1.5, fill: C.chassis, stroke: C.edge, 'stroke-width': 1 }),
        el('rect', { x: 8, y: 5, width: 10, height: 3, rx: 0.8, fill: C.padGlow, opacity: glowOp }),
        el('line', { x1: 6, y1: h - 6, x2: w - 6, y2: h - 6, stroke: C.chassisDark, 'stroke-width': 3 }),
        el('line', { x1: 6, y1: h - 6, x2: w - 6, y2: h - 6, stroke: C.padGlow, 'stroke-width': 1, 'stroke-dasharray': '4 3', opacity: glowOp }),
      );

    case 'SENSORS':
    case 'DOORS':
    case 'HACKING':
      return g({},
        el('rect', { x: 4, y: 3, width: Math.max(14, w - 8), height: 7, rx: 1.5, fill: C.chassis, stroke: C.edge, 'stroke-width': 1 }),
        el('rect', { x: 7, y: 4.8, width: Math.max(8, w - 14), height: 3.4, rx: 0.8, fill: C.screenGlow, opacity: glowOp }),
      );
  }
}

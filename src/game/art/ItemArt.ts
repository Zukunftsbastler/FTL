import { el, g, linearGradient, svgDoc } from '../../engine/svg/Svg';
import { ITEM_ART } from './ArtPalette';
import { systemIconGroup } from './SystemIconArt';
import type { SystemType } from '../data/SystemType';

/** Logical size of resource/system illustrations used in Store, Victory & Overview cards. */
export const ITEM_ART_SIZE = 32;

export type ResourcePackKind = 'fuel' | 'missiles' | 'droneParts' | 'hull' | 'scrap';

const O = ITEM_ART.outline;

/**
 * Full-colour SVG object for consumable resources & repairs in the Store and Victory screens.
 * `amount` visually scales multi-packs (e.g. Fuel +1 vs Fuel +3).
 */
export function buildResourcePackArt(kind: ResourcePackKind, amount = 1): string {
  const s = ITEM_ART_SIZE;
  switch (kind) {
    case 'fuel': {
      const can = (x: number, y: number, w: number, h: number): string => g({},
        el('rect', { x, y, width: w, height: h, rx: 2, fill: 'url(#fuel)', stroke: O, 'stroke-width': 1.2 }),
        el('rect', { x: x + 2, y: y - 2.5, width: w * 0.45, height: 3, rx: 0.8, fill: ITEM_ART.metalDark, stroke: O, 'stroke-width': 0.9 }),
        el('line', { x1: x + 2.5, y1: y + h * 0.5, x2: x + w - 2.5, y2: y + h * 0.5, stroke: ITEM_ART.fuelDark, 'stroke-width': 1.5 }),
      );
      const body = amount >= 3
        ? g({}, can(4, 10, 9, 17), can(12, 8, 9, 19), can(20, 10, 9, 17))
        : can(9, 7, 14, 20);
      return svgDoc(s, s,
        el('defs', {}, linearGradient('fuel', [[0, ITEM_ART.fuelBody], [1, ITEM_ART.fuelDark]])),
        body,
      );
    }

    case 'missiles': {
      const rocket = (cx: number): string => g({},
        el('path', { d: `M${cx} 4 L${cx + 3} 10 V24 H${cx - 3} V10 Z`, fill: 'url(#metal)', stroke: O, 'stroke-width': 1.1 }),
        el('path', { d: `M${cx} 4 L${cx + 2.4} 9.5 H${cx - 2.4} Z`, fill: ITEM_ART.missileRed }),
        el('path', { d: `M${cx - 3} 21 L${cx - 5} 26 H${cx - 3} Z M${cx + 3} 21 L${cx + 5} 26 H${cx + 3} Z`, fill: ITEM_ART.metalDark, stroke: O, 'stroke-width': 0.8 }),
      );
      return svgDoc(s, s,
        el('defs', {}, linearGradient('metal', [[0, ITEM_ART.metalLight], [1, ITEM_ART.metalDark]])),
        rocket(8.5), rocket(16), rocket(23.5),
      );
    }

    case 'droneParts':
      return svgDoc(s, s,
        el('defs', {}, linearGradient('crate', [[0, ITEM_ART.metalLight], [1, ITEM_ART.metalDark]])),
        el('rect', { x: 4, y: 7, width: 24, height: 19, rx: 3, fill: 'url(#crate)', stroke: O, 'stroke-width': 1.3 }),
        el('line', { x1: 4, y1: 12, x2: 28, y2: 12, stroke: O, 'stroke-width': 1.1 }),
        el('rect', { x: 11, y: 15, width: 10, height: 8, rx: 2, fill: ITEM_ART.chipBoard, stroke: ITEM_ART.droneCyan, 'stroke-width': 1.2 }),
        el('circle', { cx: 16, cy: 19, r: 2, fill: ITEM_ART.droneCyan }),
        el('path', { d: 'M11 15 L8 13 M21 15 L24 13 M11 23 L8 25 M21 23 L24 25', stroke: ITEM_ART.droneCyan, 'stroke-width': 1.3 }),
      );

    case 'hull':
      return svgDoc(s, s,
        el('defs', {}, linearGradient('plate', [[0, ITEM_ART.metalLight], [1, ITEM_ART.metalDark]])),
        // Armoured hull patch + green repair cross
        el('path', { d: 'M5 8 L10 5 H22 L27 8 V24 L22 27 H10 L5 24 Z', fill: 'url(#plate)', stroke: O, 'stroke-width': 1.3 }),
        el('path', { d: 'M13.5 10 H18.5 V13.5 H22 V18.5 H18.5 V22 H13.5 V18.5 H10 V13.5 H13.5 Z', fill: ITEM_ART.repairGreen, stroke: O, 'stroke-width': 1 }),
      );

    case 'scrap':
      return svgDoc(s, s,
        el('defs', {}, linearGradient('gold', [[0, ITEM_ART.scrapGold], [1, ITEM_ART.scrapCopper]])),
        // Gear + salvaged alloy plate
        el('circle', { cx: 14, cy: 17, r: 9, fill: 'url(#gold)', stroke: O, 'stroke-width': 1.3 }),
        el('circle', { cx: 14, cy: 17, r: 3.5, fill: ITEM_ART.chipBoard, stroke: O, 'stroke-width': 1 }),
        el('path', { d: 'M19 6 L28 9 L26 17 L18 14 Z', fill: ITEM_ART.metalLight, stroke: O, 'stroke-width': 1.2, 'stroke-linejoin': 'round' }),
        el('circle', { cx: 23, cy: 11.5, r: 1.3, fill: ITEM_ART.scrapGold }),
      );
  }
}

/**
 * Technical hardware module illustration for a buyable or inspectable ship system.
 * Wraps the canonical `SystemIconArt` inside a detailed module chassis.
 */
export function buildSystemModuleArt(type: SystemType): string {
  const s = ITEM_ART_SIZE;
  const accent =
      type === 'SHIELDS' || type === 'TELEPORTER' || type === 'DRONE_CONTROL' ? ITEM_ART.droneCyan
    : type === 'MEDBAY' || type === 'OXYGEN' ? ITEM_ART.repairGreen
    : type === 'WEAPONS' ? ITEM_ART.missileRed
    : ITEM_ART.scrapGold;

  return svgDoc(s, s,
    el('defs', {}, linearGradient('mod', [[0, ITEM_ART.metalLight], [1, ITEM_ART.metalDark]])),
    // Outer module housing with mounting lugs
    el('rect', { x: 2, y: 6, width: 28, height: 20, rx: 3, fill: 'url(#mod)', stroke: O, 'stroke-width': 1.2 }),
    el('rect', { x: 5, y: 3, width: 22, height: 26, rx: 3.5, fill: ITEM_ART.chipBoard, stroke: O, 'stroke-width': 1.3 }),
    el('rect', { x: 6.5, y: 4.5, width: 19, height: 23, rx: 2.5, fill: 'none', stroke: accent, 'stroke-width': 1, opacity: 0.7 }),
    systemIconGroup(type, accent, 8, 8, 16),
  );
}

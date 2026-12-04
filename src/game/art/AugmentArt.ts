import { el, g, linearGradient, svgDoc } from '../../engine/svg/Svg';
import { ITEM_ART, WEAPON_ART } from './ArtPalette';

/** Logical size of an augment hardware module SVG. */
export const AUGMENT_ART_SIZE = 32;

const O = ITEM_ART.outline;

type AugmentDrawer = () => string;

const AUGMENT_BUILDERS: Record<string, AugmentDrawer> = {
  weapon_pre_igniter: () => g({},
    el('rect', { x: 6, y: 6, width: 20, height: 20, rx: 3, fill: ITEM_ART.chipBoard, stroke: O, 'stroke-width': 1.3 }),
    el('path', { d: 'M17 7 L11 17 H16 L14.5 25 L22 14.5 H16.5 Z', fill: ITEM_ART.scrapGold, stroke: O, 'stroke-width': 1, 'stroke-linejoin': 'round' }),
  ),
  automated_reloader: () => g({},
    el('circle', { cx: 16, cy: 16, r: 10, fill: ITEM_ART.chipBoard, stroke: O, 'stroke-width': 1.3 }),
    el('path', { d: 'M16 9 A7 7 0 1 1 9.5 18.5', fill: 'none', stroke: ITEM_ART.droneCyan, 'stroke-width': 2.2, 'stroke-linecap': 'round' }),
    el('path', { d: 'M16 6.5 L20 9.5 L16 12 Z', fill: ITEM_ART.droneCyan }),
    el('circle', { cx: 16, cy: 16, r: 2.5, fill: ITEM_ART.metalLight }),
  ),
  scrap_recovery_arm: () => g({},
    el('rect', { x: 5, y: 5, width: 22, height: 22, rx: 4, fill: ITEM_ART.chipBoard, stroke: O, 'stroke-width': 1.3 }),
    el('path', { d: 'M8 23 L14 14 L21 11', fill: 'none', stroke: ITEM_ART.scrapGold, 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    el('path', { d: 'M21 11 L25 8 M21 11 L25 14', fill: 'none', stroke: ITEM_ART.metalLight, 'stroke-width': 2, 'stroke-linecap': 'round' }),
    el('circle', { cx: 14, cy: 14, r: 2, fill: ITEM_ART.metalLight }),
  ),
  long_ranged_scanners: () => g({},
    el('rect', { x: 5, y: 5, width: 22, height: 22, rx: 4, fill: ITEM_ART.chipBoard, stroke: O, 'stroke-width': 1.3 }),
    el('path', { d: 'M10 22 Q10 10 22 10', fill: 'none', stroke: ITEM_ART.metalLight, 'stroke-width': 2.5, 'stroke-linecap': 'round' }),
    el('path', { d: 'M15 19 Q17 15 21 15', fill: 'none', stroke: ITEM_ART.droneCyan, 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
    el('path', { d: 'M18 22 Q20 19 24 19', fill: 'none', stroke: ITEM_ART.droneCyan, 'stroke-width': 1.5, 'stroke-linecap': 'round', opacity: 0.7 }),
  ),
  zoltan_shield: () => g({},
    el('circle', { cx: 16, cy: 16, r: 11, fill: ITEM_ART.chipBoard, stroke: ITEM_ART.zoltanGlow, 'stroke-width': 2 }),
    el('path', { d: 'M16 7 L23 11 V18 Q23 23 16 25 Q9 23 9 18 V11 Z', fill: ITEM_ART.zoltanGlow, opacity: 0.8, stroke: O, 'stroke-width': 1 }),
  ),
  engi_medbot_dispersal: () => g({},
    el('rect', { x: 5, y: 5, width: 22, height: 22, rx: 4, fill: ITEM_ART.chipBoard, stroke: O, 'stroke-width': 1.3 }),
    el('path', { d: 'M14 9 H18 V14 H23 V18 H18 V23 H14 V18 H9 V14 H14 Z', fill: ITEM_ART.repairGreen, stroke: O, 'stroke-width': 1 }),
    el('circle', { cx: 9, cy: 9, r: 1.5, fill: ITEM_ART.droneCyan }),
    el('circle', { cx: 23, cy: 23, r: 1.5, fill: ITEM_ART.droneCyan }),
  ),
  stealth_weapons: () => g({},
    el('rect', { x: 5, y: 5, width: 22, height: 22, rx: 4, fill: ITEM_ART.chipBoard, stroke: O, 'stroke-width': 1.3 }),
    el('rect', { x: 8, y: 13, width: 16, height: 6, rx: 2, fill: ITEM_ART.metalLight, stroke: O, 'stroke-width': 1 }),
    el('line', { x1: 11, y1: 11, x2: 21, y2: 21, stroke: WEAPON_ART.family.ION, 'stroke-width': 2.2, 'stroke-linecap': 'round' }),
  ),
};

const FALLBACK_AUGMENT: AugmentDrawer = () => g({},
  el('rect', { x: 5, y: 5, width: 22, height: 22, rx: 3, fill: ITEM_ART.chipBoard, stroke: O, 'stroke-width': 1.3 }),
  el('rect', { x: 10, y: 10, width: 12, height: 12, rx: 2, fill: ITEM_ART.chipGold, stroke: O, 'stroke-width': 1 }),
);

/** Builds an SVG hardware chip/module for an augment id (moddable fallback for unknown IDs). */
export function buildAugmentArt(augmentId: string): string {
  const s = AUGMENT_ART_SIZE;
  const draw = AUGMENT_BUILDERS[augmentId] ?? FALLBACK_AUGMENT;
  return svgDoc(s, s,
    el('defs', {}, linearGradient('pins', [[0, ITEM_ART.metalLight], [1, ITEM_ART.metalDark]])),
    // Edge connector pins
    ...[9, 14, 19, 24].map((p) => g({},
      el('rect', { x: p - 1, y: 2, width: 2, height: 3, fill: 'url(#pins)' }),
      el('rect', { x: p - 1, y: 27, width: 2, height: 3, fill: 'url(#pins)' }),
    )),
    draw(),
  );
}

import { el, g, svgDoc, type Pt } from '../../engine/svg/Svg';
import { drawPlate as drawPlateOn, type PlateStyle } from '../../engine/ui/SvgPlate';
import { drawSvg } from '../../engine/svg/DrawSvg';
import { COLOR } from '../../engine/ui/Theme';
import type { IRenderer } from '../../engine/IRenderer';

/**
 * Interface art in the HUD's colours (engine/ui/Theme): plates that grow out of the screen
 * edges, and the resource pictograms. Plates are drawn from an outline so neighbouring plates
 * can share edges and read as one console.
 */

export type { PlateStyle } from '../../engine/ui/SvgPlate';
export { chamferedRect } from '../../engine/ui/SvgPlate';

/** Draws a plate with the given outline (see engine/ui/SvgPlate). */
export function drawPlate(renderer: IRenderer, points: readonly Pt[], style: PlateStyle = {}): void {
  drawPlateOn(renderer.getContext(), points, style);
}

// ── Resource pictograms (18 × 18) ─────────────────────────────────────────────

export type ResourceIcon = 'FUEL' | 'MISSILE' | 'DRONE' | 'SCRAP' | 'HULL';

export const RESOURCE_ICON_SIZE = 18;

const stroke = (d: string, c: string, w = 1.8): string =>
  el('path', { d, fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

const RESOURCE_ICONS: Record<ResourceIcon, () => string> = {
  FUEL:    () => g({},
    stroke('M4 4 H11 L14 7 V16 H4 Z', COLOR.warning),
    stroke('M7 10 H11 M9 8 V12', COLOR.warning, 1.6)),
  MISSILE: () => g({},
    stroke('M2 11 H12 L16 9 L12 7 H2 Z', COLOR.enemy),
    stroke('M3 7 L1 4 M3 11 L1 14', COLOR.enemy, 1.6)),
  DRONE:   () => g({},
    el('rect', { x: 5.5, y: 5.5, width: 7, height: 7, rx: 2, fill: 'none', stroke: COLOR.accent, 'stroke-width': 1.8 }),
    stroke('M5.5 5.5 L2 2 M12.5 5.5 L16 2 M5.5 12.5 L2 16 M12.5 12.5 L16 16', COLOR.accent, 1.5)),
  SCRAP:   () => g({},
    el('circle', { cx: 9, cy: 9, r: 5.5, fill: 'none', stroke: COLOR.scrap, 'stroke-width': 2.2, 'stroke-dasharray': '3 2' }),
    el('circle', { cx: 9, cy: 9, r: 1.9, fill: COLOR.scrap })),
  HULL:    () => g({},
    stroke('M2 9 L5 4 H13 L16 9 L13 14 H5 Z', COLOR.hull),
    stroke('M6 9 H12', COLOR.hull, 1.6)),
};

/** A resource pictogram, top-left at (x, y). */
export function drawResourceIcon(renderer: IRenderer, icon: ResourceIcon, x: number, y: number): void {
  const s = RESOURCE_ICON_SIZE;
  drawSvg(renderer, `res:${icon}`, () => ({ svg: svgDoc(s, s, RESOURCE_ICONS[icon]()), width: s, height: s }), x, y);
}

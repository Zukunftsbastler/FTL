import { el, g, linearGradient, num, roundedD, svgDoc, type Pt } from '../../engine/svg/Svg';
import { drawSvg } from '../../engine/svg/DrawSvg';
import { COLOR } from '../../engine/ui/Theme';
import type { IRenderer } from '../../engine/IRenderer';

/**
 * Interface art in the HUD's colours (engine/ui/Theme): plates that grow out of the screen
 * edges, and the resource pictograms. Plates are drawn from an outline so neighbouring plates
 * can share edges and read as one console.
 */

/** Space around a plate picture for its shadow. */
const PLATE_PAD = 8;

export interface PlateStyle {
  /** Border colour (default: the panel border). */
  readonly border?: string;
  /** Corner rounding. */
  readonly radius?: number;
  /** A brighter inner fill (buttons, highlighted slots). */
  readonly fillTop?: string;
  readonly fillBottom?: string;
  readonly dashed?: boolean;
}

/** A plate with the given outline (absolute logical coordinates) as an SVG picture. */
function buildPlate(points: readonly Pt[], style: PlateStyle): { svg: string; x: number; y: number; w: number; h: number } {
  const minX = Math.min(...points.map((p) => p.x)) - PLATE_PAD;
  const minY = Math.min(...points.map((p) => p.y)) - PLATE_PAD;
  const maxX = Math.max(...points.map((p) => p.x)) + PLATE_PAD;
  const maxY = Math.max(...points.map((p) => p.y)) + PLATE_PAD;
  const local = points.map((p) => ({ x: p.x - minX, y: p.y - minY }));
  const d = roundedD(local, style.radius ?? 6);
  const svg = svgDoc(maxX - minX, maxY - minY,
    el('defs', {},
      linearGradient('fill', [[0, style.fillTop ?? COLOR.panelTop], [1, style.fillBottom ?? COLOR.panelBottom]]),
      el('filter', { id: 'shadow', x: '-10%', y: '-10%', width: '120%', height: '130%' },
        el('feDropShadow', { dx: 0, dy: 2, stdDeviation: 3, 'flood-color': '#000000', 'flood-opacity': 0.55 })),
    ),
    el('path', { d, fill: 'url(#fill)', filter: 'url(#shadow)' }),
    el('path', { d, fill: 'none', stroke: style.border ?? COLOR.border, 'stroke-width': 1.5,
      'stroke-dasharray': style.dashed === true ? '5 4' : undefined }),
  );
  return { svg, x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Draws a plate with the given outline; cached per outline and style. */
export function drawPlate(renderer: IRenderer, points: readonly Pt[], style: PlateStyle = {}): void {
  const key = `plate:${points.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')}:${style.border ?? ''}:${style.radius ?? ''}:${style.fillTop ?? ''}:${style.fillBottom ?? ''}:${style.dashed === true ? 'd' : ''}`;
  const minX = Math.min(...points.map((p) => p.x)) - PLATE_PAD;
  const minY = Math.min(...points.map((p) => p.y)) - PLATE_PAD;
  drawSvg(renderer, key, () => {
    const plate = buildPlate(points, style);
    return { svg: plate.svg, width: plate.w, height: plate.h };
  }, minX, minY);
}

/** Outline of a rectangle with the given corners cut at 45°. */
export function chamferedRect(
  x: number, y: number, w: number, h: number,
  cut: { tl?: number; tr?: number; br?: number; bl?: number },
): Pt[] {
  const { tl = 0, tr = 0, br = 0, bl = 0 } = cut;
  const pts: Pt[] = [];
  pts.push({ x: x + tl, y });
  pts.push({ x: x + w - tr, y });
  if (tr > 0) pts.push({ x: x + w, y: y + tr });
  pts.push({ x: x + w, y: y + h - br });
  if (br > 0) pts.push({ x: x + w - br, y: y + h });
  pts.push({ x: x + bl, y: y + h });
  if (bl > 0) pts.push({ x, y: y + h - bl });
  pts.push({ x, y: y + tl });
  if (tl === 0) pts.shift();
  return pts;
}

// ── Resource pictograms (18 × 18) ─────────────────────────────────────────────

export type ResourceIcon = 'FUEL' | 'MISSILE' | 'DRONE' | 'SCRAP';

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
};

/** A resource pictogram, top-left at (x, y). */
export function drawResourceIcon(renderer: IRenderer, icon: ResourceIcon, x: number, y: number): void {
  const s = RESOURCE_ICON_SIZE;
  drawSvg(renderer, `res:${icon}`, () => ({ svg: svgDoc(s, s, RESOURCE_ICONS[icon]()), width: s, height: s }), x, y);
}

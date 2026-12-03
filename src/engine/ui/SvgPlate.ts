import { el, linearGradient, num, roundedD, svgDoc, type Pt } from '../svg/Svg';
import { svgRaster } from '../svg/SvgRaster';
import { COLOR } from './Theme';

/**
 * Plates: the panel language of the whole interface, drawn as SVG (gradient glass, soft
 * shadow, border) from an outline, so panels can grow out of screen edges and share edges.
 * A plate is decoded once per shape and style and then blitted wherever it is drawn; until
 * then a plain canvas polygon stands in for it.
 */

export interface PlateStyle {
  /** Border colour (default: the panel border). */
  readonly border?: string;
  readonly borderWidth?: number;
  /** Corner rounding of the outline. */
  readonly radius?: number;
  readonly fillTop?: string;
  readonly fillBottom?: string;
  readonly dashed?: boolean;
  /** Striped warning border (hazard tape). */
  readonly hazard?: boolean;
  /** Drop shadow (default on). */
  readonly shadow?: boolean;
}

/** Space around a plate picture for its shadow and border. */
const PAD = 8;

function buildPlateSvg(local: readonly Pt[], w: number, h: number, style: PlateStyle): string {
  const d = roundedD(local, style.radius ?? 5);
  const bw = style.borderWidth ?? 1.5;
  const shadow = style.shadow ?? true;
  return svgDoc(w, h,
    el('defs', {},
      linearGradient('fill', [[0, style.fillTop ?? COLOR.panelTop], [1, style.fillBottom ?? COLOR.panelBottom]]),
      el('filter', { id: 'shadow', x: '-10%', y: '-10%', width: '120%', height: '130%' },
        el('feDropShadow', { dx: 0, dy: 2, stdDeviation: 3, 'flood-color': COLOR.backdrop, 'flood-opacity': 0.7 })),
    ),
    el('path', { d, fill: 'url(#fill)', filter: shadow ? 'url(#shadow)' : undefined }),
    style.hazard === true
      ? el('path', { d, fill: 'none', stroke: COLOR.warning, 'stroke-width': 8 })
        + el('path', { d, fill: 'none', stroke: COLOR.backdrop, 'stroke-width': 8, 'stroke-dasharray': '12 12' })
      : el('path', { d, fill: 'none', stroke: style.border ?? COLOR.border, 'stroke-width': bw,
        'stroke-dasharray': style.dashed === true ? '5 4' : undefined }),
  );
}

/** Draws a plate with the given outline (logical coordinates) onto `ctx`. */
export function drawPlate(ctx: CanvasRenderingContext2D, points: readonly Pt[], style: PlateStyle = {}): void {
  if (points.length < 3) return;
  const minX = Math.min(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  const maxX = Math.max(...points.map((p) => p.x));
  const maxY = Math.max(...points.map((p) => p.y));
  const local = points.map((p) => ({ x: p.x - minX + PAD, y: p.y - minY + PAD }));
  const w = maxX - minX + PAD * 2;
  const h = maxY - minY + PAD * 2;
  const key = `plate:${local.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')}|${style.border ?? ''}|${style.borderWidth ?? ''}|${style.radius ?? ''}|${style.fillTop ?? ''}|${style.fillBottom ?? ''}|${style.dashed === true ? 'd' : ''}${style.hazard === true ? 'h' : ''}${style.shadow === false ? 'n' : ''}`;
  const pic = svgRaster.get(key, () => ({ svg: buildPlateSvg(local, w, h, style), width: w, height: h }));
  if (pic !== null) {
    ctx.drawImage(pic.image, minX - PAD, minY - PAD, w, h);
    return;
  }
  // Still decoding: a plain polygon for this frame.
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = style.fillBottom ?? COLOR.panelBottom;
  ctx.fill();
  ctx.strokeStyle = style.hazard === true ? COLOR.warning : style.border ?? COLOR.border;
  ctx.lineWidth = style.borderWidth ?? 1.5;
  ctx.stroke();
}

/** Outline of a rectangle with the given corners cut at 45°. */
export function chamferedRect(
  x: number, y: number, w: number, h: number,
  cut: { tl?: number; tr?: number; br?: number; bl?: number },
): Pt[] {
  const { tl = 0, tr = 0, br = 0, bl = 0 } = cut;
  const pts: Pt[] = [{ x: x + tl, y }, { x: x + w - tr, y }];
  if (tr > 0) pts.push({ x: x + w, y: y + tr });
  pts.push({ x: x + w, y: y + h - br });
  if (br > 0) pts.push({ x: x + w - br, y: y + h });
  pts.push({ x: x + bl, y: y + h });
  if (bl > 0) pts.push({ x, y: y + h - bl });
  if (tl > 0) pts.push({ x, y: y + tl });
  return pts;
}

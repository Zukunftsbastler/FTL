import type { FactionComponent } from '../components/FactionComponent';

/** Engine nacelle block size and vertical offset from the ship's centre line, in pixels. */
const NACELLE_W   = 30;
const NACELLE_H   = 14;
const NACELLE_GAP = 26;
/** How far the nose reaches past the rooms, the wings above/below them, the rear notch behind them. */
const NOSE_LEN  = 60;
const WING_SPAN = 40;
const NOTCH     = 20;
/** Metal the hull shader adds around the silhouette (ShipGenerator: rooms within ±28 px). */
export const HULL_EXTRUSION = 28;

/** Visible hull beyond the room bounding box on each side, in pixels. */
export interface HullMargins {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * Margins of the drawn hull around the rooms: what layout and shields need to know
 * about the ship's real size. Mirrors fillHullSilhouette plus the shader's extrusion.
 */
export function hullMargins(faction: FactionComponent['id']): HullMargins {
  const nose = NOSE_LEN + HULL_EXTRUSION;
  const rear = Math.max(NOTCH, NACELLE_W) + HULL_EXTRUSION;
  const side = WING_SPAN + HULL_EXTRUSION;
  return faction === 'PLAYER'
    ? { left: rear, right: nose, top: side, bottom: side }
    : { left: nose, right: rear, top: side, bottom: side };
}

/**
 * Fills the aerodynamic hull outline of a ship (chassis polygon + two engine nacelles)
 * around a room bounding box, using the context's current fillStyle.
 *
 * Single source for the silhouette: ShipGenerator uses it for the hull mask, and
 * HullRenderSystem paints it in black under the hull sprite.
 * The player ship's nose points right, every other ship's nose points left.
 */
export function fillHullSilhouette(
  ctx: CanvasRenderingContext2D,
  faction: FactionComponent['id'],
  left: number,
  top: number,
  right: number,
  bottom: number,
): void {
  const midY = (top + bottom) / 2;

  ctx.beginPath();
  if (faction === 'PLAYER') {
    ctx.moveTo(left,             top - WING_SPAN);     // rear top wing
    ctx.lineTo(right + NOSE_LEN, midY);                // nose tip
    ctx.lineTo(left,             bottom + WING_SPAN);  // rear bottom wing
    ctx.lineTo(left - NOTCH,     midY);                // rear notch
  } else {
    ctx.moveTo(right,           top - WING_SPAN);
    ctx.lineTo(left - NOSE_LEN, midY);
    ctx.lineTo(right,           bottom + WING_SPAN);
    ctx.lineTo(right + NOTCH,   midY);
  }
  ctx.closePath();
  ctx.fill();

  const nacelleX = faction === 'PLAYER' ? left - NACELLE_W : right;
  ctx.fillRect(nacelleX, midY - NACELLE_GAP - NACELLE_H / 2, NACELLE_W, NACELLE_H);
  ctx.fillRect(nacelleX, midY + NACELLE_GAP - NACELLE_H / 2, NACELLE_W, NACELLE_H);
}

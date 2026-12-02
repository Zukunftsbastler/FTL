import type { FactionComponent } from '../components/FactionComponent';

/** Engine nacelle block size and vertical offset from the ship's centre line, in pixels. */
const NACELLE_W   = 30;
const NACELLE_H   = 14;
const NACELLE_GAP = 26;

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
    ctx.moveTo(left,       top - 40);     // rear top wing
    ctx.lineTo(right + 60, midY);         // nose tip
    ctx.lineTo(left,       bottom + 40);  // rear bottom wing
    ctx.lineTo(left - 20,  midY);         // rear notch
  } else {
    ctx.moveTo(right,      top - 40);
    ctx.lineTo(left - 60,  midY);
    ctx.lineTo(right,      bottom + 40);
    ctx.lineTo(right + 20, midY);
  }
  ctx.closePath();
  ctx.fill();

  const nacelleX = faction === 'PLAYER' ? left - NACELLE_W : right;
  ctx.fillRect(nacelleX, midY - NACELLE_GAP - NACELLE_H / 2, NACELLE_W, NACELLE_H);
  ctx.fillRect(nacelleX, midY + NACELLE_GAP - NACELLE_H / 2, NACELLE_W, NACELLE_H);
}

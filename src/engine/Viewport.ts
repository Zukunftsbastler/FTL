/**
 * Smallest logical screen the game lays out for, in CSS pixels. Smaller windows show the
 * same layout scaled down (as the original does with its fixed resolution) instead of
 * squeezing HUD and ships together. The width fits the widest pairing in combat (the
 * player ship beside the flagship, game/logic/CombatLayout); about 16:9.
 */
export const MIN_VIEW_W = 1460;
export const MIN_VIEW_H = 820;

/** Logical size all game code works in, and the factor that maps it onto the window. */
export interface Viewport {
  readonly width: number;
  readonly height: number;
  /** Window CSS pixels per logical pixel (≤ 1). */
  readonly scale: number;
}

/**
 * Fits the logical screen to a window: windows at least MIN_VIEW_W × MIN_VIEW_H use their
 * own size at scale 1; smaller ones get a larger logical size, scaled down uniformly.
 */
export function fitViewport(
  windowW: number, windowH: number, minW: number = MIN_VIEW_W, minH: number = MIN_VIEW_H,
): Viewport {
  const scale = Math.min(1, windowW / minW, windowH / minH);
  if (scale <= 0) return { width: minW, height: minH, scale: 1 };
  return { width: Math.round(windowW / scale), height: Math.round(windowH / scale), scale };
}

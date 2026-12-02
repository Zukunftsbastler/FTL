import { TILE_SIZE } from '../constants';
import type { FactionComponent } from '../components/FactionComponent';

/**
 * Single source of truth for the combat HUD frame and for where ships sit inside it.
 * Pure math, no rendering: RenderSystem builds its HUD tree from these sizes, and
 * ShipFactory callers / ShipLayoutSystem place ships with the same functions.
 */

/** Height of the top resource bar. */
export const TOP_BAR_H = 50;
/** Width of the left pillar panel (crew roster + system power). */
export const LEFT_PANEL_W = 250;
/** Height of the bottom HUD strip (reactor + systems + weapons). */
export const BOTTOM_HUD_H = 110;

/** Canvas area not covered by any HUD panel, in CSS pixels. */
export interface SafeZone {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Ship grid size in tiles. */
export interface GridSize {
  readonly w: number;
  readonly h: number;
}

/** Room rectangle in grid tiles — the subset of RoomTemplate / RoomComponent needed here. */
interface GridRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Returns the safe zone for a canvas of the given CSS size. */
export function computeSafeZone(canvasW: number, canvasH: number): SafeZone {
  return {
    x: LEFT_PANEL_W,
    y: TOP_BAR_H,
    w: Math.max(0, canvasW - LEFT_PANEL_W),
    h: Math.max(0, canvasH - TOP_BAR_H - BOTTOM_HUD_H),
  };
}

/** Bounding size in tiles of a set of rooms (measured from grid origin 0,0). */
export function computeGridSize(rooms: readonly GridRect[]): GridSize {
  let w = 0;
  let h = 0;
  for (const r of rooms) {
    w = Math.max(w, r.x + r.width);
    h = Math.max(h, r.y + r.height);
  }
  return { w, h };
}

/**
 * Pixel position of grid tile (0,0) so that the ship is centred in its half of the
 * safe zone: the player at 25 % of the width, everyone else at 75 %; vertically centred.
 * Rounded to whole pixels so repeated layout passes never drift.
 */
export function computeShipOrigin(
  faction: FactionComponent['id'],
  grid: GridSize,
  safe: SafeZone,
): { x: number; y: number } {
  const centreX = safe.x + safe.w * (faction === 'PLAYER' ? 0.25 : 0.75);
  const centreY = safe.y + safe.h * 0.5;
  return {
    x: Math.round(centreX - (grid.w * TILE_SIZE) / 2),
    y: Math.round(centreY - (grid.h * TILE_SIZE) / 2),
  };
}

/** Width of the enemy status panel at the right end of the top bar. */
export const ENEMY_PANEL_W = 300;

// ── Weapon bar (bottom centre) ────────────────────────────────────────────────

export const WEAPON_BOX_W      = 130;
export const WEAPON_BOX_H      = 65;
export const WEAPON_BOX_MARGIN = 8;
/** Distance of the weapon boxes from the bottom of the canvas. */
export const WEAPON_BOX_BOTTOM = 10;

/** Geometry of the weapon bar for `count` weapon boxes, centred horizontally. */
export interface WeaponBarLayout {
  readonly startX: number;
  readonly y: number;
  readonly totalW: number;
}

export function computeWeaponBar(count: number, canvasW: number, canvasH: number): WeaponBarLayout {
  const totalW = count * (WEAPON_BOX_W + WEAPON_BOX_MARGIN) - WEAPON_BOX_MARGIN;
  return {
    startX: count > 0 ? Math.round(canvasW / 2 - totalW / 2) : WEAPON_BOX_MARGIN,
    y:      canvasH - WEAPON_BOX_H - WEAPON_BOX_BOTTOM,
    totalW,
  };
}

/** Left edge of weapon box `index` in a bar starting at `startX`. */
export function weaponBoxX(startX: number, index: number): number {
  return startX + index * (WEAPON_BOX_W + WEAPON_BOX_MARGIN);
}

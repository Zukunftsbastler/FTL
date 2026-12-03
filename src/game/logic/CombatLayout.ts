import { TILE_SIZE } from '../constants';
import { hullMargins, type HullMargins, type HullRoom } from '../art/ShipHull';
import type { HullSpec } from '../art/HullStyle';
import type { FactionComponent } from '../components/FactionComponent';

/**
 * Single source of truth for the combat HUD frame and for where ships sit inside it.
 * Pure math, no rendering: RenderSystem builds its HUD tree from these sizes, and
 * ShipFactory callers / ShipLayoutSystem place ships with the same functions.
 */

/** Height of the top resource bar. */
export const TOP_BAR_H = 50;
/** Width of the crew list at the left edge; ships stay right of it. */
export const LEFT_PANEL_W = 180;
/** Least space between a ship's hull and the edge of the safe zone. */
export const SHIP_EDGE_GAP = 16;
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

/** Least space between the two hulls when they have to be pushed apart. */
export const SHIP_GAP = 12;

/** A ship to place: its grid size and the hull drawn around it. */
export interface ShipFootprint {
  readonly grid: GridSize;
  readonly margins: HullMargins;
}

/** Footprint of a ship from its rooms and hull style (what the drawn hull covers). */
export function shipFootprint(rooms: readonly HullRoom[], spec: HullSpec): ShipFootprint {
  return { grid: computeGridSize(rooms), margins: hullMargins(rooms, spec) };
}

/** Placed ship origins (pixel position of grid tile 0,0). */
export interface ShipOrigins {
  readonly player: { x: number; y: number } | null;
  readonly enemy:  { x: number; y: number } | null;
}

/**
 * Places the player ship and the enemy ship in the safe zone. Each hull is centred in its
 * half (the player at 25 % of the width, the enemy at 75 %) and vertically centred. A hull
 * too wide for that is pushed in from the outer edge (the player's left, the enemy's right)
 * so it never runs under the HUD; two hulls that would then touch move apart, as far as
 * the edges allow. Rounded to whole pixels so repeated layout passes never drift.
 */
export function computeShipOrigins(
  player: ShipFootprint | null, enemy: ShipFootprint | null, safe: SafeZone,
): ShipOrigins {
  const minLeft  = safe.x + SHIP_EDGE_GAP;
  const maxRight = safe.x + safe.w - SHIP_EDGE_GAP;
  const width = (f: ShipFootprint): number => f.grid.w * TILE_SIZE + f.margins.left + f.margins.right;

  let pLeft = player === null ? 0 : Math.max(minLeft, safe.x + safe.w * 0.25 - width(player) / 2);
  let eLeft = enemy  === null ? 0 : Math.min(maxRight - width(enemy), safe.x + safe.w * 0.75 - width(enemy) / 2);

  if (player !== null && enemy !== null) {
    const shortage = SHIP_GAP - (eLeft - (pLeft + width(player)));
    if (shortage > 0) {
      const pRoom = pLeft - minLeft;
      const eRoom = maxRight - (eLeft + width(enemy));
      // Split the shortage evenly, the rest goes to whichever ship still has room.
      let pMove = Math.min(pRoom, shortage / 2);
      const eMove = Math.min(eRoom, shortage - pMove);
      pMove = Math.min(pRoom, shortage - eMove);
      pLeft -= pMove;
      eLeft += eMove;
    }
  }

  const place = (f: ShipFootprint | null, left: number): { x: number; y: number } | null => {
    if (f === null) return null;
    const boxH = f.grid.h * TILE_SIZE + f.margins.top + f.margins.bottom;
    return {
      x: Math.round(left + f.margins.left),
      y: Math.round(safe.y + safe.h / 2 - boxH / 2 + f.margins.top),
    };
  };
  return { player: place(player, pLeft), enemy: place(enemy, eLeft) };
}

/**
 * Origin of one ship placed on its own (at spawn, before the other ship is known);
 * ShipLayoutSystem places both together every frame.
 */
export function computeShipOrigin(
  faction: FactionComponent['id'],
  footprint: ShipFootprint,
  safe: SafeZone,
): { x: number; y: number } {
  const origins = faction === 'PLAYER'
    ? computeShipOrigins(footprint, null, safe)
    : computeShipOrigins(null, footprint, safe);
  return (faction === 'PLAYER' ? origins.player : origins.enemy) ?? { x: safe.x, y: safe.y };
}

/** Width of the enemy status panel at the right end of the top bar. */
export const ENEMY_PANEL_W = 300;

/** FTL button in the top bar, just left of the enemy panel. */
export const FTL_BUTTON = {
  w:   160,
  h:   40,
  /** Centres the button in the top bar. */
  top: (TOP_BAR_H - 40) / 2,
  /** Gap between the button and the enemy panel. */
  gap: 8,
} as const;

/** Left edge of the FTL button on a canvas `canvasW` wide. */
export function ftlButtonX(canvasW: number): number {
  return canvasW - ENEMY_PANEL_W - FTL_BUTTON.gap - FTL_BUTTON.w;
}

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

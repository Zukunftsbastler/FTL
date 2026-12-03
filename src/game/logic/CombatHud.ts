import { BOTTOM_HUD_H, TOP_BAR_H } from './CombatLayout';

/**
 * Geometry of the combat HUD: one source for drawing (systems/render), clicks (PowerPanelInput,
 * Targeting, FtlButton) and tooltips. Pure numbers in logical pixels, no rendering.
 *
 *   top-left    status plate (hull band, shields, evasion, O₂) with resource tabs attached
 *               and ability tabs (cloak, teleporter) hanging below them
 *   top-right   FTL plate, then the enemy plate at the edge
 *   bottom-left power console: reactor tube → conduit → one column per system, then the
 *               sub-systems; the weapon rack is attached to its right and fed by a bus from
 *               the WEAPONS column
 */

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export function inRect(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

// ── Top ───────────────────────────────────────────────────────────────────────

export const STATUS_PLATE_W   = 520;
export const RESOURCE_PLATE_W = 360;
export const RESOURCE_PLATE_H = 50;
export const RESOURCE_TAB = { w: 80, h: 28, gap: 8, top: 11 } as const;
export const ABILITY_TAB  = { h: 22, gap: 6, top: RESOURCE_PLATE_H + 4 } as const;
export const ENEMY_PLATE_W = 330;
export const ENEMY_PLATE_H = 72;
export const FTL_PLATE_W   = 220;
export const FTL_PLATE_H   = 62;
/** Gap between the FTL plate and the enemy plate. */
const FTL_GAP = 10;

export interface TopHudLayout {
  readonly status: Rect;
  readonly resources: Rect;
  /** Resource tab i (fuel, missiles, drone parts, scrap). */
  readonly resourceTab: (i: number) => Rect;
  readonly ftl: Rect;
  /** Jump button inside the FTL plate. */
  readonly jump: Rect;
  /** Charge bar inside the FTL plate. */
  readonly ftlCharge: Rect;
  readonly enemy: Rect;
}

export function computeTopHud(canvasW: number): TopHudLayout {
  const ftlX = canvasW - ENEMY_PLATE_W - FTL_GAP - FTL_PLATE_W;
  return {
    status:    { x: 0, y: 0, w: STATUS_PLATE_W, h: TOP_BAR_H },
    resources: { x: STATUS_PLATE_W, y: 0, w: RESOURCE_PLATE_W, h: RESOURCE_PLATE_H },
    resourceTab: (i) => ({
      x: STATUS_PLATE_W + 14 + i * (RESOURCE_TAB.w + RESOURCE_TAB.gap), y: RESOURCE_TAB.top,
      w: RESOURCE_TAB.w, h: RESOURCE_TAB.h,
    }),
    ftl:       { x: ftlX, y: 0, w: FTL_PLATE_W, h: FTL_PLATE_H },
    jump:      { x: ftlX + FTL_PLATE_W - 88, y: 12, w: 72, h: 34 },
    ftlCharge: { x: ftlX + 18, y: 36, w: FTL_PLATE_W - 124, h: 8 },
    enemy:     { x: canvasW - ENEMY_PLATE_W, y: 0, w: ENEMY_PLATE_W, h: ENEMY_PLATE_H },
  };
}

// ── Power console (bottom left) ───────────────────────────────────────────────

/** Reactor bars per column of the reactor tube. */
export const REACTOR_ROWS = 9;
export const REACTOR_BAR  = { w: 18, h: 8, gap: 3 } as const;
/** System column: hit width, power bar size and step, icon size. */
export const POWER_COLUMN = { w: 44, pipW: 22, pipH: 9, step: 12, icon: 24 } as const;
export const SUB_COLUMN_W = 36;

export interface PowerColumn {
  /** Hit area (the whole column, bars and icon). */
  readonly hit: Rect;
  /** Centre x of the column. */
  readonly cx: number;
}

export interface PowerConsoleLayout {
  /** The console plate (its top edge; it runs off the left and bottom of the screen). */
  readonly plate: Rect;
  readonly reactor: Rect;
  readonly reactorCols: number;
  /** y of the main conduit and of the weapons bus below it. */
  readonly conduitY: number;
  readonly busY: number;
  /** Bottom edge of each column's lowest power bar, and the icon box top. */
  readonly pipBottom: number;
  readonly iconY: number;
  readonly columns: readonly PowerColumn[];
  readonly separatorX: number;
  readonly subColumns: readonly PowerColumn[];
}

/**
 * Lays out the power console for a reactor of `reactorTotal` bars, `levels[i]` bars in system
 * column i and `subCount` sub-systems. Tall columns may rise above the plate, as the bars of
 * a fully upgraded system do in the original.
 */
export function computePowerConsole(
  canvasH: number, reactorTotal: number, levels: readonly number[], subCount: number,
): PowerConsoleLayout {
  const plateY    = canvasH - BOTTOM_HUD_H;
  const conduitY  = canvasH - 11;
  const busY      = canvasH - 4;
  const iconY     = canvasH - 44;
  const pipBottom = iconY - 4;

  const rows = Math.max(1, Math.min(REACTOR_ROWS, reactorTotal));
  const reactorCols = Math.max(1, Math.ceil(reactorTotal / REACTOR_ROWS));
  const tubeW = reactorCols * (REACTOR_BAR.w + REACTOR_BAR.gap) - REACTOR_BAR.gap + 10;
  const tubeH = rows * (REACTOR_BAR.h + REACTOR_BAR.gap) - REACTOR_BAR.gap + 10;
  const reactor: Rect = { x: 14, y: canvasH - 18 - tubeH, w: tubeW, h: tubeH };

  const columnTop = (level: number): number => Math.min(plateY, pipBottom - level * POWER_COLUMN.step - 6);
  const x0 = reactor.x + reactor.w + 22;
  const columns = levels.map((level, i): PowerColumn => {
    const x = x0 + i * POWER_COLUMN.w;
    const top = columnTop(level);
    return { hit: { x, y: top, w: POWER_COLUMN.w, h: canvasH - top }, cx: x + POWER_COLUMN.w / 2 };
  });
  const separatorX = x0 + levels.length * POWER_COLUMN.w + 10;
  const subColumns = Array.from({ length: subCount }, (_, i): PowerColumn => {
    const x = separatorX + 10 + i * SUB_COLUMN_W;
    return { hit: { x, y: plateY, w: SUB_COLUMN_W, h: canvasH - plateY }, cx: x + SUB_COLUMN_W / 2 };
  });
  const right = separatorX + 10 + subCount * SUB_COLUMN_W + 18;

  return {
    plate: { x: 0, y: plateY, w: right, h: BOTTOM_HUD_H },
    reactor, reactorCols, conduitY, busY, pipBottom, iconY, columns, separatorX, subColumns,
  };
}

/** Index of the system column under (x, y), or null. */
export function powerColumnAt(layout: PowerConsoleLayout, x: number, y: number): number | null {
  const i = layout.columns.findIndex((c) => inRect(c.hit, x, y));
  return i === -1 ? null : i;
}

// ── Weapon rack (right of the console) ────────────────────────────────────────

export const WEAPON_SLOT = { w: 156, h: 56, gap: 10 } as const;

export interface WeaponRackLayout {
  readonly plate: Rect;
  readonly slots: readonly Rect[];
}

/** Rack with `count` weapon slots, attached to the console whose right edge is `consoleRight`. */
export function computeWeaponRack(consoleRight: number, canvasH: number, count: number): WeaponRackLayout {
  const x0 = consoleRight + 8;
  const y0 = canvasH - 96;
  const slots = Array.from({ length: count }, (_, i): Rect => ({
    x: x0 + 14 + i * (WEAPON_SLOT.w + WEAPON_SLOT.gap), y: y0 + 12, w: WEAPON_SLOT.w, h: WEAPON_SLOT.h,
  }));
  const w = 14 + count * (WEAPON_SLOT.w + WEAPON_SLOT.gap) - WEAPON_SLOT.gap + 26;
  return { plate: { x: x0, y: y0, w, h: canvasH - y0 }, slots };
}

/** Index of the weapon slot under (x, y), or null. */
export function weaponSlotAt(rack: WeaponRackLayout, x: number, y: number): number | null {
  const i = rack.slots.findIndex((s) => inRect(s, x, y));
  return i === -1 ? null : i;
}
